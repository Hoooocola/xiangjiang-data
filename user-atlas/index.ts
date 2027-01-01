import { connect } from "./portal";
declare const ATLAS_CONNECTED: boolean;
import { namedHills, toggleHill } from "./selection";
import icons from "./icons.json";
import { mount, tiles } from "./map";
function $(s: "dialog"): HTMLDialogElement;
function $(s: string): HTMLElement;
function $(s: string) {
  return document.querySelector<HTMLElement>(s)!;
}
const I = (name: string) => (icons as Record<string, string>)[name],
  root = document.documentElement;
const put = (s: string, v: string) => ($(s).innerHTML = v);
const safe = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
document.querySelectorAll("[data-i]").forEach((i) => (i.innerHTML = I(i.getAttribute("data-i")!)));
let screen = 1,
  light = false,
  area = 800,
  sites = 3,
  budget = 500,
  track = true,
  selected = 1,
  version = true,
  star = false,
  branch = false,
  claim = false,
  saved: [number, number, number] | null = null,
  mode = "设计研究";
const view = mount($("#map"), pin);
const task = "鹅羊山适合建设面向年轻人的户外活动空间吗？";
const heading = "鹅羊山青年户外空间研究";
const sub = '<div class="meta">长沙 · 开福区 <span></span> 鹅羊山 <span></span> 示例研究</div>';
const names = ["北侧接驳口", "林下休息点", "滨江入口"];
const notes = [
  "先沿公交落客点向山脚步行，逐段标记过街等待、陡坡和无障碍中断点。",
  "沿候选步道核实树荫、已有坐凳和免费使用条件，再判断是否需要新增设施。",
  "核实滨水通道的权属、季节性封闭与行洪要求。资料不足时保留现状。",
];
const btn = (act: string, text: string, icon = "", cls = "") =>
  '<button class="' + cls + '" data-action="' + act + '">' + (icon ? I(icon) : "") + text + "</button>";
const link = (n: number, text: string) =>
  '<button data-go="' + n + '">' + text + I("ArrowRight") + "</button>";
const gap =
  '<div class="warn">' +
  I("CircleDashed") +
  "<div><b>仍需现场核实</b><p>缺少分时客流、场地使用许可和连续步行记录。现有线索不足以确认建设可行性。</p>" +
  btn("tasks", "查看调查任务 " + I("ArrowUpRight")) +
  "</div></div>";
