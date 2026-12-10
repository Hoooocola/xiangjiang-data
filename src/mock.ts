import type {
  Baseline,
  EvidenceCard,
  Recommendation,
  Session,
  SessionInput,
  Source,
  Task
} from "./types";

export const DEFAULT_INPUT: SessionInput = {
  question: "如果要把这座山做成山江连接的城市山体公园，它适合发展什么？湘江起什么作用？",
  place: "鹅羊山（示例）",
  scope: "山体 + 山脚",
  intensity: "轻介入",
  budget: "标准"
};

const SOURCE_A: Source = {
  title: "开福区秀峰山、鹅羊山“双子公园”簇拥 “公园里的商圈”精彩“出圈”",
  url: "https://icswb.com/h/106084/20230825/828331_m.html",
  publisher: "长沙晚报",
  date: "2023-08-25",
  type: "news"
};

const SOURCE_B: Source = {
  title: "网球、羽毛球、儿童乐园……鹅羊山公园来了！",
  url: "http://csjxkfq.changsha.gov.cn/zwgk/ygfc/202501/t20250109_11712169.html",
  publisher: "金霞经济开发区",
  date: "2025-01-09",
  type: "news"
};

export function makeId(): string {
  return globalThis.crypto.randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}

function buildTasks(): Task[] {
  return [
    {
      id: "t1",
      theme: "constraint",
      title: "红线、权属、地灾、洪水与审批",
      question: "这座山哪些地方不能动？",
      requirement: "至少拿到红线、权属、洪水位三项；拿不到就标缺口。",
      state: "queued",
      cardIds: ["c1", "c2", "c3", "c5", "c6"]
    },
    {
      id: "t2",
      theme: "resource",
      title: "地形、林相、文化与负资源",
      question: "这座山有什么是别的山没有的？",
      requirement: "山体边界、DEM、林相、文化点；区分公开资料与现场调查。",
      state: "queued",
      cardIds: ["c4", "c9"]
    },
    {
      id: "t3",
      theme: "connection",
      title: "视线、慢行、水上与断点",
      question: "江怎么把人送上来，山怎么把人送回江边？",
      requirement: "3 条到江边的路径、2 个视点、码头/桥/绿道接口。",
      state: "queued",
      cardIds: ["c7", "c8"]
    },
    {
      id: "t4",
      theme: "product",
      title: "供给、客群、竞品与政策",
      question: "它适合发展什么，不适合发展什么？",
      requirement: "同类供给、客群、政策正面清单；不拍单一业态。",
      state: "queued",
      cardIds: ["c10", "c12"]
    },
    {
      id: "t5",
      theme: "feedback",
      title: "基线、实际与偏差",
      question: "开发之后，怎么知道判断错了？",
      requirement: "基线口径、运营数据、样本说明。",
      state: "queued",
      cardIds: ["c11"]
    }
  ];
}

