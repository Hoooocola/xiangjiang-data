import { describe, expect, it } from "vitest";
import fs from "node:fs";
import tiles from "../user-atlas/geo.json";
import { builtMask } from "../user-atlas/built-mask";
import { roadTiles } from "../user-atlas/roads";
import { index, makeGrid, nearest, normalize, overlay, prepare, rulePlan, run, slope, walk, type Grid } from "../user-atlas/analysis";

const flat = (w = 21, tilt = 0): Grid => {
  const elev = new Float32Array(w * w);
  for (let i = 0; i < elev.length; i++) elev[i] = (i % w) * tilt;
  return { w, h: w, X: (w - 1) / 10, Z: (w - 1) / 10, cell: 100, elev, water: new Uint8Array(w * w), road: new Uint8Array(w * w), built: new Uint8Array(w * w) };
};

describe("spatial tools", () => {
  it("slope follows the Horn kernel on a known plane", () => {
    const s = slope(flat(21, 100 * Math.tan((20 * Math.PI) / 180)));
    expect(s[10 * 21 + 10]).toBeCloseTo(20, 4);
    expect(slope(flat())[50]).toBe(0);
  });
  it("nearest and walking grow away from a stop and stop at water", () => {
    const g = flat();
    const stop = [{ id: 1, name: "站", kind: "公交", at: [0, 0] as [number, number] }];
    const { distance } = nearest(g, stop);
    expect(distance[index(g, 0, 0)]).toBe(0);
    expect(distance[index(g, 0.5, 0)]).toBeCloseTo(500, 3);
    for (let b = 0; b < 21; b++) g.water[b * 21 + 15] = 1;
    const time = walk(g, stop);
    expect(time[index(g, 0, 0)]).toBe(0);
    expect(time[index(g, 0.3, 0)]).toBeGreaterThan(time[index(g, 0.1, 0)]);
    expect(time[index(g, 0.8, 0)]).toBe(Infinity);
    g.road[10 * 21 + 15] = 1;
    expect(walk(g, stop)[index(g, 0.8, 0)]).toBeLessThan(Infinity);
  });
  it("overlay intersects, excludes and drops small patches", () => {
    const g = flat(5);
    const a = new Uint8Array(25).fill(1),
      ex = new Uint8Array(25);
    for (let b = 0; b < 5; b++) ex[b * 5 + 2] = 1;
    ex[0] = 1;
    const { groups } = overlay(g, [a], [ex], 9.5);
    expect(groups.map((c) => c.length).sort()).toEqual([10]);
  });
  it("normalizes model chains to known tools with clamped values and overlay last", () => {
    const c = normalize({ steps: [{ tool: "overlay", value: 99 }, { tool: "slope", value: 90 }, { tool: "x" }, { tool: "slope", value: 5 }] }, "q", "dawang", "AI")!;
    expect(c.steps.map((s) => [s.tool, s.value])).toEqual([["slope", 45], ["overlay", 10]]);
    expect(normalize({ steps: [{ tool: "overlay" }] }, "q", "dawang", "AI")).toBeUndefined();
  });
});

describe("delivery 2 acceptance · 大王山", () => {
  const t = tiles.dawang;
  const meta = JSON.parse(fs.readFileSync("user-atlas/data/context.json", "utf8"));
  const source = JSON.parse(fs.readFileSync("user-atlas/data/xiangjiang.geojson", "utf8"));
  const roads = roadTiles(tiles, JSON.parse(fs.readFileSync("user-atlas/data/environment.json", "utf8")).features);
  const cache = prepare(t, roads.dawang, builtMask(t, meta.buildings, source.features));
  it("builds the chain from the question and updates result and report when slope changes", () => {
    const chain = rulePlan("找出大王山坡度小于 15°、靠近公共交通站点的潜在活动场地", "dawang")!;
    expect(chain.steps.map((s) => s.tool)).toEqual(["slope", "nearest", "walk", "overlay"]);
    expect(chain.steps[0].value).toBe(15);
    const a = run(chain, cache, "大王山");
    expect(a.patches.length).toBeGreaterThan(0);
    expect(a.report.headline).toContain("坡度 ≤ 15°");
    chain.steps[0].value = 10;
    const b = run(chain, cache, "大王山");
    const area = (o: typeof a) => o.final.reduce((s, v) => s + v, 0);
    expect(area(b)).toBeLessThan(area(a));
    for (let i = 0; i < b.final.length; i++) if (b.final[i]) expect(cache.slope![i]).toBeLessThanOrEqual(10);
    expect(b.report.headline).toContain("坡度 ≤ 10°");
    expect(b.report.headline).not.toEqual(a.report.headline);
    for (const p of b.patches.slice(0, 3)) expect(p.stop?.name).toBeTruthy();
  });
  it("keeps water, buildings and roads out of the candidate sites", () => {
    const g = makeGrid(t, roads.dawang, builtMask(t, meta.buildings, source.features));
    const o = run(rulePlan("坡度 15 度以内、靠近公交站", "dawang")!, cache, "大王山");
    for (let i = 0; i < o.final.length; i++) if (o.final[i]) expect(g.water[i] + g.built[i] + g.road[i]).toBe(0);
  });
});
