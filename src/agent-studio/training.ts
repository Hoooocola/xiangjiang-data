import { spatial, type Spatial } from "./spatial";
import { z } from "zod";

export const agents = [
  [
    "constraints",
    "约束",
    "识别山体开发与利用中的政策法规、生态保护及空间管控要求。",
    "国土空间规划、生态保护红线、自然保护地、文物保护与土地用途",
    "检索主管部门发布的规划正文和批复，区分草案、现行文件和历史版本。",
    "对照条款、附图与项目范围，分别列出禁止、附条件和待核实事项。",
    "岳麓山有哪些生态保护约束？",
    "如何判断山地建设是否符合规划？",
    "规划",
  ],
  [
    "connectivity",
    "连接",
    "评估交通网络、登山入口与步行路径的实际连通性。",
    "公交站点、步行路网、坡度、入口和开放时段",
    "分别定位起点、入口和路径，检查路段是否中断或限行。",
    "区分直线距离和路网距离，标明通行方式、时段及待现场核查路段。",
    "鹅羊山如何从公交站步行到入口？",
    "评估步行可达性要查哪些路段？",
    "路段",
  ],
  [
    "resources",
    "资源",
    "梳理山地自然与文化资源、公共设施和利用条件。",
    "景观、物种、文化遗产、公共设施与存量空间",
    "对照名录和管理资料核实资源的位置、状态和管理主体。",
    "分开记录资源存在、开放条件和利用许可，标注季节性。",
    "大王山有哪些可利用的公共设施？",
    "如何核实文化资源的开放条件？",
    "开放",
  ],
  [
    "business",
    "业态",
    "调查周边商业供给、经营状态和服务空白。",
    "经营主体、业态分布、营业时段、价格及服务范围",
    "以目标入口为起点核实商户地址，记录最近经营证据。",
    "合并重复门店，区分登记、开业、在营和实际销量。",
    "岳麓山周边有哪些徒步补给服务？",
    "怎样确认商户的营业状态？",
    "营业",
  ],
  [
    "feedback",
    "反馈",
    "提取公众体验、使用需求与争议，识别样本偏差。",
    "公开评价、投诉、调查样本和管理方回应",
    "按地点、日期与问题去重，对个人信息脱敏。",
    "保留少数意见，说明样本渠道与偏差，避免外推总体。",
    "游客对岳麓山步道有哪些反馈？",
    "评价样本能代表全体游客吗？",
    "样本",
  ],
  [
    "audit",
    "来源审核",
    "核对主张与原文的对应关系，识别冲突和过期证据。",
    "原始出处、发布主体、适用时间、统计口径和引用链",
    "逐条比对主张与原文，追溯转载链并标注独立来源。",
    "标记支持、部分支持、冲突或待核实，写清判断理由。",
    "景区年客流能证明东门周末客流吗？",
    "如何审核同源转载的证据？",
    "转载",
  ],
  [
    "gaps",
    "缺口分析",
    "定位影响判断的数据缺口，给出可执行的补采方案。",
    "研究问题、证据覆盖、缺失字段和调查成本",
    "逐项对照待决问题和现有证据，区分未检索到和不存在。",
    "按决策影响排序，给出补采地点、时段、方法和验收条件。",
    "评估登山入口客流还缺哪些资料？",
    "如何设计周末分时段补采？",
    "补采",
  ],
  [
    "valuation",
    "产业估值",
    "梳理产业估值假设、计算口径与情景敏感性。",
    "估值对象、客流、转化率、客单价、固定及可变成本",
    "注明每项输入的时间、单位和出处，将情景假设单列。",
    "展示公式与可复算步骤，参数缺失时列出缺口，避免给出投资判断。",
    "山脚补给站需要哪些成本数据？",
    "客流缺失时如何表达估值假设？",
    "假设",
  ],
  [
    "spatial",
    "空间可视化",
    "将研究证据映射到三维地图中的点、路径和区域。",
    "地理对象、坐标系、几何精度、时间与证据关联",
    "核查坐标来源和精度，区分实测、公开几何与示意范围。",
    "提出点线面表达和图例，仅有地名时保留地点关联。",
    "如何在地图上表达登山线路？",
    "缺少边界时该如何说明精度？",
    "精度",
  ],
] as const;

