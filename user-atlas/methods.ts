// 原 M7 最小版：模型（或规则）把 4 个可信工具组合成一个有名字的新方法。新方法不执行任何新代码，
// 只决定用哪些工具、条件方向和阈值；通过下方已知案例验证后自动存入本浏览器的方法库。
import { condition, keep, normalize, run, rulePlan, tools, type Cache, type Chain, type Op, type ToolId } from "./analysis";

export type Proposal = {
  name: string;
  purpose: string;
  triggers: string[];
  steps: { tool: ToolId; op?: Op; value: number; why: string }[];
  unsupported: string[];
};
export type Check = { id: string; name: string; pass: boolean; detail: string };
export type Method = Proposal & { id: string; source: string; created: number; checks: Check[] };
export type Case = { tile: string; name: string; cache: Cache };

// 交付 2 验收题在大王山的已知结果（排除植物公园站后）。工具或数据一旦变化，这一项先失败。
export const benchmark = { tile: "dawang", question: "找出大王山坡度小于 15°、靠近公共交通站点的潜在活动场地", area: 478.5 };

const text = (v: unknown, n: number) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, n);

export function readProposal(raw: unknown): Proposal | undefined {
  if (!raw || typeof raw !== "object") return;
  const r = raw as Record<string, unknown>;
  const name = text(r.name, 20),
    purpose = text(r.purpose, 160);
  const triggers = Array.isArray(r.triggers)
    ? [...new Set(r.triggers.map((t) => text(t, 10)).filter((t) => t.length >= 2))].slice(0, 6)
    : [];
  const steps = Array.isArray(r.steps)
    ? r.steps
        .filter((s): s is Record<string, unknown> => !!s && typeof s === "object")
        .map((s) => ({
          tool: s.tool as ToolId,
          op: s.op === "ge" ? ("ge" as const) : undefined,
          value: Number(s.value),
          why: text(s.why, 80),
        }))
        .filter((s) => s.tool in tools)
    : [];
  const unsupported = Array.isArray(r.unsupported)
    ? r.unsupported.map((u) => text(u, 30)).filter(Boolean).slice(0, 5)
    : [];
  if (!name || !steps.length) return;
  return { name, purpose, triggers, steps, unsupported };
}

export function toChain(p: Proposal, question: string, tile: string, source: string): Chain | undefined {
  const chain = normalize({ steps: p.steps, unsupported: p.unsupported }, question, tile, source);
  return chain && { ...chain, subject: p.name };
}

const area = (c: Case, chain: Chain) => run(chain, c.cache, c.name).patches.reduce((s, p) => s + p.area, 0);
const fmt = (v: number) => v.toLocaleString("zh-CN", { maximumFractionDigits: 1 });

