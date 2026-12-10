import { useState } from "react";
import { STATE_META, STATE_ORDER } from "../machine";
import { Link, navigate } from "../router";
import { useStore } from "../store";
import { Btn, Kicker } from "../ui";

export function Landing() {
  const [question, setQuestion] = useState("");
  const { sessions } = useStore();

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const value = question.trim();
    navigate("/new" + (value ? "?q=" + encodeURIComponent(value) : ""));
  };

  return (
    <div className="landing">
      <section className="hero">
        <div className="hero-badge"><span className="dot" />A3 · 任意山 · 真实检索 + 真实综合</div>
        <Kicker>RESEARCH STUDIO / 001</Kicker>
        <h1>把一座山，<br /><em>放回江与城的关系里。</em></h1>
        <p className="lede">
          输入一个问题：这座山适合发展什么、怎么发展、湘江起什么作用。研究台会把它拆成约束、资源、连接、产品、反馈五组任务，用可核验的证据卡推进，最后给出有边界的建议。
        </p>
        <form className="hero-form" onSubmit={submit}>
          <input
            className="hero-input"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder="如果要把这座山做成山江连接的城市山体公园，它适合发展什么？"
            aria-label="研究问题"
          />
          <Btn variant="primary" type="submit">开始研究 →</Btn>
        </form>
        <div className="hero-links">
          <Link to="/demo">先看示例研究</Link>
          <span>·</span>
          <Link to="/method">14 个状态怎么走</Link>
          <span>·</span>
          <span className="hero-note">A3 任意山；约束/连接真实检索，综合基于真实卡</span>
        </div>
      </section>

      <section className="flow-strip" aria-label="研究流程">
        {STATE_ORDER.map((state, i) => {
          const meta = STATE_META[state];
          return (
            <div key={state} className={"flow-step group-" + meta.group + (meta.human ? " human" : "")}>
              <i />
              <span>{String(i + 1).padStart(2, "0")}</span>
              <b>{meta.short}</b>
            </div>
          );
        })}
      </section>

      <section className="principles">
        <div className="principle">
          <p className="kicker">A / EVIDENCE FIRST</p>
          <h3>证据卡，不是聊天记录</h3>
          <p>每条结论都带来源、日期、状态和置信度。没有来源的数字进缺口表，不进结论。</p>
        </div>
        <div className="principle">
          <p className="kicker">B / THEME × CHANNEL</p>
          <h3>主题管问题，渠道管来源</h3>
          <p>约束、资源、连接、产品、反馈五个主题对“要回答什么”负责；论文、新闻、开放数据是共享的检索服务。</p>
        </div>
        <div className="principle">
          <p className="kicker">C / FEEDBACK AS CALIBRATION</p>
          <h3>反馈是校准假设</h3>
          <p>先分类再归因：假设错、执行差、外部变化。不把相关当因果，也不把运营问题甩给模型。</p>
        </div>
      </section>

      <section className="recent">
        <div className="recent-head">
          <p className="kicker">RECENT / 最近研究</p>
          <span>本地示例 · 不联网</span>
        </div>
        {sessions.length ? (
          <div className="recent-list">
            {sessions.slice(0, 4).map((session) => (
              <Link key={session.id} to={"/s/" + session.id} className="recent-row">
                <div>
                  <b>{session.place}</b>
                  <p>{session.question}</p>
                </div>
                <span className="recent-meta">{STATE_META[session.state].label} · 第 {session.cycle} 轮</span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="recent-empty">
            <p>还没有研究。先从示例走一遍流程，再输入你自己的问题。</p>
            <Link to="/demo" className="btn ghost small">打开示例研究 →</Link>
          </div>
        )}
      </section>
    </div>
  );
}
