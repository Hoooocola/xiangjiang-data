import { config } from "dotenv";
config({ path: ".env.local" });

import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import type { EvidenceCard, Recommendation, Theme } from "../src/types";

const PORT = Number(process.env.PORT ?? 8787);
const KEY = process.env.LLM_API_KEY ?? "";
const BASE = (process.env.LLM_BASE_URL ?? "https://api.deepseek.com").replace(/\/$/, "");
const MODEL = process.env.LLM_MODEL ?? "deepseek-flash";

type RealTheme = Extract<Theme, "constraint" | "connection">;

const THEME_CONFIG: Record<RealTheme, { taskId: string; label: string; focus: string }> = {
  constraint: {
    taskId: "t1",
    label: "约束",
    focus: "生态保护红线/绿线、用地权属、河道与洪水管理范围、地质灾害隐患、审批与供地方式"
  },
  connection: {
    taskId: "t3",
    label: "连接",
    focus: "山脚公园到湘江堤顶路/滨江绿道的步行路径与断点、地铁/公交接驳、桥/渡口/码头、观景点与视域、岸线类型"
  }
};

const LOW_TRUST_HOSTS = [
  "xiaohongshu.com",
  "mp.weixin.qq.com",
  "zhihu.com",
  "baijiahao.baidu.com",
  "sohu.com",
  "163.com",
  "toutiao.com",
  "weibo.com"
];

function promptFor(theme: RealTheme, place: string, question: string): string {
  const spec = THEME_CONFIG[theme];
  return [
    "地点：" + place,
    "研究问题：" + question,
    "请用联网搜索核实以下方面：" + spec.focus,
    "",
    "只输出一个 JSON 对象，不要 markdown、不要解释。格式：",
    '{"cards":[{"claim":"一句话结论","value":"只放短数值或短事实，最多18字，没有就空字符串","unit":"单位","status":"public|estimated|gap","confidence":"high|medium|low","limitations":"口径、时间、未核实点","source_url":"搜索结果里的链接","source_title":"来源标题"}]}',
    "",
    "要求：4–6 张卡；数字必须有来源；找不到就 status=gap；不得编造 URL；source_url 必须来自搜索结果；不要把估算写成 public。",
    "来源优先级：政府/规划/水务/公园管理方/主流媒体；小红书、微信公众号、知乎、自媒体只能作为线索，status 用 estimated，并在 limitations 注明“自媒体来源，待官方核验”。"
  ].join("\n");
}

function parseJson(content: string): unknown {
  let text = content.trim();
  text = text.replace(/^\x60{3}(?:json)?/i, "").replace(/\x60{3}$/i, "").trim();
  const candidates = [text];
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) candidates.push(text.slice(start, end + 1));
  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate);
    } catch {
      // try next
    }
  }
  throw new Error("模型没有返回可解析的 JSON");
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "未知来源";
  }
}

function isLowTrust(url: string): boolean {
  const host = hostOf(url);
  return LOW_TRUST_HOSTS.some((item) => host === item || host.endsWith("." + item));
}

function shortValue(raw: unknown): string | undefined {
  if (raw === null || raw === undefined) return undefined;
  const text = String(raw).trim();
  if (!text) return undefined;
  return text.length <= 18 ? text : undefined;
}

async function checkUrl(rawUrl: string): Promise<boolean> {
  const url = rawUrl.split("#")[0];
  if (!/^https?:\/\//i.test(url)) return false;
  const headers = { "user-agent": "Xiangjiang2035Studio/0.2 (research prototype)" };
  try {
    const head = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      headers,
      signal: AbortSignal.timeout(8000)
    });
    if (head.status >= 200 && head.status < 400) return true;
  } catch {
    // fall through to GET
  }
  try {
    const get = await fetch(url, {
      method: "GET",
      redirect: "follow",
      headers: { ...headers, range: "bytes=0-2048" },
      signal: AbortSignal.timeout(10000)
    });
    return get.status >= 200 && get.status < 400;
  } catch {
    return false;
  }
}

interface RawCard {
  claim?: unknown;
  value?: unknown;
  unit?: unknown;
  status?: unknown;
  confidence?: unknown;
  limitations?: unknown;
  source_url?: unknown;
  source_title?: unknown;
}

