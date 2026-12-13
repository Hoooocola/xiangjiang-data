import {
  agents,
  template,
  retrieve,
  grade,
  configSchema,
  type Workspace,
  type Run,
  type Config,
} from "@/src/agent-studio/training";

// Only these fictional fixtures can have a position on the illustration.
export const fixtures = [
  [
    "观景平台",
    "示例记录提及观景平台，尚无无障碍通行说明。",
    "标注设施时，分别核查无障碍通行条件。",
  ],
  [
    "步道入口",
    "现有材料提到步道入口，开放时段待核实。",
    "缺少开放公告时，将开放时间标记为待核实。",
  ],
  [
    "公共座椅",
    "示例照片中可见长椅，数量及使用权限待核实。",
    "不将使用权限未明的座椅计入免费公共座位。",
  ],
  [
    "滨水活动区",
    "示意图中标有滨水活动区，活动许可待核实。",
    "公共空间开放不代表取得活动许可。",
  ],
].map(([title, excerpt, rule]) => ({ title, excerpt, rule, url: "" }));
function initial(id: string): Workspace {
  const a = agents.find((x) => x[0] === id)!;
  const draft = template(a);
  const state: Workspace = { draft, revision: 0, runs: [], versions: [] };
  if (id === "resources") {
    draft.skill =
      "# 资源调查\n先核实设施是否存在，再判断使用条件。\n\n## 步道入口\n开放时段与通行权限分别记录。\n\n## 资料核查\n逐项记录来源与日期，缺少证据时说明缺口。";
    draft.knowledge = fixtures.map((h) => ({
      title: h.title,
      url: "",
      body: "大王山公共设施 · " + h.excerpt,
    }));
    const date = new Date().toISOString();
    state.runs = [
      {
        id: "sample",
        author: "示例",
        date,
        question: a[6],
        hits: retrieve(draft, a[6]),
        mode: "本地检索",
        version: "示例",
        answer: "检索到 4 段示例资料。开放条件与设施使用权限尚待核实。",
      },
    ];
    state.versions = [
      {
        id: 1,
        date,
        config: { ...draft, skill: draft.skill.split("## 资料核查")[0].trim() },
        note: "示例初稿",
      },
    ];
  }
  return state;
}
type Action = {
  location?: string;
  action?: string;
  config?: Config;
  note?: string;
  version?: number;
  runId?: string;
  review?: string;
  question?: string;
};
// Separate ephemeral workspace. No account session, credentials, persistence or model requests.
export function demoSession() {
  const spaces = new Map<string, Workspace>();
  return async (id: string, body?: object) => {
    const state = structuredClone(spaces.get(id) ?? initial(id));
    const input = body as Action | undefined;
    if (input) {
      const date = new Date().toISOString();
      switch (input.action) {
        case "save":
          state.draft = configSchema.parse(input.config);
          break;
        case "publish": {
          const version = state.versions.length + 1;
          state.versions.unshift({
            date,
            id: version,
            config: structuredClone(state.draft),
            note: input.note ?? "",
          });
          state.active = version;
          break;
        }
        case "activate":
          state.active = input.version;
          break;
        case "review": {
          const run = state.runs.find((r) => r.id === input.runId);
          if (run) {
            run.note = input.note;
            run.review = input.review;
          }
          break;
        }
        case "run":
        case "batch": {
          const batch =
            input.action === "batch" ? crypto.randomUUID() : undefined;
          const runs = (
            batch ? state.draft.cases : [{ question: input.question! }]
          ).map((item, i) => {
            const hits = retrieve(state.draft, item.question).filter(
              (hit) =>
                !input.location ||
                input.location === "dawang" ||
                !fixtures.some(
                  (f) =>
                    f.title === hit.title && hit.excerpt.endsWith(f.excerpt),
                ),
            );
            const answer = hits.length
              ? hits.map((h) => h.excerpt).join("\n")
              : "缺口 · 暂无命中资料。";
            return {
              author: "示例",
              hits,
              question: item.question,
              answer,
              date,
              mode: "本地检索",
              id: crypto.randomUUID(),
              version: "示例",
              batch,
              grade: batch ? grade(answer, state.draft.cases[i]) : undefined,
            } satisfies Run;
          });
          state.runs = [...runs, ...state.runs].slice(0, 60);
          break;
        }
        default:
          throw Error("示例暂不支持此操作");
      }
      state.revision++;
    }
    spaces.set(id, state);
    return { state };
  };
}
