// @vitest-environment node
import { it, expect } from "vitest";
import { placements, references, type Part, type Spatial } from "../user-atlas/spatial";
import { briefView, type Brief } from "../user-atlas/brief";

const station: Spatial = {
  id: "station",
  name: "山塘站",
  hill: "大王山",
  source: "OSM",
  precision: "公开底图",
  description: "停靠点",
  geometry: { type: "Point", coordinates: [112.9204207, 28.1021885] },
};
const hill: Spatial = { ...station, id: "hill-dawang", name: "大王山", precision: "概略位置" };
const parts: Part[] = [
  {
    id: "connectivity",
    name: "连接",
    status: "已完成",
    answer: "山塘站<b>出口</b>待核实",
    hits: [{ title: "OSM", url: "https://www.openstreetmap.org/node/6147461112", excerpt: "山塘站" }],
  },
];
const brief: Brief = {
  kind: "选址",
  source: "研究主编",
  headline: "<script>可在山塘站附近先行调查</script>",
  confidence: "较低",
  points: [
    { text: "山塘站为轨道停靠点", cites: ["connectivity#0", "connectivity#9"] },
    { text: "补给需求为推测", cites: [] },
  ],
  sections: [{ title: "候选位置", body: "大王山北入口", cites: ["connectivity#0"] }],
  table: { columns: ["大王山"], rows: [{ label: "可达性", cells: [] }] },
  conflicts: [],
  gaps: [{ text: "缺少客流", method: "周末分时计数" }],
  places: ["山塘站", "大王山北入口", "巴溪洲", "山塘站"],
  limits: "仅限已发布资料",
};

it("places editor names only on exact unique objects and falls back to the parent area", () => {
  const found = placements(brief.places, parts, [station, hill, { ...station, id: "dup", name: "巴溪洲" }, { ...station, id: "dup2", name: "巴溪洲" }]);
  expect(found.map((p) => [p.name, p.state, p.object?.id])).toEqual([
    ["山塘站", "已定位", "station"],
    ["大王山北入口", "仅定位上级", "hill-dawang"],
    ["巴溪洲", "未能定位", undefined],
  ]);
  expect(placements(["山塘站"], parts, [{ ...station, geometry: undefined }])[0].state).toBe("未能定位");
});

it("renders a verdict-first brief with numbered citations, escaped text and placement gaps", () => {
  const view = briefView(brief, parts, ["产业估值"], [station, hill]);
  expect(view.html.indexOf("headline")).toBeLessThan(view.html.indexOf("points"));
  expect(view.html).not.toContain("<script>");
  expect(view.html.match(/data-cite="connectivity#0"/g)).toHaveLength(2);
  expect(view.html).not.toContain("connectivity#9");
  expect(view.html).toContain("无直接来源");
  expect(view.html).toContain("缺资料");
  expect(view.html).toContain("证据缺口 · 2");
  expect(view.html).toContain("研究规划未调用 · 产业估值");
  expect(view.part.id).toBe("brief");
  const refs = references([view.part, ...parts], [], [station, hill]);
  expect(refs.some((r) => r.part === "brief" && r.object.id === "station")).toBe(true);
});

it("keeps the first screen short and folds the rest into the full report", () => {
  const long: Brief = {
    ...brief,
    points: [1, 2, 3, 4, 5].map((n) => ({ text: "要点" + n, cites: [] })),
    gaps: [1, 2, 3, 4].map((n) => ({ text: "缺口" + n, method: "" })),
    conflicts: [{ text: "两处说法不同", cites: [] }],
  };
  const { html } = briefView(long, parts, [], [station, hill]);
  const fold = html.indexOf('<details class="more">');
  expect(fold).toBeGreaterThan(0);
  for (const n of [1, 2, 3]) expect(html.indexOf("要点" + n)).toBeLessThan(fold);
  for (const n of [4, 5]) expect(html.indexOf("要点" + n)).toBeGreaterThan(fold);
  expect(html.indexOf("缺口3")).toBeLessThan(fold);
  expect(html.indexOf("缺口4")).toBeGreaterThan(fold);
  expect(html.indexOf("候选位置")).toBeGreaterThan(fold);
  expect(html.indexOf("有 1 处来源说法不一致")).toBeLessThan(fold);
  expect(html).toContain("证据缺口 · 5");
});
