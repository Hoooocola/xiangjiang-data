// 原 M7 界面：展示新方法、逐项运行已知案例验证，通过后自动存入方法库。
import { condition } from "./analysis";
import { cacheFor } from "./analysis-panel";
import { tiles } from "./map";
import { library, toChain, verify, type Check, type Method, type Proposal } from "./methods";
const esc = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const names: [string, string][] = [
  ["structure", "只用可信工具，参数在合法范围"],
  ["benchmark", "工具基准：交付 2 验收题结果不变"],
  ["conditions", "结果逐格满足所有条件"],
  ["exclusion", "结果不含水体、现有建筑和道路"],
  ["repeat", "重复运行结果一致"],
  ["monotonic", "收紧条件后结果不扩大"],
  ["useful", "在已知案例中有区分度"],
];
export const caseTiles = ["dawang", "eyang"];

export function methodPanel(root: HTMLElement, p: Proposal, source: string, done: (m?: Method) => void) {
  const chain = toChain(p, p.name, "dawang", source);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let stopped = false;
  root.innerHTML = `<div class="method-panel">
  <small>${esc(source)} · 只组合已有的 4 个工具，不运行新代码</small>
  <h3>${esc(p.name)}</h3>
  ${p.purpose ? `<p>${esc(p.purpose)}</p>` : ""}
  <div class="method-steps">${(chain?.steps ?? []).map((s) => `<span>${esc(condition(s))}</span>`).join("<i>→</i>")}</div>
  ${p.triggers.length ? `<small>问题中出现「${esc(p.triggers.join("」「"))}」时自动复用</small>` : ""}
  ${p.unsupported.length ? `<p class="gap">现有工具算不了 · ${esc(p.unsupported.join("、"))}</p>` : ""}
  <h4>已知案例验证 · ${caseTiles.map((t) => tiles[t].name).join("、")}</h4>
  <ol class="method-checks" aria-live="polite">${names.map(([id, name]) => `<li data-check="${id}" data-s="wait"><b>${name}</b><small>等待</small></li>`).join("")}</ol>
  <div class="method-result" role="status"></div></div>`;
  const list = root.querySelector(".method-checks")!;
  const mark = (c: Check) => {
    const li = list.querySelector<HTMLElement>(`[data-check="${c.id}"]`)!;
    li.dataset.s = c.pass ? "pass" : "fail";
    li.querySelector("small")!.textContent = c.detail;
  };
  list.querySelector<HTMLElement>("li")!.dataset.s = "now";
  // Let the panel paint before the rasters are computed, then reveal one check at a time.
  window.setTimeout(async () => {
    let checks: Check[];
    try {
      checks = verify(
        p,
        caseTiles.map((t) => ({ tile: t, name: tiles[t].name, cache: cacheFor(t) })),
      );
    } catch {
      checks = names.map(([id, name]) => ({ id, name, pass: false, detail: "验证时出错，未保存" }));
    }
    for (const [k, c] of checks.entries()) {
      if (stopped) return;
      mark(c);
      const next = list.querySelectorAll<HTMLElement>("li")[k + 1];
      if (next) next.dataset.s = "now";
      if (!reduced) await new Promise((r) => setTimeout(r, 230));
    }
    const pass = checks.every((c) => c.pass);
    const result = root.querySelector(".method-result")!;
    if (!pass) {
      result.innerHTML = `<p class="notice">有 ${checks.filter((c) => !c.pass).length} 项未通过，方法没有保存。</p>`;
      done();
      return;
    }
    const method: Method = { ...p, id: "m" + Date.now().toString(36), source, created: Date.now(), checks };
    const saved = library.save(method);
    result.innerHTML = saved
      ? `<p class="ok">7 项全部通过，已自动加入方法库（保存在本浏览器）。</p>`
      : `<p class="notice">验证通过，但浏览器禁止本地存储，方法只在本页有效。</p>`;
    done(method);
  }, 30);
  return () => {
    stopped = true;
  };
}