interface Annotation {
  type?: string;
  url_citation?: { url?: string; title?: string };
}

interface ModelResult {
  content: string;
  annotations: Annotation[];
  usage?: { total_tokens?: number };
}

async function callModel(body: unknown): Promise<ModelResult> {
  const response = await fetch(BASE + "/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer " + KEY },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(180000)
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error("DeepSeek " + response.status + ": " + text.slice(0, 300));
  }
  const json = JSON.parse(text) as {
    choices?: Array<{ message?: { content?: string; annotations?: Annotation[] } }>;
    usage?: { total_tokens?: number };
  };
  return {
    content: json.choices?.[0]?.message?.content ?? "",
    annotations: json.choices?.[0]?.message?.annotations ?? [],
    usage: json.usage
  };
}

function extractSources(content: string, annotations: Annotation[]): string[] {
  const seen = new Set<string>();
  const list: string[] = [];
  for (const item of annotations) {
    const url = item.url_citation?.url;
    if (!url || seen.has(url)) continue;
    seen.add(url);
    list.push((item.url_citation?.title ?? hostOf(url)) + " " + url);
  }
  const matches = content.match(/https?:\/\/[^\s)\]"']+/g) ?? [];
  for (const url of matches) {
    if (seen.has(url)) continue;
    seen.add(url);
    list.push(url);
  }
  return list.slice(0, 12);
}

async function structureFallback(
  theme: RealTheme,
  place: string,
  question: string,
  content: string,
  annotations: Annotation[]
): Promise<string> {
  const spec = THEME_CONFIG[theme];
  const sources = extractSources(content, annotations);
  const body = {
    model: MODEL,
    messages: [
      {
        role: "system",
        content: "你是证据卡整理器。只输出 JSON；只能使用研究记录和来源列表里的信息；不得新增来源、数字或结论。"
      },
      {
        role: "user",
        content: [
          "地点：" + place,
          "研究问题：" + question,
          "主题：" + spec.label + "（" + spec.focus + "）",
          "",
          "研究记录：",
          content.slice(0, 7000),
          "",
          "可用来源：",
          sources.length ? sources.join("\n") : "（没有可用来源；所有卡都标 gap）",
          "",
          "请整理为 JSON：{\"cards\":[{\"claim\":\"一句话结论\",\"value\":\"短数值或短事实，最多18字\",\"unit\":\"单位\",\"status\":\"public|estimated|gap\",\"confidence\":\"high|medium|low\",\"limitations\":\"口径与未核实点\",\"source_url\":\"来源列表里的链接\",\"source_title\":\"来源标题\"}]}",
          "4–6 张卡；记录里没有的不要编；找不到来源就 gap。"
        ].join("\n")
      }
    ],
    response_format: { type: "json_object" },
    max_tokens: 1800,
    temperature: 0,
    stream: false
  };
  const result = await callModel(body);
  console.log("[fallback] len=" + result.content.length + " head=" + result.content.slice(0, 220).replace(/\s+/g, " "));
  return result.content;
}

async function toCard(
  raw: RawCard,
  theme: RealTheme,
  taskId: string,
  index: number,
  runId: string
): Promise<EvidenceCard | null> {
  const claim = String(raw.claim ?? "").trim();
  if (!claim) return null;
  const url = String(raw.source_url ?? "").trim();
  const urlOk = url ? await checkUrl(url) : false;
  const lowTrust = url ? isLowTrust(url) : false;
  const rawStatus = String(raw.status ?? "").toLowerCase();
  let status: EvidenceCard["status"] =
    rawStatus === "public" || rawStatus === "estimated" || rawStatus === "gap" ? rawStatus : "gap";
  if (!url) status = "gap";
  if (status === "public" && (!urlOk || lowTrust)) status = "estimated";
  const rawConfidence = String(raw.confidence ?? "").toLowerCase();
  const confidence: EvidenceCard["confidence"] =
    !lowTrust && urlOk && (rawConfidence === "high" || rawConfidence === "medium" || rawConfidence === "low")
      ? rawConfidence
      : "low";
  const limitations = [
    String(raw.limitations ?? "").trim(),
    urlOk ? "" : "来源未在本次运行中核验（可能被站点拦截或已失效）",
    lowTrust ? "自媒体/平台来源，待官方核验" : ""
  ]
    .filter(Boolean)
    .join("；");
  const value = shortValue(raw.value);
  const host = hostOf(url);
  return {
    id: "real-" + theme + "-" + runId + "-" + (index + 1),
    theme,
    taskId,
    claim,
    value,
    unit: value ? String(raw.unit ?? "").slice(0, 16) : "",
    status,
    review: "draft",
    confidence,
    limitations,
    origin: "real",
    source: url
      ? {
          title: String(raw.source_title ?? host),
          url,
          publisher: host,
          date: "",
          type: url.toLowerCase().endsWith(".pdf") ? "report" : "news"
        }
      : undefined
  };
}

