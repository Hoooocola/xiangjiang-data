import { expect, it } from "vitest";
import { demoSession } from "@/app/agent-studio/demo";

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
it("aligns inserted and removed skill lines", () => {
  expect(lineDiff("a\nb\nd", "a\nc\nd").map((x) => x.sign)).toEqual([
    " ",
    "−",
    "+",
    " ",
  ]);
});

import { readFileSync } from "node:fs";
import {
  locate,
  mountains,
  ranges,
  type Focus,
} from "@/src/agent-studio/mountains";
import { surface } from "@/app/agent-studio/landscape";
const first: Focus = { id: "dawang", locked: false, message: "" };
it("resolves submitted names independently of retrieval and preserves follow-ups", () => {
  const found = locate("岳麓山有哪些生态保护约束？", first);
  expect(found.id).toBe("yuelu");
  expect(locate("它呢？", found).id).toBe("yuelu");
  expect(locate("鵝羊山公园", found).id).toBe("eyang");
  expect(locate("不是岳麓山，是昭山", found).id).toBe("zhao");
  expect(locate("对比岳麓山和昭山", first).message).toContain("多座");
  expect(locate("衡山有哪些入口", first).message).toContain("未匹配");
  expect(locate("昭山", { ...found, locked: true }).id).toBe("yuelu");
});
it("loads eleven distinct surface meshes, aligned to dry land and river masks", () => {
  const heights = mountains.map((id) => {
    const bytes = (ext: string) =>
      readFileSync("public/relief/" + id + "." + ext);
    expect(locate(ranges[id].name + "的生态约束", first).id).toBe(id);
    const h = bytes("dem"),
      w = bytes("water");
    const map = surface(
      id,
      new Int16Array(h.buffer, h.byteOffset, h.byteLength / 2),
      w,
    );
    expect(map.water(map.focusX, 0)).toBe(0);
    expect(w.includes(255)).toBe(id !== "shutang");
    expect(map.altitude(map.focusX, 0)).toBeGreaterThan(2);
    return map.altitude(map.focusX, 0);
  });
  expect(new Set(heights).size).toBe(11);
});
it("does not tag another mountain with Dawang demo content", async () => {
  const data = await demoSession()("resources", {
    action: "run",
    question: "鹅羊山有哪些公共设施",
    location: "eyang",
  });
  expect(data.state.runs[0].hits).toHaveLength(0);
});
