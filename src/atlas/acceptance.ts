// Delivery 1 fixed acceptance questions. Keep stable so runs remain comparable.
export const acceptance = [
  { question: "岳麓山有哪些生态保护约束？", places: ["岳麓山"], kind: "事实" },
  { question: "鹅羊山现有哪些公共设施？", places: ["鹅羊山"], kind: "事实" },
  { question: "岳麓山和大王山的步行可达性有什么差异？", places: ["岳麓山", "大王山"], kind: "比较" },
  { question: "比较昭山与凤凰山的文化资源和开放条件。", places: ["昭山", "凤凰山"], kind: "比较" },
  { question: "为什么岳麓山东门周末拥堵？", places: ["岳麓山"], kind: "原因" },
  { question: "大王山滨江段游客较少的原因是什么？", places: ["大王山"], kind: "原因" },
  { question: "大王山哪里适合设置徒步补给站？", places: ["大王山"], kind: "选址" },
  { question: "鹅羊山适合在哪里新建观景平台，投资成本大概多少？", places: ["鹅羊山"], kind: "选址" },
  { question: "从山塘站到大王山入口有哪些步行路线？", places: ["大王山"], kind: "事实" },
  { question: "谷山未来的发展潜力怎么样？", places: ["谷山"], kind: "综合" },
] as const;