async function researchTheme(
  theme: RealTheme,
  place: string,
  question: string,
  runId: string
): Promise<EvidenceCard[]> {
  const spec = THEME_CONFIG[theme];
  const first = await callModel({
    model: MODEL,
    messages: [
      {
        role: "system",
        content: "你是严谨的城市与生态研究助手。只输出 JSON；不编造来源、数字或结论；找不到就标 gap。"
      },
      { role: "user", content: promptFor(theme, place, question) }
    ],
    tools: [{ type: "deepseek_web_search" }],
    max_tokens: 5000,
    temperature: 0.2,
    stream: false
  });

  let content = first.content;
  if (!content.trim()) throw new Error("搜索阶段没有返回内容（可能被 token 上限截断）");
  let parsed: unknown;
  try {
    parsed = parseJson(content);
  } catch {
    console.log("[research] fallback-json", theme, "first_len=" + content.length);
    content = await structureFallback(theme, place, question, content, first.annotations);
    try {
      parsed = parseJson(content);
    } catch (error) {
      console.log("[research] fallback-parse-failed", theme, "len=" + content.length, "head=" + content.slice(0, 300).replace(/\s+/g, " "));
      throw error;
    }
  }

  const rawCards = Array.isArray(parsed)
    ? (parsed as RawCard[])
    : Array.isArray((parsed as { cards?: RawCard[] }).cards)
      ? ((parsed as { cards?: RawCard[] }).cards as RawCard[])
      : [];
  if (!rawCards.length) throw new Error("模型返回了 0 张证据卡");

  const selected = rawCards.slice(0, 6);
  const checked = await Promise.all(
    selected.map((raw, index) => toCard(raw, theme, spec.taskId, index, runId))
  );
  const cards = checked.filter((card): card is EvidenceCard => Boolean(card));
  console.log(
    "[research]",
    theme,
    "cards=" + cards.length,
    "tokens=" + (first.usage?.total_tokens ?? "?"),
    "urls=" + cards.filter((card) => card.source).length
  );
  return cards;
}

interface PlaceCandidate {
  name: string;
  district?: string;
  lat?: number;
  lon?: number;
  confidence: "high" | "medium" | "low";
  verified: boolean;
  source: "known" | "model" | "manual";
  note?: string;
}

const KNOWN_PLACES: Array<{ name: string; district: string; lat?: number; lon?: number; aliases?: string[] }> = [
  { name: "岳麓山", district: "岳麓区", lat: 28.186, lon: 112.929, aliases: ["岳麓"] },
  { name: "天马山", district: "岳麓区", lat: 28.178, lon: 112.944 },
  { name: "凤凰山", district: "岳麓区" },
  { name: "谷山", district: "望城区" },
  { name: "鹅羊山", district: "开福区" },
  { name: "大王山", district: "岳麓区", aliases: ["大王山旅游度假区"] },
  { name: "狮峰山", district: "岳麓区" },
  { name: "莲花山", district: "岳麓区" },
  { name: "黑麋峰", district: "望城区", aliases: ["黑麋峰森林公园"] },
  { name: "书堂山", district: "望城区" },
  { name: "麻潭山", district: "望城区", aliases: ["麻谭山"] },
  { name: "大围山", district: "浏阳市" },
  { name: "道吾山", district: "浏阳市" }
];