const material = z
  .object({
    title: z.string().trim().min(1).max(120),
    url: z.union([z.literal(""), z.url({ protocol: /^https?$/ })]),
    body: z.string().max(40000),
    objects: z.array(spatial).max(12).optional(),
  })
  .refine((item) => item.url || item.body.trim());
export const testCase = z
  .object({
    question: z.string().trim().min(1).max(800),
    required: z.string().max(500),
    forbidden: z.string().max(500),
  })
  .refine((item) => keywords(item.required + item.forbidden).length > 0);
export const configSchema = z.object({
  owner: z.string().max(50),
  skill: z.string().max(16000),
  knowledge: z.array(material).max(50),
  retrieval: z.boolean(),
  cases: z.array(testCase).max(30),
});
export type Config = z.infer<typeof configSchema>;
export type Case = z.infer<typeof testCase>;
export type Agent = (typeof agents)[number];

export function template(agent: Agent): Config {
  const [, name, summary, scope, first, second, question, other, keyword] =
    agent;
  return {
    owner: "",
    retrieval: true,
    knowledge: [],
    skill: `# 角色定位
你是湘江 2035 的${name}研究员，负责${summary}

# 研究范围
${scope}。

# 工作流程
1. 确认研究对象、地理范围与时间要求。
2. ${first}
3. ${second}

# 输出要求
- 先给出可以回答的判断，再列出依据和局限。
- 每项事实注明来源、日期与适用范围。
- 证据不足时标注“缺口”，给出下一步核实建议。`,
    cases: [
      { question, required: "缺口", forbidden: "已实地核实" },
      { question: other, required: keyword, forbidden: "无需核实" },
    ],
  };
}
export type Hit = {
  title: string;
  url: string;
  excerpt: string;
  objects?: Spatial[];
};
export type Run = {
  author?: string;
  id: string;
  date: string;
  question: string;
  answer: string;
  mode: string;
  hits: Hit[];
  grade?: { missing: string[]; violations: string[]; pass: boolean };
  review?: string;
  note?: string;
  version: string;
  batch?: string;
  comparison?: string;
  position?: number;
  slot?: string;
  provider?: string;
  durationMs?: number;
  tokens?: number;
  retryOf?: string;
  error?: string;
};
export type Version = {
  atlas?: boolean;
  id: number;
  date: string;
  config: Config;
  note: string;
};
export type Workspace = {
  revision: number;
  draft: Config;
  runs: Run[];
  versions: Version[];
  active?: number;
};

export function keywords(value: string) {
  return value
    .split(/[,，、\n]/)
    .map((word) => word.trim())
    .filter(Boolean);
}
export function grade(answer: string, item: Case) {
  const missing = keywords(item.required).filter(
    (word) => !answer.includes(word),
  );
  const violations = keywords(item.forbidden).filter((word) =>
    answer.includes(word),
  );
  return { missing, violations, pass: !missing.length && !violations.length };
}

function terms(value: string) {
  const matches = value
    .toLowerCase()
    .matchAll(/(?=([\u4e00-\u9fff]{2}))|[a-z0-9]+/g);
  return new Set(Array.from(matches, (match) => match[1] ?? match[0]));
}
export function retrieve(config: Config, question: string): Hit[] {
  if (!config.retrieval) return [];
  const query = terms(question);
  return config.knowledge
    .flatMap(({ title, url, body, objects }) =>
      (body.match(/[^\n]{1,600}/gu) ?? []).map((excerpt) => {
        const words = terms(
          title +
            " " +
            excerpt +
            " " +
            (objects || []).map((o) => o.name + " " + o.hill).join(" "),
        );
        const score = Array.from(query).filter((word) =>
          words.has(word),
        ).length;
        return {
          title,
          url,
          excerpt,
          score,
          ...(objects?.length ? { objects } : {}),
        };
      }),
    )
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}

// Only send short place references to models. Coordinates stay in the evidence snapshot.
export function promptHit({ title, url, excerpt, objects }: Hit) {
  return {
    title,
    url,
    excerpt,
    places: objects?.map(({ name, hill, precision }) => ({
      name,
      hill,
      precision,
    })),
  };
}
