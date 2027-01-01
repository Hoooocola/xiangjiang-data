import { it, expect } from "vitest";
import { groupFeatures, inTile, references, type Part, type Spatial } from "../user-atlas/spatial";
import data from "../user-atlas/geo.json";
const obj: Spatial = {
  id: "station",
  name: "山塘站",
  hill: "大王山",
  source: "OSM",
  precision: "公开底图",
  description: "停靠点",
  geometry: { type: "Point", coordinates: [112.9204207, 28.1021885] },
};
const part: Part = {
  name: "连接",
  id: "connectivity",
  hits: [{ title: "摘录", url: "", excerpt: "山塘站" }],
  answer: "山塘站的研究建议",
  status: "已完成",
};
it("links old text to known geometries and keeps source and response separate", () => {
  const found = references([part], [], [obj]);
  expect(found.map((r) => r.kind)).toEqual(["地名匹配"]);
  expect(references([{ ...part, hits: [] }], [], [obj])[0].kind).toBe("仅回答提及");
  expect(groupFeatures(found, new Set(["connectivity"]), "")).toEqual([]);
  expect(inTile(obj, data.all)).toBe(true);
  expect(inTile(obj, data.eyang)).toBe(false);
});
it("does not silently plot missing or ambiguous geometry", () => {
  expect(references([part], [], [obj, { ...obj, id: "duplicate" }])).toHaveLength(0);
  const next = {
    ...part,
    hits: [{ ...part.hits[0], objects: [{ ...obj, geometry: undefined, precision: "待核实" }] }],
  };
  const found = references([next], [], []);
  expect(found[0].kind).toBe("资料关联");
  expect(groupFeatures(found, new Set(), "")).toHaveLength(0);
});