function normalizePlaceQuery(raw: string): string {
  return raw
    .replace(/\s+/g, "")
    .replace(/长沙市?/g, "")
    .replace(/风景区|景区|森林公园|公园/g, "");
}

function findKnownPlace(raw: string): PlaceCandidate | null {
  const q = normalizePlaceQuery(raw);
  if (!q) return null;
  const found = KNOWN_PLACES.find(
    (item) =>
      item.name === q ||
      item.aliases?.some((alias) => normalizePlaceQuery(alias) === q) ||
      q.includes(item.name)
  );
  if (!found) return null;
  const hasCoords = typeof found.lat === "number" && typeof found.lon === "number";
  return {
    name: found.name,
    district: found.district,
    lat: found.lat,
    lon: found.lon,
    confidence: hasCoords ? "high" : "low",
    verified: hasCoords,
    source: "known",
    note: hasCoords ? "本地地名表；坐标为研究定位，不是测绘点" : "名称匹配；坐标未校核，可按名称研究"
  };
}

function manualCandidate(raw: string): PlaceCandidate {
  return {
    name: raw,
    confidence: "low",
    verified: false,
    source: "manual",
    note: "未解析出坐标；按名称继续研究，结论中会标明地点未校核"
  };
}

async function resolvePlaceWithModel(raw: string): Promise<PlaceCandidate> {
  const body = {
    model: MODEL,
    messages: [
      {
        role: "system",
        content: "你是长沙地名助手。只输出 JSON；坐标只在公开来源明确给出时填写，否则用 null；不得编造。"
      },
      {
        role: "user",
        content: [
          "搜索长沙的这座山：" + raw,
          "返回 JSON：{\"name\":\"标准山名\",\"district\":\"区县\",\"lat\":28.19,\"lon\":112.93,\"confidence\":\"high|medium|low\",\"note\":\"依据与未核实点\"}",
          "如果找不到精确经纬度，lat/lon 用 null；不要用其他城市的同名山代替。"
        ].join("\n")
      }
    ],
    tools: [{ type: "deepseek_web_search" }],
    max_tokens: 1200,
    temperature: 0.2,
    stream: false
  };
  const result = await callModel(body);
  const parsed = parseJson(result.content) as {
    name?: unknown;
    district?: unknown;
    lat?: unknown;
    lon?: unknown;
    confidence?: unknown;
    note?: unknown;
  };
  const lat = Number(parsed.lat);
  const lon = Number(parsed.lon);
  const inChangsha = Number.isFinite(lat) && Number.isFinite(lon) && lat > 27.7 && lat < 28.7 && lon > 112.5 && lon < 113.4;
  return {
    name: String(parsed.name ?? raw),
    district: String(parsed.district ?? ""),
    lat: inChangsha ? lat : undefined,
    lon: inChangsha ? lon : undefined,
    confidence: inChangsha ? "medium" : "low",
    verified: false,
    source: "model",
    note: inChangsha
      ? String(parsed.note ?? "模型联网检索推定；坐标未做 GIS 校核")
      : "坐标未取得或不在长沙范围；按名称研究"
  };
}

function cleanText(value: unknown): string {
  return String(value ?? "")
    .replace(/\s*\(real-[^)]*\)/g, "")
    .replace(/real-[a-z]+-[a-z0-9]+-\d+/g, "")
    .trim();
}

function toStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map((item) => cleanText(item)).filter(Boolean).slice(0, 6) : [];
}

function toRecommendation(raw: Record<string, unknown>, index: number, cards: EvidenceCard[]): Recommendation {
  const toneRaw = String(raw.tone ?? "");
  const tone: Recommendation["tone"] =
    toneRaw === "推荐" || toneRaw === "可选" || toneRaw === "谨慎"
      ? toneRaw
      : index === 0
        ? "推荐"
        : index === 2
          ? "谨慎"
          : "可选";
  const rawIds = Array.isArray(raw.evidenceIds) ? raw.evidenceIds.map((item) => String(item)) : [];
  const ids = rawIds.filter((id) => cards.some((card) => card.id === id));
  const evidenceIds = ids.length ? ids : cards.slice(0, 3).map((card) => card.id);
  return {
    id: "real-r" + (index + 1),
    title: cleanText(raw.title) || "选项 " + (index + 1),
    tone,
    summary: cleanText(raw.summary),
    rationale: cleanText(raw.rationale),
    assumptions: toStringArray(raw.assumptions).length ? toStringArray(raw.assumptions) : ["待核"],
    risks: toStringArray(raw.risks).length ? toStringArray(raw.risks) : ["待核"],
    evidenceIds,
    capacity: cleanText(raw.capacity) || "待可行性研究",
    phase: cleanText(raw.phase) || "待定"
  };
}

