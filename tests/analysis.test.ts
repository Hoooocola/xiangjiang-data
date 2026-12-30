import { describe, expect, it } from "vitest";
import { parseMethod, parsePlan } from "@/src/atlas/analysis";

describe("spatial analysis planner", () => {
  it("accepts only the four tools and tolerates text around the JSON", () => {
    const plan = parsePlan(
      '好的：{"steps":[{"tool":"slope","value":15,"why":"坡度"},{"tool":"walk","value":10},{"tool":"overlay","value":0.5}],"unsupported":["生态敏感"]}',
    );
    expect(plan?.steps.map((s) => s.tool)).toEqual(["slope", "walk", "overlay"]);
    expect(plan?.unsupported).toEqual(["生态敏感"]);
    expect(parsePlan('{"steps":[{"tool":"viewshed","value":1}]}')).toBeUndefined();
    expect(parsePlan("没有 JSON")).toBeUndefined();
  });
});

describe("原 M7 · method proposals", () => {
  it("accepts named compositions of the four tools with le/ge and rejects new tools", () => {
    const m = parseMethod(
      '方法如下 {"name":"陡坡保育范围","purpose":"陡坡近似","triggers":["陡坡","保育"],"steps":[{"tool":"slope","op":"ge","value":25,"why":"陡坡"},{"tool":"overlay","value":1}]}',
    );
    expect(m?.steps[0]).toMatchObject({ tool: "slope", op: "ge", value: 25 });
    expect(m?.unsupported).toEqual([]);
    expect(parseMethod('{"name":"视域","triggers":["视线"],"steps":[{"tool":"viewshed","value":1}]}')).toBeUndefined();
    expect(parseMethod('{"name":"无触发","triggers":[],"steps":[{"tool":"slope","value":5}]}')).toBeUndefined();
    expect(parseMethod('{"name":"写代码","triggers":["代码"],"steps":[{"tool":"slope","op":"eval","value":5}]}')).toBeUndefined();
  });
});
