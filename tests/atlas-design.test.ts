import { describe, it, expect } from "vitest";
import fs from "node:fs";
import tiles from "../user-atlas/geo.json";
import { prepare, suspendedStop } from "../user-atlas/analysis";
import { prepareDesign, generate, revise, evaluate } from "../user-atlas/design";
import { example, revision, readIntent, validateIntent } from "../user-atlas/design-intent";
import { builtMask } from "../user-atlas/built-mask";
import { roadTiles } from "../user-atlas/roads";
import { resolveDocument } from "../user-atlas/document-panel";
import { catalog } from "../user-atlas/spatial-catalog";
import type { Spatial } from "../user-atlas/spatial";
const read = (f: string) => JSON.parse(fs.readFileSync("user-atlas/data/" + f, "utf8"));
const source = read("xiangjiang.geojson");
const cache = prepare(
  tiles.dawang,
  roadTiles(tiles, read("environment.json").features).dawang,
  builtMask(tiles.dawang, read("context.json").buildings, source.features),
);
const site = prepareDesign(cache, "dawang", true, true);
describe("大王山滨江设计假设", () => {
  it("keeps original terrain and recomputes a connected path after changing one node", () => {
    expect(cache.stops.some((s) => s.id === suspendedStop)).toBe(false);
    const roads = site.g.road.slice(),
      before = generate(site, readIntent(example, false)),
      snapshot = structuredClone(before.spec);
    const { plan, changed } = revise(site, before, readIntent(revision, true));
    expect(before.spec).toEqual(snapshot);
    expect(plan.nodes).toHaveLength(3);
    expect(plan.nodes[changed].height).toBe(before.nodes[changed].height / 2);
    expect(plan.nodes[changed].distance).toBeLessThan(before.nodes[changed].distance);
    expect(plan.nodes[changed].minutes).toBeLessThan(before.nodes[changed].minutes);
    expect(plan.length).not.toBe(before.length);
    expect(site.g.road).toEqual(roads);
    for (const result of [before, plan]) {
      for (const n of result.nodes) {
        expect(n.slope).toBeLessThanOrEqual(8);
        expect(site.g.road[n.cell]).toBe(0);
        expect(result.path).toContain(n.cell);
      }
      for (const [k, i] of result.path.entries()) {
        expect(site.g.water[i] + site.g.built[i]).toBe(0);
        if (k) expect(Math.abs(i - result.path[k - 1])).toBeLessThanOrEqual(site.g.w + 1);
      }
      expect(evaluate(site, JSON.parse(JSON.stringify(result.spec))).nodes).toEqual(result.nodes);
    }
  });
  it("accepts a numbered node and rejects impossible and unsupported modifications", () => {
    const plan = generate(site, readIntent("生成四个节点，建筑高度为十二米", false));
    expect(plan.nodes).toHaveLength(4);
    const next = revise(site, plan, readIntent("将第2个节点高度改为4米", true)).plan;
    expect(next.nodes.map((n) => n.height)).toEqual([12, 4, 12, 12]);
    expect(next.path).toEqual(plan.path);
    expect(() => revise(site, plan, { node: 5, half: true })).toThrow();
    expect(() => readIntent("生成9个节点", false)).toThrow();
    expect(() => validateIntent({ move: "bus", coordinates: [0, 0] }, true)).toThrow();
    expect(() => evaluate(site, { ...plan.spec, nodes: [{ cell: -1, height: 3 }, plan.nodes[0]] })).toThrow();
    expect(() => generate({ ...site, cells: [] }, { count: 2 })).toThrow();
  });
  it("locates known names and keeps unknown features off the map", () => {
    const records = catalog(source) as Spatial[];
    const match = resolveDocument("大王山、岳麓山、未命名测试公园。", records);
    expect(match.filter((m) => m.state === "已定位").map((m) => m.name)).toEqual(
      expect.arrayContaining(["大王山", "岳麓山"]),
    );
    expect(match.find((m) => m.name === "未命名测试公园")?.state).toBe("未能定位");
  });
});