const app = new Hono();

app.get("/api/place/resolve", async (c) => {
  const q = (c.req.query("q") ?? "").trim();
  if (!q) return c.json({ candidates: [] });
  const known = findKnownPlace(q);
  if (known) return c.json({ candidates: [known] });
  if (!KEY) return c.json({ candidates: [manualCandidate(q)] });
  try {
    const candidate = await resolvePlaceWithModel(q);
    return c.json({ candidates: [candidate] });
  } catch (error) {
    console.log("[place] fallback-manual", String(error).slice(0, 160));
    return c.json({ candidates: [manualCandidate(q)] });
  }
});

app.post("/api/research/synthesize", async (c) => {
  let body: { place?: string; question?: string; cards?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "invalid json" }, 400);
  }
  const place = String(body.place ?? "").trim();
  const question = String(body.question ?? "").trim();
  const cards = Array.isArray(body.cards) ? (body.cards as EvidenceCard[]) : [];
  const real = cards.filter((card) => card.origin === "real");
  if (real.length < 2) {
    return c.json({ error: "真实证据不足（至少 2 张）；可继续用示例建议" }, 400);
  }

  const cardInput = real.slice(0, 12).map((card) => ({
    id: card.id,
    theme: card.theme,
    claim: card.claim.slice(0, 300),
    value: card.value ?? null,
    unit: card.unit ?? null,
    status: card.status,
    confidence: card.confidence,
    limitations: (card.limitations ?? "").slice(0, 200),
    source: card.source?.url ?? null
  }));

  const bodyModel = {
    model: MODEL,
    messages: [
      {
        role: "system",
        content: "你是综合 agent。只输出 JSON；只用证据卡里的信息；缺口不得写成结论；不编造数字、容量或来源。"
      },
      {
        role: "user",
        content: [
          "地点：" + place,
          "研究问题：" + question,
          "",
          "证据卡（JSON）：",
          JSON.stringify(cardInput),
          "",
          "请给出 3 个有边界的选项：不做/轻介入、适度、积极。只输出：",
          '{"recommendations":[{"title":"...","tone":"推荐|可选|谨慎","summary":"...","rationale":"...","assumptions":["..."],"risks":["..."],"evidenceIds":["卡 id"],"capacity":"...","phase":"..."}]}',
          "",
          "要求：每个选项至少引用 2 张卡；capacity 没有依据就写“待可行性研究”；phase 用“近期/中期/远期”；不要编造证据卡里没有的数字；不要在文字里写内部 id 或 evidenceIds，卡片编号只放在 evidenceIds 字段。"
        ].join("\n")
      }
    ],
    response_format: { type: "json_object" },
    max_tokens: 4000,
    temperature: 0.2,
    stream: false
  };

  try {
    const result = await callModel(bodyModel);
    let parsed: { recommendations?: unknown[] };
    try {
      parsed = parseJson(result.content) as { recommendations?: unknown[] };
    } catch (error) {
      console.log("[synthesis] retry-compact len=" + result.content.length + " head=" + result.content.slice(0, 160).replace(/\s+/g, " "));
      const compact = real.slice(0, 8).map((card) => ({
        id: card.id,
        claim: card.claim.slice(0, 180),
        status: card.status
      }));
      const retry = await callModel({
        model: MODEL,
        messages: [
          {
            role: "system",
            content: "只输出 JSON；只用给定证据卡；不编造。"
          },
          {
            role: "user",
            content: [
              "地点：" + place,
              "证据卡：" + JSON.stringify(compact),
              "输出 3 个选项：{\"recommendations\":[{\"title\":\"...\",\"tone\":\"推荐|可选|谨慎\",\"summary\":\"...\",\"rationale\":\"...\",\"assumptions\":[\"...\"],\"risks\":[\"...\"],\"evidenceIds\":[\"卡 id\"],\"capacity\":\"...\",\"phase\":\"...\"}]}",
              "每项至少引用 2 张卡；缺口不得写成结论；没有依据的容量写“待可行性研究”。"
            ].join("\n")
          }
        ],
        response_format: { type: "json_object" },
        max_tokens: 3500,
        temperature: 0,
        stream: false
      });
      parsed = parseJson(retry.content) as { recommendations?: unknown[] };
    }
    const rawList = Array.isArray(parsed.recommendations) ? parsed.recommendations : [];
    if (rawList.length < 3) throw new Error("模型返回的选项不足 3 个");
    const recommendations = rawList
      .slice(0, 3)
      .map((item, index) => toRecommendation((item ?? {}) as Record<string, unknown>, index, real));
    console.log("[synthesis]", place, "options=" + recommendations.length, "tokens=" + (result.usage?.total_tokens ?? "?"));
    return c.json({ recommendations });
  } catch (error) {
    console.log("[synthesis] failed", String(error).slice(0, 240));
    return c.json({ error: "综合失败：" + (error instanceof Error ? error.message : String(error)) }, 502);
  }
});