// 七项自动验证。全部通过才保存；任何一项失败都不保存，并显示原因。
export function verify(p: Proposal, cases: Case[]): Check[] {
  const checks: Check[] = [];
  const add = (id: string, name: string, pass: boolean, detail: string) => checks.push({ id, name, pass, detail });
  const chain = toChain(p, p.name, cases[0]?.tile || "dawang", "验证");
  const conditions = chain?.steps.filter((s) => s.tool !== "overlay") ?? [];
  const clamped = p.steps.filter((s) => {
    if (s.tool === "overlay") return false;
    const kept = chain?.steps.find((v) => v.tool === s.tool);
    return !kept || kept.value !== s.value;
  });
  const repeated = p.steps.filter((s, i) => p.steps.findIndex((v) => v.tool === s.tool) !== i);
  add(
    "structure",
    "只用可信工具，参数在合法范围",
    !!chain && conditions.length > 0 && !clamped.length && !repeated.length && p.triggers.length > 0,
    !chain || !conditions.length
      ? "至少需要 1 个坡度、站点距离或步行条件"
      : repeated.length
        ? "同一工具只能用一次"
        : clamped.length
          ? clamped.map((s) => `${tools[s.tool].name} ${s.value} 超出 ${tools[s.tool].min}–${tools[s.tool].max}`).join("；")
          : !p.triggers.length
            ? "缺少触发词，无法从问题中复用"
            : chain.steps.map(condition).join(" → "),
  );
  const base = cases.find((c) => c.tile === benchmark.tile);
  if (base) {
    const known = area(base, rulePlan(benchmark.question, benchmark.tile)!);
    add(
      "benchmark",
      "工具基准：交付 2 验收题结果不变",
      Math.abs(known - benchmark.area) < 0.6,
      `大王山 15° 近站场地 ${fmt(known)} 公顷，已知 ${benchmark.area} 公顷`,
    );
  } else add("benchmark", "工具基准：交付 2 验收题结果不变", false, "缺少大王山已知案例");
  if (!chain || checks[0].pass === false) {
    for (const [id, name] of [
      ["conditions", "结果逐格满足所有条件"],
      ["exclusion", "结果不含水体、现有建筑和道路"],
      ["repeat", "重复运行结果一致"],
      ["monotonic", "收紧条件后结果不扩大"],
      ["useful", "在已知案例中有区分度"],
    ])
      add(id, name, false, "结构未通过，未运行");
    return checks;
  }
  const outcomes = cases.map((c) => ({ c, o: run(chain, c.cache, c.name) }));
  let wrong = 0,
    leaked = 0;
  for (const { c, o } of outcomes) {
    const g = c.cache.grid;
    for (let i = 0; i < o.final.length; i++) {
      if (!o.final[i]) continue;
      if (g.water[i] || g.built[i] || g.road[i]) leaked++;
      for (const s of conditions) {
        const v = s.tool === "slope" ? c.cache.slope![i] : s.tool === "nearest" ? c.cache.near!.distance[i] : c.cache.walk![i];
        if (!keep(s, v)) wrong++;
      }
    }
  }
  add("conditions", "结果逐格满足所有条件", !wrong, wrong ? `${wrong} 格不满足条件` : `${cases.map((c) => c.name).join("、")}逐格复核通过`);
  add("exclusion", "结果不含水体、现有建筑和道路", !leaked, leaked ? `${leaked} 格落在排除项上` : "0 格落在排除项上");
  const same = outcomes.every(({ c, o }) => {
    const again = run(chain, c.cache, c.name).final;
    return again.every((v, i) => v === o.final[i]);
  });
  add("repeat", "重复运行结果一致", same, same ? "两次运行逐格相同" : "两次运行结果不同");
  const first = conditions[0],
    t = tools[first.tool],
    delta = Math.max(t.step, Math.round(((t.max - t.min) * 0.15) / t.step) * t.step);
  const tighter = first.op === "ge" ? Math.min(t.max, first.value + delta) : Math.max(t.min, first.value - delta);
  const tightChain: Chain = { ...chain, steps: chain.steps.map((s) => (s === first ? { ...s, value: tighter } : s)) };
  const growth = outcomes.map(({ c, o }) => ({
    c,
    before: o.patches.reduce((s, p) => s + p.area, 0),
    after: area(c, tightChain),
  }));
  const grows = growth.filter((g) => g.after > g.before + 1e-6);
  add(
    "monotonic",
    "收紧条件后结果不扩大",
    !grows.length,
    tighter === first.value
      ? "首个条件已在边界，无法收紧"
      : growth.map((g) => `${g.c.name} ${fmt(g.before)} → ${fmt(g.after)} 公顷`).join("；"),
  );
  const shares = outcomes.map(({ c, o }) => {
    let land = 0,
      kept = 0;
    for (let i = 0; i < o.final.length; i++)
      if (!c.cache.grid.water[i]) {
        land++;
        if (o.final[i]) kept++;
      }
    return { c, share: land ? kept / land : 0, n: o.patches.length };
  });
  const useful = shares.some((s) => s.n > 0) && shares.every((s) => s.share <= 0.6);
  add(
    "useful",
    "在已知案例中有区分度",
    useful,
    shares.map((s) => `${s.c.name} ${s.n} 处，占陆地 ${Math.round(s.share * 100)}%`).join("；") +
      (useful ? "" : shares.some((s) => s.n > 0) ? "。覆盖过大，条件没有筛选作用" : "。所有案例均无结果"),
  );
  return checks;
}

