import { explorer } from "./explorer";
import type { mount } from "./map";
import type { Part } from "./spatial";
import { modelPicker, type Model } from "./model-picker";
import { briefView, revealCite, type Brief } from "./brief";
import { normalize, rulePlan, type Chain } from "./analysis";
import { analysisPanel } from "./analysis-panel";
import { tiles } from "./map";
import { designPanel, example, type Controls } from "./design-panel";
import { readIntent, validateIntent } from "./design-intent";
import { documentPanel } from "./document-panel";
import { composeRule, library, matchMethod, readProposal, toChain, type Method, type Proposal } from "./methods";
import { methodPanel } from "./method-panel";
import { condition } from "./analysis";
type Scope = { question: string; places: string[]; role: string };
type Report = Scope & {
  id: string;
  created: number;
  parts: Part[];
  model: string;
  turns: { question: string; answer: string; model: string }[];
  kind?: string;
  skipped?: string[];
  brief?: Brief;
};
type Entry = { report: Report; shared: boolean; own: boolean };
type User = { name: string; id: string };
type Session = { providers: [string, string][]; team: boolean; account?: User; tasks: string[] };
type EventData = Partial<Entry> & {
  plan?: Pick<Part, "name" | "id" | "version" | "reason">[];
  kind?: string;
  skipped?: string[];
  stage?: string;
  part?: Part;
  error?: string;
};
const esc = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const date = (t: number) => new Date(t).toLocaleString("zh-CN");
const button = (key: string, title: string, bold = false) =>
  `<button type="button" data-p="${esc(key)}" class="${bold ? "primary" : ""}">${esc(title)}</button>`;
const section = (
  p: Part,
) => `<article data-part="${esc(p.id)}" data-state="${esc(p.status)}"><strong>${esc(p.name)} <small>${p.version ? "v" + p.version : ""}</small></strong><small>${esc(p.status)}</small>${p.reason ? `<small class="reason">${esc(p.reason)}</small>` : ""}
${p.error ? '<p class="notice">' + esc(p.error) + "</p>" : ""}
${p.answer ? "<p>" + esc(p.answer) + "</p>" : ""}
${p.hits?.length ? `<details><summary>来源片段 · ${p.hits.length}</summary>${p.hits.map((h, i) => `<p data-hit="${i}">${/^https?:\/\//i.test(h.url) ? `<a target="_blank" rel="noopener noreferrer" href="${esc(h.url)}">${esc(h.title)} ↗</a>` : esc(h.title)}<br>${esc(h.excerpt)}</p>`).join("")}</details>` : ""}</article>`;
// While a study runs each direction is one line. Long answers and sources stay folded.
const row = (p: Part) =>
  `<article data-part="${esc(p.id)}" data-state="${esc(p.status)}" class="row"><strong>${esc(p.name)}</strong><small>${esc(p.status)}</small>${p.error ? '<p class="notice">' + esc(p.error) + "</p>" : ""}${
    p.answer || p.hits?.length || p.reason
      ? `<details><summary>${p.answer ? "查看回答" : "查看说明"}${p.hits?.length ? " · " + p.hits.length + " 个片段" : ""}</summary>${p.reason ? `<small class="reason">${esc(p.reason)}</small>` : ""}${p.answer ? "<p>" + esc(p.answer) + "</p>" : ""}${(p.hits || []).map((h, i) => `<p data-hit="${i}" class="hit">${/^https?:\/\//i.test(h.url) ? `<a target="_blank" rel="noopener noreferrer" href="${esc(h.url)}">${esc(h.title)} ↗</a>` : esc(h.title)}<br>${esc(h.excerpt)}</p>`).join("")}</details>`
      : ""
  }</article>`;
