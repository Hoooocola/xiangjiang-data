import { expect, it } from "vitest";
import { demoSession } from "@/app/agent-studio/demo";
import { height, river, sites } from "@/app/agent-studio/landscape";
import { lineDiff } from "@/src/agent-studio/diff";

it("keeps illustrative evidence and version updates isolated from other tabs", async () => {
  const load = demoSession();
  const { state } = await load("resources");
  expect(state.runs[0].hits).toHaveLength(4);
  const before = state.draft.skill;
  await load("resources", {
    action: "save",
    config: { ...state.draft, skill: "draft" },
  });
  expect((await load("resources")).state.draft.skill).toBe("draft");
  expect((await demoSession()("resources")).state.draft.skill).toBe(before);
  expect((await load("constraints")).state.runs).toHaveLength(0);
  const missing = await load("resources", {
    action: "run",
    question: "xyz123",
  });
  expect(missing.state.runs[0].hits).toHaveLength(0);
  expect(missing.state.runs[0].answer).toContain("缺口");
});
it("keeps example anchors above water and the river continuous", () => {
  for (const [x, z] of sites) expect(height(x, z)).toBeGreaterThan(0);
  for (let x = -10; x <= 10; x += 0.1)
    expect(height(x, river(x))).toBeLessThan(0);
});
it("aligns inserted and removed skill lines", () => {
  expect(lineDiff("a\nb\nd", "a\nc\nd").map((x) => x.sign)).toEqual([
    " ",
    "−",
    "+",
    " ",
  ]);
});
