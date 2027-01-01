import { placements, type Part, type Placement, type Spatial } from "./spatial";
type Cited = { text: string; cites: string[] };
export type Brief = {
  kind: string;
  source: "研究主编" | "本地整理";
  note?: string;
  headline: string;
  confidence: "较高" | "中等" | "较低" | "无法判断";
  points: Cited[];
  sections: { title: string; body: string; cites: string[] }[];
  table?: { columns: string[]; rows: { label: string; cells: string[] }[] };
  conflicts: Cited[];
  gaps: { text: string; method: string }[];
  places: string[];
  limits: string;
};
const esc = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

export function briefView(brief: Brief, parts: Part[], skipped: string[] = [], catalog?: Spatial[]) {
  const order: string[] = [];
  const hit = (ref: string) => {
    const [id, i] = ref.split("#");
    const part = parts.find((p) => p.id === id);
    return part && part.hits[+i] ? { part, item: part.hits[+i] } : undefined;
  };
  const cite = (refs: string[]) =>
    refs
      .filter(hit)
      .map((ref) => {
        if (!order.includes(ref)) order.push(ref);
        const { part, item } = hit(ref)!;
        return `<button type="button" class="cite" data-cite="${esc(ref)}" title="${esc(part.name + " · " + item.title)}" aria-label="查看来源 ${order.indexOf(ref) + 1}：${esc(item.title)}">${order.indexOf(ref) + 1}</button>`;
      })
      .join("");
  const bare = (refs: string[]) => (refs.some(hit) ? "" : '<em class="uncited">无直接来源</em>');
  const located = placements(brief.places, parts, catalog);
  const unplaced = located.filter((p) => p.state === "未能定位");
  const chip = (p: Placement) =>
    p.state === "未能定位"
      ? ""
      : `<button type="button" class="geo-link" data-spot="${esc(p.object!.id)}" title="${esc(p.object!.precision)}">${esc(p.name)}${p.state === "仅定位上级" ? " → " + esc(p.object!.name) : ""}</button>`;
  const table = brief.table?.columns.length
    ? `<div class="brief-table" role="region" tabindex="0" aria-label="比较表"><table><thead><tr><th></th>${brief.table.columns.map((c) => `<th scope="col">${esc(c)}</th>`).join("")}</tr></thead><tbody>${brief.table.rows
        .map(
          (r) =>
            `<tr><th scope="row">${esc(r.label)}</th>${brief.table!.columns.map((_, i) => `<td>${esc(r.cells[i] || "缺资料")}</td>`).join("")}</tr>`,
        )
        .join("")}</tbody></table></div>`
    : "";
  const gaps = [
    ...brief.gaps.map((g) => `<li><p>${esc(g.text)}</p>${g.method ? `<small>补充方法 · ${esc(g.method)}</small>` : ""}</li>`),
    ...unplaced.map(
      (p) =>
        `<li><p>${esc(p.name)} 未能在空间对象库中定位</p><small>补充方法 · 在训练台资料中为该地点添加可核验的点、线或面</small></li>`,
    ),
  ];
  // Progressive disclosure: the first screen carries the verdict, three cited points, what to verify next
  // and the places. Everything else stays one click away in 完整报告.
  const key = brief.points.slice(0, 3),
    rest = brief.points.slice(3);
  const shown = gaps.slice(0, 3),
    hidden = gaps.slice(3);
  const hasPlaces = located.some((p) => p.state !== "未能定位");
  const more = [
    rest.length ? rest.length + " 条要点" : "",
    brief.sections.length ? brief.sections.length + " 节分析" : "",
    table ? "比较表" : "",
    brief.conflicts.length ? brief.conflicts.length + " 处来源不一致" : "",
    hidden.length ? "其余 " + hidden.length + " 项缺口" : "",
  ].filter(Boolean);
  const html = `<article data-part="brief" class="brief">
  <div class="verdict"><span class="kind">${esc(brief.kind)}</span><span data-confidence="${esc(brief.confidence)}">可信度 · ${esc(brief.confidence)}</span><small>${esc(brief.source)}</small></div>
  <p class="headline">${esc(brief.headline)}</p>
  ${brief.note ? `<p class="notice">${esc(brief.note)}</p>` : ""}
  ${key.length ? `<ol class="points">${key.map((p) => `<li><p>${esc(p.text)} ${cite(p.cites) || bare(p.cites)}</p></li>`).join("")}</ol>` : ""}
  ${brief.conflicts.length ? `<p class="conflict-note">有 ${brief.conflicts.length} 处来源说法不一致，见完整报告。</p>` : ""}
  ${gaps.length ? `<section class="gaps"><h4>证据缺口 · ${gaps.length}</h4><small class="lead">先核实这几项</small><ul>${shown.join("")}</ul></section>` : ""}
  ${hasPlaces ? `<section class="places"><h4>报告涉及地点</h4><div>${located.map(chip).join("")}</div></section>` : ""}
  ${
    more.length || brief.limits || skipped.length
      ? `<details class="more"><summary>完整报告${more.length ? " · " + esc(more.join(" · ")) : ""}</summary>
  ${rest.length ? `<ol class="points" start="4">${rest.map((p) => `<li><p>${esc(p.text)} ${cite(p.cites) || bare(p.cites)}</p></li>`).join("")}</ol>` : ""}
  ${table}
  ${brief.sections.map((s) => `<section><h4>${esc(s.title)}</h4><p>${esc(s.body)} ${cite(s.cites) || bare(s.cites)}</p></section>`).join("")}
  ${brief.conflicts.length ? `<section class="conflicts"><h4>来源不一致</h4><ul>${brief.conflicts.map((c) => `<li><p>${esc(c.text)} ${cite(c.cites)}</p></li>`).join("")}</ul></section>` : ""}
  ${hidden.length ? `<section class="gaps"><h4>其余缺口</h4><ul>${hidden.join("")}</ul></section>` : ""}
  ${brief.limits ? `<p class="limits"><small>${esc(brief.limits)}</small></p>` : ""}
  ${skipped.length ? `<p class="limits"><small>研究规划未调用 · ${esc(skipped.join("、"))}</small></p>` : ""}
  </details>`
      : ""
  }
  </article>`;
  const text = [
    brief.headline,
    ...brief.points.map((p) => p.text),
    ...brief.sections.map((s) => s.title + " " + s.body),
    ...(brief.table?.rows.map((r) => r.label + " " + r.cells.join(" ")) ?? []),
    ...located.filter((p) => p.object).map((p) => p.object!.name),
  ].join("\n");
  const part: Part = { id: "brief", name: "核心判断", status: "已完成", answer: text, hits: [] };
  return { html, part, located };
}

export function revealCite(box: HTMLElement, ref: string) {
  const [id, i] = ref.split("#");
  // Citations always resolve to the research process, even when they sit inside the folded report.
  const process = box.querySelector<HTMLDetailsElement>("details.process");
  if (process) process.open = true;
  const article = box.querySelector<HTMLElement>(`article[data-part="${CSS.escape(id)}"]`);
  const details = article?.querySelector("details");
  if (details) details.open = true;
  const target = article?.querySelector<HTMLElement>(`[data-hit="${CSS.escape(i)}"]`) || article;
  if (!target) return;
  box.scrollTop += target.getBoundingClientRect().top - box.getBoundingClientRect().top - 74;
  target.classList.remove("flash");
  void target.offsetWidth;
  target.classList.add("flash");
}
