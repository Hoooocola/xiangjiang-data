import { describe, expect, it } from "vitest";
import { parsePlan } from "@/src/atlas/analysis";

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
