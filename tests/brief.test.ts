import { describe, expect, it } from "vitest";
import { acceptance } from "@/src/atlas/acceptance";
import { decide, editorInput, localBrief, parseBrief } from "@/src/atlas/brief";

const parts = [
  {
    id: "constraints",
    name: "约束",
    status: "已完成",
    answer: "需核对规划。",
    hits: [
      { title: "规划文件", url: "https://example.org/a", excerpt: "岳麓山生态保护红线" },
      { title: "管理办法", url: "", excerpt: "风景名胜区管理" },
    ],
  },
  { id: "connectivity", name: "连接", status: "缺少匹配资料", hits: [] },
  {
    id: "audit",
    name: "来源审核",
    status: "已完成",
    answer: "来源可追溯。",
    hits: [{ title: "转载稿", url: "", excerpt: "客流数据" }],
  },
];

describe("research planner", () => {
  it("classifies the ten acceptance questions and routes different directions", () => {
    const plans = acceptance.map((q) => decide(q.question, [...q.places]));
    expect(plans.map((p) => p.kind)).toEqual(acceptance.map((q) => q.kind));
    for (const kind of ["事实", "比较", "原因", "选址"])
      expect(acceptance.filter((q) => q.kind === kind).length).toBeGreaterThanOrEqual(2);
    const sets = new Set(plans.map((p) => [...p.picks.keys()].sort().join()));
    expect(sets.size).toBeGreaterThanOrEqual(6);
    for (const p of plans) {
      expect(p.picks.has("audit") && p.picks.has("gaps")).toBe(true);
      expect([...p.picks.values()].every(Boolean)).toBe(true);
    }
    expect(plans[7].picks.has("valuation")).toBe(true);
    expect(plans[0].picks.has("valuation")).toBe(false);
    expect([...plans[6].picks.keys()]).toEqual(
      expect.arrayContaining(["constraints", "connectivity", "resources", "business", "spatial"]),
    );
    expect(plans[9].picks.size).toBe(7);
  });
});

describe("research editor", () => {
  it("sends coded evidence without internal references and maps citations back", () => {
    const input = JSON.parse(editorInput({ question: "q", places: [], role: "设计研究" }, "事实", parts));
    expect(input.evidence.map((e: { code: string }) => e.code)).toEqual(["E1", "E2", "E3"]);
    expect(JSON.stringify(input)).not.toContain("constraints#0");
    const raw =
      "```json\n" +
      JSON.stringify({
        headline: "岳麓山受生态保护红线约束",
        confidence: "中等",
        points: [{ text: "存在红线", cites: ["E1", "E9", "E1"] }, { text: "推测", cites: [] }],
        sections: [{ title: "概况", body: "正文", cites: ["E3"] }, { title: "", body: "空" }],
        conflicts: "none",
        gaps: [{ text: "缺交通资料", method: "现场核对" }, 3],
        places: ["岳麓山", "岳麓山", ""],
        limits: "仅限已发布资料",
        extra: "ignored",
      }) +
      "\n```";
    const brief = parseBrief(raw, "事实", parts)!;
    expect(brief.source).toBe("研究主编");
    expect(brief.points[0].cites).toEqual(["constraints#0"]);
    expect(brief.points[1].cites).toEqual([]);
    expect(brief.sections).toEqual([{ title: "概况", body: "正文", cites: ["audit#0"] }]);
    expect(brief.conflicts).toEqual([]);
    expect(brief.gaps).toHaveLength(1);
    expect(brief.places).toEqual(["岳麓山"]);
    expect(brief.confidence).toBe("中等");
  });
  it("rejects unusable output and falls back to a local brief with explicit gaps", () => {
    expect(parseBrief("已核对", "事实", parts)).toBeUndefined();
    expect(parseBrief('{"headline": ""}', "事实", parts)).toBeUndefined();
    expect(parseBrief("{bad json}", "事实", parts)).toBeUndefined();
    const local = localBrief("原因", parts, "说明");
    expect(local.source).toBe("本地整理");
    expect(local.confidence).toBe("无法判断");
    expect(local.headline).toContain("3 条");
    expect(local.gaps.map((g) => g.text)).toEqual(["连接方向没有命中资料"]);
    expect(local.note).toBe("说明");
    expect(localBrief("事实", []).headline).toContain("暂时无法回答");
  });
});
