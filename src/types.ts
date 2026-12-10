export type Theme = "constraint" | "resource" | "connection" | "product" | "feedback";
export type CardStatus = "public" | "field" | "estimated" | "concept" | "gap";
export type ReviewState = "draft" | "verified" | "rejected" | "downgraded";
export type TaskState = "queued" | "running" | "done" | "partial" | "blocked";
export type Confidence = "high" | "medium" | "low";

export type SessionState =
  | "intake"
  | "clarify"
  | "scope"
  | "plan"
  | "collect"
  | "verify"
  | "synthesize"
  | "review"
  | "publish"
  | "build"
  | "operate"
  | "deviation"
  | "reopen"
  | "archive";

export type SessionEvent =
  | "START"
  | "CLARIFY"
  | "SCOPE"
  | "APPROVE_PLAN"
  | "TASKS_DONE"
  | "VERIFY"
  | "NEED_MORE"
  | "SYNTHESIZE"
  | "APPROVE"
  | "REJECT"
  | "START_BUILD"
  | "START_OPERATE"
  | "EVALUATE"
  | "REOPEN"
  | "RESTART"
  | "ARCHIVE";

export const THEMES: Theme[] = ["constraint", "resource", "connection", "product", "feedback"];

export const THEME_LABEL: Record<Theme, string> = {
  constraint: "约束",
  resource: "资源",
  connection: "连接",
  product: "产品",
  feedback: "反馈"
};

export const STATUS_LABEL: Record<CardStatus, string> = {
  public: "公开资料",
  field: "实测",
  estimated: "估算",
  concept: "概念",
  gap: "缺口"
};

export const REVIEW_LABEL: Record<ReviewState, string> = {
  draft: "待审",
  verified: "已采信",
  rejected: "已驳回",
  downgraded: "已降级"
};

export const TASK_STATE_LABEL: Record<TaskState, string> = {
  queued: "排队",
  running: "进行中",
  done: "完成",
  partial: "部分",
  blocked: "阻塞"
};

export interface Source {
  title: string;
  url: string;
  publisher: string;
  date: string;
  type: "news" | "plan" | "osm" | "field" | "report" | "none";
}

export interface EvidenceCard {
  id: string;
  theme: Theme;
  taskId: string;
  claim: string;
  value?: string;
  unit?: string;
  status: CardStatus;
  review: ReviewState;
  confidence: Confidence;
  source?: Source;
  limitations?: string;
  origin?: "mock" | "real";
}

export interface Task {
  id: string;
  theme: Theme;
  title: string;
  question: string;
  requirement: string;
  state: TaskState;
  cardIds: string[];
}

export interface Recommendation {
  id: string;
  title: string;
  tone: "推荐" | "可选" | "谨慎";
  summary: string;
  rationale: string;
  assumptions: string[];
  risks: string[];
  evidenceIds: string[];
  capacity: string;
  phase: string;
}

export interface Baseline {
  footfallWeekend: number;
  walkTime: number;
  satisfaction: number;
  lockedAt?: string;
  note: string;
}

export interface Feedback {
  actualFootfall: number;
  actualWalkTime: number;
  actualSatisfaction: number;
  note: string;
  submittedAt: string;
  walkDelta: number;
  footDeltaPct: number;
  satDelta: number;
  classification: string;
}

export interface LogEntry {
  at: string;
  label: string;
  detail?: string;
}

export interface Session {
  id: string;
  createdAt: string;
  place: string;
  question: string;
  scope: string;
  intensity: string;
  budget: string;
  state: SessionState;
  cycle: number;
  blocked: boolean;
  runMode?: "mock" | "real";
  synthesisMode?: "sample" | "real";
  placeLat?: number;
  placeLon?: number;
  placeDistrict?: string;
  placeVerified?: boolean;
  placeSource?: "known" | "model" | "manual" | "demo";
  tasks: Task[];
  cards: EvidenceCard[];
  recommendations: Recommendation[];
  baseline: Baseline;
  feedback?: Feedback;
  log: LogEntry[];
}

export interface SessionInput {
  question: string;
  place: string;
  scope: string;
  intensity: string;
  budget: string;
  placeLat?: number;
  placeLon?: number;
  placeDistrict?: string;
  placeVerified?: boolean;
  placeSource?: "known" | "model" | "manual" | "demo";
}
