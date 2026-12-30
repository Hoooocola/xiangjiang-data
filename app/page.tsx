import Link from "next/link";
import HomeTerrain from "./home-terrain";
import "./home.css";

export const metadata = {
  icons: { icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect fill='%234830ff' rx='7' width='32' height='32'/%3E%3Cpath d='M5 23L14 8L20 19L23 14L28 23Z' fill='white'/%3E%3C/svg%3E" },
  title: "湘江 2035 · 山地研究平台",
  description: "在三维地形上提问，得到带来源的判断、可计算的地图和可推演的方案。",
};

const flow = [
  ["提问", "在三维地图上选山、选地点，用自然语言提出研究问题。"],
  ["研究规划", "按问题类型决定调用哪些角度，避免每个问题都全量检索。"],
  ["角度 Agent", "约束、资源、连接、业态、反馈、估值各自检索已发布资料。"],
  ["空间分析", "坡度、最近站点、步行可达、叠加排除，结果直接落在地图上。"],
  ["来源审核 · 缺口", "逐条核对出处与口径，列出还缺哪些数据才能下结论。"],
  ["研究主编", "合并证据，给出带可信度与引用的判断，标注设计假设。"],
];

const groups = [
  {
    name: "场地条件",
    ask: "能不能做、有什么、到不到得了",
    agents: [
      {
        name: "约束",
        role: "识别山体开发利用中的政策法规、生态保护与空间管控要求。",
        scope: "国土空间规划、控规、生态保护红线、防洪蓝线、自然保护地、文物保护与土地用途",
        metrics: "管控范围占比；条款按禁止 / 附条件 / 待核实计数；文件现行性",
        why: "任何设计先过合规关，约束决定方案的可行边界。",
      },
      {
        name: "资源",
        role: "梳理山地自然与文化资源、公共设施及其利用条件。",
        scope: "景观、物种、文化遗产、公共设施、免费与收费空间、存量平地",
        metrics: "免费 / 收费资源数量；开放时段；坡度 ≤ 8° 且无建筑的可用平地面积",
        why: "回答「有什么可以用」，并区分存在、开放与许可。",
      },
      {
        name: "连接",
        role: "评估交通网络、入口与步行路径的实际连通性。",
        scope: "公交、地铁与云巴站点，步行路网，坡度，入口与开放时段",
        metrics: "站点到目标的步行分钟（路网 + 坡度）；10 / 20 / 30 分钟覆盖率；绕行系数",
        why: "资源到不了就等于不存在，可达性是公共性的前提。",
      },
    ],
  },
  {
    name: "人与经济",
    ask: "谁在用、怎么评价、收益流向谁",
    agents: [
      {
        name: "业态",
        role: "调查周边商业供给、经营状态和服务空白。",
        scope: "经营主体、业态分布、营业时段、价格、招商面积与服务范围",
        metrics: "在营主体数；服务空白点；招商面积；本地经营者占比",
        why: "判断客流能否转化为本地服务与就业。",
      },
      {
        name: "反馈",
        role: "提取公众体验、使用需求与争议，识别样本偏差。",
        scope: "公开评价、投诉、调查样本、管理方回应",
        metrics: "样本量与渠道；问题频次；居民与游客样本分开统计",
        why: "需求证据来自使用者，没有需求的「问题」不成立。",
      },
      {
        name: "产业估值",
        role: "梳理估值假设、计算口径与情景敏感性。",
        scope: "客流、转化率、客单价、固定及可变成本",
        metrics: "公式化情景（客流 × 转化率 × 客单价）；参数缺失项",
        why: "让收益判断可复算，不给无依据的投资结论。",
      },
    ],
  },
  {
    name: "证据质量",
    ask: "可信多少、还缺什么",
    agents: [
      {
        name: "来源审核",
        role: "核对主张与原文的对应关系，识别冲突和过期证据。",
        scope: "原始出处、发布主体、适用时间、统计口径与转载链",
        metrics: "支持 / 部分支持 / 冲突 / 待核实计数；来源可信度分级",
        why: "项目方口径不等于居民收益，首页链接不等于原文。",
      },
      {
        name: "缺口分析",
        role: "定位影响判断的数据缺口，给出可执行的补采方案。",
        scope: "研究问题、证据覆盖、缺失字段与调查成本",
        metrics: "关键指标可核实率；补采优先级、地点、时段与方法",
        why: "把「不知道」变成设计者可以去验证的任务清单。",
      },
    ],
  },
  {
    name: "空间表达",
    ask: "在哪里、算出来是多少",
    agents: [
      {
        name: "空间可视化",
        role: "把研究证据映射为三维地图中的点、路径和区域。",
        scope: "地理对象、坐标系、几何精度、时间与证据关联",
        metrics: "几何精度等级：实测 / 公开几何 / 示意范围",
        why: "所有结论都要能回到具体地点上被检查。",
      },
    ],
  },
];

const stations: [string, number, number, string?][] = [
  ["观音港", 19.3, 21.6],
  ["学士路", 29.1, 35.5],
  ["欢乐城", 6.6, 37.4],
  ["华谊电影小镇", 12.7, 38.7],
  ["植物公园", 34.0, 43.5, "报道称已停运，待核"],
  ["欢乐雪域", 8.5, 43.7],
  ["欢乐海洋公园", 22.1, 47.4],
  ["桐溪公园", 27.0, 51.7],
];

const evidence = [
  ["连接 · 空间分析", "云巴 8.256 km、9 站；巴溪洲西侧汊道宽 156–233 m，地图上唯一过水通道在岛南端；乐园各站步行到岛 37–47 分钟，山塘片区约 60 分钟；岛面 20 分钟步行覆盖 0%，30 分钟 35.1%"],
  ["资源", "巴溪洲为免费湿地与露营地（仅首页链接，待核）；岛上有稻田、芦苇、渔猎、老船厂与九江预制厂水泥塔等记忆（湖南日报 2026-09-22）；滨江带 173.1 ha，88% 坡度 ≤ 8°"],
  ["业态", "收费乐园沿云巴布置（欢乐雪域日最大承载 4,500 人）；欢乐天街 8,722 m²、山塘游客中心 12.7 万 m² 在招商"],
  ["约束", "控规 29.36 km²，生态优先、低密文旅；巴溪洲位于防洪蓝线内，不宜新建永久重型商业建筑（待核）；曾国藩墓周边有建设控制地带（待官方来源）"],
  ["产业估值", "片区年客流 200 万+，山塘站 2 km 内 40 余个小区（开发商经媒体，D 级）；欢乐城累计 400 万人次、3 亿元（项目口径）"],
  ["反馈", "居民反馈 0 条；仅有滑雪评价与 40 位轮椅使用者乘云巴的报道"],
];

const claims = [
  ["收费乐园沿云巴轴分布", "有支撑", "业态 · 连接", "ok"],
  ["巴溪洲免费开放", "部分支撑（仅首页链接）", "资源 · 来源审核", "part"],
  ["去巴溪洲需要长距离绕行", "平台计算支撑，地图缺失小路需现场核", "连接 · 空间分析", "ok"],
  ["游客行程止于收费乐园", "无数据", "反馈 · 缺口分析", "none"],
  ["周边居民难以使用免费滨江", "无数据", "反馈 · 缺口分析", "none"],
  ["本地小商户分不到客流外溢", "无数据", "业态 · 产业估值", "none"],
];

const impacts: [string, number, number, string][] = [
  ["巴溪洲 20 分钟步行覆盖", 0, 22.5, "%"],
  ["巴溪洲 30 分钟步行覆盖", 35.1, 83.9, "%"],
  ["到岛平均步行时间", 35.2, 24.5, "分钟"],
  ["欢乐城站到岛", 37.4, 8.4, "分钟"],
];

const gaps = [
  ["巴溪洲到访计数，居民与游客分开", "周末 / 工作日分时段入口计数", "高"],
  ["乐园游客的下一站与不去巴溪洲的原因", "乐园出口拦截问卷", "高"],
  ["40 余个小区居民的出行方式与到访频次", "社区问卷与访谈", "高"],
  ["巴溪洲开放时段、运营方、汛期关闭天数、露营规则", "管理方访谈与公告", "高"],
  ["官方防洪蓝线、堤防几何与临时设施许可条件", "规划与水务部门资料", "高"],
  ["岛上生态敏感性与承载力", "生态调查", "中"],
  ["潇湘大道过街等待时间", "现场分时段计时", "中"],
  ["本地商户清单、客单价与转化率", "商户普查", "中"],
  ["仅有首页链接的资料原文", "来源审核补链", "中"],
  ["植物公园站运营状态", "运营方公告", "低"],
];

const examples = [
  {
    tag: "选址",
    q: "找出大王山坡度小于 15°、靠近公共交通站点的潜在活动场地",
    hint: "坡度、站点距离、步行可达、叠加排除，改参数本地重算",
  },
  {
    tag: "慢行连接",
    q: "在大王山滨江区域生成三个小型公共活动节点，用慢行路径串联，尽量减少对生态空间的干扰",
    hint: "生成节点与慢行路径，移动节点后重算步行时间",
  },
  {
    tag: "生态约束",
    q: "大王山哪些坡面属于不宜建设的陡坡，需要保育",
    hint: "组合新方法：坡度 ≥ 25° 的连续坡面，通过 7 项验证后保存",
  },
];

const steps = [
  ["提问", "在地图上选一座山，用一句话写下问题。", "研究规划决定调用哪几个角度"],
  ["地图分析", "资料检索与空间计算同时进行，结果落在地形上。", "坡度、站点、步行、叠加，可改参数"],
  ["生成方案", "用自然语言生成节点、路径和体量，再改再算。", "前后差异与步行时间同步更新"],
  ["汇报", "保存镜头、图层和方案，按顺序全屏演示。", "报告首屏只有结论、要点和缺口"],
];

const features = [
  {
    k: "9 + 2",
    unit: "个研究 Agent",
    title: "可追溯的判断",
    text: "研究主编合并各角度证据。首屏只放核心判断、三条带引用的要点和下一步要核实的缺口，其余内容折叠。",
  },
  {
    k: "4 + n",
    unit: "个分析工具 + 方法库",
    title: "会计算的地图",
    text: "四个可信工具在本机计算。AI 还能把它们组合成新方法，在大王山和鹅羊山通过 7 项已知案例验证后才进入方法库。",
  },
  {
    k: "1–5",
    unit: "幕汇报场景",
    title: "可推演的方案",
    text: "节点、慢行路径和体量都标为设计假设。移动节点、降低高度后，系统重算步行时间并显示前后差异。",
  },
];

export default function Home() {
  return (
    <main className="hp">
      <nav className="hp-nav">
        <b>湘江 2035</b>
        <span>
          <a href="#how">工作方式</a>
          <a href="#case">大王山示例</a>
          <a href="#limits">边界</a>
          <Link href="/agent-studio">训练台</Link>
          <a className="hp-btn hp-primary" href="/atlas">进入地图</a>
        </span>
      </nav>

      <header className="hp-hero">
        <HomeTerrain />
        <div className="hp-hero-text">
          <p className="hp-kicker">湘江沿岸 11 座山 · 三维研究平台</p>
          <h1>提一个问题，<br />在山体上看到答案</h1>
          <p className="hp-lead">在真实地形上提问。平台检索已发布资料，在地图上计算坡度和步行可达，生成可修改的方案。每个结论都附来源和数据缺口。</p>
          <form className="hp-ask" action="/atlas" method="get">
            <label htmlFor="hp-q" className="hp-sr">研究问题</label>
            <input id="hp-q" name="q" required maxLength={480} placeholder="例如：大王山哪里适合轮椅使用者停留？" autoComplete="off" />
            <button className="hp-btn hp-primary" type="submit">开始研究</button>
          </form>
          <ul className="hp-examples" aria-label="示例问题">
            {examples.map((e) => (
              <li key={e.tag}>
                <a href={`/atlas?q=${encodeURIComponent(e.q)}`}>
                  <em>{e.tag}</em>
                  <span>{e.q}</span>
                  <small>{e.hint}</small>
                </a>
              </li>
            ))}
          </ul>
        </div>
        <p className="hp-caption">大王山 · Copernicus GLO-30 地表高程，浏览器实时渲染</p>
      </header>

      <section className="hp-section" id="how">
        <p className="hp-kicker">工作方式</p>
        <h2>从提问到汇报，四步都在同一张地图上</h2>
        <ol className="hp-steps">
          {steps.map(([name, text, note], i) => (
            <li key={name}>
              <span>{String(i + 1).padStart(2, "0")}</span>
              <b>{name}</b>
              <p>{text}</p>
              <small>{note}</small>
            </li>
          ))}
        </ol>
        <div className="hp-features">
          {features.map((f) => (
            <article key={f.title}>
              <div className="hp-figure"><b>{f.k}</b><small>{f.unit}</small></div>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </article>
          ))}
        </div>
        <img className="hp-shot" src="/home/atlas.jpg" alt="湘江 2035 三维地图与研究报告界面" />
      </section>

      <section className="hp-section hp-dark" id="case">
        <p className="hp-kicker">示例 · 大王山滨江片区</p>
        <h2>从数据到设计猜想，再到需要补的证据</h2>
        <blockquote className="hp-quote">从乐园各站到巴溪洲，模型估算步行需 37–47 分钟。绕行会不会让游客放弃续游、让居民更少使用滨江空间？目前尚缺出行选择与消费数据，这是一个设计猜想，不是结论。</blockquote>
        <div className="hp-impacts">
          {impacts.map(([name, before, after, unit]) => (
            <div key={name}><span>{name}</span><b>{before}<small>{unit}</small> → <strong>{after}<small>{unit}</small></strong></b></div>
          ))}
        </div>
        <p className="hp-src">阶段二方案的平台计算值（云巴站步行）。需求与收益部分 0 项可核实，前五项缺口补齐后，猜想才能被证实或否定。</p>
        <div className="hp-actions">
          <a className="hp-btn hp-primary" href="/atlas#design">在地图上推演大王山方案</a>
        </div>

        <details className="hp-more">
          <summary>完整案例 · 数据、主张、方案、影响与 10 项缺口</summary>
          <div className="hp-step">
            <div className="hp-step-head"><span>1</span><h3>基于哪些数据</h3><em>约束 · 资源 · 连接 · 业态 · 反馈 · 产业估值 · 空间分析</em></div>
            <div className="hp-evidence">
              {evidence.map(([agent, text]) => (
                <div key={agent}><b>{agent}</b><p>{text}</p></div>
              ))}
            </div>
            <div className="hp-chart">
              <div className="hp-chart-title">云巴站步行时间（分钟） <i className="hp-key-a" />到江边 <i className="hp-key-b" />到巴溪洲</div>
              {stations.map(([name, river, island, note]) => (
                <div className="hp-bar-row" key={name}>
                  <span>{name}{note && <small>{note}</small>}</span>
                  <div className="hp-bars">
                    <i className="hp-bar-a" style={{ width: `${(river / 60) * 100}%` }}>{river}</i>
                    <i className="hp-bar-b" style={{ width: `${(island / 60) * 100}%` }}>{island}</i>
                  </div>
                </div>
              ))}
              <p className="hp-src">历史案例保留原图幅站点以便复核。<a href="https://changsha.voc.com.cn/news/202607/33066500.html" target="_blank" rel="noreferrer">新湖南 2026 年 7 月报道植物公园站停运</a>，当前地图计算已排除该站。数据来自 Copernicus GLO-30 高程（约 26 m 栅格）、Overture 路网与建筑、OSM 站点；8 邻域路网步行，道路外按 0.6 倍速度。</p>
            </div>
          </div>

          <div className="hp-step">
            <div className="hp-step-head"><span>2</span><h3>发现什么问题（设计猜想）</h3><em>研究规划 · 研究主编</em></div>
            <table className="hp-table">
              <thead><tr><th>猜想中的主张</th><th>证据支撑</th><th>负责 Agent</th></tr></thead>
              <tbody>
                {claims.map(([claim, state, agent, level]) => (
                  <tr key={claim}><td>{claim}</td><td><mark className={`hp-${level}`}>{state}</mark></td><td>{agent}</td></tr>
                ))}
              </tbody>
            </table>
            <p className="hp-src">来源审核结论：空间部分有数据支撑，需求与收益部分 0 项可核实，所以这是一个设计猜想，不是结论。</p>
          </div>

          <div className="hp-step">
            <div className="hp-step-head"><span>3</span><h3>有什么方案</h3><em>约束核查合规 · 连接重算可达</em></div>
            <div className="hp-phases">
              <div>
                <b>阶段一 · 0–3 个月软性试点，同步计数</b>
                <ul>
                  <li>乐园出口与云巴站增加通往巴溪洲的导视，标明路线和时间</li>
                  <li>周末接驳或共享单车：欢乐城、华谊站到巴溪洲入口骑行约 11.5–12 分钟（步行 37–39 分钟）</li>
                  <li>巴溪洲入口周末市集，摊位优先本地居民与小商户；临时设施，不进蓝线</li>
                  <li>沿芦苇、渔猎、老船厂、水泥塔串一条记忆步道</li>
                  <li>居民专属时段与露营名额，配合社区活动</li>
                </ul>
              </div>
              <div>
                <b>阶段二 · 仅当数据证明距离是障碍，且通过防洪与生态核查</b>
                <ul>
                  <li>岛北侧一座约 181 m 的轻型人行桥</li>
                  <li>欢乐城、华谊站到桥头约 778 m 的连接步道</li>
                </ul>
                <p className="hp-src">桥位由连接工具比较 4 个候选位置后选出（20 分钟覆盖 0%–16.4%）。</p>
              </div>
            </div>
          </div>

          <div className="hp-step">
            <div className="hp-step-head"><span>4</span><h3>实施后预计带来什么影响</h3><em>连接 · 产业估值 · 反馈 / 业态</em></div>
            <p className="hp-src">滨江带 10 分钟覆盖只从 20.9% 升到 21.8%，说明桥只解决到岛问题。</p>
            <div className="hp-scenario">
              <b>情景（产业估值，非预测）</b>
              <p>上岛人次 = 片区年客流 200 万 × 续游比例 r；r = 1% / 3% / 5% 时为 2 / 6 / 10 万人次 / 年。小商户收入 = 上岛人次 × 转化率 × 客单价，后两项参数缺失，已列入缺口。</p>
              <b>需要监测</b>
              <p>乐园游客续游巴溪洲比例、居民月均到访、本地摊主占比与收入、投诉、生态扰动。</p>
            </div>
          </div>

          <div className="hp-step">
            <div className="hp-step-head"><span>5</span><h3>还缺哪些数据</h3><em>缺口分析</em></div>
            <table className="hp-table">
              <thead><tr><th>缺口</th><th>补采方法</th><th>优先级</th></tr></thead>
              <tbody>
                {gaps.map(([gap, method, level]) => (
                  <tr key={gap}><td>{gap}</td><td>{method}</td><td><mark className={level === "高" ? "hp-none" : level === "中" ? "hp-part" : "hp-ok"}>{level}</mark></td></tr>
                ))}
              </tbody>
            </table>
            <p className="hp-src">前五项补齐后，猜想才能被证实或否定，阶段二才有依据。</p>
          </div>
        </details>
      </section>

      <section className="hp-section" id="agents">
        <p className="hp-kicker">研究 Agent</p>
        <h2>每个 Agent 负责一个固定角度</h2>
        <p className="hp-note">一个山地研究问题最终都要回答「能不能做、有什么、到得了吗、谁需要谁受益、证据靠不靠得住、在哪里」。研究规划按问题类型选择调用哪些角度，研究主编负责合并。</p>
        <details className="hp-more hp-light">
          <summary>9 个 Agent 的资料范围、指标与研究流程</summary>
          <ol className="hp-flow">
            {flow.map(([name, text], index) => (
              <li key={name}><span>{String(index + 1).padStart(2, "0")}</span><b>{name}</b><p>{text}</p></li>
            ))}
          </ol>
          {groups.map((group) => (
            <div className="hp-group" key={group.name}>
              <div className="hp-group-head"><h3>{group.name}</h3><span>{group.ask}</span></div>
              <div className="hp-cards">
                {group.agents.map((agent) => (
                  <article className="hp-card" key={agent.name}>
                    <h4>{agent.name}</h4>
                    <p>{agent.role}</p>
                    <dl>
                      <dt>包括</dt><dd>{agent.scope}</dd>
                      <dt>指标</dt><dd>{agent.metrics}</dd>
                      <dt>为什么</dt><dd>{agent.why}</dd>
                    </dl>
                  </article>
                ))}
              </div>
            </div>
          ))}
          <div className="hp-tools">
            <b>空间分析工具</b>
            <span>坡度（Horn 3×3）</span><span>最近站点距离</span><span>步行可达（路网 + Tobler 坡度函数）</span><span>叠加排除（水体、建筑、道路）</span><span>方法库（AI 组合，7 项验证）</span>
          </div>
        </details>
      </section>

      <section className="hp-section hp-gray" id="limits">
        <p className="hp-kicker">边界</p>
        <h2>哪些能信，哪些还要核实</h2>
        <ul className="hp-limits">
          <li><b>不联网检索</b>Agent 只检索训练台已发布的资料，新资料需要先录入并发布。</li>
          <li><b>推演范围</b>地图可生成节点、慢行路径和体量。桥梁、防洪许可和生态影响仍需专项论证。</li>
          <li><b>情景不是预测</b>估值只展示公式与参数缺口，不给投资判断。</li>
          <li><b>AI 组合的分析方法</b>只能组合 4 个可信工具，通过 7 项已知案例验证才保存。方法库存在当前浏览器，暂不跨设备共享。</li>
        </ul>
        <div className="hp-actions">
          <a className="hp-btn hp-primary" href="/atlas">进入地图</a>
          <a className="hp-btn" href="/atlas#design">推演大王山方案</a>
          <Link className="hp-btn" href="/agent-studio">打开训练台</Link>
        </div>
      </section>

      <footer className="hp-foot">高程：Copernicus GLO-30 · 路网与建筑：Overture Maps · 站点：© OpenStreetMap contributors（ODbL）· 标注「待核」的资料尚未取得原文</footer>
    </main>
  );
}