function buildCards(): EvidenceCard[] {
  return [
    {
      id: "c1",
      theme: "constraint",
      taskId: "t1",
      claim: "鹅羊山公园一期总投资 1.25 亿元，2023 年启动，2025 年建成开放",
      value: "1.25",
      unit: "亿元",
      status: "public",
      review: "draft",
      confidence: "high",
      source: SOURCE_A,
      limitations: "公开报道口径；不含二期与后期运营成本。"
    },
    {
      id: "c2",
      theme: "constraint",
      taskId: "t1",
      claim: "秀峰商圈片区拥有湘江 5.5 公里滨水岸线、捞刀河 1 公里岸线",
      value: "5.5",
      unit: "km 湘江岸线",
      status: "public",
      review: "draft",
      confidence: "high",
      source: SOURCE_A,
      limitations: "片区口径，不等于鹅羊山山体边界；岸线类型与权属未核实。"
    },
    {
      id: "c3",
      theme: "constraint",
      taskId: "t1",
      claim: "公园毗邻芙蓉北路，近地铁 1 号线北延线鹅羊山站、秀峰山站；周南中学公交站步行约 1 分钟",
      status: "public",
      review: "draft",
      confidence: "high",
      source: SOURCE_B,
      limitations: "公开报道口径；站点到山脚入口的实际步行时间未实测。"
    },
    {
      id: "c4",
      theme: "resource",
      taskId: "t2",
      claim: "公开报道称鹅羊山为道教 72 福地之一，也是长沙会战阵地",
      status: "public",
      review: "draft",
      confidence: "medium",
      source: SOURCE_A,
      limitations: "报道表述；未核对文保名录、史料与具体遗存位置。"
    },
    {
      id: "c5",
      theme: "constraint",
      taskId: "t1",
      claim: "生态保护红线与绿心管控范围未取得，无法判断可建设边界",
      status: "gap",
      review: "draft",
      confidence: "low",
      limitations: "需向自然资源和规划局申请，或查国土空间规划公示。"
    },
    {
      id: "c6",
      theme: "constraint",
      taskId: "t1",
      claim: "山体及山脚用地权属、租约、供地方式未核实",
      status: "gap",
      review: "draft",
      confidence: "low",
      limitations: "需查不动产登记、街道与平台公司资料。"
    },
    {
      id: "c7",
      theme: "connection",
      taskId: "t3",
      claim: "山脚公园主入口至湘江堤顶路步行约 8 分钟",
      value: "8",
      unit: "分钟",
      status: "estimated",
      review: "draft",
      confidence: "low",
      limitations: "按路网直线估算，未实测；未计过街等待与堤防入口。"
    },
    {
      id: "c8",
      theme: "connection",
      taskId: "t3",
      claim: "山顶/山腰看江的视域未计算，滨江建筑遮挡未知",
      status: "gap",
      review: "draft",
      confidence: "low",
      limitations: "需 DEM 视域分析与现场照片核对。"
    },
    {
      id: "c9",
      theme: "resource",
      taskId: "t2",
      claim: "林相、古树、入侵种未做样方调查",
      status: "gap",
      review: "draft",
      confidence: "low",
      limitations: "需 3 个以上样方与照片记录。"
    },
    {
      id: "c10",
      theme: "product",
      taskId: "t4",
      claim: "周末客流约 1,200 人次",
      value: "1,200",
      unit: "人次 / 周末",
      status: "estimated",
      review: "draft",
      confidence: "low",
      limitations: "示例估算，无运营方数据；不能作为现状统计。"
    },
    {
      id: "c11",
      theme: "feedback",
      taskId: "t5",
      claim: "游客满意度、停留时长、消费外溢无运营数据",
      status: "gap",
      review: "draft",
      confidence: "low",
      limitations: "需公园运营方、商户与问卷样本。"
    },
    {
      id: "c12",
      theme: "product",
      taskId: "t4",
      claim: "低干预山江缝合：3 条连接线 + 2 个观景点 + 1 条文化线",
      status: "concept",
      review: "draft",
      confidence: "low",
      limitations: "概念方案，未做容量、造价与审批论证。"
    }
  ];
}

function buildRecommendations(): Recommendation[] {
  return [
    {
      id: "r1",
      title: "先连接，后项目",
      tone: "推荐",
      summary: "不新增大体量建设，先把山脚公园—江堤—地铁的 3 条连接和 2 个观景点做出来。",
      rationale: "城市侧接口已经很强，江侧接口尚未验证；连接是低成本、可逆的第一步。",
      assumptions: ["山脚公园已开放", "江堤绿道可达", "过街与堤防入口可协调"],
      risks: ["过街/堤防权属", "汛期淹没", "夜间照明与安全"],
      evidenceIds: ["c1", "c2", "c3", "c7", "c12"],
      capacity: "日承载 2,000–3,000 人（待核）",
      phase: "近期 0–1 年"
    },
    {
      id: "r2",
      title: "山脚公园 + 社区文体",
      tone: "可选",
      summary: "把公园当服务枢纽，补社区文体、轻餐饮和驿站，不追求网红项目。",
      rationale: "周边有商圈与地铁流量；山体小，大项目容易与社区、生态冲突。",
      assumptions: ["商圈客流可外溢", "公园运营可持续", "停车与噪音可管理"],
      risks: ["商业同质化", "停车/噪音", "社区收益分配"],
      evidenceIds: ["c1", "c3", "c10"],
      capacity: "周末 1,500–2,500 人（估算）",
      phase: "中期 1–3 年"
    },
    {
      id: "r3",
      title: "山地运动 / 文旅产品",
      tone: "谨慎",
      summary: "利用高差和林地做轻量山地运动、崖壁体验，但需先补生态与安全数据。",
      rationale: "可与岳麓山形成差异；但红线、权属、视域、边坡数据都不足。",
      assumptions: ["生态红线允许", "边坡稳定", "客群愿意付费"],
      risks: ["生态审批", "安全", "投资回收", "与商圈客群错位"],
      evidenceIds: ["c4", "c10", "c12"],
      capacity: "待可行性研究",
      phase: "远期 3–5 年"
    }
  ];
}

