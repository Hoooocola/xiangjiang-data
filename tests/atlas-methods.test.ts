import { describe, expect, it } from "vitest";
import fs from "node:fs";
import tiles from "../user-atlas/geo.json";
import { builtMask } from "../user-atlas/built-mask";
import { roadTiles } from "../user-atlas/roads";
import { prepare, run } from "../user-atlas/analysis";
import { composeRule, matchMethod, readProposal, toChain, verify, type Case, type Method } from "../user-atlas/methods";

const meta = JSON.parse(fs.readFileSync("user-atlas/data/context.json", "utf8"));
const source = JSON.parse(fs.readFileSync("user-atlas/data/xiangjiang.geojson", "utf8"));
const roads = roadTiles(tiles, JSON.parse(fs.readFileSync("user-atlas/data/environment.json", "utf8")).features);
const cases: Case[] = (["dawang", "eyang"] as const).map((id) => ({
  tile: id,
  name: tiles[id].name,
  cache: prepare(tiles[id], roads[id], builtMask(tiles[id], meta.buildings, source.features)),
}));

describe("原 M7 · 方法组合与自动验证", () => {
  it("composes rule methods only from the four trusted tools, with op and honest purpose", () => {
    const steep = composeRule("大王山哪些坡面属于不宜建设的陡坡，需要保育")!;
    expect(steep.name).toBe("陡坡保育范围");
    expect(steep.steps[0]).toMatchObject({ tool: "slope", op: "ge", value: 25 });
    expect(composeRule("轻介入的活动节点")!.purpose).toContain("近似代理");
    expect(composeRule("这里的房价怎么样")).toBeUndefined();
  });
  it("passes all seven checks for a sound method and reproduces the delivery 2 benchmark", () => {
    for (const q of ["陡坡保育", "安静的冥想场地", "轻介入节点", "轮椅可达的场地"]) {
      const checks = verify(composeRule(q)!, cases);
      expect(checks).toHaveLength(7);
      expect(checks.filter((c) => !c.pass).map((c) => c.name + "：" + c.detail)).toEqual([]);
    }
  }, 60000);
  it("rejects out-of-range values, repeated tools and methods without discrimination", () => {
    const bad = readProposal({ name: "过陡", triggers: ["过陡"], steps: [{ tool: "slope", value: 80 }, { tool: "rm -rf", value: 1 }] })!;
    expect(bad.steps).toHaveLength(1);
    const checks = verify(bad, cases);
    expect(checks.find((c) => c.id === "structure")!.pass).toBe(false);
    expect(checks.filter((c) => c.pass).map((c) => c.id)).toEqual(["benchmark"]);
    const twice = verify(readProposal({ name: "重复", triggers: ["重复"], steps: [{ tool: "slope", value: 10 }, { tool: "slope", value: 20 }] })!, cases);
    expect(twice[0].detail).toContain("同一工具只能用一次");
    const loose = verify(readProposal({ name: "全部", triggers: ["全部"], steps: [{ tool: "slope", value: 45 }, { tool: "overlay", value: 0.1 }] })!, cases);
    expect(loose.find((c) => c.id === "useful")!.pass).toBe(false);
  }, 60000);
  it("runs inverse conditions cell by cell and reuses a saved method from its trigger words", () => {
    const p = composeRule("远离站点的安静场地")!;
    const chain = toChain(p, "q", "dawang", "方法库")!;
    const o = run(chain, cases[0].cache, "大王山");
    for (let i = 0; i < o.final.length; i++) if (o.final[i]) expect(cases[0].cache.near!.distance[i]).toBeGreaterThanOrEqual(800);
    expect(o.report.headline).toContain("距站点 ≥ 800 米");
    expect(o.report.headline).toContain("「远离站点的安静场地」连续区域");
    expect(o.report.headline).not.toContain("潜在活动场地");
    const saved: Method = { ...p, id: "m1", source: "规则组合", created: 1, checks: [] };
    expect(matchMethod("大王山哪里适合安静停留", [saved])?.id).toBe("m1");
    expect(matchMethod("坡度小于 15°", [saved])).toBeUndefined();
  });
});
