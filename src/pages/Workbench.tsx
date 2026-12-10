import { useEffect, useState } from "react";
import { Link, navigate } from "../router";
import { useStore } from "../store";
import { STATE_META, STATE_ORDER, transition } from "../machine";
import {
  TASK_STATE_LABEL,
  THEMES,
  THEME_LABEL,
  type EvidenceCard,
  type LogEntry,
  type Recommendation,
  type Session,
  type SessionEvent,
  type SessionState,
  type Task,
  type Theme
} from "../types";
import { Btn, Empty, Panel, ReviewBadge, StateBadge, StatusBadge, ThemeTag } from "../ui";
import { runRealResearch, synthesizeResearch } from "../lib/research";

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function stamp(): string {
  return new Date().toISOString();
}

function addLog(session: Session, label: string, detail?: string): LogEntry[] {
  return [...session.log, { at: stamp(), label, detail }];
}

interface Actions {
  approvePlan: () => void;
  finishCollect: () => void;
  verifyAll: () => void;
  needMore: () => void;
  generateBrief: () => void;
  approveReview: () => void;
  rejectReview: () => void;
  startBuild: () => void;
  startOperate: () => void;
  reopen: () => void;
  archive: () => void;
  restart: () => void;
  feedback: () => void;
  realRun: () => void;
  retryReal: () => void;
  useMock: () => void;
  useSampleBrief: () => void;
}