function buildBaseline(): Baseline {
  return {
    footfallWeekend: 1200,
    walkTime: 8,
    satisfaction: 4.1,
    note: "示例基线，非实测；仅用于演示反馈如何回到研究。"
  };
}

export function buildSession(input: SessionInput): Session {
  const createdAt = nowIso();
  return {
    id: makeId(),
    createdAt,
    place: input.place,
    question: input.question,
    scope: input.scope,
    intensity: input.intensity,
    budget: input.budget,
    placeLat: input.placeLat,
    placeLon: input.placeLon,
    placeDistrict: input.placeDistrict,
    placeVerified: input.placeVerified ?? false,
    placeSource: input.placeSource ?? "manual",
    state: "plan",
    cycle: 1,
    blocked: false,
    runMode: "mock",
    synthesisMode: "sample",
    tasks: buildTasks(),
    cards: buildCards(),
    recommendations: buildRecommendations(),
    baseline: buildBaseline(),
    log: [
      { at: createdAt, label: "问题录入", detail: input.question },
      { at: createdAt, label: "澄清", detail: input.scope + " · " + input.intensity + " · " + input.budget },
      { at: createdAt, label: "范围校核", detail: input.place + "（示例边界，未做 GIS 校核）" },
      { at: createdAt, label: "研究计划", detail: "5 个主题任务；等待人审批准" }
    ]
  };
}

export type DemoStage = "plan" | "collect" | "verify" | "review" | "brief" | "feedback" | "deviation" | "archive";

export function buildDemoSession(stage: DemoStage = "plan", input: Partial<SessionInput> = {}): Session {
  const base = { ...buildSession({ ...DEFAULT_INPUT, ...input }), placeSource: "demo" as const };
  const tasksDone = base.tasks.map((task) => ({ ...task, state: "done" as const }));
  const verified = base.cards.map((card) => ({
    ...card,
    review:
      card.status === "gap"
        ? ("draft" as const)
        : card.status === "public"
          ? ("verified" as const)
          : ("downgraded" as const)
  }));

  if (stage === "plan") return base;
  if (stage === "collect") return { ...base, state: "collect", tasks: tasksDone };
  if (stage === "verify") return { ...base, state: "verify", tasks: tasksDone };
  if (stage === "review") return { ...base, state: "review", tasks: tasksDone, cards: verified };
  if (stage === "archive") return { ...base, state: "archive", tasks: tasksDone, cards: verified };
  if (stage === "deviation") {
    return {
      ...base,
      state: "deviation",
      tasks: tasksDone,
      cards: verified,
      baseline: { ...base.baseline, lockedAt: nowIso() },
      feedback: {
        actualFootfall: 1100,
        actualWalkTime: 22,
        actualSatisfaction: 3.8,
        note: "示例反馈：步行时间显著高于基线，优先回到连接任务核实。",
        submittedAt: nowIso(),
        walkDelta: 14,
        footDeltaPct: -8.3,
        satDelta: -0.3,
        classification: "连接假设失败：步行时间显著高于基线"
      }
    };
  }
  if (stage === "feedback") {
    return {
      ...base,
      state: "operate",
      tasks: tasksDone,
      cards: verified,
      baseline: { ...base.baseline, lockedAt: nowIso() }
    };
  }
  return {
    ...base,
    state: "publish",
    tasks: tasksDone,
    cards: verified,
    baseline: { ...base.baseline, lockedAt: nowIso() },
    log: [...base.log, { at: nowIso(), label: "发布 / 基线", detail: "示例基线已锁定" }]
  };
}