const stages = (
  kind: string,
  count: number,
  done: number,
  editing: boolean,
  ai: boolean,
  live: string[] = [],
) => {
  const state = (now: boolean, finished: boolean) => (finished ? "done" : now ? "now" : "wait");
  const analysed = count > 0 && done >= count;
  return `<ol class="stages" aria-live="polite">
  <li data-s="${state(!count, count > 0)}"><b>研究规划</b><small>${count ? esc(kind || "综合") + "题 · 调用 " + count + " 个方向" : "识别问题类型与所需方向…"}</small></li>
  <li data-s="${state(count > 0 && !analysed, analysed)}"><b>检索与分析</b><small>${count ? done + " / " + count + " 个方向已处理" : "等待规划"}</small>${live.length && !analysed ? `<span class="live">正在分析 · ${esc(live.join("、"))}</span>` : ""}</li>
  <li data-s="${ai ? state(editing, false) : "skip"}"><b>主编整合</b><small>${ai ? (editing ? "合并结论、核对引用、整理缺口…" : "等待各方向完成") : "本地检索不调用模型，仅整理命中资料"}</small></li>
  </ol>`;
};
export function connect(
  view: ReturnType<typeof mount>,
  scope: () => Scope,
  locate: (s: Scope, focus: boolean) => void,
  controls: Controls,
) {
  const box = document.createElement("dialog");
  box.id = "portal";
  box.setAttribute("aria-labelledby", "portalHeading");
  document.body.append(box);
  const offline = location.protocol === "file:";
  const study = explorer(view, box);
  const avatar = document.querySelector<HTMLButtonElement>(".avatar")!;
  avatar.dataset.action = "account";
  avatar.setAttribute("aria-label", "个人账号与模型");
  const help = document.querySelector<HTMLButtonElement>("#help")!;
  help.textContent = "个人模型";
  help.dataset.action = "model";
  help.title = "管理个人模型";
  let session: Session = { providers: [], team: false, tasks: [] };
  let personal: Model | undefined;
  let readSelection: (() => Model) | undefined;
  let entry: Entry | undefined;
  let stopAnalysis: (() => void) | undefined;
  let pending = "mine",
    previous = "account",
    busy = false,
    ready = false;
  function show(title: string, body: string, dock = false) {
    readSelection = undefined;
    stopAnalysis?.();
    stopAnalysis = undefined;
    if (!dock) study.clear();
    if (box.open) box.close();
    box.classList.toggle("dock", dock);
    document.documentElement.classList.toggle("studying", dock);
    box.innerHTML = `<div class="ptop"><h2 id="portalHeading">${esc(title)}</h2>${button("exit", "关闭")}</div><div role="alert" class="notice"></div>${body}`;
    if (dock) box.show();
    else box.showModal();
    box.scrollTop = 0;
  }
  const close = () => {
    stopAnalysis?.();
    stopAnalysis = undefined;
    study.clear();
    readSelection = undefined;
    box.close();
    document.documentElement.classList.remove("studying");
  };
  box.onclose = () => {
    if (!box.open) {
      close();
      box.replaceChildren();
    }
  };
  box.oncancel = (e) => {
    e.preventDefault();
    if (!busy) close();
  };
  function update() {
    avatar.textContent = session.account?.name.slice(0, 1) || "访";
    help.textContent = personal ? "模型已配置" : "个人模型";
  }
  function reset() {
    personal = undefined;
    entry = undefined;
    session.account = undefined;
    update();
  }
  async function request(action: string, data: object = {}) {
    const res = await fetch("/atlas-api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, account: session.account?.id, ...data }),
    });
    if (!res.ok) {
      const msg = (await res.json().catch(() => null))?.error || "研究服务暂时不可用，请稍后重试";
      if (res.status === 401 && action !== "login") {
        reset();
        login();
      }
      throw Error(msg);
    }
    return res;
  }
  async function api<T>(action: string, data?: object): Promise<T> {
    return (await request(action, data)).json();
  }
  async function init() {
    session = await api<Session>("init");
    ready = true;
    update();
  }
  function login() {
    show(
      "登录湘江 2035",
      `<p>地图、公开研究和本地检索免费开放。保存报告、调用模型和参与调查需使用独立的个人账号。</p>
   <form data-form="login"><label>个人登录码<input type="password" name="code" required autocomplete="current-password" placeholder="与训练台登录码分开使用"></label><button class="primary">登录</button></form>
   <form data-form="register"><label>首次使用<input name="name" required maxlength="30" placeholder="输入你的昵称"></label><button>创建个人账号</button></form>${studio()}`,
    );
  }
  const studio = () =>
    session.team
      ? '<p><a target="_blank" rel="noopener" href="/agent-studio">湘江数据代理训练台 ↗</a></p>'
      : "";
  function need(next: string) {
    if (session.account) return false;
    pending = next;
    login();
    return true;
  }
  function model() {
    show(
      "个人模型",
      `<p>Key 仅保留在当前页面，刷新或退出即清除。调用经服务器转发，使用你的个人额度。</p>
   <form data-form="config" autocomplete="off">
   <label>服务商<select name="endpoint">${session.providers.map(([name, url]) => `<option value="${esc(url)}" ${url === personal?.endpoint ? "selected" : ""}>${esc(name)}</option>`).join("")}</select></label>
   <label>个人 API Key<input type="password" name="key" autocomplete="off" maxlength="2048"></label>
   <div class="model-row"><label for="model-choice">模型</label><button type="button" data-read>读取模型列表</button></div>
   <input type="search" hidden placeholder="搜索模型 ID" aria-label="搜索模型 ID">
   <select id="model-choice" name="picker" required aria-describedby="model-info"></select>
   <input hidden name="model" maxlength="160" aria-label="自定义模型 ID" placeholder="填写完整的模型 ID">
   <small role="status" id="model-info"></small>
   <button class="primary" type="submit">使用此模型</button>${personal ? button("forget", "清除密钥") : ""}${button(previous, "返回")}</form>
   <small>读取列表时仅向所选服务商转发 Key，不发送研究内容。部分服务商不提供列表。</small>`,
    );
    readSelection = modelPicker(
      box.querySelector("form")!,
      personal,
      async (connection) => (await api<{ models: string[] }>("models", { connection })).models,
    );
  }
  const shortcut = document.querySelector<HTMLButtonElement>('.suggest [data-go="4"]')!;
  delete shortcut.dataset.go;
  shortcut.dataset.action = "sketch";
  shortcut.lastChild!.textContent = "方案推演";
  function sketch() {
    const q = scope();
    const current = q.places.length === 1 ? q.places[0] : "大王山";
    const hill = current === "鹅羊山" && q.question.startsWith("鹅羊山适合建设") ? "大王山" : current;
    const text =
      /节点|步道|方案|慢行/.test(q.question) && q.places.length === 1
        ? q.question
        : hill === "大王山"
          ? example
          : "在" + hill + "生成三个公共活动节点，用慢行路径串联";
    show(
      "方案推演",
      `<form data-form="make"><label>研究范围<select name="hill">${Object.values(tiles)
        .map((t) => `<option ${t.name === hill ? "selected" : ""}>${t.name}</option>`)
        .join(
          "",
        )}</select></label><label>设计要求<textarea name="question" required maxlength="480">${esc(text)}</textarea></label><p>支持 2–5 个节点、慢行路径和 1–30 米体量。每次修改会重新估算步行时间。</p><button class="primary" type="submit">生成方案</button>${personal ? button("makeAI", "个人模型解析 · 调用 1 次") : ""}</form><small>默认在本机计算。模型解析仅发送设计要求与地点。结果是待验证的设计假设。</small><p>${button("document", "导入公开资料")}${button("legacy", "鹅羊山固定示例")}</p>`,
    );
    const select = box.querySelector("select")!,
      input = box.querySelector("textarea")!;
    let old = hill;
    select.onchange = () => {
      input.value = input.value.replaceAll(old, select.value);
      old = select.value;
    };
  }
  async function make(ai: boolean, form?: FormData) {
    const q = scope();
    if (form) {
      q.places = [String(form.get("hill"))];
      q.question = String(form.get("question") || "").trim();
    }
    const id = Object.keys(tiles).find((k) => q.places.length === 1 && tiles[k].name === q.places[0]);
    if (!id || !q.question) throw Error("请填写设计要求并选择一座山。");
    if (Object.values(tiles).some((t) => t.name !== tiles[id].name && q.question.includes(t.name)))
      throw Error("请确认要求中的山名和所选范围一致。");
    const parse = personal
      ? async (question: string, editing: boolean) =>
          (await api<{ intent: unknown }>("design", { question, editing, places: q.places, personal })).intent
      : undefined;
    const intent =
      ai && parse ? validateIntent(await parse(q.question, false), false) : readIntent(q.question, false);
    study.clear();
    locate(q, true);
    show(
      "方案推演",
      '<div class="design-root"></div>' + button("sketch", "重新设计") + button("start", "研究选项"),
      true,
    );
    try {
      stopAnalysis = designPanel(
        view,
        box.querySelector(".design-root")!,
        id,
        q.question,
        controls,
        parse,
        ai ? "个人模型" : "本地解析",
        intent,
      );
    } catch (e) {
      sketch();
      throw e;
    }
  }
  function start() {
    const q = scope();
    if (!q.question) return show("开始研究", "<p>请先在地图上输入研究问题。</p>");
    show(
      "开始研究",
      `<small>${esc(q.places.join("、") || "湘江全域")} · ${esc(q.role)}</small><h3>${esc(q.question)}</h3>
    <article><strong>方案推演</strong><p>生成节点和慢行路径，比较改动并保存汇报场景。</p>${button("sketch", "设计与汇报", true)}${button("document", "导入公开资料")}</article>
    <article><strong>本地检索</strong><p>免费查找团队对外发布的资料片段。仅查看不会生成历史记录。</p>${button("search", "查看资料", true)}${button("save", "检索并保存报告")}</article>
    <article><strong>AI 研究</strong><p>按五个维度并行分析，再由已发布的分析 Agent 处理结果。按命中情况调用 0–9 次，费用由个人模型账户承担。报告默认私密。</p>
    ${personal ? button("ai", "使用 " + personal.model + " 运行", true) : ""}${button("setup", personal ? "更换模型" : "配置个人模型", !personal)}</article>
    <article><strong>空间分析</strong><p>把问题拆成坡度、站点距离、步行可达和叠加排除等计算步骤，结果画在地图上，可修改参数并在本地重算。需选择 1 座山。</p>
    ${personal ? button("analyzeAi", "用 " + personal.model + " 建立分析链 · 调用 1 次", true) : ""}${button("analyzeRule", "规则解析 · 不调用模型", !personal)}</article>
    <article><strong>组合新方法</strong><p>现有条件不够用时，把 4 个工具组合成新方法，在大王山和鹅羊山跑 7 项已知案例验证。全部通过后自动加入方法库，同类问题直接复用。</p>
    ${personal ? button("evolveAi", "用 " + personal.model + " 组合 · 调用 1 次", true) : ""}${button("evolveRule", "规则组合 · 不调用模型", !personal)}${libraryList()}</article>`,
    );
  }
  function libraryList() {
    const list = library.load();
    return list.length
      ? `<details class="library"><summary>方法库 · ${list.length} 个已验证方法</summary>${list
          .map(
            (m) =>
              `<div class="method-item"><b>${esc(m.name)}</b><small>${esc(
                (toChain(m, m.name, "dawang", m.source)?.steps ?? []).map(condition).join(" → "),
              )} · ${esc(m.source)}</small>${button("use-" + m.id, "用于分析")}${button("drop-" + m.id, "删除")}</div>`,
          )
          .join("")}</details>`
      : "";
  }
  async function evolve(ai: boolean) {
    const q = scope();
    if (!q.question) throw Error("请先在地图上输入想解决的问题，例如「大王山哪里适合轮椅使用者停留」。");
    let proposal: Proposal | undefined,
      source = "规则组合 · 未调用模型",
      notice = "";
    if (ai) {
      if (need("start")) return;
      const r = await api<{ proposal: unknown; model: string }>("evolve", {
        question: q.question,
        places: q.places,
        personal,
        methods: library.load().map((m) => m.name),
      });
      proposal = readProposal(r.proposal);
      if (proposal) source = "AI 组合 · " + r.model;
      else notice = "模型没有给出可用的方法，已改用规则组合。";
    }
    proposal ??= composeRule(q.question);
    if (!proposal)
      throw Error(
        "规则只能组合陡坡保育、安静场地、无障碍和轻介入四类方法。请换个说法，或配置个人模型让 AI 组合。",
      );
    show(
      "组合新方法",
      `${notice ? `<p class="notice">${esc(notice)}</p>` : ""}<div class="method-root"></div><div class="method-next"></div>${button("start", "研究选项")}`,
      true,
    );
    const hill = q.places.length === 1 ? q.places[0] : "大王山";
    stopAnalysis = methodPanel(box.querySelector(".method-root")!, proposal, source, (m) => {
      const next = box.querySelector(".method-next");
      if (next && m) next.innerHTML = button("use-" + m.id, "用此方法分析" + hill, true);
    });
  }
  async function analyze(ai: boolean, forced?: Method) {
    const q = scope();
    if (forced && q.places.length !== 1) q.places = ["大王山"];
    if (forced && !q.question) q.question = forced.purpose || forced.name;
    const id = Object.keys(tiles).find((k) => q.places.length === 1 && tiles[k].name === q.places[0]);
    if (!id) throw Error("空间分析需要在地图上只选择 1 座山");
    if (ai && need("start")) return;
    let chain: Chain | undefined,
      notice = "";
    if (ai) {
      const plan = await api<{ steps: unknown[]; unsupported: string[]; model: string }>("analyze", {
        question: q.question,
        places: q.places,
        personal,
      });
      chain = normalize(plan as Parameters<typeof normalize>[0], q.question, id, "AI 生成 · " + plan.model);
      if (!chain) notice = "模型没有给出可用的分析步骤，已改用规则解析。";
    }
    const saved = forced ?? (ai ? undefined : matchMethod(q.question, library.load()));
    if (saved)
      chain ??= toChain(saved, q.question, id, `方法库 · ${saved.name} · 已通过 ${saved.checks.length} 项验证`);
    chain ??= rulePlan(q.question, id);
    if (!chain)
      throw Error(
        "当前只能计算坡度、公共交通站点距离、步行可达和叠加排除。请在问题中写明这些条件，或用「组合新方法」生成新方法。",
      );
    study.clear();
    locate(q, true);
    if (view.tile() !== id) throw Error("地图未能切换到" + q.places[0]);
    show(
      "空间分析",
      `<h3>${esc(q.question)}</h3><div class="analysis-root"></div>${button("start", "研究选项")}`,
      true,
    );
    stopAnalysis = analysisPanel(view, box.querySelector(".analysis-root")!, chain, notice);
  }
  function report(item: Entry) {
    entry = item;
    const { report: r, own, shared } = item;
    const hits = r.parts.reduce((sum, p) => sum + p.hits.length, 0);
    const ok = r.parts.filter((p) => p.answer).length;
    const gap = r.parts.filter((p) => !p.hits.length && !p.answer).map((p) => p.name);
    const view = r.brief ? briefView(r.brief, r.parts, r.skipped) : undefined;
    const legacy = `<p>${!r.parts.some((p) => p.version) ? "团队还未向用户端发布研究版本。当前只保存了问题和缺口记录，没有调用模型。" : gap.length ? "证据缺口 · " + esc(gap.join("、")) + "。请补充有日期、来源和适用地点的资料。" : ""} 资料命中与模型分析均需人工复核。</p>`;
    const asks = own && hits > 0;
    const actions =
      (asks ? button("followJump", "追问", true) : "") +
      button("sketch", "生成方案", !asks) +
      (own ? button(shared ? "unshare" : "confirm", shared ? "取消公开" : "公开报告") : "") +
      button("again", "基于此问题新建");
    show(
      own ? "我的研究" : "公开研究",
      `<small>${esc(r.places.join("、") || "湘江全域")} · ${esc(r.role)} · ${date(r.created)}</small>
    <h3>${esc(r.question)}</h3>
    ${
      view
        ? `${view.html}<div class="report-actions">${actions}</div>
    <details class="process"><summary>研究过程 · ${r.parts.length} 个方向 · 命中 ${hits} 个片段 · ${ok} 项 AI 分析</summary><small>${esc(r.model)} · 资料命中与模型分析均需人工复核</small>${r.parts.map(section).join("")}</details>`
        : `<small>${esc(r.model)} · 命中 ${hits} 个片段 · ${ok} 项 AI 分析</small>${legacy}${actions}${r.parts.map(section).join("")}`
    }
    ${r.turns.map((t, i) => `<article data-part="follow-${i}"><strong>${esc(t.question)}</strong><small>${esc(t.model)} · 私密追问</small><p>${esc(t.answer)}</p></article>`).join("")}
    ${own && hits ? `<form data-form="follow"><label>根据原报告及最近对话追问<textarea name="question" maxlength="480" required></textarea></label>${personal ? '<button class="primary">追问 · 调用 1 次</button>' : ""}${button("setupFollow", personal ? "更换模型" : "配置模型后追问")}</form>` : ""}
    ${button(own ? "mine" : "public", "返回列表")}`,
      true,
    );
    study.update(
      [
        ...(view ? [view.part] : []),
        ...r.parts,
        ...r.turns.map((t, i) => ({
          id: "follow-" + i,
          name: "追问 " + (i + 1),
          status: "已完成",
          answer: t.answer,
          hits: [],
        })),
      ],
      r.places,
      false,
      r.question,
    );
  }
  async function run(ai: boolean) {
    if (need("start")) return;
    if (ai && !personal) throw Error("请先配置个人模型");
    const q = scope();
    locate(q, true);
    show(
      "正在研究",
      `<h3>${esc(q.question)}</h3><div class="research-step">${stages("", 0, 0, false, ai)}</div><div id="progress"></div>`,
      true,
    );
    study.update([], q.places, true, q.question);
    const res = await request("run", { ...q, personal: ai ? personal : undefined });
    const stream = res.body!.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "",
      parts: Part[] = [],
      kind = "",
      editing = false;
    for (;;) {
      const { value, done } = await stream.read();
      if (done) throw Error("连接中断，请到我的研究检查保存结果");
      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop()!;
      for (const line of lines) {
        const e: EventData = JSON.parse(line);
        if (e.error) throw Error(e.error);
        if (e.report) {
          report({ report: e.report, shared: false, own: true });
          return;
        }
        if (e.plan) parts = e.plan.map((p) => ({ ...p, hits: [], status: "等待中" }));
        if (e.kind) kind = e.kind;
        if (e.stage === "editing") editing = true;
        if (e.part) parts = parts.map((p) => (p.id === e.part!.id ? e.part! : p));
        box.querySelector(".research-step")!.innerHTML = stages(
          kind,
          parts.length,
          parts.filter((p) => !["等待中", "分析中"].includes(p.status)).length,
          editing,
          ai,
          parts.filter((p) => p.status === "分析中").map((p) => p.name),
        );
        const progress = box.querySelector("#progress")!;
        if (e.plan)
          progress.innerHTML = `<details class="directions"><summary>各方向进度 · ${parts.length}</summary>${parts.map(row).join("")}</details>`;
        if (e.part) {
          const old = progress.querySelectorAll("article")[parts.findIndex((p) => p.id === e.part!.id)];
          const opened = old?.querySelector("details")?.open;
          if (old) old.outerHTML = row(e.part);
          const detail = progress
            .querySelectorAll("article")
            [parts.findIndex((p) => p.id === e.part!.id)]?.querySelector("details");
          if (detail && opened) detail.open = true;
        }
        study.update(parts, q.places, true, q.question, e.part?.id);
      }
    }
  }
  async function action(key: string, form?: FormData): Promise<void> {
    if (key === "exit") {
      close();
      return;
    }
    if (key === "sketch") return sketch();
    if (key === "followJump") {
      const area = box.querySelector<HTMLTextAreaElement>("[data-form=follow] textarea");
      area?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      area?.focus({ preventScroll: true });
      return;
    }
    if (key === "make" || key === "makeAI")
      return make(key === "makeAI", form ?? new FormData(box.querySelector("form")!));
    if (key === "legacy") {
      close();
      document.dispatchEvent(new CustomEvent("legacy-scenario"));
      return;
    }
    if (key === "document") {
      study.clear();
      locate(scope(), false);
      show("资料地点匹配", '<div class="doc-root"></div>' + button("start", "研究选项"), true);
      stopAnalysis = documentPanel(view, box.querySelector(".doc-root")!);
      return;
    }
    if (key === "start") return start();
    if (key === "analyzeRule") return analyze(false);
    if (key === "evolveRule") return evolve(false);
    if (key.startsWith("use-")) {
      const m = library.load().find((v) => v.id === key.slice(4));
      if (!m) throw Error("方法库中找不到这个方法");
      return analyze(false, m);
    }
    if (key.startsWith("drop-")) {
      library.remove(key.slice(5));
      return start();
    }
    if (offline)
      throw Error("离线版可推演方案、导入资料和计算空间指标。使用个人模型或团队资料，请打开联网版。");
    if (!ready) await init();
    const get = (k: string) => String(form?.get(k) || "").trim();
    if (key === "account") {
      if (need("mine")) return;
      return show(
        "个人账号",
        `<h3>${esc(session.account!.name)}</h3>${personal ? "<p>当前模型 · " + esc(personal.model) + "</p>" : ""}${button("mine", "我的研究")}${button("model", "个人模型")}${button("logout", "退出账号")}${studio()}`,
      );
    }
    if (key === "register" || key === "login") {
      const result = await api<{ account: User; code?: string }>(
        key,
        key === "login" ? { code: get("code") } : { name: get("name") },
      );
      reset();
      session.account = result.account;
      update();
      if (result.code)
        return show(
          "请妥善保存个人登录码",
          `<p>登录码只显示一次。下次登录或换设备时需要使用，请保存在密码管理器里。</p><code>${esc(result.code)}</code>${button(pending, "已保存，继续", true)}`,
        );
      return action(pending);
    }
    if (key === "logout") {
      reset();
      await api("logout");
      close();
      return;
    }
    if (["setup", "model", "setupFollow"].includes(key)) {
      previous = key === "setup" ? "start" : key === "setupFollow" ? "report" : "account";
      if (!need(key)) model();
      return;
    }
    if (key === "config" || key === "forget") {
      personal = key === "config" ? readSelection!() : undefined;
      update();
      return action(previous);
    }
    if (key === "search") {
      const { parts } = await api<{ parts: Part[] }>("search", scope());
      const q = scope();
      locate(q, true);
      show(
        "本地检索",
        `<h3>${esc(scope().question)}</h3><p>仅检索已发布资料，不联网，不保存。</p>${button("start", "研究选项")}${parts.map(section).join("")}`,
        true,
      );
      study.update(parts, q.places, false, q.question);
      return;
    }
    if (key === "save" || key === "ai") return run(key === "ai");
    if (key === "analyzeAi") return analyze(true);
    if (key === "evolveAi") return evolve(true);
    if (key === "mine" || key === "public") {
      const mine = key === "mine";
      if (mine && need(key)) return;
      const { items } = await api<{
        items: { id: string; title: string; created: number; shared: number }[];
      }>(key);
      return show(
        mine ? "我的研究" : "公开研究",
        `${mine ? button("account", "账号与模型") : button("example", "鹅羊山 · 示例研究")}<p>${items.length ? "最近 " + items.length + " 份研究" : mine ? "暂未保存研究。提交地图上的问题即可开始。" : "暂时无人公开研究。"}</p>${items.map((i) => `<article>${button("open-" + i.id, i.title)}<small>${date(i.created)} · ${i.shared ? "公开" : "私密"}</small></article>`).join("")}`,
      );
    }
    if (key === "example") {
      close();
      document.querySelector<HTMLButtonElement>('[data-action="sample"]')!.click();
      return;
    }
    if (key.startsWith("open-")) {
      const item = await api<Entry>("open", { id: key.slice(5) });
      locate(item.report, true);
      return report(item);
    }
    if (key === "tasks") {
      const surveys = session.account
        ? (await api<{ surveys: { task: string; note: string }[] }>("tasks")).surveys
        : [];
      return show(
        "调查任务",
        "<p>认领后可保存个人调查笔记。记录日期、地点和来源，请勿填写个人隐私。笔记不会自动成为公开证据。</p>" +
          session.tasks
            .map((task, i) => {
              const s = surveys.find((v) => v.task === task);
              return `<article><strong>${esc(task)}</strong>${s ? `<form data-form="note-${i}"><textarea required maxlength="2000" name="note" aria-label="调查笔记">${esc(s.note)}</textarea><button>保存笔记</button><small>${s.note ? "已保存" : "已认领"}</small></form>` : button("claim-" + i, "认领调查")}</article>`;
            })
            .join(""),
      );
    }
    if (/^(note|claim)-/.test(key)) {
      if (need("tasks")) return;
      await api("survey", { task: session.tasks[+key.split("-")[1]], note: form ? get("note") : undefined });
      return action("tasks");
    }
    if (!entry) return;
    const id = entry.report.id;
    if (key === "report") return report(entry);
    if (key === "again") {
      close();
      locate(entry.report, false);
      return;
    }
    if (key === "confirm")
      return show(
        "公开这份报告？",
        "<p>所有人将看到问题、研究地点、初始报告及来源片段。后续追问保持私密。请先确认没有敏感信息。</p>" +
          button("share", "确认公开", true) +
          button("report", "返回"),
      );
    if (key === "share" || key === "unshare") {
      await api("share", { id, shared: key === "share" });
      return report({ ...entry, shared: key === "share" });
    }
    if (key === "follow" && personal) {
      view.research.updateForFollow(true);
      try {
        report(await api<Entry>("follow", { id, personal, question: get("question") }));
      } finally {
        view.research.updateForFollow(false);
      }
      box.scrollTop = box.scrollHeight;
    }
  }
  function invoke(key: string, form?: FormData) {
    if (busy) return;
    busy = true;
    box.setAttribute("aria-busy", "true");
    action(key, form)
      .catch((e) => {
        if (study.active() && (key === "ai" || key === "save")) {
          study.clear();
          show("研究中断", button("mine", "检查已保存记录"));
        }
        if (!box.open) show("暂时无法操作", "");
        const alert = box.querySelector<HTMLElement>("[role=alert]")!;
        alert.textContent = e instanceof Error ? e.message : "请稍后重试";
        box.scrollTop = 0;
      })
      .finally(() => {
        busy = false;
        box.removeAttribute("aria-busy");
      });
  }
  box.onclick = (e) => {
    e.stopPropagation();
    const cite = (e.target as Element).closest<HTMLElement>("[data-cite]");
    if (cite) return revealCite(box, cite.dataset.cite!);
    const key = (e.target as Element).closest("button")?.dataset.p;
    if (key) invoke(key);
  };
  box.onsubmit = (e) => {
    e.stopPropagation();
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    invoke(form.dataset.form!, new FormData(form));
  };
  update();
  if (!offline)
    void init().catch(() => {
      ready = false;
    });
  else {
    help.textContent = "离线演示";
    document.title = "湘江 2035 · 离线方案推演";
  }
  window.addEventListener("pagehide", () => {
    reset();
    close();
    box.replaceChildren();
    ready = false;
  });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted && !offline)
      void init().catch(() => {
        ready = false;
      });
  });
  return {
    open: () => box.open,
    navigate() {
      if (!study.active() && !stopAnalysis) return true;
      if (busy) return false;
      close();
      return true;
    },
    reviewing: () => study.active() || !!stopAnalysis,
    handle(key: string) {
      if (!["start", "public", "tasks", "mine", "account", "model", "sketch", "document"].includes(key))
        return false;
      invoke(key);
      return true;
    },
  };
}
