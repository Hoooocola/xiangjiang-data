import { generate, prepareDesign, revise, evaluate, type Site, type Plan, type Spec } from "./design";
import { example, revision, readIntent, validateIntent, type Intent } from "./design-intent";
import { tiles, type mount, type Viewpoint } from "./map";
import { cacheFor } from "./analysis-panel";
import type { DesignDisplay, Phase } from "./design-layer";
import { unproject } from "../src/experience/geo";

type View = ReturnType<typeof mount>;
type Layers = { streets: boolean; buildings: boolean; show: boolean; mask: boolean; light: boolean };
export type Controls = { get: () => Layers; set: (v: Layers) => void };
type Frame = {
  name: string;
  camera: Viewpoint;
  layers: Layers;
  display: DesignDisplay;
  before: Spec;
  after: Spec;
};
type Model = (q: string, edit: boolean) => Promise<unknown>;
const titles: Record<Phase, string> = { base: "现状", before: "初稿", after: "当前方案", diff: "修改对比" };
const esc = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const fmt = (v: number, unit: string, dec = 0) => (Number.isFinite(v) ? v.toFixed(dec) + unit : "缺少数据");
const btn = (k: string, name: string, active = false) =>
  `<button type="button" data-d="${k}" aria-pressed="${active}">${esc(name)}</button>`;
