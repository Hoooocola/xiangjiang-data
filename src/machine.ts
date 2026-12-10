import type { SessionEvent, SessionState } from "./types";

export interface StateMeta {
  label: string;
  short: string;
  group: "base" | "feedback" | "end";
  human?: boolean;
}

export const STATE_ORDER: SessionState[] = [
  "intake",
  "clarify",
  "scope",
  "plan",
  "collect",
  "verify",
  "synthesize",
  "review",
  "publish",
  "build",
  "operate",
  "deviation",
  "reopen",
  "archive"
];

export const STATE_META: Record<SessionState, StateMeta> = {
  intake: { label: "问题录入", short: "问题", group: "base" },
  clarify: { label: "澄清", short: "澄清", group: "base" },
  scope: { label: "范围校核", short: "范围", group: "base" },
  plan: { label: "研究计划", short: "计划", group: "base", human: true },
  collect: { label: "并行采集", short: "采集", group: "base" },
  verify: { label: "审校", short: "审校", group: "base" },
  synthesize: { label: "综合建议", short: "综合", group: "base" },
  review: { label: "人审", short: "人审", group: "base", human: true },
  publish: { label: "发布 / 基线", short: "基线", group: "base" },
  build: { label: "开发实施", short: "实施", group: "feedback" },
  operate: { label: "运营监测", short: "运营", group: "feedback" },
  deviation: { label: "偏差评估", short: "偏差", group: "feedback" },
  reopen: { label: "重开研究", short: "重开", group: "feedback" },
  archive: { label: "归档", short: "归档", group: "end" }
};

const TRANSITIONS: Record<SessionState, Partial<Record<SessionEvent, SessionState>>> = {
  intake: { START: "clarify" },
  clarify: { CLARIFY: "scope" },
  scope: { SCOPE: "plan" },
  plan: { APPROVE_PLAN: "collect" },
  collect: { TASKS_DONE: "verify" },
  verify: { VERIFY: "synthesize", NEED_MORE: "collect" },
  synthesize: { SYNTHESIZE: "review", NEED_MORE: "collect" },
  review: { APPROVE: "publish", REJECT: "synthesize" },
  publish: { START_BUILD: "build" },
  build: { START_OPERATE: "operate" },
  operate: { EVALUATE: "deviation" },
  deviation: { REOPEN: "reopen", ARCHIVE: "archive" },
  reopen: { RESTART: "plan" },
  archive: {}
};

export function transition(state: SessionState, event: SessionEvent): SessionState {
  return TRANSITIONS[state][event] ?? state;
}

export function stateIndex(state: SessionState): number {
  return STATE_ORDER.indexOf(state);
}

export function isTerminal(state: SessionState): boolean {
  return state === "archive";
}

export const HAPPY_PATH: SessionEvent[] = [
  "START",
  "CLARIFY",
  "SCOPE",
  "APPROVE_PLAN",
  "TASKS_DONE",
  "VERIFY",
  "SYNTHESIZE",
  "APPROVE",
  "START_BUILD",
  "START_OPERATE",
  "EVALUATE",
  "ARCHIVE"
];