app.get("/api/health", (c) =>
  c.json({ ok: true, key: Boolean(KEY), model: MODEL, base: BASE })
);

app.post("/api/research/run", async (c) => {
  let body: { place?: string; question?: string; themes?: string[]; placeLat?: number; placeLon?: number };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "invalid json" }, 400);
  }
  const place = String(body.place ?? "").trim();
  const question = String(body.question ?? "这座山适合发展什么？湘江起什么作用？").trim();
  if (!place) return c.json({ error: "place required" }, 400);
  const lat = Number(body.placeLat);
  const lon = Number(body.placeLon);
  const placeContext =
    Number.isFinite(lat) && Number.isFinite(lon)
      ? place + "（" + lat.toFixed(3) + "N, " + lon.toFixed(3) + "E）"
      : place + "（坐标未校核）";
  const requested = Array.isArray(body.themes) ? body.themes : [];
  const themes: RealTheme[] = requested.length
    ? requested.filter((item): item is RealTheme => item === "constraint" || item === "connection")
    : ["constraint", "connection"];

  return streamSSE(c, async (stream) => {
    const runId = globalThis.crypto.randomUUID().slice(0, 8);
    try {
      if (!KEY) {
        await stream.writeSSE({ event: "error", data: JSON.stringify({ message: "服务端未配置 LLM_API_KEY" }) });
        return;
      }
      await stream.writeSSE({ event: "start", data: JSON.stringify({ runId, themes }) });
      let errors = 0;
      for (const theme of themes) {
        const spec = THEME_CONFIG[theme];
        await stream.writeSSE({ event: "task", data: JSON.stringify({ id: spec.taskId, state: "running", theme }) });
        try {
          const cards = await researchTheme(theme, placeContext, question, runId);
          for (const card of cards) {
            await stream.writeSSE({ event: "card", data: JSON.stringify(card) });
          }
          await stream.writeSSE({
            event: "task",
            data: JSON.stringify({ id: spec.taskId, state: "done", theme, count: cards.length })
          });
        } catch (error) {
          errors += 1;
          await stream.writeSSE({
            event: "error",
            data: JSON.stringify({ message: spec.label + "主题失败：" + (error instanceof Error ? error.message : String(error)) })
          });
        }
      }
      await stream.writeSSE({ event: "done", data: JSON.stringify({ ok: true, errors }) });
    } catch (error) {
      await stream.writeSSE({
        event: "error",
        data: JSON.stringify({ message: error instanceof Error ? error.message : String(error) })
      });
    }
  });
});

serve({ fetch: app.fetch, port: PORT }, (info) => {
  console.log("[studio-api] http://127.0.0.1:" + info.port + " model=" + MODEL + " key=" + (KEY ? "set" : "missing"));
});