const num = (i: number) => String(i + 1).padStart(2, "0");
const marker = "xj:design:1:";
export function designPanel(
  view: View,
  root: HTMLElement,
  id: string,
  question: string,
  controls: Controls,
  model?: Model,
  source = "本地解析",
  initial?: Intent,
) {
  const map = document.querySelector<HTMLElement>("#map")!,
    box = root.closest("dialog")!,
    tile = tiles[id];
  const startLayers = controls.get(),
    startCamera = view.snapshot();
  const key = marker + id,
    events = new AbortController(),
    opts = { signal: events.signal };
  let site: Site, before: Plan, after: Plan, undo: Plan | undefined;
  let frames: Frame[] = [],
    current = -1,
    previous: Frame | undefined;
  let display: DesignDisplay = { phase: "after", route: true, mass: true, selected: -1 };
  let active = true,
    waiting = false,
    origin = source,
    notice = "";
  const stage = document.createElement("div");
  stage.className = "design-show";
  stage.hidden = true;

  const fresh = (intent: Intent) => {
    const next = prepareDesign(cacheFor(id), id, !!intent.waterfront, !!intent.gentle);
    const plan = generate(next, intent);
    site = next;
    before = after = plan;
    undo = undefined;
    display = { phase: "after", route: true, mass: true, selected: -1 };
  };
  fresh(initial ?? readIntent(question, false));
  const isFrame = (f: Frame) => {
    if (
      !f ||
      typeof f.name !== "string" ||
      f.name.length > 48 ||
      !f.display ||
      !Object.hasOwn(titles, f.display.phase) ||
      !Number.isInteger(f.display.selected) ||
      f.display.selected < -1 ||
      !f.camera ||
      !f.layers
    )
      return false;
    if (
      ![f.camera.position, f.camera.target].every(
        (a) => Array.isArray(a) && a.length === 3 && a.every((v) => Number.isFinite(v) && Math.abs(v) < 100),
      ) ||
      !Number.isFinite(f.camera.zoom) ||
      f.camera.zoom < 0.65 ||
      f.camera.zoom > 3.8
    )
      return false;
    if (
      ![
        f.display.route,
        f.display.mass,
        f.layers.show,
        f.layers.streets,
        f.layers.mask,
        f.layers.buildings,
        f.layers.light,
      ].every((b) => typeof b === "boolean")
    )
      return false;
    return (
      [f.before, f.after].every(
        (s) =>
          s &&
          typeof s.gentle === "boolean" &&
          typeof s.waterfront === "boolean" &&
          Array.isArray(s.nodes) &&
          s.nodes.length >= 2 &&
          s.nodes.length <= 5 &&
          f.display.selected < s.nodes.length,
      ) && f.before.nodes.length === f.after.nodes.length
    );
  };
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (Array.isArray(raw)) frames = raw.slice(0, 5).filter(isFrame);
  } catch {
    notice = "浏览器未开放存储，本次汇报只在当前页面保留。";
  }
  const persist = () => {
    try {
      localStorage.setItem(key, JSON.stringify(frames));
      notice = "已保存在此浏览器，当前图幅共 " + frames.length + " 幕。";
    } catch {
      notice = "浏览器未开放存储，当前页面仍可播放。";
    }
  };
  const snapshot = (name: string): Frame => ({
    name,
    display: { ...display },
    camera: view.snapshot(),
    layers: controls.get(),
    before: before.spec,
    after: after.spec,
  });
  const draw = () => view.design.show(site, before, after, display);
  const fit = (n?: number) => view.research.fit(view.design.points(n), n !== undefined);
  const load = (f: Frame) => {
    if (!isFrame(f)) throw Error("场景格式无效，请重新保存。");
    const next = prepareDesign(cacheFor(id), id, f.after.waterfront, f.after.gentle);
    const a = evaluate(next, f.before),
      b = evaluate(next, f.after);
    site = next;
    before = a;
    after = b;
    display = { ...f.display };
    controls.set(f.layers);
    draw();
    view.restore(f.camera);
  };
  function summary(plan: Plan) {
    return `${plan.nodes.length} 个节点 · 慢行 ${fmt(plan.length, " m")} · 沿用道路 ${fmt((plan.reuse * 100) / plan.length, "%", 0)}`;
  }
  const diff = () => {
    const changed = after.nodes.flatMap((n, k) => {
      const prev = before.nodes[k];
      if (n.cell === prev.cell && n.height === prev.height) return [];
      const d = Math.hypot(n.at[0] - prev.at[0], n.at[1] - prev.at[1]) * 1000;
      return [
        `<div class="d-changed"><strong>${num(k)} 号 · 平移 ${fmt(d, " m")}</strong><dl>${[
          ["站点直距", fmt(prev.distance, " m"), fmt(n.distance, " m")],
          ["站点步行", fmt(prev.minutes, " 分钟", 1), fmt(n.minutes, " 分钟", 1)],
          ["体量高度", prev.height + " m", n.height + " m"],
        ]
          .map(([l, a, b]) => `<dt>${l}</dt><dd>${a} → <b>${b}</b></dd>`)
          .join("")}</dl></div>`,
      ];
    });
    return changed.length
      ? `<div class="d-compare">${changed.join("")}<small>慢行总长 ${fmt(before.length, " m")} → ${fmt(after.length, " m")}　灰色虚线标记原位置和路径</small></div>`
      : "";
  };
  const showNotice = (v: string) => {
    notice = v;
    const el = root.querySelector<HTMLElement>(".d-notice");
    if (el) el.textContent = v;
  };
  let draft = revision;
  function paint() {
    const input = root.querySelector<HTMLTextAreaElement>("#design-edit");
    if (input) draft = input.value;
    const plan = display.phase === "before" ? before : after,
      changes = diff();
    root.innerHTML = `<div class="design-panel">
  <small>${esc(tile.name)}${site.waterfront ? " · 滨江带" : ""}　/　设计假设　·　${esc(origin)}</small>
  <div class="d-shortcuts">${btn("editJump", "修改方案")}${btn("sceneJump", "汇报场景 · " + frames.length)}</div>
  <div class="d-tabs">${(Object.keys(titles) as Phase[]).map((k) => btn(k, titles[k], display.phase === k)).join("")}</div>
  <div class="d-notice" role="status">${esc(notice)}</div>
  <div class="d-overview"><b>${display.phase === "base" ? "现状地形 · 已隐藏假设图层" : summary(plan)}</b>
  <small>${site.buses.length ? "公交站" : "公共交通站"}至节点的步行估算 · ${site.stops.length} 个图幅内站点</small></div>
  ${display.phase === "diff" ? changes || "<p>尚未修改，初稿与当前方案一致。</p>" : ""}
  <div class="d-nodes">${plan.nodes.map((n, k) => `<button type="button" data-d="pick-${k}" aria-pressed="${display.selected === k}"><b>${num(k)}</b><span>${["入口休憩", "公共活动", "观景停留", "沿途补给", "步道终点"][k]} · ${n.height} m<small>${esc(n.stop ?? "无站点")}　${fmt(n.distance, " m")}</small></span><strong>${fmt(display.phase === "base" ? n.baseline : n.minutes, " 分", 1)}</strong></button>`).join("")}</div>
  <div class="d-flags">${btn("route", "慢行路径", display.route)}${btn("mass", "建筑体量", display.mass)}${btn("frame", "全案取景")}</div>
  <form data-design-edit><label for="design-edit">${display.selected >= 0 ? num(display.selected) + " 号节点" : "自动选择节点"} · 修改方案</label>
  <textarea id="design-edit" required maxlength="480" rows="2">${esc(draft)}</textarea>
  <button class="primary" type="submit">应用修改</button>${model ? btn("model", "模型解析 · 1 次") : ""}${undo ? btn("undo", "撤销") : ""}${changes ? btn("reset", "还原初稿") : ""}</form>
  <details class="d-info"><summary>选址依据、坐标和数据缺口</summary><p>节点坡度 ≤ ${site.limit}°，避开已知建筑、道路和水面。${site.waterfront ? "按行取主水面同侧岸线，离岸约 " + (site.gentle ? 60 : 30) + "–300 米。" : ""}路径优先已有路，按约 ${Math.round(site.g.cell)} 米格网串联。假设路径按道路速度通行，路外速度按 60% 估算。体量平面为 18 × 12 米，图示高度有夸张。</p>
  ${plan.nodes
    .map((n, k) => {
      const ll = unproject([(n.at[0] + tile.x) * 10, (n.at[1] + tile.z) * 10]);
      return `<p>${num(k)} · WGS84 ${ll.map((x) => x.toFixed(5)).join("，")}<br>坡度 ${n.slope.toFixed(1)}° · 同址现状步行 ${fmt(n.baseline, " 分钟", 1)} → 加入慢行路径 ${fmt(n.minutes, " 分钟", 1)}</p>`;
    })
    .join("")}
  <p>最近站按直线选取，最短步行可来自另一站。地形来自 Copernicus，路网和建筑来自 Overture 与 OSM，站点来自 OSM。${id === "dawang" ? "已排除报道停运的植物公园站。" : ""}尚缺生态敏感区、防洪许可、权属、过街条件及居民需求调查，不能据此判断可建性或生态收益。</p></details>
  <section class="d-frames" id="saved-frames"><h3>汇报场景 <small>${frames.length} / 5</small></h3>
  <label>保存当前镜头、图层和方案<input maxlength="48" aria-label="场景标题" value="${titles[display.phase]} · ${esc(tile.name)}"></label>
  ${frames.length < 5 ? btn("save", "保存这一幕") : ""}${frames.length ? btn("play", "全屏汇报") : btn("three", "生成三幕汇报")}
  ${frames.map((f, k) => `<div class="d-frame">${btn("load-" + k, num(k) + "　" + f.name)}${k ? btn("up-" + k, "前移") : ""}${btn("remove-" + k, "移除")}</div>`).join("")}
  <small>仅在本机此浏览器保存。点击场景可继续编辑，左右键翻页，Esc 退出。</small></section></div>`;
    draw();
  }
  async function apply(text: string, ai = false) {
    if (waiting) return;
    waiting = true;
    try {
      if (ai) showNotice("正在解析指令…");
      const intent = ai && model ? validateIntent(await model(text, true), true) : readIntent(text, true);
      if (!active) return;
      const result = revise(site, after, intent, display.selected < 0 ? undefined : display.selected);
      undo = after;
      after = result.plan;
      display = { ...display, phase: "diff", selected: result.changed };
      origin = ai ? "个人模型" : "本地解析";
      notice = `已更新 ${num(result.changed)} 号节点，步行时间与路径已重算。`;
      paint();
      fit();
      box.scrollTop = 0;
    } catch (e) {
      showNotice(e instanceof Error ? e.message : "解析失败，请改用本地指令。");
      box.scrollTop = 0;
    } finally {
      waiting = false;
    }
  }
  function play(i: number) {
    const f = frames[i];
    if (!f) return;
    try {
      load(f);
    } catch {
      finish();
      showNotice("该场景与当前地图不匹配，请重新保存。");
      box.scrollTop = 0;
      return;
    }
    current = i;
    document.documentElement.classList.add("design-playing");
    stage.hidden = false;
    stage.innerHTML = `<div><small>${num(i)} / ${num(frames.length - 1)}　·　${esc(tile.name)}　·　设计假设</small><h2>${esc(f.name)}</h2><p>${display.phase === "base" ? "现状地形与交通网络" : summary(display.phase === "before" ? before : after)}</p>${display.phase === "diff" ? diff() : ""}</div><div class="d-play">${btn("prev", "上一幕")}${btn("next", i === frames.length - 1 ? "结束" : "下一幕")}${btn("exit", "退出汇报")}</div>`;
    stage.querySelector<HTMLButtonElement>("[data-d=next]")!.focus({ preventScroll: true });
  }
  function finish() {
    if (current < 0) return;
    current = -1;
    stage.hidden = true;
    document.documentElement.classList.remove("design-playing");
    if (document.fullscreenElement === document.documentElement)
      void document.exitFullscreen().catch(() => {});
    if (previous && active) {
      load(previous);
      paint();
      root.querySelector<HTMLButtonElement>("[data-d=play]")?.focus();
    }
    previous = undefined;
  }
  const pick = (k: number, fly: boolean) => {
    display.selected = display.selected === k ? -1 : k;
    if (display.phase === "base") display.phase = "after";
    paint();
    if (fly) fit(display.selected < 0 ? undefined : k);
  };
  function handle(e: Event) {
    const key = (e.target as Element).closest<HTMLElement>("[data-d]")?.dataset.d;
    if (!key || waiting) return;
    e.stopPropagation();
    const [action, t] = key.split("-"),
      k = Number(t);
    try {
      if (current >= 0) {
        if (action === "exit" || (action === "next" && current === frames.length - 1)) finish();
        else if (action === "prev" || action === "next")
          play(Math.max(0, current + (action === "prev" ? -1 : 1)));
        return;
      }
      if (action === "editJump" || action === "sceneJump") {
        const field = root.querySelector<HTMLElement>(
          action === "editJump" ? "#design-edit" : ".d-frames input",
        )!;
        field.scrollIntoView({ block: "center" });
        field.focus({ preventScroll: true });
        return;
      }
      if (action === "model") return void apply(root.querySelector("textarea")!.value, true);
      if (action === "pick") return pick(k, true);
      if (action === "frame") {
        display.selected = -1;
        paint();
        fit();
        return;
      }
      if (action === "play") {
        previous = snapshot("恢复");
        play(0);
        if (current >= 0 && document.fullscreenEnabled)
          void document.documentElement.requestFullscreen().catch(() => {});
        return;
      }
      if (action === "load") {
        load(frames[k]);
        undo = undefined;
        origin = "已存场景";
        notice = "已恢复场景。";
        box.scrollTop = 0;
      } else if (action === "save" && frames.length < 5) {
        frames.push(snapshot(root.querySelector("input")!.value.trim() || titles[display.phase]));
        persist();
      } else if (action === "three" && !frames.length) {
        frames = (["base", "before", diff() ? "diff" : "after"] as Phase[]).map((phase) => ({
          ...snapshot(titles[phase]),
          display: { ...display, phase },
        }));
        persist();
      } else if (action === "remove") {
        frames.splice(k, 1);
        persist();
      } else if (action === "up" && k > 0) {
        [frames[k - 1], frames[k]] = [frames[k], frames[k - 1]];
        persist();
      } else if (action === "undo" && undo) {
        after = undo;
        undo = undefined;
        display.phase = "after";
        notice = "已撤销最近一次修改。";
      } else if (action === "reset") {
        undo = after;
        after = before;
        display.phase = "after";
        notice = "已恢复初稿。";
      } else if (action === "route" || action === "mass") display[action] = !display[action];
      else if (Object.hasOwn(titles, action)) {
        display.phase = action as Phase;
        notice = "";
      }
      paint();
    } catch (err) {
      showNotice(err instanceof Error ? err.message : "未能恢复场景");
      box.scrollTop = 0;
    }
  }
  root.addEventListener(
    "submit",
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      void apply(root.querySelector("textarea")!.value);
    },
    opts,
  );
  root.addEventListener("click", handle, opts);
  stage.addEventListener("click", handle, opts);
  map.addEventListener(
    "designpick",
    (e) => {
      if (current < 0 && !waiting) pick((e as CustomEvent<number>).detail, false);
    },
    opts,
  );
  document.addEventListener(
    "fullscreenchange",
    () => {
      if (!document.fullscreenElement) finish();
    },
    opts,
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if (current < 0) return;
      if (["Escape", "ArrowLeft", "ArrowRight"].includes(e.key)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.key === "Escape" || (e.key === "ArrowRight" && current === frames.length - 1)) finish();
        else play(Math.max(0, current + (e.key === "ArrowLeft" ? -1 : 1)));
      }
    },
    { ...opts, capture: true },
  );
  document.body.append(stage);
  box.classList.add("design-dock");
  paint();
  fit();
  return () => {
    active = false;
    events.abort();
    finish();
    stage.remove();
    box.classList.remove("design-dock");
    view.research.interrupt();
    view.design.clear();
    controls.set(startLayers);
    if (view.tile() === id) view.restore(startCamera);
  };
}
export { example };
