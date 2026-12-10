import { STATE_META, STATE_ORDER } from "../machine";
import { Link } from "../router";
import { Kicker } from "../ui";

export function MethodPage() {
  return (
    <div className="method-page">
      <div className="method-head">
        <div>
          <Kicker>METHOD / 14 STATES</Kicker>
          <h1>一条研究流水线，<br /><em>不是一次聊天。</em></h1>
          <p className="lede">
            问题进来，先被拆成五组可核验的任务；证据卡回来，审校后综合成三个选项；发布时锁定基线；运营反馈再回到研究。下面 14 个状态是这条流水线的骨架。
          </p>
        </div>
        <a className="btn ghost" href="/flow.html" target="_blank" rel="noreferrer">打开完整状态流转图 →</a>
      </div>

      <div className="method-grid">
        {STATE_ORDER.map((state, i) => {
          const meta = STATE_META[state];
          return (
            <div key={state} className={"method-state group-" + meta.group + (meta.human ? " human" : "")}>
              <span>{String(i + 1).padStart(2, "0")}</span>
              <b>{meta.label}</b>
              {meta.human ? <em>H</em> : null}
            </div>
          );
        })}
      </div>

      <div className="principles">
        <div className="principle">
          <p className="kicker">A / EVIDENCE FIRST</p>
          <h3>先证据，后建议</h3>
          <p>agent 只交证据卡；建议是证据卡的函数。没有来源的数字进缺口表。</p>
        </div>
        <div className="principle">
          <p className="kicker">B / THEME × CHANNEL</p>
          <h3>主题管问题，渠道管来源</h3>
          <p>五个主题对“要回答什么”负责；论文、新闻、开放数据、政府、田野是共享的检索服务。</p>
        </div>
        <div className="principle">
          <p className="kicker">C / FEEDBACK AS CALIBRATION</p>
          <h3>反馈是校准假设</h3>
          <p>先分类再归因：假设错、执行差、外部变化。不把相关当因果。</p>
        </div>
      </div>

      <div className="method-note">
        <p className="panel-title">A3 边界</p>
        <p>任意山名先解析；约束与连接两组任务接 DeepSeek 联网检索，三个选项由真实证据卡综合；资源/产品/反馈仍为示例；缺口不补成事实。地图/数据库/登录仍不接。</p>
        <Link to="/" className="back-link">← 返回研究台</Link>
      </div>
    </div>
  );
}
