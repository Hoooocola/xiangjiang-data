import { Link } from "../router";
import { useStore } from "../store";
import { REVIEW_LABEL, STATUS_LABEL } from "../types";
import { Kicker, StatusBadge } from "../ui";

export function BriefPage({ id }: { id: string }) {
  const { get } = useStore();
  const session = get(id);

  if (!session) {
    return (
      <div className="brief-page">
        <div className="paper">
          <p className="kicker">BRIEF NOT FOUND</p>
          <h1>找不到这份简报</h1>
          <Link to="/" className="brief-back">← 返回研究台</Link>
        </div>
      </div>
    );
  }

  const ready = ["synthesize", "review", "publish", "build", "operate", "deviation", "reopen", "archive"].includes(session.state);
  if (!ready) {
    return (
      <div className="brief-page">
        <div className="brief-topbar">
          <Link to={"/s/" + session.id} className="brief-back">← 回到研究台</Link>
        </div>
        <article className="paper">
          <div className="paper-stamp">DEMO / 草案</div>
          <p className="kicker">RESEARCH BRIEF / 001</p>
          <h1>简报尚未生成</h1>
          <p className="paper-question">先完成采集、审校和综合，再打开简报。现在打开只会看到计划，不是结论。</p>
          <Link to={"/s/" + session.id} className="brief-back">← 回到研究台继续</Link>
        </article>
      </div>
    );
  }

  const gaps = session.cards.filter((card) => card.status === "gap");
  const evidence = session.cards.filter((card) => card.status !== "gap");
  const date = new Date(session.createdAt).toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric" });
  const isPublished = ["publish", "build", "operate", "deviation", "reopen", "archive"].includes(session.state);

  return (
    <div className="brief-page">
      <div className="brief-topbar">
        <Link to={"/s/" + session.id} className="brief-back">← 回到研究台</Link>
        <button className="brief-print" onClick={() => window.print()}>打印 / 存 PDF</button>
      </div>

      <article className="paper">
        <div className="paper-stamp">
          {isPublished
            ? session.synthesisMode === "real"
              ? "真实检索 + 真实综合 · 已发布"
              : "DEMO / 已发布示例"
            : session.synthesisMode === "real"
              ? "真实检索 + 真实综合 · 草案"
              : "DEMO / 草案 · 未发布"}
        </div>
        <Kicker>RESEARCH BRIEF / 001</Kicker>
        <h1>{session.place}<br /><em>山—江关系研究简报</em></h1>
        <p className="paper-question">{session.question}</p>
        <div className="paper-meta">
          <span>{date}</span>
          <span>{session.scope}</span>
          <span>{session.intensity}</span>
          <span>{session.budget}</span>
          <span>第 {session.cycle} 轮</span>
        </div>

        <section className="paper-section">
          <h2>结论</h2>
          <p className="paper-lead">
            这不是一个“建什么”的答案，而是三个有边界的选项。当前证据更支持低干预的连接型方案；大项目需要先补红线、权属、视域与客流数据。
          </p>
          {session.synthesisMode === "real" ? (
            <p className="paper-note">
              说明：证据卡与“结论”三项均由真实联网检索/综合生成；仍为 desk research，不构成规划依据。
            </p>
          ) : session.runMode === "real" ? (
            <p className="paper-note">
              说明：证据卡来自真实联网检索；“结论”三项为示例综合，尚未基于真实卡重写。
            </p>
          ) : null}
          <div className="paper-options">
            {session.recommendations.map((item) => (
              <div className="paper-option" key={item.id}>
                <div className="paper-option-head">
                  <span className={"paper-tone " + (item.tone === "推荐" ? "good" : item.tone === "谨慎" ? "careful" : "neutral")}>{item.tone}</span>
                  <h3>{item.title}</h3>
                  <span>{item.phase}</span>
                </div>
                <p>{item.summary}</p>
                <dl>
                  <div><dt>理由</dt><dd>{item.rationale}</dd></div>
                  <div><dt>容量</dt><dd>{item.capacity}</dd></div>
                  <div><dt>风险</dt><dd>{item.risks.join("；")}</dd></div>
                </dl>
              </div>
            ))}
          </div>
        </section>

        <section className="paper-section">
          <h2>证据</h2>
          <table className="paper-table">
            <thead>
              <tr><th>结论</th><th>状态</th><th>来源</th><th>审校</th><th>数据</th></tr>
            </thead>
            <tbody>
              {evidence.map((card) => (
                <tr key={card.id}>
                  <td>{card.claim}</td>
                  <td><StatusBadge status={card.status} /></td>
                  <td>
                    {card.source ? (
                      <a href={card.source.url} target="_blank" rel="noreferrer">
                        {card.source.publisher}{card.source.date ? " · " + card.source.date : ""}
                      </a>
                    ) : "—"}
                  </td>
                  <td>{REVIEW_LABEL[card.review]}</td>
                  <td>{card.origin === "real" ? "真实检索" : "示例"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="paper-footnote">公开资料不等于正确；估算值已标注；未取得的数字不进入结论。</p>
        </section>

        <section className="paper-section">
          <h2>缺口</h2>
          <ul className="paper-gaps">
            {gaps.map((card) => <li key={card.id}>{card.claim}{card.limitations ? <em> — {card.limitations}</em> : null}</li>)}
          </ul>
        </section>

        <section className="paper-section">
          <h2>什么会改变判断</h2>
          <ol className="paper-change">
            <li>生态红线与权属：若山体大部分不可建设，“山地运动/文旅产品”直接出局。</li>
            <li>步行实测：若山脚到江堤超过 20 分钟，“江为山赋能”的连接假设失败。</li>
            <li>客流与消费：若外溢不到江边，山对江的带动不成立，应回到产品任务。</li>
          </ol>
        </section>

        <footer className="paper-footer">
          <span>示例基线：周末客流 {session.baseline.footfallWeekend.toLocaleString("zh-CN")} 人次 · 步行 {session.baseline.walkTime} 分钟 · 满意度 {session.baseline.satisfaction.toFixed(1)}/5</span>
          <span>{STATUS_LABEL.gap} 不补成事实；本简报不构成规划、投资或审批依据。</span>
        </footer>
      </article>
    </div>
  );
}