export function WorkbenchPage({ id }: { id: string }) {
  const { get, update } = useStore();
  const session = get(id);
  const [selected, setSelected] = useState<EvidenceCard | null>(null);
  const [theme, setTheme] = useState<Theme | "all">("all");
  const [realRunning, setRealRunning] = useState(false);
  const [realError, setRealError] = useState("");
  const [synthesizing, setSynthesizing] = useState(false);
  const [synthesisError, setSynthesisError] = useState("");

  useEffect(() => {
    if (!session || session.state !== "collect" || session.runMode === "real") return;
    let cancelled = false;
    const run = async () => {
      for (const task of session.tasks) {
        if (cancelled) return;
        if (task.state === "done") continue;
        update(id, (current) => ({
          ...current,
          tasks: current.tasks.map((item) => (item.id === task.id ? { ...item, state: "running" } : item)),
          log: addLog(current, "任务开始", task.title)
        }));
        await delay(620);
        if (cancelled) return;
        update(id, (current) => ({
          ...current,
          tasks: current.tasks.map((item) => (item.id === task.id ? { ...item, state: "done" } : item)),
          log: addLog(current, "任务完成", task.title)
        }));
        await delay(220);
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [session?.state, session?.cycle, session?.id, session?.runMode, id]);

  if (!session) {
    return (
      <div className="center-state">
        <p className="kicker">SESSION NOT FOUND</p>
        <h1>找不到这次研究</h1>
        <p>可能被清除了本地缓存。回到研究台重新开始。</p>
        <Link to="/" className="btn ghost">← 返回研究台</Link>
      </div>
    );
  }

  const act = (event: SessionEvent, detail?: string) => {
    update(id, (current) => ({
      ...current,
      state: transition(current.state, event),
      log: addLog(current, event, detail)
    }));
  };

  const startReal = () => {
    setRealError("");
    setRealRunning(true);
    update(id, (current) => ({
      ...current,
      state: "collect",
      runMode: "real",
      tasks: current.tasks.map((task) =>
        task.id === "t1" || task.id === "t3" ? { ...task, state: "queued" } : { ...task, state: "done" }
      ),
      cards: current.cards.filter((card) => card.origin !== "real"),
      log: addLog(current, "REAL_RUN", "DeepSeek 联网搜索：约束 + 连接")
    }));

    runRealResearch(
      {
        place: session.place,
        question: session.question,
        scope: session.scope,
        intensity: session.intensity,
        placeLat: session.placeLat,
        placeLon: session.placeLon
      },
      {
        onTask: (event) => {
          update(id, (current) => ({
            ...current,
            tasks: current.tasks.map((task) => (task.id === event.id ? { ...task, state: event.state } : task))
          }));
        },
        onCard: (card) => {
          update(id, (current) => ({
            ...current,
            cards: [
              ...current.cards.filter(
                (item) => item.id !== card.id && !(item.theme === card.theme && item.origin !== "real")
              ),
              card
            ]
          }));
        },
        onDone: () => {
          setRealRunning(false);
          update(id, (current) => ({
            ...current,
            log: addLog(current, "REAL_DONE", "真实检索完成：约束 + 连接")
          }));
        },
        onError: (message) => {
          setRealRunning(false);
          setRealError(message);
          update(id, (current) => ({
            ...current,
            log: addLog(current, "REAL_ERROR", message)
          }));
        }
      }
    ).catch((error: unknown) => {
      setRealRunning(false);
      setRealError(error instanceof Error ? error.message : String(error));
    });
  };

  const useMock = () => {
    setRealError("");
    setRealRunning(false);
    update(id, (current) => ({
      ...current,
      runMode: "mock",
      tasks: current.tasks.map((task) => ({ ...task, state: "done" })),
      log: addLog(current, "MOCK_FALLBACK", "改用示例数据完成采集")
    }));
  };

  const generateBrief = async () => {
    setSynthesisError("");
    const realCards = session.cards.filter((card) => card.origin === "real");
    if (realCards.length < 2) {
      update(id, (current) => ({
        ...current,
        synthesisMode: "sample",
        state: transition(current.state, "SYNTHESIZE"),
        log: addLog(current, "SYNTHESIZE", "真实证据不足，使用示例建议")
      }));
      return;
    }
    setSynthesizing(true);
    try {
      const recommendations = await synthesizeResearch({
        place: session.place,
        question: session.question,
        cards: session.cards
      });
      update(id, (current) => ({
        ...current,
        recommendations,
        synthesisMode: "real",
        state: transition(current.state, "SYNTHESIZE"),
        log: addLog(current, "SYNTHESIZE", "真实综合：3 个选项")
      }));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setSynthesisError(message);
      update(id, (current) => ({ ...current, log: addLog(current, "SYNTHESIS_ERROR", message) }));
    } finally {
      setSynthesizing(false);
    }
  };

  const useSampleBrief = () => {
    setSynthesisError("");
    update(id, (current) => ({
      ...current,
      synthesisMode: "sample",
      state: transition(current.state, "SYNTHESIZE"),
      log: addLog(current, "SYNTHESIZE", "使用示例建议")
    }));
  };

  const actions: Actions = {
    approvePlan: () => {
      update(id, (current) => ({
        ...current,
        state: transition(current.state, "APPROVE_PLAN"),
        tasks: current.tasks.map((task) => ({ ...task, state: "queued" })),
        log: addLog(current, "APPROVE_PLAN", "人审批准研究计划")
      }));
    },
    finishCollect: () => act("TASKS_DONE", "五组任务采集完成"),
    verifyAll: () => {
      update(id, (current) => ({
        ...current,
        state: transition(current.state, "VERIFY"),
        cards: current.cards.map((card) =>
          card.status === "gap"
            ? card
            : { ...card, review: card.status === "public" ? "verified" : "downgraded" }
        ),
        log: addLog(current, "VERIFY", "审校完成：非缺口卡进入采信")
      }));
    },
    needMore: () => act("NEED_MORE", "证据不足，回到采集"),
    generateBrief,
    approveReview: () => {
      update(id, (current) => ({
        ...current,
        state: transition(current.state, "APPROVE"),
        baseline: { ...current.baseline, lockedAt: stamp() },
        log: addLog(current, "APPROVE", "人审通过并发布，基线锁定")
      }));
    },
    rejectReview: () => act("REJECT", "人审驳回，回到综合"),
    startBuild: () => act("START_BUILD", "进入开发实施（系统外）"),
    startOperate: () => act("START_OPERATE", "开始运营监测"),
    reopen: () => act("REOPEN", "偏差超阈值，重开研究"),
    archive: () => act("ARCHIVE", "无显著偏差，归档"),
    restart: () => {
      update(id, (current) => ({
        ...current,
        state: transition(current.state, "RESTART"),
        cycle: current.cycle + 1,
        tasks: current.tasks.map((task) => ({ ...task, state: "queued" })),
        cards: current.cards.map((card) => ({ ...card, review: "draft" })),
        recommendations: [],
        feedback: undefined,
        log: addLog(current, "RESTART", "带着偏差进入第 " + (current.cycle + 1) + " 轮")
      }));
    },
    feedback: () => navigate("/s/" + id + "/feedback"),
    realRun: startReal,
    retryReal: startReal,
    useMock,
    useSampleBrief
  };

  const done = session.tasks.filter((task) => task.state === "done").length;
  const visibleCards =
    session.state === "plan"
      ? []
      : session.state === "collect"
        ? session.cards.filter((card) => {
            const task = session.tasks.find((item) => item.id === card.taskId);
            return task?.state === "done" || card.origin === "real";
          })
        : session.cards;
  const filtered = visibleCards
    .filter((card) => theme === "all" || card.theme === theme)
    .sort((a, b) => (a.origin === "real" ? 0 : 1) - (b.origin === "real" ? 0 : 1));
  const gaps = visibleCards.filter((card) => card.status === "gap").length;

  return (
    <div className="workbench">
      <header className="wb-head">
        <div className="wb-title">
          <Link to="/" className="back-link">← 研究台</Link>
          <p className="kicker">SESSION / {session.id.slice(0, 8).toUpperCase()} · 第 {session.cycle} 轮</p>
          <h1>{session.place}</h1>
          <p className="wb-question">{session.question}</p>
        </div>
        <div className="wb-status">
          <StateBadge state={session.state} />
          <span className={"run-chip " + (session.runMode === "real" ? "real" : "")}>
            {session.runMode === "real" ? "真实检索" : "示例数据"}
          </span>
          <span className="wb-scope">{session.scope} · {session.intensity} · {session.budget}</span>
          <span className="wb-gaps">{session.state === "plan" ? "待采集" : gaps + " 个缺口"}</span>
        </div>
      </header>

      <div className="wb-grid">
        <aside className="wb-left">
          <Panel title="状态" aside={STATE_META[session.state].label}>
            <StateRail current={session.state} />
          </Panel>
          <Panel title="任务" aside={done + " / " + session.tasks.length}>
            <TaskBoard
              tasks={session.tasks}
              active={theme}
              onPick={setTheme}
              planned={session.state === "plan"}
              runMode={session.runMode}
            />
          </Panel>
          <Panel title="日志" aside="最近 4 条">
            <LogList entries={session.log.slice(-4)} />
          </Panel>
        </aside>

        <main className="wb-center">
          <StagePanel
            session={session}
            realRunning={realRunning}
            realError={realError}
            synthesizing={synthesizing}
            synthesisError={synthesisError}
            actions={actions}
          />
          <Panel title="证据流" aside={filtered.length + " 张 · 点击看来源"}>
            <div className="filter-row">
              <button className={"filter-chip " + (theme === "all" ? "on" : "")} onClick={() => setTheme("all")}>
                全部
              </button>
              {THEMES.map((item) => (
                <button
                  key={item}
                  className={"filter-chip " + (theme === item ? "on" : "")}
                  onClick={() => setTheme(item)}
                >
                  {THEME_LABEL[item]}
                </button>
              ))}
            </div>
            {filtered.length ? (
              <EvidenceList cards={filtered} onOpen={setSelected} />
            ) : (
              <Empty title="还没有证据卡" note="批准计划并运行 mock 研究后，卡片会逐张落进来。" />
            )}
          </Panel>
        </main>

        <aside className="wb-right">
          <BriefPanel session={session} cards={visibleCards} />
        </aside>
      </div>

      {selected ? <CardDrawer card={selected} onClose={() => setSelected(null)} /> : null}
    </div>
  );
}

function StateRail({ current }: { current: SessionState }) {
  const index = STATE_ORDER.indexOf(current);
  return (
    <ol className="state-rail">
      {STATE_ORDER.map((state, i) => {
        const meta = STATE_META[state];
        const status = i < index ? "done" : i === index ? "active" : "future";
        return (
          <li key={state} className={"state-item " + status}>
            <span className="state-num">{String(i + 1).padStart(2, "0")}</span>
            <span className="state-label">{meta.label}</span>
            {meta.human ? <span className="state-h">H</span> : null}
            {status === "active" ? <span className="state-now">NOW</span> : null}
          </li>
        );
      })}
    </ol>
  );
}

function TaskBoard({
  tasks,
  active,
  onPick,
  planned,
  runMode
}: {
  tasks: Task[];
  active: Theme | "all";
  onPick: (theme: Theme | "all") => void;
  planned: boolean;
  runMode?: "mock" | "real";
}) {
  return (
    <div className="task-list">
      {tasks.map((task) => {
        const progress = task.state === "done" ? 100 : task.state === "running" ? 56 : 0;
        return (
          <button
            key={task.id}
            className={"task-item " + (active === task.theme ? "active" : "")}
            onClick={() => onPick(active === task.theme ? "all" : task.theme)}
          >
            <div className="task-top">
              <ThemeTag theme={task.theme} />
              {runMode === "real" && (task.id === "t1" || task.id === "t3") ? (
                <span className="task-origin">真实</span>
              ) : null}
              <span className="task-state">{TASK_STATE_LABEL[task.state]}</span>
            </div>
            <p className="task-title">{task.title}</p>
            <div className="task-meta">
              <span>{planned ? "预计 " + task.cardIds.length + " 张" : task.cardIds.length + " 张证据"}</span>
              <span>{task.state === "done" ? "已归档" : "待采集"}</span>
            </div>
            <div className="task-bar">
              <i style={{ width: progress + "%" }} />
            </div>
          </button>
        );
      })}
    </div>
  );
}

function LogList({ entries }: { entries: LogEntry[] }) {
  if (!entries.length) return <p className="muted-small">暂无日志。</p>;
  return (
    <ul className="log-list">
      {entries.map((entry, i) => (
        <li key={entry.at + "-" + i}>
          <span className="log-time">{new Date(entry.at).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}</span>
          <span>{entry.label}</span>
          {entry.detail ? <em>{entry.detail}</em> : null}
        </li>
      ))}
    </ul>
  );
}

function Stage({
  kicker,
  title,
  lead,
  children,
  actions
}: {
  kicker: string;
  title: string;
  lead: string;
  children?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <section className="stage">
      <p className="kicker">{kicker}</p>
      <h2>{title}</h2>
      <p className="stage-lead">{lead}</p>
      {children}
      {actions ? <div className="stage-actions">{actions}</div> : null}
    </section>
  );
}

function TaskPlan({ tasks }: { tasks: Task[] }) {
  return (
    <div className="plan-list">
      {tasks.map((task, i) => (
        <div className="plan-row" key={task.id}>
          <span className="plan-num">{String(i + 1).padStart(2, "0")}</span>
          <div>
            <div className="plan-title"><ThemeTag theme={task.theme} /><b>{task.title}</b></div>
            <p>{task.requirement}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function BaselineTable({ session }: { session: Session }) {
  return (
    <table className="mini-table">
      <thead>
        <tr><th>指标</th><th>基线值</th><th>口径</th></tr>
      </thead>
      <tbody>
        <tr><td>周末客流</td><td>{session.baseline.footfallWeekend.toLocaleString("zh-CN")} 人次</td><td>示例估算</td></tr>
        <tr><td>山脚—江堤步行</td><td>{session.baseline.walkTime} 分钟</td><td>示例估算</td></tr>
        <tr><td>游客满意度</td><td>{session.baseline.satisfaction.toFixed(1)} / 5</td><td>示例估算</td></tr>
      </tbody>
    </table>
  );
}

function CompareTable({ session }: { session: Session }) {
  const feedback = session.feedback;
  if (!feedback) {
    return <Empty title="还没有运营反馈" note="先记录一组实际值，再判断是假设错、执行差，还是外部变化。" />;
  }
  return (
    <div className="compare-list">
      <div className="compare-row">
        <span>周末客流</span>
        <b>{session.baseline.footfallWeekend.toLocaleString("zh-CN")} → {feedback.actualFootfall.toLocaleString("zh-CN")}</b>
        <em>{feedback.footDeltaPct >= 0 ? "+" : ""}{feedback.footDeltaPct.toFixed(1)}%</em>
      </div>
      <div className="compare-row">
        <span>山脚—江堤步行</span>
        <b>{session.baseline.walkTime} → {feedback.actualWalkTime} 分钟</b>
        <em>{feedback.walkDelta >= 0 ? "+" : ""}{feedback.walkDelta} 分钟</em>
      </div>
      <div className="compare-row">
        <span>游客满意度</span>
        <b>{session.baseline.satisfaction.toFixed(1)} → {feedback.actualSatisfaction.toFixed(1)}</b>
        <em>{feedback.satDelta >= 0 ? "+" : ""}{feedback.satDelta.toFixed(1)}</em>
      </div>
      <div className="verdict">
        <span className="kicker">VERDICT</span>
        <strong>{feedback.classification}</strong>
        <p>{feedback.note || "示例反馈：步行时间显著高于基线，优先回到连接任务核实。"}</p>
      </div>
    </div>
  );
}

function StagePanel({
  session,
  realRunning,
  realError,
  synthesizing,
  synthesisError,
  actions
}: {
  session: Session;
  realRunning: boolean;
  realError: string;
  synthesizing: boolean;
  synthesisError: string;
  actions: Actions;
}) {
  const done = session.tasks.filter((task) => task.state === "done").length;
  const allDone = session.tasks.every((task) => task.state === "done");
  const gaps = session.cards.filter((card) => card.status === "gap").length;
  const real = session.runMode === "real";

  if (session.state === "plan") {
    return (
      <Stage
        kicker="STAGE 04 / PLAN"
        title="先看要补什么"
        lead="五组任务，每组都要写清证据要求和可接受来源。零基础模式的第一产出是这张计划，不是建议。"
        actions={
          <>
            <Btn variant="primary" onClick={actions.realRun} disabled={realRunning}>
              运行真实研究（约束 + 连接）→
            </Btn>
            <Btn onClick={actions.approvePlan}>先用示例数据跑一遍</Btn>
            <span className="stage-note">DeepSeek · 联网搜索 · 约 1–2 分钟</span>
          </>
        }
      >
        <TaskPlan tasks={session.tasks} />
      </Stage>
    );
  }

  if (session.state === "collect") {
    const lead = real
      ? "真实 agent：DeepSeek 联网搜索，先约束后连接；约 1–2 分钟。其余主题用示例数据补齐，卡片会标明来源。"
      : "示例运行：每个任务约 0.6 秒，逐张落卡。";
    return (
      <Stage
        kicker="STAGE 05 / COLLECT"
        title="五组任务并行采集"
        lead={lead}
        actions={
          real ? (
            realError ? (
              <>
                <Btn variant="primary" onClick={actions.retryReal} disabled={realRunning}>重试真实研究 →</Btn>
                <Btn onClick={actions.useMock}>改用示例数据</Btn>
              </>
            ) : allDone ? (
              <Btn variant="primary" onClick={actions.finishCollect}>完成采集，进入审校 →</Btn>
            ) : (
              <Btn variant="primary" disabled>{realRunning ? "真实 agent 检索中…" : "等待真实 agent…"}</Btn>
            )
          ) : allDone ? (
            <Btn variant="primary" onClick={actions.finishCollect}>完成采集，进入审校 →</Btn>
          ) : (
            <Btn variant="primary" disabled>采集中…</Btn>
          )
        }
      >
        {real && realError ? (
          <div className="run-error">
            <strong>真实检索未完成</strong>
            <p>{realError}</p>
            <span>可以重试，或改用示例数据继续流程；已落卡的真实来源会保留。</span>
          </div>
        ) : null}
        {real && !realError ? (
          <p className="muted-small">
            {realRunning ? "正在检索真实来源；先约束，再连接。" : "真实检索已完成或部分完成。"}
          </p>
        ) : null}
        <div className="progress-line"><i style={{ width: (done / session.tasks.length) * 100 + "%" }} /></div>
        <div className="collect-grid">
          {session.tasks.map((task) => (
            <div className="collect-row" key={task.id}>
              <ThemeTag theme={task.theme} />
              <span>{task.title}</span>
              <em>{TASK_STATE_LABEL[task.state]}</em>
            </div>
          ))}
        </div>
      </Stage>
    );
  }

  if (session.state === "verify") {
    return (
      <Stage
        kicker="STAGE 06 / VERIFY"
        title="审校：把不能用的卡拦下来"
        lead="数字必须有来源；关键结论至少两源；冲突不取平均。缺口卡不进入采信，但会保留在缺口表。"
        actions={
          <>
            <Btn variant="primary" onClick={actions.verifyAll}>完成审校 →</Btn>
            <Btn onClick={actions.needMore}>需要补采</Btn>
          </>
        }
      >
        <div className="stat-grid">
          <div><b>{session.cards.length}</b><span>证据卡</span></div>
          <div><b>{gaps}</b><span>缺口</span></div>
          <div><b>2</b><span>多源要求</span></div>
        </div>
        <ul className="rule-list">
          <li>无源数字 → 缺口卡</li>
          <li>单一来源 → 降级并标注</li>
          <li>日期/单位/空间不匹配 → 驳回</li>
        </ul>
      </Stage>
    );
  }

  if (session.state === "synthesize") {
    const hasReal = session.cards.some((card) => card.origin === "real");
    return (
      <Stage
        kicker="STAGE 07 / SYNTHESIZE"
        title="综合：给三个选项，不给一个答案"
        lead={
          hasReal
            ? "基于真实证据卡重写三个选项；缺口不得写成结论，容量没有依据就写“待可行性研究”。"
            : "当前没有真实证据卡，使用示例建议；A3 需要先运行真实检索。"
        }
        actions={
          synthesizing ? (
            <Btn variant="primary" disabled>真实综合中…</Btn>
          ) : synthesisError ? (
            <>
              <Btn variant="primary" onClick={actions.generateBrief}>重试真实综合 →</Btn>
              <Btn onClick={actions.useSampleBrief}>用示例建议</Btn>
            </>
          ) : (
            <>
              <Btn variant="primary" onClick={actions.generateBrief}>
                {hasReal ? "生成简报（真实综合）→" : "生成简报 →"}
              </Btn>
              <Btn onClick={actions.needMore}>证据不足，回采集</Btn>
            </>
          )
        }
      >
        {synthesisError ? (
          <div className="run-error">
            <strong>真实综合未完成</strong>
            <p>{synthesisError}</p>
            <span>可以重试，或先用示例建议继续流程；真实证据卡不会丢。</span>
          </div>
        ) : null}
        <div className="option-list">
          {session.recommendations.map((item) => <OptionRow key={item.id} item={item} />)}
        </div>
      </Stage>
    );
  }

  if (session.state === "review") {
    return (
      <Stage
        kicker="STAGE 08 / HUMAN REVIEW"
        title="人审：逐条看卡"
        lead="人审不是走过场。通过后基线才会锁定；驳回会回到综合，补采会回到采集。"
        actions={
          <>
            <Btn variant="primary" onClick={actions.approveReview}>通过并发布 →</Btn>
            <Btn onClick={actions.rejectReview}>驳回</Btn>
          </>
        }
      >
        <ul className="check-list">
          <li><span>01</span>每条建议都能追到证据卡</li>
          <li><span>02</span>缺口没有被写成结论</li>
          <li><span>03</span>概念方案明确标了“概念”</li>
        </ul>
        <div className="baseline-lock">
          <span className="kicker">BASELINE PREVIEW</span>
          <BaselineTable session={session} />
        </div>
      </Stage>
    );
  }

  if (session.state === "publish") {
    return (
      <Stage
        kicker="STAGE 09 / PUBLISH"
        title="已发布，基线锁定"
        lead="没有基线，后面的反馈无法对比。现在进入实施与运营。"
        actions={<Btn variant="primary" onClick={actions.startBuild}>进入开发实施 →</Btn>}
      >
        <BaselineTable session={session} />
        <p className="muted-small">基线口径：示例估算，不是实测；A2 接入真实来源后替换。</p>
      </Stage>
    );
  }

  if (session.state === "build") {
    return (
      <Stage
        kicker="STAGE 10 / BUILD"
        title="开发实施（系统外）"
        lead="系统只收交接数据、变更记录和运营口径，不在这里做工程管理。"
        actions={<Btn variant="primary" onClick={actions.startOperate}>开始运营监测 →</Btn>}
      >
        <p className="muted-small">需要交接：建成范围、入口位置、停车/公交容量、运营主体。</p>
      </Stage>
    );
  }

  if (session.state === "operate") {
    return (
      <Stage
        kicker="STAGE 11 / OPERATE"
        title="运营监测"
        lead="按基线口径收客流、停留、消费与满意度；样本要标样本。"
        actions={<Btn variant="primary" onClick={actions.feedback}>记录运营反馈 →</Btn>}
      >
        <BaselineTable session={session} />
      </Stage>
    );
  }

  if (session.state === "deviation") {
    return (
      <Stage
        kicker="STAGE 12 / DEVIATION"
        title="偏差评估：先分类，再归因"
        lead="假设错、执行差、外部变化，处理方式不同。不要把相关当因果。"
        actions={
          <>
            <Btn variant="primary" onClick={actions.reopen}>重开研究 →</Btn>
            <Btn onClick={actions.archive}>归档</Btn>
          </>
        }
      >
        <CompareTable session={session} />
      </Stage>
    );
  }

  if (session.state === "reopen") {
    return (
      <Stage
        kicker="STAGE 13 / REOPEN"
        title="已重开"
        lead="重开不是推翻一切，而是带着新证据改范围、改假设、改任务板。"
        actions={<Btn variant="primary" onClick={actions.restart}>带着新问题回到计划 →</Btn>}
      >
        <p className="muted-small">第 {session.cycle + 1} 轮会保留旧日志，重置任务和卡片状态。</p>
      </Stage>
    );
  }

  if (session.state === "archive") {
    return (
      <Stage
        kicker="STAGE 14 / ARCHIVE"
        title="已归档"
        lead="基线、证据、结论和变更一起归档；有新问题再重开。"
        actions={<Link to="/" className="btn ghost">回到研究台 →</Link>}
      >
        <p className="muted-small">归档包：{session.cards.length} 张证据卡 · {session.recommendations.length} 个选项 · 第 {session.cycle} 轮。</p>
      </Stage>
    );
  }

  return (
    <Stage kicker="STAGE 01–03 / SETUP" title="准备研究" lead="问题、澄清和范围校核已经在新建流程完成。">
      <p className="muted-small">回到计划继续。</p>
    </Stage>
  );
}

function OptionRow({ item }: { item: Recommendation }) {
  return (
    <div className={"option-row tone-" + (item.tone === "推荐" ? "good" : item.tone === "谨慎" ? "careful" : "neutral")}>
      <div className="option-top">
        <span className="option-tone">{item.tone}</span>
        <b>{item.title}</b>
        <em>{item.phase}</em>
      </div>
      <p>{item.summary}</p>
      <div className="option-meta"><span>容量：{item.capacity}</span><span>证据 {item.evidenceIds.length} 张</span></div>
    </div>
  );
}

function EvidenceList({ cards, onOpen }: { cards: EvidenceCard[]; onOpen: (card: EvidenceCard) => void }) {
  return (
    <div className="evidence-list">
      {cards.map((card) => (
        <article
          key={card.id}
          className={"evidence-card " + (card.status === "gap" ? "is-gap" : "")}
          onClick={() => onOpen(card)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onOpen(card);
            }
          }}
          role="button"
          tabIndex={0}
        >
          <div className="evidence-top">
            <ThemeTag theme={card.theme} />
            <div className="badge-row">
              <StatusBadge status={card.status} />
              <ReviewBadge review={card.review} />
              <span className={"origin-badge " + (card.origin === "real" ? "real" : "")}>
                {card.origin === "real" ? "真实" : "示例"}
              </span>
            </div>
          </div>
          <p className="evidence-claim">{card.claim}</p>
          {card.value ? (
            <p className="evidence-value">{card.value}<small>{card.unit}</small></p>
          ) : null}
          <div className="evidence-meta">
            {card.source ? (
              <a
                href={card.source.url}
                target="_blank"
                rel="noreferrer"
                onClick={(event) => event.stopPropagation()}
              >
                {card.source.publisher}{card.source.date ? " · " + card.source.date : ""}
              </a>
            ) : (
              <span>无来源 · 进缺口表</span>
            )}
            <span className={"confidence conf-" + card.confidence}>{card.confidence === "high" ? "高置信" : card.confidence === "medium" ? "中置信" : "低置信"}</span>
          </div>
        </article>
      ))}
    </div>
  );
}

function BriefPanel({ session, cards }: { session: Session; cards: EvidenceCard[] }) {
  const gaps = cards.filter((card) => card.status === "gap");
  const canBrief = ["synthesize", "review", "publish", "build", "operate", "deviation", "reopen", "archive"].includes(session.state);
  const showOptions = canBrief && session.recommendations.length > 0;
  return (
    <div className="brief-panel">
      <div className="brief-head">
        <p className="panel-title">简报</p>
        <span className="brief-state">{canBrief ? "可查看" : "待综合"}</span>
      </div>
      <h3>{showOptions ? "三个选项，不是一个答案。" : "综合后生成。"}</h3>
      {session.synthesisMode === "real" ? (
        <p className="muted-small">证据与建议均来自真实检索与综合。</p>
      ) : session.runMode === "real" ? (
        <p className="muted-small">证据来自真实检索；建议为示例综合。</p>
      ) : null}
      {showOptions ? (
        <div className="brief-options">
          {session.recommendations.map((item) => (
            <div className="brief-option" key={item.id}>
              <span className={"brief-tone " + (item.tone === "推荐" ? "good" : item.tone === "谨慎" ? "careful" : "neutral")}>{item.tone}</span>
              <b>{item.title}</b>
              <p>{item.summary}</p>
            </div>
          ))}
        </div>
      ) : (
        <p className="muted-small">审校完成后，综合 agent 会把证据卡收成三个选项。</p>
      )}

      <div className="brief-block">
        <div className="brief-block-head"><p className="panel-title">缺口</p><span>{gaps.length}</span></div>
        <ul className="gap-list">
          {gaps.slice(0, 4).map((gap) => <li key={gap.id}>{gap.claim}</li>)}
          {gaps.length > 4 ? <li>还有 {gaps.length - 4} 项…</li> : null}
        </ul>
      </div>

      <div className="brief-block change-box">
        <p className="panel-title">什么会改变判断</p>
        <ul>
          <li>生态红线与权属：若山体大部分不可建设，选项 3 直接出局。</li>
          <li>步行实测：若山脚到江堤超过 20 分钟，连接假设失败。</li>
          <li>客流与消费：若外溢不到江边，山对江的带动不成立。</li>
        </ul>
      </div>

      {canBrief ? (
        <Link to={"/s/" + session.id + "/brief"} className="btn ghost small">打开完整简报 →</Link>
      ) : (
        <span className="btn ghost small disabled">打开完整简报 →</span>
      )}
    </div>
  );
}

function CardDrawer({ card, onClose }: { card: EvidenceCard; onClose: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true">
        <div className="drawer-head">
          <ThemeTag theme={card.theme} />
          <button className="icon-btn" onClick={onClose} aria-label="关闭">×</button>
        </div>
        <h3>{card.claim}</h3>
        {card.value ? <p className="drawer-value">{card.value}<small>{card.unit}</small></p> : null}
        <div className="badge-row">
          <StatusBadge status={card.status} />
          <ReviewBadge review={card.review} />
          <span className={"confidence conf-" + card.confidence}>{card.confidence === "high" ? "高置信" : card.confidence === "medium" ? "中置信" : "低置信"}</span>
        </div>
        <dl className="drawer-meta">
          <div><dt>来源</dt><dd>{card.source ? <a href={card.source.url} target="_blank" rel="noreferrer">{card.source.title}</a> : "未取得"}</dd></div>
          <div><dt>发布</dt><dd>{card.source ? card.source.publisher + " · " + card.source.date : "—"}</dd></div>
          <div><dt>局限</dt><dd>{card.limitations ?? "—"}</dd></div>
          <div><dt>用途</dt><dd>{card.status === "gap" ? "进入缺口表，不进入结论" : "可进入建议的证据链"}</dd></div>
        </dl>
        <div className="drawer-note">
          <p className="panel-title">状态规则</p>
          <p>公开资料不等于正确；估算必须标注；缺口不补成事实；概念方案不冒充规划。</p>
        </div>
      </aside>
    </div>
  );
}
