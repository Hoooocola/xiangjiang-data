// Local review only. A fixture streams through the same reader as the deployed API.
// No credentials, production requests, or simulated geographic coordinates.
import { readFileSync, writeFileSync } from "node:fs";
const [source, target] = process.argv.slice(2);
if (!target || source === target) throw Error("Specify connected HTML and a separate local review path");
function review() {
  const question = "大王山、山塘站与巴溪洲之间，慢行研究应该从哪里开始？";
  const dimensions = [
    [
      "constraints",
      "约束",
      "巴溪洲的底图轮廓描述的是洲岛形态。开发限制仍需查阅规划批复、防洪与生态管理文件。",
    ],
    [
      "connectivity",
      "连接",
      "先在山塘站核实出站位置，再记录前往大王山的实际步行路径。底图中的站点是轨道停靠位置，出入口、过街条件及线路走向仍需核实。",
    ],
    [
      "resources",
      "资源",
      "将巴溪洲与大王山放在同一视角观察。洲岛轮廓可用于理解山江关系，开放范围和抵达方式需要进一步确认。",
    ],
    ["business", "业态", "建议先观察上山前的停留与补给需求。没有现场计数，暂不判断商业规模。"],
    ["feedback", "反馈", "缺少使用者访谈与分时客流。建议分别记录工作日和周末的步行体验。"],
    [
      "audit",
      "来源审核",
      "山塘站采用 OpenStreetMap 的轨道停靠点，巴溪洲采用洲岛多边形。两处几何均来自项目底图快照。",
    ],
    ["gaps", "缺口分析", "优先核实山塘站出口、连续人行道和滨江通行条件。待调查的路线尚未绘制。"],
    ["valuation", "产业估值", "缺少客流、付费意愿与建造成本，暂不能估值。"],
    [
      "spatial",
      "空间可视化",
      "点击巴溪洲轮廓或山塘站标记，可在地图和报告之间切换。专业图层可以分别查看各项研究关联的地点。",
    ],
  ];
  const parts = dimensions.map(([id, name, answer], i) => ({
    id,
    name,
    answer,
    version: 1,
    status: "已完成",
    hits: [1, 5].includes(i)
      ? [
          {
            title: "OpenStreetMap · 山塘站",
            excerpt: "底图中标注的地铁停靠点，非站口。",
            url: "https://www.openstreetmap.org/node/6147461112",
          },
        ]
      : [0, 2].includes(i)
        ? [
            {
              title: "OpenStreetMap · 巴溪洲",
              excerpt: "巴溪洲的洲岛边界，不能作为规划边界使用。",
              url: "https://www.openstreetmap.org/way/390252201",
            },
          ]
        : [],
  }));
  const reasons = {
    constraints: "选址需先排除限制条件",
    connectivity: "问题提到「站」",
    resources: "选址需核对可利用资源",
    business: "选址需核对补给需求",
    feedback: "问题未指向特定维度，全面检索",
    audit: "审核所有命中来源",
    gaps: "列出影响判断的数据缺口",
    valuation: "问题涉及「成本」",
    spatial: "需要在地图上表达选址结果",
  };
  const compare = decodeURIComponent(location.hash) === "#比较";
  const brief = {
    kind: compare ? "比较" : "选址",
    source: "研究主编",
    note: "模拟报告：用于检查版式与地图联动，未调用模型，内容不构成研究结论。",
    headline: compare
      ? "巴溪洲与山塘站的空间角色不同，现有资料只够判断形态，不够判断使用强度。"
      : "慢行研究宜从山塘站出发，但站口和滨江通行条件尚未核实，暂不能确定路线。",
    confidence: "较低",
    points: [
      { text: "山塘站在底图中是轨道停靠点，不等于出站口。", cites: ["connectivity#0", "audit#0"] },
      { text: "巴溪洲轮廓可以说明山江关系，不能作为规划边界。", cites: ["constraints#0", "resources#0"] },
      { text: "上山前的补给需求为推测，没有现场计数。", cites: [] },
    ],
    table: compare
      ? {
          columns: ["巴溪洲", "山塘站"],
          rows: [
            { label: "几何来源", cells: ["OSM 洲岛多边形", "OSM 轨道停靠点"] },
            { label: "可用于", cells: ["理解山江关系", "确定慢行起点范围"] },
            { label: "使用强度", cells: ["缺资料", "缺资料"] },
          ],
        }
      : undefined,
    sections: [
      { title: compare ? "差异解读" : "候选位置", body: "先在山塘站核实出站位置，再记录前往大王山的实际步行路径。巴溪洲适合放在同一视角观察，开放范围和抵达方式待确认。", cites: ["connectivity#0", "resources#0"] },
      { title: "筛选条件", body: "排除防洪和生态管理范围内的路段后，再比较连续人行道与过街条件。", cites: ["constraints#0"] },
    ],
    conflicts: [],
    gaps: [
      { text: "山塘站出口位置与连续人行道", method: "工作日与周末各一次现场踏勘，记录出口和过街点" },
      { text: "上山前停留与补给需求", method: "入口处分时段计数并做简短访谈" },
    ],
    places: ["山塘站", "巴溪洲", "大王山", "大王山北入口", "滨江步道"],
    limits: "仅依据团队已发布的公开底图资料。几何为参考，不能推断许可、真实步行路线或可视域。",
  };
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  window.fetch = async (path, options) => {
    if (path !== "/atlas-api") throw Error("仅供本地预览");
    const { action } = JSON.parse(options.body);
    if (action === "init")
      return Response.json({ account: { id: "demo", name: "示例" }, team: false, providers: [], tasks: [] });
    if (action !== "run") return Response.json({ error: "此预览仅演示地图联动。" }, { status: 400 });
    return new Response(
      new ReadableStream({
        async start(controller) {
          const send = (value) => controller.enqueue(new TextEncoder().encode(JSON.stringify(value) + "\n"));
          send({ plan: parts.map(({ id, name, version }) => ({ id, name, version, reason: reasons[id] })), kind: brief.kind, skipped: [] });
          for (const batch of [parts.slice(0, 5), parts.slice(5)]) {
            for (const p of batch) send({ part: { ...p, answer: undefined, status: "分析中" } });
            for (const part of batch) {
              await wait(1100);
              send({ part });
            }
          }
          send({ stage: "editing" });
          await wait(1400);
          send({
            report: {
              kind: brief.kind,
              skipped: [],
              brief,
              question,
              places: ["大王山"],
              role: "设计研究",
              parts,
              turns: [],
              created: Date.now(),
              model: "模拟报告 · 未调用模型",
            },
          });
          controller.close();
        },
      }),
    );
  };
  document.addEventListener("DOMContentLoaded", async () => {
    const title = document.querySelector(".brand");
    title.textContent = "湘江 2035 · 交互示例";
    const badge = document.createElement("span");
    badge.textContent = "模拟进度 · 底图参考";
    badge.style.cssText = "font-size:12px;color:var(--reading)";
    title.after(badge);
    const replay = document.createElement("button");
    replay.textContent = "重新播放";
    replay.onclick = () => location.reload();
    document.querySelector(".end").append(replay);
    await wait(600);
    const input = document.querySelector("#question textarea");
    input.value = question;
    input.dispatchEvent(new Event("input"));
    document.querySelector("#question").requestSubmit();
    await wait(150);
    document.querySelector("[data-p=save]")?.click();
  });
}
const html = readFileSync(source, "utf8")
  .replace(
    "<head>",
    () =>
      '<head><meta http-equiv="Content-Security-Policy" content="connect-src \'none\'"><script>(' +
      review.toString() +
      ")()</script>",
  )
  .replace(
    "</style>",
    () => `
#portal{outline:none}nav,.end>button:not(#theme):not(:last-child),#portal form,#portal button[data-p]:not([data-p=save]),#portal button[data-ask],#portal button[data-p=save],#home,.homeCaption{display:none!important}
.brand{pointer-events:none}header{justify-content:space-between}
@media(max-width:520px){header>span{font-size:10px!important}.brand{font-size:12px!important}.end button{padding:3px}}
</style>`,
  );
writeFileSync(target, html);
