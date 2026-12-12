"use client";
import { useEffect, useState, useRef } from "react";
import {
  ShieldCheck,
  Route,
  Trees,
  Store,
  MessagesSquare,
  FileCheck2,
  ScanSearch,
  ChartNoAxesCombined,
  Box,
  ChevronRight,
  CloudCheck,
  History,
  Upload,
  Download,
  Settings2,
  BookOpen,
  FlaskConical,
  FileCode2,
  Copy,
  Maximize2,
  Minimize2,
  Play,
  ArrowUp,
  Plus,
  X,
  Menu,
  Save,
  ArrowUpRight,
  Trash2,
  UserRound,
  RotateCcw,
  Check,
  SlidersHorizontal,
  FolderInput,
  SquarePen,
} from "lucide-react";
import {
  agents,
  configSchema,
  testCase,
  type Config,
  type Run,
  type Workspace,
  type Agent,
} from "@/src/agent-studio/training";
import { Accounts } from "./accounts";
import { Appearance, ThemeButton } from "./theme";
import { Terrain } from "./terrain";
import "./studio.css";

const icons = [
  ShieldCheck,
  Route,
  Trees,
  Store,
  MessagesSquare,
  FileCheck2,
  ScanSearch,
  ChartNoAxesCombined,
  Box,
];
const tabs = ["技能配置", "知识与来源", "评测集", "版本记录"];
const tabIcons = [SlidersHorizontal, BookOpen, FlaskConical, History];
const when = (date: string) =>
  new Date(date).toLocaleString("zh-CN", { hour12: false });
