// Delivery 2b panel: editable chain parameters and a report that is recomputed locally on every change.
import { prepare, run, sign, tools, type Cache, type Chain, type Outcome } from "./analysis";
import type { mount } from "./map";
import { tiles } from "./map";
declare const ATLAS_ROADS: Record<string, string>;
declare const ATLAS_BUILT: Record<string, string>;
const esc = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const caches = new Map<string, Cache>();

export function cacheFor(id: string) {
  const cache =
    caches.get(id) ??
    prepare(tiles[id], ATLAS_ROADS[id], typeof ATLAS_BUILT === "undefined" ? undefined : ATLAS_BUILT[id]);
  caches.set(id, cache);
  return cache;
}
export function analysisPanel(view: ReturnType<typeof mount>, root: HTMLElement, chain: Chain, notice = "") {
  const tile = tiles[chain.tile];
  const cache = cacheFor(chain.tile);
  const map = document.querySelector<HTMLElement>("#map")!;
  let outcome: Outcome = run(chain, cache, tile.name),
    picked = 0,
    timer = 0;
  const node = (k: number) => {
    const s = chain.steps[k],
      t = tools[s.tool];
    return `<li data-step="${s.id}"><div><small>0${k + 1} · ${t.name}</small><b data-summary></b></div>
    <label>${t.param}${s.tool === "overlay" ? "" : " " + sign(s)}<span><input type="range" min="${t.min}" max="${t.max}" step="${t.step}" value="${s.value}" data-k="${k}" aria-label="${t.param}（${t.unit}）"><input type="number" min="${t.min}" max="${t.max}" step="${t.step}" value="${s.value}" data-k="${k}" aria-label="${t.param}数值"><i>${t.unit}</i></span></label>
    ${s.why ? `<p>${esc(s.why)}</p>` : ""}</li>`;
  };
  root.innerHTML = `<div class="analysis-panel">
  <small>${esc(tile.name)} · 空间分析 · ${esc(chain.source)}</small>
  ${notice ? `<p class="notice">${esc(notice)}</p>` : ""}
  <section class="analysis-report" aria-live="polite"></section>
  <h4>分析链 · 修改参数后本地重算</h4>
  <ol class="analysis-chain">${chain.steps.map((_, k) => node(k)).join("")}</ol>
  ${chain.unsupported.length ? `<p class="gap">无法用现有工具计算 · ${esc(chain.unsupported.join("、"))}</p>` : ""}
  <details><summary>数据与局限</summary><ul class="caveats"></ul>
  <small>站点 © OpenStreetMap contributors（ODbL），建筑 © Overture Maps Foundation / OpenStreetMap，地形 Copernicus GLO-30。</small></details></div>`;
  function paint(changed?: string) {
    const r = outcome.report;
    root.querySelector(".analysis-report")!.innerHTML = `<h3>${esc(r.headline)}</h3><ul>${outcome.patches
      .slice(0, 3)
      .map((p) => {
        const line = r.lines.find((l) => l.startsWith("场地 " + p.id + "："))!;
        return `<li><button type="button" data-patch="${p.id}" class="${p.id === picked ? "selected" : ""}">${esc(line)}</button></li>`;
      })
      .join("")}</ul>`;
    root.querySelectorAll<HTMLElement>(".analysis-chain li").forEach((li, k) => {
      li.querySelector("[data-summary]")!.textContent = outcome.results[k].summary;
      if (li.dataset.step === changed) {
        li.classList.remove("updated");
        void li.offsetWidth;
        li.classList.add("updated");
      }
    });
    root.querySelector(".caveats")!.innerHTML = r.caveats.map((c) => `<li>${esc(c)}</li>`).join("");
  }
  function focus(id: string, patch = picked) {
    picked = patch;
    root
      .querySelectorAll<HTMLElement>(".analysis-chain li")
      .forEach((li) => li.classList.toggle("focus", li.dataset.step === id));
    view.analysis.focus(id, patch);
  }
  root.addEventListener("input", (e) => {
    const input = e.target as HTMLInputElement;
    if (!input.dataset.k) return;
    const k = +input.dataset.k,
      step = chain.steps[k],
      t = tools[step.tool];
    const value = Number(input.value);
    if (!Number.isFinite(value) || value < t.min || value > t.max) return;
    step.value = value;
    root
      .querySelectorAll<HTMLInputElement>(`[data-k="${k}"]`)
      .forEach((v) => v !== input && (v.value = String(value)));
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      outcome = run(chain, cache, tile.name);
      picked = 0;
      view.analysis.show(chain, outcome, false);
      paint(step.id);
      focus(step.id, 0);
    }, 90);
  });
  root.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLElement>("[data-patch]");
    if (b) {
      focus("", +b.dataset.patch!);
      paint();
      return;
    }
    const li = (e.target as Element).closest<HTMLElement>(".analysis-chain li");
    if (li && !(e.target as Element).closest("input")) focus(li.dataset.step!);
  });
  const onNode = (e: Event) => {
    const id = (e as CustomEvent<string>).detail;
    focus(id);
    root.querySelector(`[data-step="${id}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };
  const onPatch = (e: Event) => {
    focus("", (e as CustomEvent<number>).detail);
    paint();
  };
  map.addEventListener("nodepick", onNode);
  map.addEventListener("patchpick", onPatch);
  view.analysis.show(chain, outcome, true);
  view.research.fit(view.analysis.points());
  paint();
  return () => {
    clearTimeout(timer);
    map.removeEventListener("nodepick", onNode);
    map.removeEventListener("patchpick", onPatch);
    view.research.interrupt();
    view.analysis.clear();
  };
}