// 无模型时的规则组合。只认几类明确的意图，每类都写明是近似代理。
const templates: { test: RegExp; make: () => Omit<Proposal, "unsupported"> }[] = [
  {
    test: /陡坡|保育|水土|生态敏感|不宜建设/,
    make: () => ({
      name: "陡坡保育范围",
      purpose: "找出坡度 25° 以上的连续坡面，作为避让和保育的参考。水土保持法以 25° 为陡坡开垦的限制线，这里只借用阈值。",
      triggers: ["陡坡", "保育", "水土", "不宜建设"],
      steps: [
        { tool: "slope", op: "ge", value: 25, why: "25° 以上视为陡坡" },
        { tool: "overlay", value: 1, why: "只保留 1 公顷以上的连续坡面" },
      ],
    }),
  },
  {
    test: /安静|僻静|远离|少打扰|冥想|静谧/,
    make: () => ({
      name: "远离站点的安静场地",
      purpose: "找出离公共交通站点较远、地形平缓的场地，用离站距离近似人流干扰，不代表噪声实测。",
      triggers: ["安静", "僻静", "远离", "静谧"],
      steps: [
        { tool: "nearest", op: "ge", value: 800, why: "离站 800 米以上，近似较少过路人流" },
        { tool: "slope", value: 15, why: "15° 以内便于停留" },
        { tool: "overlay", value: 0.5, why: "保留 0.5 公顷以上的场地" },
      ],
    }),
  },
  {
    test: /无障碍|轮椅|适老|老人|儿童|婴儿车/,
    make: () => ({
      name: "无障碍友好场地",
      purpose: "找出很平缓、离站点步行很近的小场地。参考坡道 1:12（约 4.8°）取 5°，约 26 米的地形栅格只能粗筛，需现场核实台阶和路面。",
      triggers: ["无障碍", "轮椅", "适老", "婴儿车"],
      steps: [
        { tool: "slope", value: 5, why: "接近 1:12 坡道" },
        { tool: "walk", value: 8, why: "步行 8 分钟以内" },
        { tool: "overlay", value: 0.2, why: "小场地即可" },
      ],
    }),
  },
  {
    test: /轻介入|低影响|少干扰|干扰|少开路|生态/,
    make: () => ({
      name: "近站缓坡小场地",
      purpose: "优先选择离站步行近、地形平缓的小块场地，少开新路、少动土方。这只是生态干扰的近似代理，不代表生态评价。",
      triggers: ["轻介入", "低影响", "少干扰", "少开路"],
      steps: [
        { tool: "slope", value: 10, why: "10° 以内减少土方" },
        { tool: "walk", value: 10, why: "沿既有道路步行 10 分钟以内" },
        { tool: "overlay", value: 0.3, why: "小场地即可" },
      ],
    }),
  },
];
export function composeRule(question: string): Proposal | undefined {
  const t = templates.find((v) => v.test.test(question));
  if (!t) return;
  const unsupported = ["视线", "噪声", "人流", "权属", "地价", "物种"].filter((k) => question.includes(k));
  return { ...t.make(), unsupported };
}

export function matchMethod(question: string, list: Method[]) {
  return list
    .map((m) => ({ m, n: m.triggers.filter((t) => question.includes(t)).length }))
    .filter((v) => v.n > 0)
    .sort((a, b) => b.n - a.n || b.m.created - a.m.created)[0]?.m;
}

const key = "xj-atlas-methods-v1";
export const library = {
  load(): Method[] {
    try {
      const raw = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(raw)
        ? raw.flatMap((m) => {
            const p = readProposal(m);
            return p && typeof m.id === "string" && Array.isArray(m.checks)
              ? [{ ...p, id: m.id, source: text(m.source, 60), created: Number(m.created) || 0, checks: m.checks }]
              : [];
          })
        : [];
    } catch {
      return [];
    }
  },
  save(m: Method) {
    const list = [m, ...library.load().filter((v) => v.name !== m.name && v.id !== m.id)].slice(0, 24);
    try {
      localStorage.setItem(key, JSON.stringify(list));
      return true;
    } catch {
      return false;
    }
  },
  remove(id: string) {
    try {
      localStorage.setItem(key, JSON.stringify(library.load().filter((m) => m.id !== id)));
    } catch {
      /* storage unavailable */
    }
  },
};
