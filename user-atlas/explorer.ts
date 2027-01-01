import { tiles, type mount } from "./map";
import { groupFeatures, references, palette, type Part, type Reference } from "./spatial";
type View = ReturnType<typeof mount>;
const esc = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const link = (s: string) =>
  /^https?:\/\//i.test(s)
    ? `<a href="${esc(s)}" target="_blank" rel="noopener noreferrer">查看定位来源 ↗</a>`
    : esc(s);
const unique = <T>(list: T[]) => Array.from(new Set(list));
export function explorer(view: View, box: HTMLDialogElement) {
  const map = document.querySelector<HTMLElement>("#map")!;
  const layer = view.research;
  const strip = document.createElement("div");
  strip.className = "study-strip";
  strip.hidden = true;
  map.append(strip);
  const card = document.createElement("section");
  card.className = "object-card";
  card.hidden = true;
  map.append(card);
  const disabled = new Set<string>();
  let refs: Reference[] = [],
    parts: Part[] = [],
    places: string[] = [],
    following = true,
    busy = false,
    focus = "",
    current = "",
    alpha = 1,
    precise = false,
    expanded = false,
    fresh = "",
    // The hill the research started on. Off-tile places never move the camera by themselves.
    home = "";
  let timer = 0,
    manualUntil = 0;
  const features = () => groupFeatures(refs, disabled, current, precise);
  const outside = () => features().filter((f) => f.object.geometry && !layer.contains(f.object));
  function paint() {
    const show = features();
    if (!home) home = view.tile();
    layer.update(show, busy, alpha, fresh);
    fresh = "";
    layer.select(focus);
    const count = strip.querySelector("[data-count]");
    if (count) count.textContent = show.filter((f) => layer.contains(f.object)).length + " 个已定位";
    const away = strip.querySelector<HTMLButtonElement>("[data-outside]");
    if (away) {
      const n = outside().length;
      away.hidden = !n || view.tile() === "all";
      away.textContent = "图幅外 " + n + " 处";
    }
  }
  // Leaving the hill is always an explicit choice: a strip button or picking an off-tile place.
  function overview() {
    if (view.tile() === "all") return;
    view.set("all", 1);
    document.querySelector("#credit")!.textContent = "Mapzen";
  }
  function back() {
    if (!home || home === "all" || view.tile() === home) return;
    view.set(home, 1);
    document.querySelector("#credit")!.textContent = "Copernicus";
    card.hidden = true;
    tools();
    paint();
    layer.frame();
  }
  const hillName = () => (home && home !== "all" ? tiles[home]?.name || "目标山体" : "");
  function tools() {
    strip.hidden = false;
    const done = parts.filter((p) => !["等待中", "分析中"].includes(p.status)).length;
    strip.innerHTML = `<div class="strip-line">${busy ? `<i class="pulse"></i><span>${done} / ${parts.length || 9}</span>` : ""}<span data-count></span><button data-outside hidden title="在全域视图中查看目标山体以外的相关地点"></button>${view.tile() === "all" && hillName() ? `<button data-back>回到${esc(hillName())}</button>` : ""}<button data-track aria-pressed="${following}">${following ? "跟随报告" : "恢复跟随"}</button><button data-pro aria-expanded="${expanded}">专业图层</button></div><div class="study-settings" ${expanded ? "" : "hidden"}><b>研究图层</b>
  ${parts.map((p) => `<label><input type="checkbox" data-layer="${esc(p.id)}" ${disabled.has(p.id) ? "" : "checked"}><i style="background:${palette[p.id] || "#aecaff"}"></i>${esc(p.name)}<small>${unique(refs.filter((r) => r.part === p.id && r.object.geometry).map((r) => r.object.id)).length}</small></label>`).join("")}
  <small>共 ${unique(refs.filter((r) => r.object.geometry).map((r) => r.object.id)).length} 个空间对象 · ${unique(refs.filter((r) => !r.object.geometry).map((r) => r.object.id)).length} 个待定位</small>
  <label><input type="checkbox" data-precise ${precise ? "checked" : ""}>隐藏概略位置与仅回答提及项</label>
  <label>透明度<input type="range" min="20" max="100" value="${alpha * 100}" aria-label="研究图层透明度"></label>
  <small>虚线表示概略位置或仅在问题、回答中提及。点、线、面只表示地点关联。</small>
  <button data-fit>查看全部位置</button></div>`;
  }
  function mark(id: string) {
    focus = id;
    layer.select(id);
    box
      .querySelectorAll<HTMLElement>("[data-spot]")
      .forEach((b) => b.classList.toggle("focused", b.dataset.spot === id));
  }
  function follow(enabled: boolean) {
    following = enabled;
    const btn = strip.querySelector("button[data-track]");
    if (btn) {
      btn.textContent = enabled ? "跟随报告" : "恢复跟随";
      btn.setAttribute("aria-pressed", String(enabled));
    }
  }
  function manual() {
    if (!layer.isActive()) return;
    follow(false);
    clearTimeout(timer);
    layer.interrupt();
  }
  map.addEventListener("manual", manual);
  let reflow = 0;
  new ResizeObserver(() => {
    clearTimeout(reflow);
    reflow = window.setTimeout(() => {
      if (layer.isActive() && following) layer.frame(focus || undefined);
    }, 130);
  }).observe(map);
  function chapter() {
    if (!layer.isActive() || busy || performance.now() < manualUntil) return;
    const limit = box.getBoundingClientRect().top + Math.min(165, box.clientHeight * 0.35);
    const all = Array.from(box.querySelectorAll<HTMLElement>("article[data-part]")).filter(
      (n) => n.getClientRects().length,
    );
    const section = all.filter((n) => n.getBoundingClientRect().top <= limit).pop();
    const part = section?.dataset.part;
    if (!part) return;
    const visible = Array.from(section!.querySelectorAll<HTMLElement>("p [data-spot]")).filter(
      (b) =>
        b.getClientRects().length &&
        b.getBoundingClientRect().bottom >= limit - 32 &&
        b.getBoundingClientRect().top <= limit + 120,
    );
    const visibleID = visible[0]?.dataset.spot;
    if (current === part) {
      if (visibleID && visibleID !== focus) mark(visibleID);
      return;
    }
    current = part;
    card.hidden = true;
    const items = features().filter((f) => f.refs.some((r) => r.part === part));
    const target =
      items.find((f) => f.object.id === visibleID) ??
      items.find((f) => !f.object.id.startsWith("hill-")) ??
      items[0];
    paint();
    mark(target?.object.id || "");
    if (following && target && layer.contains(target.object)) layer.frame(target.object.id);
  }
  box.addEventListener("scroll", () => {
    clearTimeout(timer);
    timer = window.setTimeout(chapter, 170);
  });
  function pick(id: string, part?: string, reverse = false) {
    const related = refs.filter((r) => r.object.id === id);
    if (!related.length) return;
    const ref =
      related.find((r) => r.part === (part || current)) ?? related.find((r) => r.hit >= 0) ?? related[0];
    const o = ref.object;
    current = ref.part;
    if (o.geometry) {
      disabled.delete(current);
      if (o.precision === "概略位置" || ref.kind === "仅回答提及" || ref.kind === "问题提及") precise = false;
      if (!layer.contains(o)) overview();
      tools();
      paint();
      layer.frame(id);
    }
    mark(id);
    manualUntil = performance.now() + 900;
    if (reverse) {
      const target = box.querySelector<HTMLElement>('article[data-part="' + current + '"]');
      if (target) {
        const process = target.closest("details");
        if (process) process.open = true;
        const hit = target.querySelector("details");
        if (hit && ref.hit >= 0) hit.open = true;
        const paragraph = target.querySelector<HTMLElement>('[data-hit="' + ref.hit + '"]') || target;
        box.scrollTop += paragraph.getBoundingClientRect().top - box.getBoundingClientRect().top - 74;
      }
    }
    const labels = unique(related.map((r) => parts.find((p) => p.id === r.part)?.name).filter(Boolean));
    card.hidden = false;
    card.innerHTML = `<button data-dismiss aria-label="关闭位置详情">×</button><small>${esc(o.hill)} · ${esc(o.precision)}</small><h3>${esc(o.name)}</h3>
    <p>${esc(o.description)}</p><small>${esc(labels.join(" · "))} · ${ref.kind}</small><p>${link(o.source)}</p>
    ${!o.geometry ? "<p>没有可靠坐标，暂不落图。</p>" : ""}
    ${unique(related.filter((r) => r.hit >= 0).map((r) => r.part))
      .map(
        (id) =>
          `<button data-source="${esc(id)}">查看${esc(parts.find((p) => p.id === id)!.name)}证据 ↗</button>`,
      )
      .join("")}
    ${box.querySelector("[data-form=follow]") ? "<button data-ask>追问此处</button>" : ""}`;
  }
  card.onclick = (e) => {
    e.stopPropagation();
    const button = (e.target as Element).closest("button");
    if (!button) return;
    if (button.hasAttribute("data-dismiss")) card.hidden = true;
    if (button.dataset.source) pick(focus, button.dataset.source, true);
    if (button.hasAttribute("data-ask")) {
      const area = box.querySelector<HTMLTextAreaElement>("[data-form=follow] textarea");
      if (area) {
        area.value = "关于" + card.querySelector("h3")!.textContent + "，" + area.value;
        area.focus();
        card.hidden = true;
      }
    }
  };
  map.addEventListener("objectpick", (e) => pick((e as CustomEvent).detail, undefined, true));
  strip.onclick = (e) => {
    e.stopPropagation();
    const b = (e.target as Element).closest("button");
    if (!b) return;
    if (b.hasAttribute("data-track")) {
      follow(!following);
      if (following) {
        current = "";
        manualUntil = 0;
        paint();
        layer.frame();
        chapter();
      } else layer.interrupt();
    }
    if (b.hasAttribute("data-outside")) {
      overview();
      card.hidden = true;
      tools();
      paint();
      layer.frame();
    }
    if (b.hasAttribute("data-back")) back();
    if (b.hasAttribute("data-pro")) {
      expanded = !expanded;
      tools();
      paint();
    }
    if (b.hasAttribute("data-fit")) {
      expanded = false;
      follow(true);
      tools();
      paint();
      layer.frame();
    }
  };
  strip.oninput = (e) => {
    const input = e.target as HTMLInputElement;
    if (input.dataset.layer) {
      if (input.checked) disabled.delete(input.dataset.layer);
      else disabled.add(input.dataset.layer);
    }
    if (input.type === "range") alpha = +input.value / 100;
    if (input.hasAttribute("data-precise")) precise = input.checked;
    card.hidden = true;
    paint();
  };
  function decorate(section: HTMLElement, p: Part) {
    const matched = refs.filter((r) => r.part === p.id);
    const ids = unique(matched.map((r) => r.object.id));
    if (!ids.length) return;
    const spot = (id: string) => {
      const o = matched.find((r) => r.object.id === id)!.object;
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.spot = id;
      b.textContent = o.name;
      b.title = o.precision;
      b.className = "geo-link";
      return b;
    };
    const names = new Map<string, string>();
    for (const r of matched)
      if (!matched.some((v) => v.object.name === r.object.name && v.object.id !== r.object.id))
        names.set(r.object.name, r.object.id);
    const keys = [...names.keys()].sort((a, b) => b.length - a.length);
    section.querySelectorAll("p").forEach((p) => {
      for (const n of Array.from(p.childNodes)) {
        if (n.nodeType !== Node.TEXT_NODE) continue;
        let str = n.textContent || "";
        const fragment = document.createDocumentFragment();
        while (str) {
          const next = keys
            .map((name) => ({ name, index: str.indexOf(name) }))
            .filter((v) => v.index >= 0)
            .sort((a, b) => a.index - b.index)[0];
          if (!next) break;
          fragment.append(str.slice(0, next.index), spot(names.get(next.name)!));
          str = str.slice(next.index + next.name.length);
        }
        fragment.append(str);
        n.replaceWith(fragment);
      }
    });
    const chips = document.createElement("div");
    chips.className = "spot-list";
    ids.forEach((id) => {
      const b = spot(id),
        r = matched.find((r) => r.object.id === id)!;
      if (!r.object.geometry) b.append(" · 待定位");
      else if (r.kind === "仅回答提及") b.append(" · 提及");
      chips.append(b);
    });
    section.querySelector("strong")?.nextElementSibling?.after(chips);
  }
  box.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLElement>("[data-spot]");
    if (b) pick(b.dataset.spot!, b.closest<HTMLElement>("[data-part]")?.dataset.part);
  });
  box.addEventListener("mouseover", (e) => {
    const b = (e.target as Element).closest<HTMLElement>("[data-spot]");
    if (b) layer.select(b.dataset.spot!);
  });
  box.addEventListener("mouseout", (e) => {
    if ((e.target as Element).closest("[data-spot]")) layer.select(focus);
  });
  function update(next: Part[], scope: string[], loading: boolean, query: string, changed?: string) {
    parts = next;
    places = scope;
    busy = loading;
    refs = references(parts, places, undefined, query);
    if (changed) fresh = changed;
    box.querySelectorAll<HTMLElement>("article[data-part]").forEach((a) => {
      const p = parts.find((v) => v.id === a.dataset.part);
      if (p && (!changed || p.id === changed)) decorate(a, p);
    });
    tools();
    paint();
    if (!loading && following) layer.frame();
  }
  function clear() {
    clearTimeout(timer);
    busy = false;
    parts = [];
    refs = [];
    places = [];
    current = focus = "";
    manualUntil = 0;
    expanded = precise = false;
    fresh = home = "";
    following = true;
    alpha = 1;
    disabled.clear();
    card.hidden = strip.hidden = true;
    card.replaceChildren();
    strip.replaceChildren();
    layer.clear();
  }
  return {
    update,
    clear,

    active: () => layer.isActive(),
  };
}