function restoreNav() {
  document.querySelectorAll("nav button").forEach((b, i) => {
    b.classList.toggle("here", i === 0);
    if (i === 0) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
}
$("dialog").onclose = () => {
  if (!$("dialog").open) restoreNav();
};
function dialog(title: string, txt: string) {
  document.querySelectorAll("nav button").forEach((n) => {
    const on = title.startsWith(n.textContent!.trim());
    if (on) n.setAttribute("aria-current", "page");
    n.classList.toggle("here", on);
    if (!on) n.removeAttribute("aria-current");
  });
  if (!document.querySelector("nav .here")) restoreNav();
  put("#heading", title);
  put("#body", txt);
  if (!$("dialog").open) $("dialog").showModal();
}
const question = () =>
  '<form id="follow">' +
  I("Sparkles") +
  '<input aria-label="追问" placeholder="针对这份研究继续追问…" maxlength="120"><button class="send" aria-label="发送追问">' +
  I("ArrowUp") +
  "</button></form>";
const banner = () =>
  '<div class="line"><span class="breadcrumb">' +
  I("FileText") +
  ' 研究报告</span><div class="grow"></div><button title="收藏" data-action="star">' +
  I(star ? "BookmarkCheck" : "Bookmark") +
  "</button>" +
  btn("share", "分享", "Share2") +
  btn("future", "推演未来 " + I("ArrowUpRight"), "", "primary") +
  "</div>";
function working() {
  put(
    "#sidehead",
    '<div class="line"><span class="breadcrumb">' +
      I("Activity") +
      ' 研究进度</span><div class="grow"></div>' +
      btn("help", "流程示例") +
      "</div>",
  );
  put(
    "#scroll",
    sub +
      '<h1>正在研究鹅羊山</h1><p class="lead">' +
      task +
      '</p><section class="progress"><div class="line"><b>并行采集资料</b><span>02 / 04</span></div><div class="bars"><i></i><i></i><i></i><i></i></div></section><h2 class="stepHead">研究线索 <small>2 / 5 完成</small></h2><div class="tasks">' +
      [
        ["ShieldCheck", "约束", "核对规划与保护范围", "查找中"],
        ["Route", "连接", "梳理公交与登山入口", "已整理"],
        ["Trees", "资源", "识别林下空间和休憩设施", "已整理"],
        ["Store", "业态", "核对周边服务与开放时段", "查找中"],
        ["MessagesSquare", "反馈", "归纳游客与社区使用需求", "查找中"],
      ]
        .map(
          ([icon, name, t, status]) =>
            "<div>" +
            I(icon) +
            "<b>" +
            name +
            "</b><span>" +
            t +
            '</span><small class="' +
            (status === "已整理" ? "done" : "pending") +
            '">' +
            I(status === "已整理" ? "CircleCheck" : "Loader") +
            status +
            "</small></div>",
        )
        .join("") +
      '</div><div class="next">' +
      I("FileSearch") +
      "<div><b>下一步 · 来源审核</b><p>对照出处与适用时间，标出相互冲突的资料和需要补采的证据。</p></div></div>",
  );
  put(
    "#bottom",
    '<div class="line">' +
      btn("back", "返回修改", "ArrowLeft") +
      '<div class="grow"></div><button class="primary" data-go="3">查看示例报告 ' +
      I("ArrowRight") +
      "</button></div>",
  );
}
function report() {
  put("#sidehead", banner());
  put(
    "#scroll",
    sub +
      "<h1>" +
      heading +
      '</h1><div class="tags">' +
      btn("refs", "证据与来源", "BookOpen") +
      btn("tasks", "3 项待调查", "CircleDashed") +
      '</div><section class="summary"><h2>先试一段步道，再决定是否扩建</h2><p>建议优先调查山脚至林下的步行路线，用可移动座椅和小规模活动测试需求。滨江空间的开放条件仍待核实。</p></section><section class="chapter"><h2><small>01</small>从哪里进入山体？</h2><p>把公共交通、林下停留和滨水通行分开核对。点选下列位置，在地图上查看各自的调查重点。</p><div class="places">' +
      names
        .map(
          (n, i) =>
            '<button data-point="' +
            i +
            '"><em>0' +
            (i + 1) +
            "</em><span><b>" +
            n +
            "</b><small>" +
            ["过街等待与步行连续性", "遮阴、座椅与免费使用条件", "开放时段与岸线管理"][i] +
            "</small></span>" +
            I("Crosshair") +
            "</button>",
        )
        .join("") +
      '</div></section><section class="chapter"><h2><small>02</small>哪些空间可以先试用？</h2><p>优先考察已有硬化地面与林荫交界处，避免把植被覆盖区直接当成可建设用地。' +
      btn("refs", "[1]") +
      "</p>" +
      gap +
      '</section><section class="chapter"><h2><small>03</small>如何组织一次试点？</h2><p>分别在工作日和周末观察。记录停留时长、空间冲突和维护负担，在确认开放条件后，再比较不同规模的试用方案。</p>' +
      btn("future", "调整试点参数", "SlidersHorizontal", "soft") +
      '</section><section class="chapter"><h2><small>04</small>证据与局限</h2><p>地形只反映地表起伏。三个调查点、路径和研究判断是界面演示，未经过实地核验。</p>' +
      btn("refs", "查看来源说明", "ArrowUpRight") +
      "</section>",
  );
  put(
    "#bottom",
    '<div class="asks">' +
      btn("ask1", "哪些资料还缺失？") +
      btn("ask2", "如何控制成本？") +
      "</div>" +
      question(),
  );
  const sc = $("#scroll");
  sc.onscroll = () => {
    if (screen !== 3 || !track) return;
    const f = Array.from(sc.querySelectorAll(".chapter")).filter(
      (e) => e.getBoundingClientRect().top < sc.getBoundingClientRect().top + 165,
    ).length;
    const to = f <= 1 ? 1 : f === 2 ? 0 : f === 3 ? 2 : 1;
    if (to !== selected) {
      highlight(to);
      view.focus(to);
    }
  };
  highlight(selected);
}
function highlight(n: number) {
  selected = n;
  view.options({ active: n });
  document
    .querySelectorAll<HTMLElement>("[data-point]")
    .forEach((item) => item.setAttribute("aria-pressed", String(Number(item.dataset.point) === n)));
}
function pin(key: string | number) {
  if (portal?.reviewing()) return;
  if (typeof key === "string") {
    if (root.dataset.local === "1") return;
    if (compare) changeGroup(key);
    else if (places[0] === key) choose(key);
    else selectHills([key]);
    return;
  }
  highlight(key);
  if (screen === 3) {
    track = false;
    view.focus(key);
    maptools();
    $('[data-point="' + key + '"]').scrollIntoView({ block: "nearest" });
    tip(names[key], notes[key]);
  } else if (screen === 4)
    tip(
      ["换乘驿站", "林下活动台", "滨江休息点", "社区驿站", "起点补给站"][key],
      "概念点位 · 单点投入按 35 万元假设，可在右侧调整数量。",
    );
}
function tip(title: string, content: string) {
  put(
    "#tooltip",
    '<div class="line"><b>' +
      title +
      '</b><button data-action="hide" aria-label="收起">' +
      I("X") +
      "</button></div><p>" +
      content +
      "</p>",
  );
  $("#tooltip").hidden = false;
}
function choose(key: string) {
  if (screen !== 1) go(1);
  const a = tiles[key];
  compare = false;
  selectHills([key]);
  view.set(key, 1);
  root.dataset.local = "1";
  $("#home").hidden = true;
  tip(
    a.name + " · " + a.kind,
    a.brief +
      a.study +
      (key === "eyang"
        ? '<button class="primary" data-go="2">查看示例研究 ' + I("ArrowRight") + "</button>"
        : btn("range", "切换研究地点", "MapPin")),
  );
  $("#place").textContent = a.name;
  $("#credit").textContent = "Copernicus";
}
function slider(
  k: string,
  label: string,
  value: number,
  min: number,
  max: number,
  step: number,
  unit: string,
) {
  return (
    '<label><span class="line">' +
    label +
    '<b id="' +
    k +
    'Label">' +
    value +
    " " +
    unit +
    '</b></span><input type="range" id="' +
    k +
    '" min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    step +
    '" value="' +
    value +
    '" aria-label="' +
    label +
    '"></label>'
  );
}
function scenario() {
  put(
    "#sidehead",
    '<div class="line">' +
      btn("report", "研究报告", "ArrowLeft") +
      '<div class="grow"></div>' +
      btn("refresh", "重置", "RotateCcw") +
      btn("save", "保存情景", "Bookmark", "primary") +
      "</div>",
  );
  put(
    "#scroll",
    '<div class="meta">鹅羊山 <span></span> 2035 未来情景</div><h1>林下公共空间试点</h1><p class="lead">调整活动面积和服务节点，比较不同规模的概念方案。</p><div class="option">' +
      btn("light", "轻量试用") +
      btn("normal", "社区共用") +
      btn("large", "扩展服务") +
      '</div><div class="sliders">' +
      slider("budget", "预算上限", budget, 200, 800, 50, "万元") +
      slider("area", "活动场地面积", area, 400, 2000, 100, "m²") +
      slider("sites", "服务节点", sites, 1, 5, 1, "处") +
      '</div><section class="estimate"><div class="line">建设投入估算 ' +
      btn("math", "计算依据", "Info") +
      '</div><div class="money"><strong id="total"></strong> 万元 <span id="left"></span></div><div id="costBar"></div><div class="breakdown"></div></section><p class="disclaim">本方案仅作情景演示。位置、单价与规模均为假设，不代表已获批准的规划或实际报价。</p>',
  );
  put("#bottom", question());
  document.querySelectorAll<HTMLInputElement>(".sliders input").forEach(
    (i) =>
      (i.oninput = () => {
        budget = +($("#budget") as HTMLInputElement).value;
        area = +($("#area") as HTMLInputElement).value;
        sites = +($("#sites") as HTMLInputElement).value;
        calculate();
      }),
  );
  calculate();
}
function calculate() {
  const parts = [area * 0.18, sites * 35, 40],
    total = Math.round(parts.reduce((a, b) => a + b, 0)),
    remain = budget - total;
  for (const [id, v] of [
    ["budget", budget + " 万元"],
    ["area", area.toLocaleString() + " m²"],
    ["sites", sites + " 处"],
  ]) {
    const s = $("#" + id) as HTMLInputElement;
    s.style.setProperty("--p", (100 * (+s.value - +s.min)) / (+s.max - +s.min) + "%");
    $("#" + id + "Label").textContent = v;
  }
  const j =
    area === 400 && sites === 1 ? 0 : area === 800 && sites === 3 ? 1 : area === 1600 && sites === 5 ? 2 : -1;
  document
    .querySelectorAll(".option button")
    .forEach((b, i) => b.setAttribute("aria-pressed", String(i === j)));
  $("#total").textContent = String(total);
  $("#left").textContent = (remain >= 0 ? "预算余量 " : "超出预算 ") + Math.abs(remain) + " 万元";
  $("#left").classList.toggle("over", remain < 0);
  put(
    "#costBar",
    parts
      .map(
        (n, i) =>
          '<i style="width:' + (100 * n) / Math.max(budget, total) + "%;background:var(--c" + i + ')"></i>',
      )
      .join(""),
  );
  put(
    ".breakdown",
    parts
      .map(
        (n, i) =>
          '<span><i style="background:var(--c' +
          i +
          ')"></i>' +
          ["场地", "节点", "配套"][i] +
          " " +
          Math.round(n) +
          "</span>",
      )
      .join(""),
  );
  view.options({ count: sites, area, ghost: version });
  maptools();
}
function maptools() {
  const content =
    screen === 4
      ? btn("now", "现状") + btn("futureView", "2035 设想")
      : screen === 3
        ? btn("track", track ? "跟随报告" : "恢复跟随", "Focus")
        : screen === 2
          ? '<span class="live">研究范围</span>'
          : "";
  put("#mapSwitch", content);
  if (screen === 4)
    $("#mapSwitch button:nth-child(" + (version ? 2 : 1) + ")").setAttribute("aria-pressed", "true");
  put(
    "#mapLegend",
    screen === 4
      ? '<b>情景示意</b><span class="purple"></span>' + (version ? sites + " 处假设节点" : "现状地形")
      : screen === 2
        ? '<span class="dot"></span>示例研究区 · 半径约 1 km'
        : screen === 3
          ? '<span class="dot"></span>调查点位　<i></i> 建议踏勘路线　<small>示意</small>'
          : "",
  );
}
function go(n: number) {
  screen = n;
  root.dataset.screen = String(n);
  root.dataset.local = "0";
  $("#home").hidden = n !== 1;
  $("#tooltip").hidden = true;
  $("#place").textContent = "鹅羊山";
  $("#credit").textContent = n === 1 ? "Mapzen" : "Copernicus";
  $("#scroll").onscroll = null;
  $("#scroll").scrollTop = 0;
  if (n === 1) {
    view.set("all", 1);
    sync();
    resizeInput();
  } else {
    view.set("eyang", n);
    if (n === 2) working();
    if (n === 3) {
      track = true;
      report();
    }
    if (n === 4) scenario();
  }
  maptools();
  requestAnimationFrame(() => (root.dataset.ready = "1"));
}
function ask(s: string) {
  if (!s) return;
  const text = /钱|预算|成本|费用|万/.test(s)
    ? "当前假设下，场地每减少 100 平方米，建设投入减少 18 万元。少设置一个服务节点则减少 35 万元。"
    : /证据|资料|缺|核实|调查/.test(s)
      ? "还需要分时段的客流记录、免费使用条件和管理方的开放许可。可认领一项现场调查。"
      : "当前为离线设计预览，可体验两种追问示例。";
  dialog(
    "追问示例",
    "<b>" +
      safe(s) +
      "</b><p>" +
      text +
      "</p>" +
      btn("ask1", "哪些资料还缺失？", "FileSearch") +
      btn("ask2", "如何控制成本？", "ChartSpline"),
  );
}
const toggles: Record<string, boolean> = { streets: true, buildings: true, show: true, mask: true };
const input = document.querySelector("textarea")!;
let places = ["eyang"],
  compare = false;
const all = Object.keys(tiles).filter((k) => k !== "all");
function sync() {
  const labels = places.map((k) => tiles[k].name);
  $("#where").textContent = labels.length > 1 ? labels.length + " 座山" : labels[0] || "选择地点";
  $("#where").parentElement!.title = labels.join("、") || "选择地点";
  const group = $("#selection");
  group.hidden = !compare && !places.length;
  const description =
    labels.length > 3
      ? btn("pick", labels.length + " 座山 · 编辑", "MapPin")
      : labels.map((label, i) => btn("remove-" + places[i], label + I("X"))).join("");
  const simple = places.length === 1 && !compare;
  group.innerHTML = compare
    ? description +
      (labels.length > 3 ? "" : btn("pick", "添加地点", "Plus")) +
      btn("compareInfo", "比较方向", "Columns2") +
      btn("clear", "退出比较")
    : simple
      ? btn("hill" + places[0], "查看" + labels[0] + "地形", "Mountain") + btn("clear", "清除", "X")
      : "";
  group.hidden = group.hidden || (simple && places[0] === "eyang" && input.value === task);
  if (screen === 1) view.options({ places });
}
function resizeInput() {
  const measure = input.cloneNode(false) as HTMLTextAreaElement;
  measure.style.cssText =
    "position:fixed;visibility:hidden;pointer-events:none;height:0;transition:none;width:" +
    input.clientWidth +
    "px";
  measure.removeAttribute("id");
  measure.value = input.value;
  measure.style.maxHeight = "none";
  input.after(measure);
  input.style.height = Math.max(26, measure.scrollHeight) + "px";
  measure.remove();
}
function selectHills(next: string[]) {
  places = next;
  if (all.some((k) => input.value === tiles[k].name + task.slice(3))) {
    input.value = places.length === 1 ? tiles[places[0]].name + task.slice(3) : "";
  }
  resizeInput();
  sync();
}
function changeGroup(key: string) {
  const updated = toggleHill(places, key);
  selectHills(updated);
}
function picker() {
  dialog(
    compare ? "选择比较地点" : "选择研究地点",
    "<p>" +
      (compare ? "选择至少两座山，或直接点选地图上的山名。" : "地点将同步高亮到地图。") +
      '</p><div class="mountains">' +
      all
        .map((k) =>
          btn(
            "pick-" + k,
            tiles[k].name,
            places.includes(k) ? "Check" : "",
            places.includes(k) ? "picked" : "",
          ),
        )
        .join("") +
      "</div>" +
      btn("clear", "清除选择", "X") +
      (compare ? btn("done", "完成选择", "Check") : ""),
  );
}
input.oninput = () => {
  if (!input.value.trim()) {
    places = [];
    compare = false;
  }
  const matches = namedHills(input.value, tiles);
  if (matches.length > 1) compare = true;
  if (!compare && matches.length === 1) places = matches;

  if (compare && matches.length > 1) places = matches;
  resizeInput();
  sync();
};
input.onkeydown = (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
    e.preventDefault();
    input.form!.requestSubmit();
  }
};
new ResizeObserver(() => {
  if (input.clientWidth) resizeInput();
}).observe($("#question"));

const portal = ATLAS_CONNECTED
  ? connect(
      view,
      () => ({ question: input.value.trim(), places: places.map((k) => tiles[k].name), role: mode }),
      (scope, locate) => {
        go(1);
        input.value = scope.question;
        mode = scope.role;
        $("#who").textContent = mode;
        const ids = all.filter((k) => scope.places.includes(tiles[k].name));
        compare = ids.length > 1;
        selectHills(ids);
        if (locate && ids.length === 1) {
          choose(ids[0]);
          $("#tooltip").hidden = true;
        }
      },
      {
        get: () => ({
          streets: toggles.streets,
          buildings: toggles.buildings,
          mask: toggles.mask,
          show: toggles.show,
          light,
        }),
        set: (layers) => {
          const { light: day, ...options } = layers;
          Object.assign(toggles, options);
          view.options(options);
          if (light !== day) act("theme");
        },
      },
    )
  : undefined;
function act(key: string) {
  if (portal?.handle(key)) return;
  if (key.startsWith("pick-")) {
    if (compare) {
      changeGroup(key.slice(5));
      picker();
      document.querySelector<HTMLButtonElement>('dialog [data-action="' + key + '"]')?.focus();
    } else selectHills([key.slice(5)]);
    return;
  }
  if (key.startsWith("remove-")) {
    selectHills(places.filter((k) => k !== key.slice(7)));
    return;
  }
  switch (key) {
    case "sample":
      go(2);
      break;
    case "clear":
      compare = false;
      selectHills([]);
      break;
    case "pick":
      picker();
      break;
    case "done":
      if (places.length < 2) compare = false;
      sync();
      break;
    case "compareInfo":
      if (places.length < 2) picker();
      else
        dialog(
          "多山比较 · 研究方向",
          "<p>以下为研究线索，尚未对各山作出评价。</p>" +
            places.map((k) => "<h3>" + tiles[k].name + "</h3><p>" + tiles[k].study + "</p>").join("") +
            link(2, "进入鹅羊山示例"),
        );
      break;
    case "help":
      dialog(
        "湘江 2035 · 设计预览",
        "<p>用数字键 1–4 浏览同一次研究。单击山名选中，再次点击进入局部地形。按 Shift + Enter 换行。可以转动地图、点击调查点，或拖动滑块调整方案。此处的研究进度、报告与推演都是固定示例，不调用模型或上传资料。</p>" +
          ["全域探索", "研究进度", "对照报告", "未来推演"]
            .map((t, i) => link(i + 1, "0" + (i + 1) + "　" + t))
            .join(""),
      );
      break;
    case "theme":
      light = !light;
      root.dataset.light = String(+light);
      view.theme(light);
      put("#theme", I(light ? "Moon" : "Sun"));
      break;
    case "sources":
      dialog("底图与数据来源", $("#lic").innerHTML);
      break;
    case "public":
      dialog(
        "公开研究 · 示例",
        "<p>基于公开报告创建独立研究分支，原始研究保持不变。</p>" +
          link(3, heading) +
          btn("fork", "创建研究分支", "Waypoints"),
      );
      break;
    case "fork":
      branch = true;
      act("mine");
      break;
    case "share":
      dialog(
        "研究分支",
        "<p>在本地预览中复制一份示例研究，不会对外发布。</p>" + btn("fork", "创建研究分支", "Waypoints"),
      );
      break;
    case "tasks":
      dialog(
        "调查任务 · 示例",
        "<p>鹅羊山 · 记录林下休息点的遮阴时段、座位数量和开放条件。请勿采集可识别的个人信息。</p>" +
          btn("claim", claim ? "取消本次认领" : "模拟认领调查", "FileCheck2") +
          link(3, "查看相关研究"),
      );
      break;
    case "claim":
      claim = !claim;
      act("tasks");
      break;
    case "mine":
      dialog(
        "我的研究 · 本次预览",
        link(3, heading + (star ? "　已收藏" : "")) +
          (branch ? link(3, "个人分支 · " + heading) : "") +
          (saved ? btn("load", "已保存方案 · " + saved[2] + " 个节点", "Bookmark") : "") +
          (claim ? btn("tasks", "已认领 · 林下休息点调查", "FileText") : ""),
      );
      break;
    case "profile":
      dialog(
        "研究视角",
        (portal
          ? "<p>请选择 AI 分析的受众与研究视角。</p>"
          : "<p>此原型展示设计研究视角，其他身份仅预览选择效果。</p>") +
          ["公众探索", "设计研究", "城市运营", "产业研究", "学术研究"]
            .map((x) => btn("role" + x, x, x === mode ? "Check" : "ChevronRight"))
            .join(""),
      );
      break;
    case "range":
      dialog(
        "湘江沿岸十一山",
        '<p>选择山体可查看对应地形与研究方向。完整研究流程以鹅羊山为例。</p><div class="mountains">' +
          Object.keys(tiles)
            .map((k) => btn("hill" + k, tiles[k].name))
            .join("") +
          "</div>",
      );
      break;
    case "compare":
      compare = true;
      selectHills(places);
      picker();
      break;
    case "star":
      star = !star;
      put("#sidehead", banner());
      break;
    case "refs":
      dialog(
        "证据与来源",
        '<p>以下资料用于定位和确定调查方向，无法直接证明设施现状或建设许可。</p><a href="' +
          tiles.eyang.source +
          '" target="_blank" rel="noreferrer">01　鹅羊山片区公开报道 ↗</a><p>02　Copernicus GLO-30 地表高程，用于地形浏览，约 30 米采样。</p>' +
          btn("sources", "底图与许可", "Info"),
      );
      break;
    case "math":
      dialog(
        "计算依据 · 示例参数",
        "<p>场地按每平方米 1,800 元，服务节点按每处 35 万元，另计公共配套 40 万元。</p><b>" +
          area +
          " × 0.18 ＋ " +
          sites +
          " × 35 ＋ 40 ＝ " +
          $("#total").textContent +
          " 万元</b><p>仅演示计算关系。未计土地、审批、税费及长期运营费用。</p>",
      );
      break;
    case "light":
      area = 400;
      sites = 1;
      scenario();
      break;
    case "large":
      area = 1600;
      sites = 5;
      scenario();
      break;
    case "refresh":
      budget = 500;
      version = true;
    case "normal":
      area = 800;
      sites = 3;
      scenario();
      break;
    case "save":
      saved = [budget, area, sites];
      act("mine");
      break;
    case "load":
      if (!saved) return;
      [budget, area, sites] = saved;
      go(4);
      break;
    case "now":
    case "futureView":
      version = key === "futureView";
      view.options({ ghost: version });
      maptools();
      break;
    case "track":
      track = !track;
      maptools();
      if (track) $("#scroll").dispatchEvent(new Event("scroll"));
      break;
    case "layers":
      dialog(
        "地图图层",
        (root.dataset.buildings === "failed" ? "<p>建筑数据未能载入。可以继续浏览山体与河道。</p>" : "") +
          ["streets", "buildings", "show", ...(screen === 2 || screen === 3 ? ["mask"] : [])]
            .map((k, i) =>
              btn(
                "toggle" + k,
                ["道路与桥梁", "三维建筑 · 含估算", "地名与标注", "研究范围"][i],
                toggles[k] ? "Check" : "CircleDashed",
              ),
            )
            .join(""),
      );
      break;
    case "hide":
      if (screen === 1) go(1);
      else $("#tooltip").hidden = true;
      break;
    case "reset":
      view.reset();
      break;
    case "plus":
      view.zoom(1.18);
      break;
    case "minus":
      view.zoom(0.84);
      break;
    case "report":
      go(3);
      break;
    case "future":
      go(4);
      break;
    case "back":
      go(1);
      break;
    case "ask1":
      ask("哪些资料还缺失？");
      break;
    case "ask2":
      ask("如何控制成本？");
      break;
    default:
      if (key.startsWith("hill")) choose(key.slice(4));
      if (key.startsWith("role")) {
        mode = key.slice(4);
        $("#who").textContent = mode;
      }
      if (key.startsWith("toggle")) {
        const k = key.slice(6);
        toggles[k] = !toggles[k];
        view.options(toggles);
        act("layers");
      }
  }
}
document.addEventListener("click", (e) => {
  if (!(e.target instanceof Element)) return;
  const b = e.target.closest("button");
  if (!b) return;
  if (b.closest("dialog")) $("dialog").close();
  if (b.dataset.go) {
    if (portal?.navigate() !== false) go(+b.dataset.go);
  } else if (b.dataset.action) act(b.dataset.action);
  else if (b.dataset.point) pin(+b.dataset.point);
});
document.addEventListener("submit", (e) => {
  e.preventDefault();
  if (e.target === $("#question")) {
    if (portal) {
      portal.handle("start");
      return;
    }
    if (compare) {
      act("compareInfo");
      return;
    }
    if (input.value !== task || places[0] !== "eyang" || mode !== "设计研究")
      dialog("研究示例", "<p>本次预览未连接模型，可继续查看鹅羊山的预设研究。</p>" + link(2, "进入示例研究"));
    else go(2);
  } else ask(($("#follow input") as HTMLInputElement).value);
});
window.addEventListener("keydown", (e) => {
  if (
    !(e.target instanceof Element) ||
    e.target.matches("input,textarea") ||
    $("dialog").open ||
    portal?.open()
  )
    return;
  if (/^[1-4]$/.test(e.key)) go(+e.key);
  if (e.key === "Escape") {
    if (screen === 1 || screen === 2) go(1);
    else go(screen === 3 ? 1 : 3);
  }
});
$("#map").addEventListener("manual", () => {
  if (screen === 3 && track) {
    track = false;
    maptools();
  }
});
put("#theme", I("Sun"));
go(Number(root.dataset.start) || 1);
document.addEventListener("legacy-scenario", () => go(4));
// /atlas?q=… (homepage examples): fill the question, focus the named hill, then offer the research options.
const asked = new URLSearchParams(location.search).get("q")?.trim().slice(0, 480);
if (asked) {
  input.value = asked;
  input.dispatchEvent(new Event("input"));
  const named = namedHills(asked, tiles);
  if (named.length === 1) {
    choose(named[0]);
    $("#tooltip").hidden = true;
  }
  if (portal) portal.handle("start");
} else if (portal && (location.hash === "#design" || location.protocol === "file:")) portal.handle("sketch");