import { PersonalModel } from "./personal-model";
import type { Personal, Member } from "@/src/agent-studio/personal";
type Result = { state: Workspace };
async function request(id: string, body?: object): Promise<Result> {
  const res = await fetch(
    "/agent-studio/api?id=" + id,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, ...body }),
        }
      : { cache: "no-store" },
  );
  if (!res.ok)
    throw new Error(
      (await res.json().catch(() => null))?.error ||
        "无法访问训练服务，请重试。",
    );
  return res.json();
}
function download(agent: Agent, config: Config) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify({ id: agent[0], config }, null, 2)], {
      type: "application/json",
    }),
  );
  link.download = agent[0] + "-skill.json";
  link.click();
  URL.revokeObjectURL(link.href);
}
export default function Studio() {
  return (
    <Appearance>
      <Accounts>
        {(user, controls) => (
          <Training key={user.id} user={user} controls={controls} />
        )}
      </Accounts>
    </Appearance>
  );
}
function Training({
  user,
  controls,
}: {
  user: Member;
  controls: React.ReactNode;
}) {
  const [profile, configure] = useState<Personal | null>(null);
  const [index, select] = useState(() =>
    user.admin ? 0 : agents.findIndex(([id]) => user.grants.includes(id)),
  );
  const [open, setOpen] = useState(false);
  const [dirty, mark] = useState(false);
  const [busy, lock] = useState(false);
  const agent = agents[index];
  const Icon = icons[index];
  const sidebar = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    const wide = window.matchMedia("(min-width: 901px)");
    const hide = () => setOpen(false);
    wide.addEventListener("change", hide);
    sidebar.current
      ?.querySelector<HTMLButtonElement>('button[aria-current="true"]')
      ?.focus();
    return () => {
      wide.removeEventListener("change", hide);
      document.querySelector<HTMLButtonElement>(".training .mobile")?.focus();
    };
  }, [open]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  return (
    <div
      className="training"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          setOpen(false);
        }
      }}
    >
      <a hidden={open} className="skip" href="#training-workspace">
        跳至训练工作区
      </a>
      {open && (
        <button
          className="shade"
          aria-label="收起导航"
          onClick={() => setOpen(false)}
        />
      )}
      <aside ref={sidebar} className={open ? "shown" : ""}>
        <div className="wordmark">湘江数据代理训练台</div>
        <nav aria-label="专业 Agent">
          {agents.map(([id, name], i) => {
            if (!user.admin && !user.grants.includes(id)) return null;
            const Symbol = icons[i];
            return (
              <div key={id}>
                {(i === 0 ||
                  i === 5 ||
                  (!user.admin &&
                    !agents
                      .slice(i < 5 ? 0 : 5, i)
                      .some(([key]) => user.grants.includes(key)))) && (
                  <div className="groupName">
                    {i === 0 ? "数据采集" : "研究分析"}
                  </div>
                )}
                <button
                  aria-current={index === i}
                  disabled={busy}
                  onClick={() => {
                    if (
                      index !== i &&
                      (!dirty || confirm("切换会丢弃未保存的修改，继续吗？"))
                    ) {
                      select(i);
                      mark(false);
                    }
                    setOpen(false);
                  }}
                >
                  <Symbol />
                  {name} Agent{i === index && <i />}
                </button>
              </div>
            );
          })}
        </nav>
        <div className="sidefoot">{controls}</div>
      </aside>
      <main id="training-workspace" tabIndex={-1} inert={open}>
        <WorkspaceView
          key={agent[0]}
          {...{
            agent,
            Icon,
            dirty,
            mark,
            busy,
            lock,
            profile,
            configure,
            user,
          }}
          menu={() => setOpen(true)}
        />
      </main>
    </div>
  );
}
function WorkspaceView({
  agent,
  Icon,
  dirty,
  mark,
  busy,
  lock,
  menu,
  profile,
  configure,
  user,
}: {
  user: Member;
  profile: Personal | null;
  configure: (profile: Personal | null) => void;
  agent: Agent;
  Icon: typeof ShieldCheck;
  dirty: boolean;
  mark: (v: boolean) => void;
  busy: boolean;
  lock: (v: boolean) => void;
  menu: () => void;
}) {
  const [id, name, summary] = agent;
  const [state, setState] = useState<Workspace>();
  const model = profile?.model;
  const mode = profile ? "model" : "local";
  const [tab, show] = useState(0);
  const [dialog, modal] = useState("");
  const [expanded, expand] = useState(false);
  const [prompt, ask] = useState("");
  const [selected, choose] = useState("");
  const [message, notify] = useState("");
  const [error, fail] = useState("");
  const [working, work] = useState("");
  const [editing, edit] = useState(-1);
  const [fileBody, loadBody] = useState("");
  const [draftNote, note] = useState("");

  const highlight = useRef<HTMLPreElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let ignore = false;
    request(id)
      .then((result) => {
        if (!ignore) {
          setState(result.state);
        }
      })
      .catch((e) => {
        if (!ignore) fail(e.message);
      });
    return () => {
      ignore = true;
    };
  }, [id]);
  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => notify(""), 2600);
      return () => clearTimeout(timer);
    }
  }, [message]);
  useEffect(() => {
    if (dialog) dialogRef.current?.showModal();
    else dialogRef.current?.close();
  }, [dialog]);
  useEffect(() => {
    if (!state || dirty || busy || dialog) return;
    let stopped = false;
    const refresh = async () => {
      if (document.hidden) return;
      try {
        const result = await request(id);
        if (!stopped && result.state.revision > state.revision)
          setState(result.state);
      } catch (e) {
        if (!stopped) fail((e as Error).message);
      }
    };
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [id, state, dirty, busy, dialog]);
  if (!state)
    return (
      <div className="loading">
        {error || "正在载入训练台…"}
        {error && <button onClick={() => location.reload()}>重新载入</button>}
      </div>
    );
  const current = state;
  const draft = state.draft;
  const run = state.runs.find((r) => r.id === selected);
  const batch = state.runs.find((r) => r.batch)?.batch;
  const results = batch ? state.runs.filter((r) => r.batch === batch) : [];
  function change(patch: Partial<Config>) {
    setState({ ...current, draft: { ...draft, ...patch } });
    mark(true);
  }
  function close() {
    modal("");
    fail("");
    edit(-1);
    loadBody("");
    note("");
  }
  async function send(action: string, extra: object = {}) {
    if (busy) return;
    if (
      action === "batch" &&
      profile &&
      !confirm(
        "将使用你的个人 Key 调用 " + draft.cases.length + " 次模型，继续吗？",
      )
    )
      return;
    lock(true);
    work(action);
    fail("");
    try {
      let data = current;
      if (dirty || action === "save") {
        data = (
          await request(id, {
            account: user.id,
            action: "save",
            revision: data.revision,
            config: draft,
          })
        ).state;
        setState(data);
        mark(false);
      }
      if (action !== "save") {
        data = (
          await request(id, {
            account: user.id,
            action,
            revision: data.revision,
            ...(["run", "batch"].includes(action)
              ? { mode, personal: profile ?? undefined }
              : {}),
            ...extra,
          })
        ).state;
        setState(data);
      }
      if (action === "run") {
        choose(data.runs[0].id);
        ask("");
      } else if (action === "batch") {
        choose(data.runs[0].id);
        notify("评测完成");
      } else
        notify(
          (
            {
              save: "草稿已保存",
              activate: "已切换发布版本",
              publish: "已发布到团队工作区",
              review: "标注已保存",
            } as Record<string, string>
          )[action],
        );
      close();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      work("");
      lock(false);
    }
  }
  function selectRun(r: Run) {
    choose(r.id);
    close();
    expand(false);
  }
  function openItem(title: string, i = -1) {
    edit(i);
    loadBody(draft.knowledge[i]?.body || "");
    modal(title);
  }
  function question(text: string) {
    ask(text);
    input.current?.focus();
  }
  async function importFile(file: File) {
    try {
      const parsed = JSON.parse(await file.text());
      const config = configSchema.parse(parsed.config);
      if (parsed.id !== id) throw Error();
      if (confirm("将导入的配置载入当前草稿？保存后生效。")) {
        change(config);
        close();
      }
    } catch {
      fail("请选用本 Agent 导出的有效 JSON 文件。");
    }
  }
  const status = (
    <span className="saveState" role="status">
      <CloudCheck />
      {dirty ? "有未保存修改" : "草稿已保存"}
    </span>
  );
  const problem = error && (
    <div role="alert">
      {error}
      <button aria-label="关闭提示" onClick={() => fail("")}>
        <X />
      </button>
    </div>
  );
  function applyReview(record: Run) {
    const example =
      "\n\n# 人工校正案例\n问题：" +
      record.question +
      "\n参考意见：" +
      record.note;
    if (draft.skill.includes(example)) return notify("已包含该案例");
    if (draft.skill.length + example.length > 16000)
      return fail("技能超出 16000 字符，请先精简内容。");
    change({ skill: draft.skill + example });
    show(0);
    notify("案例已加入 Skill 草稿");
  }
  const caseItem = draft.cases[editing];
  const material = draft.knowledge[editing];
  return (
    <>
      <header>
        <button className="mobile" aria-label="打开导航" onClick={menu}>
          <Menu />
        </button>
        <span className="crumb">团队工作区</span>
        <ChevronRight />
        <strong>{name} Agent</strong>
        <div className="grow" />
        {status}
        <ThemeButton />
        <button
          className="outline"
          disabled={busy}
          onClick={() => send("save")}
        >
          <Save />
          保存草稿
        </button>
        {user.admin && (
          <button
            className="primary"
            disabled={busy}
            onClick={() => modal("发布版本")}
          >
            <Upload />
            发布版本
          </button>
        )}
      </header>
      {!dialog && problem}
      <div className="desk">
        <div className="headline">
          <div className="avatar">
            <Icon />
          </div>
          <div>
            <h1>
              {name} Agent{" "}
              <small>{state.active ? "已发布 v" + state.active : "草稿"}</small>
            </h1>
            <p>{summary}</p>
          </div>
          <div className="grow" />
          <button
            className="outline"
            disabled={busy}
            onClick={() => modal("调试设置")}
          >
            <Settings2 />
            个人模型
          </button>
          {user.admin && (
            <button
              className="owner"
              disabled={busy}
              onClick={() => modal("工作区设置")}
            >
              <UserRound />
              {draft.owner || "负责人备注"}
            </button>
          )}
        </div>
        <div className="tabs">
          {tabs.map((label, i) => {
            const Symbol = tabIcons[i];
            return (
              <button
                key={label}
                aria-pressed={tab === i}
                onClick={() => {
                  show(i);
                  expand(false);
                }}
              >
                <Symbol />
                {label}
              </button>
            );
          })}
        </div>
        <div className={"panes " + (expanded ? "wide" : "")}>
          <section className="panel left">
            {tab === 0 ? (
              <>
                <div className="bar">
                  <FileCode2 />
                  <strong translate="no">SKILL.md</strong>
                  <div className="grow" />
                  <button
                    aria-label="复制技能"
                    title="复制技能"
                    onClick={() =>
                      navigator.clipboard
                        .writeText(draft.skill)
                        .then(() => notify("已复制技能"))
                        .catch(() => fail("请在编辑器中手动复制。"))
                    }
                  >
                    <Copy />
                  </button>
                  <button
                    aria-label={expanded ? "收起" : "展开编辑器"}
                    onClick={() => expand(!expanded)}
                  >
                    {expanded ? <Minimize2 /> : <Maximize2 />}
                  </button>
                </div>
                <div className="code">
                  <pre aria-hidden ref={highlight}>
                    {draft.skill.split("\n").map((line, i) => (
                      <span
                        key={i}
                        data-line={i + 1}
                        className={line.startsWith("#") ? "heading" : ""}
                      >
                        {line || "\u200b"}
                      </span>
                    ))}
                  </pre>
                  <textarea
                    name="skill"
                    autoComplete="off"
                    aria-label="技能编辑器"
                    readOnly={busy}
                    spellCheck={false}
                    maxLength={16000}
                    value={draft.skill}
                    onChange={(e) => change({ skill: e.target.value })}
                    onScroll={(e) => {
                      if (highlight.current)
                        highlight.current.scrollTop = e.currentTarget.scrollTop;
                    }}
                  />
                </div>
                <footer>
                  <span>Markdown</span>
                  <span>{draft.skill.length.toLocaleString()} 字符</span>
                  <div className="grow" />
                  <button disabled={busy} onClick={() => modal("导入与导出")}>
                    <FolderInput />
                    导入 / 导出
                  </button>
                </footer>
              </>
            ) : (
              <div className="scroll">
                {tab === 1 && (
                  <>
                    <div className="row">
                      <h2>知识与来源</h2>
                      <button
                        className="outline"
                        disabled={busy}
                        onClick={() => openItem("编辑资料")}
                      >
                        <Plus />
                        添加资料
                      </button>
                    </div>
                    <p>
                      粘贴原文或导入
                      TXT、Markdown。链接仅用于溯源，检索使用正文。
                    </p>
                    <label className="toggle">
                      <input
                        type="checkbox"
                        name="retrieval"
                        checked={draft.retrieval}
                        disabled={busy}
                        onChange={(e) =>
                          change({ retrieval: e.target.checked })
                        }
                      />
                      调试与评测时检索知识库
                    </label>
                    {draft.knowledge.map((m, i) => (
                      <article key={i}>
                        <div className="row">
                          <b>{m.title}</b>
                          <button
                            disabled={busy}
                            aria-label="编辑资料"
                            onClick={() => openItem("编辑资料", i)}
                          >
                            <SquarePen />
                          </button>
                          <button
                            disabled={busy}
                            aria-label="删除资料"
                            onClick={() => {
                              if (confirm("从草稿移除该资料？"))
                                change({
                                  knowledge: draft.knowledge.filter(
                                    (_, j) => j !== i,
                                  ),
                                });
                            }}
                          >
                            <Trash2 />
                          </button>
                        </div>
                        {m.url && (
                          <a target="_blank" rel="noreferrer" href={m.url}>
                            {m.url}
                          </a>
                        )}
                        <p>{m.body.slice(0, 160) || "仅来源链接"}</p>
                      </article>
                    ))}
                    {!draft.knowledge.length && (
                      <div className="empty">还没有资料</div>
                    )}
                  </>
                )}
                {tab === 2 && (
                  <>
                    <div className="row">
                      <h2>评测集 · {draft.cases.length}</h2>
                      <button
                        className="outline"
                        disabled={busy}
                        onClick={() => openItem("编辑评测题")}
                      >
                        <Plus />
                        添加题目
                      </button>
                    </div>
                    <p>
                      逐字检查必含词与禁用词。预置题是示例，运行前请按实际材料调整。关键词通过率仅反映规则匹配。
                    </p>
                    <button
                      className="primary"
                      disabled={busy || !draft.cases.length}
                      onClick={() => send("batch")}
                    >
                      <Play />
                      {working === "batch" ? "评测中…" : "批量评测"} ·{" "}
                      {mode === "local" ? "本地检索" : model}
                    </button>
                    {results.length > 0 && (
                      <article>
                        <b>
                          上次评测 ·{" "}
                          {results.filter((r) => r.grade?.pass).length}/
                          {results.length} 通过
                        </b>
                        <p>
                          {results[0].mode} · {when(results[0].date)} ·{" "}
                          {results[0].version}
                        </p>
                        {results.map((r) => (
                          <button
                            className="caseResult"
                            key={r.id}
                            onClick={() => selectRun(r)}
                          >
                            {r.error
                              ? "出错"
                              : r.grade?.pass
                                ? "通过"
                                : "未通过"}{" "}
                            · {r.question}
                            <ArrowUpRight />
                          </button>
                        ))}
                      </article>
                    )}
                    {draft.cases.map((item, i) => (
                      <article key={i}>
                        <div className="row">
                          <b>{item.question}</b>
                          <button
                            disabled={busy}
                            aria-label="编辑评测题"
                            onClick={() => openItem("编辑评测题", i)}
                          >
                            <SquarePen />
                          </button>
                          <button
                            disabled={busy}
                            aria-label="删除评测题"
                            onClick={() => {
                              if (confirm("从草稿删除该题？"))
                                change({
                                  cases: draft.cases.filter((_, j) => i !== j),
                                });
                            }}
                          >
                            <Trash2 />
                          </button>
                        </div>
                        <p>
                          必含 · {item.required || "无"}　禁用 ·{" "}
                          {item.forbidden || "无"}
                        </p>
                      </article>
                    ))}
                  </>
                )}
                {tab === 3 && (
                  <>
                    <h2>版本记录</h2>
                    <p>发布版本供团队调用。调试始终使用草稿。</p>
                    {!state.versions.length && (
                      <div className="empty">尚未发布版本</div>
                    )}
                    {state.versions.map((v) => (
                      <article key={v.id}>
                        <div className="row">
                          <b>
                            v{v.id} {v.id === state.active && " · 当前发布"}
                          </b>
                          <button
                            disabled={busy}
                            onClick={() => download(agent, v.config)}
                          >
                            <Download />
                            导出
                          </button>
                        </div>
                        <p>
                          {when(v.date)} · {v.config.owner || "未分配"}
                        </p>
                        {v.note}
                        <details>
                          <summary>查看配置</summary>
                          <pre>{v.config.skill}</pre>
                          <p>
                            {v.config.knowledge.length} 份资料 ·{" "}
                            {v.config.cases.length} 道题
                          </p>
                          <b>与草稿对比</b>
                          <p>
                            {(
                              [
                                "skill",
                                "owner",
                                "knowledge",
                                "cases",
                                "retrieval",
                              ] as const
                            )
                              .map((key, index) =>
                                JSON.stringify(v.config[key]) ===
                                JSON.stringify(draft[key])
                                  ? ""
                                  : [
                                      "技能正文",
                                      "负责人",
                                      "知识与来源",
                                      "评测集",
                                      "检索开关",
                                    ][index],
                              )
                              .filter(Boolean)
                              .join("、") || "全部一致"}
                          </p>
                        </details>
                        <div className="row">
                          <button
                            disabled={busy}
                            onClick={() => {
                              if (confirm("覆盖当前草稿？保存后生效。")) {
                                change(v.config);
                                show(0);
                              }
                            }}
                          >
                            <RotateCcw />
                            恢复到草稿
                          </button>
                          {user.admin && v.id !== state.active && (
                            <button
                              disabled={busy}
                              onClick={() => {
                                if (confirm("将发布版本切换到 v" + v.id + "？"))
                                  send("activate", { version: v.id });
                              }}
                            >
                              切换到此版本
                            </button>
                          )}
                        </div>
                      </article>
                    ))}
                  </>
                )}
              </div>
            )}
          </section>
          {!expanded && (
            <section className="panel right">
              <div className="bar">
                <Play />
                <strong>调试预览</strong>
                <div className="grow" />
                <button
                  title="执行记录"
                  aria-label="执行记录"
                  disabled={busy}
                  onClick={() => modal("执行记录")}
                >
                  <History />
                </button>
                <button
                  title="调试设置"
                  aria-label="调试设置"
                  disabled={busy}
                  onClick={() => modal("调试设置")}
                >
                  <Settings2 />
                </button>
              </div>
              {working === "run" || working === "batch" ? (
                <div role="status" className="welcome">
                  <Terrain />
                  正在{working === "batch" ? "评测" : "调试"}…
                </div>
              ) : run ? (
                <div className="scroll output">
                  <div className="row">
                    <small>
                      {run.author} · {when(run.date)}
                    </small>
                    <button onClick={() => choose("")}>
                      <Plus />
                      新调试
                    </button>
                  </div>
                  <div className="bubble">{run.question}</div>
                  <b>
                    {run.mode} · {run.version}
                  </b>
                  <pre>{run.error || run.answer}</pre>
                  {run.grade && (
                    <p>
                      {run.grade.pass ? "关键词检查通过" : "未通过"}{" "}
                      {run.grade.missing.length > 0 &&
                        "缺少 " + run.grade.missing.join("、")}{" "}
                      {run.grade.violations.length > 0 &&
                        "命中禁用词 " + run.grade.violations.join("、")}
                    </p>
                  )}
                  <details>
                    <summary>命中片段 · {run.hits.length}</summary>
                    {run.hits.map((hit, i) => (
                      <article key={i}>
                        {hit.url ? (
                          <a target="_blank" rel="noreferrer" href={hit.url}>
                            {hit.title}
                          </a>
                        ) : (
                          hit.title
                        )}
                        <p>{hit.excerpt}</p>
                      </article>
                    ))}
                  </details>
                  {run.note && (
                    <>
                      <p>标注 · {run.note}</p>
                      <button
                        className="outline"
                        disabled={busy}
                        onClick={() => applyReview(run)}
                      >
                        <Plus />
                        加入 Skill 草稿
                      </button>
                    </>
                  )}
                  <div className="row">
                    <button
                      disabled={busy}
                      onClick={() => question(run.question)}
                    >
                      <RotateCcw />
                      重试问题
                    </button>
                    {run.error && run.mode !== "本地检索" && (
                      <button
                        disabled={busy}
                        className="outline"
                        onClick={() => modal("调试设置")}
                      >
                        <Settings2 />
                        检查模型设置
                      </button>
                    )}
                    {!run.error && (
                      <button
                        disabled={busy}
                        className="outline"
                        onClick={() => modal("人工标注")}
                      >
                        <SquarePen />
                        {run.review || "标注结果"}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="welcome">
                  <Terrain />
                  <h2>调试{name} Agent</h2>
                  <p>选择示例，或输入自己的研究问题</p>
                  {agent.slice(6, 8).map((q) => (
                    <button
                      className="sample"
                      disabled={busy}
                      key={q}
                      onClick={() => question(q)}
                    >
                      {q}
                      <ArrowUpRight />
                    </button>
                  ))}
                </div>
              )}
              <div className="composer">
                <textarea
                  ref={input}
                  readOnly={busy}
                  value={prompt}
                  maxLength={800}
                  onChange={(e) => ask(e.target.value)}
                  placeholder="输入研究问题…"
                  name="question"
                  autoComplete="off"
                  aria-label="测试问题"
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      if (prompt.trim()) send("run", { question: prompt });
                    }
                  }}
                />
                <div className="row">
                  <button disabled={busy} onClick={() => modal("调试设置")}>
                    <i className="statusdot" />
                    {mode === "local" ? "本地检索" : model}
                    <ChevronRight />
                  </button>
                  <button
                    className="primary send"
                    aria-label="发送"
                    disabled={busy || !prompt.trim()}
                    onClick={() => send("run", { question: prompt })}
                  >
                    <ArrowUp />
                  </button>
                </div>
              </div>
              <small className="hint">
                {mode === "local"
                  ? "仅检索知识库 · 运行 Skill 需切换到模型模式"
                  : "使用草稿与命中资料调用模型"}
              </small>
            </section>
          )}
        </div>
      </div>
      {message && (
        <div className="toast" role="status">
          <Check />
          {message}
        </div>
      )}
      <dialog
        aria-labelledby="studio-dialog-title"
        ref={dialogRef}
        onCancel={close}
      >
        <div className="row">
          <h2 id="studio-dialog-title">{dialog}</h2>
          <button onClick={close} aria-label="关闭">
            <X />
          </button>
        </div>
        {problem}
        {dialog === "执行记录" && (
          <>
            {!state.runs.length && <p>还没有执行记录</p>}
            {state.runs.map((r) => (
              <button className="log" key={r.id} onClick={() => selectRun(r)}>
                {r.question}
                <small>
                  {r.author} · {when(r.date)} · {r.mode} ·{" "}
                  {r.batch ? "评测" : "调试"} ·{" "}
                  {r.error ? "出错" : r.review || "待标注"}
                </small>
              </button>
            ))}
          </>
        )}
        {dialog === "调试设置" && (
          <PersonalModel
            profile={profile}
            apply={(value) => {
              configure(value);
              close();
            }}
          />
        )}
        {dialog === "导入与导出" && (
          <>
            <p>配置包包含负责人、技能、资料和题库。请仅分享可授权的内容。</p>
            <button className="outline" onClick={() => download(agent, draft)}>
              <Download />
              导出当前配置
            </button>
            <label>
              导入同一方向的配置
              <input
                type="file"
                name="configuration"
                accept=".json"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) importFile(file);
                }}
              />
            </label>
          </>
        )}
        {dialog && !["调试设置", "执行记录", "导入与导出"].includes(dialog) && (
          <form
            autoComplete="off"
            key={dialog}
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const get = (field: string) =>
                String(form.get(field) || "").trim();
              if (dialog === "发布版本")
                return void send("publish", { note: draftNote });
              if (dialog === "人工标注")
                return void send("review", {
                  runId: run?.id,
                  review: get("review"),
                  note: get("note"),
                });
              if (dialog === "工作区设置") change({ owner: get("owner") });
              if (dialog === "编辑资料") {
                const knowledge = [...draft.knowledge];
                knowledge[editing < 0 ? knowledge.length : editing] = {
                  title: get("title"),
                  url: get("url"),
                  body: fileBody,
                };
                if (!configSchema.safeParse({ ...draft, knowledge }).success)
                  return fail(
                    "请填写标题、有效网址或正文。上限 50 份，每份 4 万字。",
                  );
                change({ knowledge });
              }
              if (dialog === "编辑评测题") {
                const item = testCase.safeParse({
                  question: get("question"),
                  required: get("required"),
                  forbidden: get("forbidden"),
                });
                if (!item.success || (editing < 0 && draft.cases.length >= 30))
                  return fail("请填写问题和至少一项检测词，最多 30 题。");
                const cases = [...draft.cases];
                cases[editing < 0 ? cases.length : editing] = item.data;
                change({ cases });
              }
              close();
            }}
          >
            {dialog === "工作区设置" && (
              <label>
                负责人备注（访问权限请在团队管理中分配）
                <input
                  name="owner"
                  maxLength={50}
                  defaultValue={draft.owner}
                  placeholder="输入同事姓名或昵称…"
                />
              </label>
            )}
            {dialog === "发布版本" && (
              <>
                <p>
                  保存当前草稿并发布 v{state.versions.length + 1}，包括{" "}
                  {draft.knowledge.length} 份资料和 {draft.cases.length}{" "}
                  道题。发布范围为团队工作区。
                </p>
                <label>
                  版本说明
                  <textarea
                    name="versionNote"
                    value={draftNote}
                    maxLength={1000}
                    onChange={(e) => note(e.target.value)}
                    placeholder="记录这次修改和评测情况…"
                  />
                </label>
              </>
            )}
            {dialog === "人工标注" && (
              <>
                <label>
                  评价
                  <select name="review" defaultValue={run?.review || "需修正"}>
                    <option>需修正</option>
                    <option>通过</option>
                    <option>优秀</option>
                  </select>
                </label>
                <label>
                  修正意见或参考答案
                  <textarea
                    name="note"
                    maxLength={1000}
                    defaultValue={run?.note}
                  />
                </label>
              </>
            )}
            {dialog === "编辑资料" && (
              <>
                <label>
                  资料名称
                  <input
                    required
                    name="title"
                    maxLength={120}
                    defaultValue={material?.title}
                  />
                </label>
                <label>
                  来源网址
                  <input
                    spellCheck={false}
                    type="url"
                    name="url"
                    defaultValue={material?.url}
                  />
                </label>
                <label>
                  导入文本
                  <input
                    type="file"
                    name="document"
                    accept=".txt,.md"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        if (f.size > 160000)
                          return fail("文件过大，请分段导入。");
                        loadBody(await f.text());
                      }
                    }}
                  />
                </label>
                <label>
                  原文摘录
                  <textarea
                    rows={7}
                    name="excerpt"
                    value={fileBody}
                    onChange={(e) => loadBody(e.target.value)}
                  />
                </label>
              </>
            )}
            {dialog === "编辑评测题" && (
              <>
                <label>
                  问题
                  <textarea
                    name="question"
                    required
                    maxLength={800}
                    defaultValue={caseItem?.question}
                  />
                </label>
                <label>
                  必含词（逗号分隔）
                  <input
                    name="required"
                    maxLength={500}
                    defaultValue={caseItem?.required}
                  />
                </label>
                <label>
                  禁用词（逗号分隔）
                  <input
                    name="forbidden"
                    maxLength={500}
                    defaultValue={caseItem?.forbidden}
                  />
                </label>
              </>
            )}
            <button className="primary" disabled={busy}>
              {dialog === "发布版本"
                ? "确认发布"
                : dialog === "人工标注"
                  ? "保存标注"
                  : "应用到草稿"}
            </button>
          </form>
        )}
      </dialog>
    </>
  );
}
