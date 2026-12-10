import { useState } from "react";
import { transition } from "../machine";
import { Link, navigate } from "../router";
import { useStore } from "../store";
import { Btn, Kicker, StateBadge } from "../ui";

function classify(walkDelta: number, footDeltaPct: number, satDelta: number): string {
  if (walkDelta > 5) return "连接假设失败：步行时间显著高于基线";
  if (footDeltaPct < -20) return "引流不足：客流低于基线 20%";
  if (satDelta < -0.3) return "体验问题：满意度下降";
  return "在阈值内：暂不需要重开";
}

export function FeedbackPage({ id }: { id: string }) {
  const { get, update } = useStore();
  const session = get(id);
  const [footfall, setFootfall] = useState<number>(session?.feedback?.actualFootfall ?? 1100);
  const [walk, setWalk] = useState<number>(session?.feedback?.actualWalkTime ?? 22);
  const [satisfaction, setSatisfaction] = useState<number>(session?.feedback?.actualSatisfaction ?? 3.8);
  const [note, setNote] = useState<string>(session?.feedback?.note ?? "示例反馈：步行时间显著高于基线，优先回到连接任务核实。");

  if (!session) {
    return (
      <div className="center-state">
        <p className="kicker">SESSION NOT FOUND</p>
        <h1>找不到这次研究</h1>
        <Link to="/" className="btn ghost">← 返回研究台</Link>
      </div>
    );
  }

  if (session.state !== "operate" && session.state !== "deviation") {
    return (
      <div className="center-state">
        <p className="kicker">FEEDBACK NOT OPEN</p>
        <h1>还没有进入运营监测</h1>
        <p>先走完发布与实施，再记录反馈。</p>
        <Link to={"/s/" + session.id} className="btn ghost">← 回到研究台</Link>
      </div>
    );
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const walkDelta = walk - session.baseline.walkTime;
    const footDeltaPct = ((footfall - session.baseline.footfallWeekend) / session.baseline.footfallWeekend) * 100;
    const satDelta = satisfaction - session.baseline.satisfaction;
    const classification = classify(walkDelta, footDeltaPct, satDelta);
    update(id, (current) => ({
      ...current,
      state: transition(current.state, "EVALUATE"),
      feedback: {
        actualFootfall: footfall,
        actualWalkTime: walk,
        actualSatisfaction: satisfaction,
        note,
        submittedAt: new Date().toISOString(),
        walkDelta,
        footDeltaPct,
        satDelta,
        classification
      },
      log: [...current.log, { at: new Date().toISOString(), label: "运营反馈", detail: classification }]
    }));
    navigate("/s/" + id);
  };

  return (
    <div className="feedback-page">
      <div className="feedback-head">
        <div>
          <Link to={"/s/" + session.id} className="back-link">← 回到研究台</Link>
          <Kicker>FEEDBACK / 003</Kicker>
          <h1>把实际值，<br /><em>放回基线旁边。</em></h1>
          <p className="lede">反馈不是打分，是校准假设。先看偏差，再分类：假设错、执行差，还是外部变化。</p>
        </div>
        <div className="feedback-state"><StateBadge state={session.state} /><span>{session.place}</span></div>
      </div>

      <div className="feedback-grid">
        <form className="feedback-form" onSubmit={submit}>
          <label className="field">
            <span>周末客流（人次）</span>
            <input type="number" min={0} value={footfall} onChange={(event) => setFootfall(Number(event.target.value))} />
            <small>基线：{session.baseline.footfallWeekend.toLocaleString("zh-CN")} 人次</small>
          </label>
          <label className="field">
            <span>山脚—江堤步行（分钟）</span>
            <input type="number" min={0} value={walk} onChange={(event) => setWalk(Number(event.target.value))} />
            <small>基线：{session.baseline.walkTime} 分钟</small>
          </label>
          <label className="field">
            <span>游客满意度（/5）</span>
            <input type="number" min={0} max={5} step={0.1} value={satisfaction} onChange={(event) => setSatisfaction(Number(event.target.value))} />
            <small>基线：{session.baseline.satisfaction.toFixed(1)}</small>
          </label>
          <label className="field">
            <span>备注</span>
            <textarea rows={3} value={note} onChange={(event) => setNote(event.target.value)} />
          </label>
          <div className="submit-row">
            <button type="button" className="btn ghost small" onClick={() => { setFootfall(1100); setWalk(22); setSatisfaction(3.8); }}>
              用示例值
            </button>
            <Btn variant="primary" type="submit">评估偏差 →</Btn>
          </div>
        </form>

        <aside className="feedback-aside">
          <div className="feedback-card">
            <p className="panel-title">当前基线</p>
            <ul>
              <li><span>周末客流</span><b>{session.baseline.footfallWeekend.toLocaleString("zh-CN")} 人次</b></li>
              <li><span>山脚—江堤</span><b>{session.baseline.walkTime} 分钟</b></li>
              <li><span>满意度</span><b>{session.baseline.satisfaction.toFixed(1)} / 5</b></li>
            </ul>
            <p className="muted-small">{session.baseline.note}</p>
          </div>
          <div className="feedback-card">
            <p className="panel-title">分类规则</p>
            <ul className="rule-list">
              <li>步行 +5 分钟以上 → 连接假设失败</li>
              <li>客流 −20% 以上 → 引流不足</li>
              <li>满意度 −0.3 以上 → 体验问题</li>
              <li>否则 → 在阈值内</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
