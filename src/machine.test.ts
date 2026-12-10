import { describe, expect, it } from "vitest";
import { HAPPY_PATH, STATE_ORDER, isTerminal, stateIndex, transition } from "./machine";
import type { SessionEvent, SessionState } from "./types";

describe("studio state machine", () => {
  it("runs the happy path from intake to archive", () => {
    let state: SessionState = "intake";
    for (const event of HAPPY_PATH) {
      state = transition(state, event);
    }
    expect(state).toBe("archive");
    expect(STATE_ORDER).toHaveLength(14);
    expect(isTerminal(state)).toBe(true);
  });

  it("rejects a review back to synthesis", () => {
    expect(transition("review", "REJECT")).toBe("synthesize");
  });

  it("sends verify back to collect when evidence is missing", () => {
    expect(transition("verify", "NEED_MORE")).toBe("collect");
    expect(transition("synthesize", "NEED_MORE")).toBe("collect");
  });

  it("reopens from deviation and restarts into plan", () => {
    expect(transition("deviation", "REOPEN")).toBe("reopen");
    expect(transition("reopen", "RESTART")).toBe("plan");
  });

  it("keeps the current state on an invalid event", () => {
    expect(transition("plan", "START")).toBe("plan");
    expect(transition("archive", "REOPEN")).toBe("archive");
  });

  it("computes the state index", () => {
    expect(stateIndex("intake")).toBe(0);
    expect(stateIndex("plan")).toBe(3);
    expect(stateIndex("archive")).toBe(13);
  });

  it("covers every transition target in STATE_ORDER", () => {
    for (const from of STATE_ORDER) {
      for (const event of HAPPY_PATH as SessionEvent[]) {
        const to = transition(from, event);
        expect(STATE_ORDER).toContain(to);
      }
    }
  });
});
