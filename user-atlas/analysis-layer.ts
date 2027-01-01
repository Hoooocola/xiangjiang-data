// Delivery 2b: draws an analysis chain on the local terrain. Result rasters are a draped texture;
// chain nodes float above the region each step describes and avoid each other in screen space.
import * as T from "three";
import { condition, type Chain, type Outcome } from "./analysis";

type Tile = { X: number; Z: number; w: number; h: number };
type Box = [number, number, number, number];
const hit = (a: Box, b: Box) => a[0] < b[2] && a[1] < b[3] && a[2] > b[0] && a[3] > b[1];
export function analysisLayer(
  el: HTMLElement,
  scene: T.Scene,
  camera: T.OrthographicCamera,
  terrain: () => { tile: Tile; ground: (x: number, z: number) => number; overview: boolean },
  draw: () => void,
) {
  const overlay = document.createElement("div");
  overlay.className = "analysis-nodes";
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  overlay.append(svg);
  el.append(overlay);
  let active = false,
    day = -1,
    focus = "",
    picked = 0,
    chain: Chain | undefined,
    outcome: Outcome | undefined,
    mesh: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial> | undefined,
    texture: T.DataTexture | undefined;
  let nodes: { id: string; at: T.Vector3; card: HTMLButtonElement; leader: SVGLineElement }[] = [];
  let pins: { at: T.Vector3; a: HTMLButtonElement }[] = [];
  let links: SVGPolylineElement | undefined;
  const vec = (x: number, z: number, lift = 0.012) => new T.Vector3(x, terrain().ground(x, z) + lift, z);
  function paint() {
    if (!texture || !outcome) return;
    const { w, h } = terrain().tile,
      data = texture.image.data as Uint8Array;
    const step = outcome.results.find((r) => r.step.id === focus && r.step.tool !== "overlay");
    const tone = day ? [38, 38, 38] : [245, 245, 245];
    for (let b = 0; b < h; b++)
      for (let a = 0; a < w; a++) {
        const i = b * w + a,
          k = ((h - 1 - b) * w + a) * 4;
        const final = outcome.final[i],
          part = step?.mask[i];
        const rgb = final ? [72, 48, 255] : part ? tone : [0, 0, 0];
        data.set([...rgb, final ? (step ? 120 : 165) : part ? (day ? 70 : 60) : 0], k);
      }
    texture.needsUpdate = true;
  }
  function build() {
    const { tile, overview } = terrain();
    if (overview || !outcome || !chain) return;
    if (!mesh) {
      const geo = new T.PlaneGeometry(tile.X, tile.Z, tile.w - 1, tile.h - 1);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) pos.setY(i, terrain().ground(pos.getX(i), pos.getZ(i)) + 0.01);
      texture = new T.DataTexture(new Uint8Array(tile.w * tile.h * 4), tile.w, tile.h);
      texture.magFilter = T.LinearFilter;
      mesh = new T.Mesh(
        geo,
        new T.MeshBasicMaterial({
          map: texture,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -4,
        }),
      );
      mesh.renderOrder = 2;
      scene.add(mesh);
    }
    paint();
    overlay.replaceChildren(svg);
    svg.replaceChildren();
    links = document.createElementNS(ns, "polyline");
    links.classList.add("chain");
    svg.append(links);
    const top = outcome.patches[0]?.at ?? [0, 0];
    nodes = outcome.results.map((r, k) => {
      const target =
        r.step.tool === "overlay" ? top : [top[0] + Math.cos(k * 2.1) * 0.55, top[1] + Math.sin(k * 2.1) * 0.55];
      let best = -1,
        dist = Infinity;
      r.mask.forEach((v, i) => {
        if (!v) return;
        const x = ((i % tile.w) / (tile.w - 1) - 0.5) * tile.X,
          z = (Math.floor(i / tile.w) / (tile.h - 1) - 0.5) * tile.Z,
          d = Math.hypot(x - target[0], z - target[1]);
        if (d < dist) {
          dist = d;
          best = i;
        }
      });
      const at =
        best < 0
          ? vec(target[0], target[1])
          : vec(((best % tile.w) / (tile.w - 1) - 0.5) * tile.X, (Math.floor(best / tile.w) / (tile.h - 1) - 0.5) * tile.Z);
      const card = document.createElement("button");
      card.type = "button";
      card.dataset.step = r.step.id;
      card.innerHTML = `<small>0${k + 1}</small><b></b><span></span>`;
      card.onclick = () => el.dispatchEvent(new CustomEvent("nodepick", { detail: r.step.id }));
      overlay.append(card);
      const leader = document.createElementNS(ns, "line");
      svg.append(leader);
      return { id: r.step.id, at, card, leader };
    });
    pins = outcome.patches.slice(0, 6).map((p) => {
      const a = document.createElement("button");
      a.type = "button";
      a.className = "patch";
      a.textContent = String(p.id);
      a.title = `场地 ${p.id} · ${p.area.toFixed(1)} 公顷`;
      a.onclick = () => el.dispatchEvent(new CustomEvent("patchpick", { detail: p.id }));
      overlay.append(a);
      return { at: vec(p.at[0], p.at[1], 0.02), a };
    });
    const seen: [number, number][] = [];
    for (const s of outcome.stops) {
      if (Math.abs(s.at[0]) > tile.X / 2 || Math.abs(s.at[1]) > tile.Z / 2) continue;
      if (seen.some(([x, z]) => Math.hypot(x - s.at[0], z - s.at[1]) < 0.12)) continue;
      seen.push(s.at);
      const a = document.createElement("button");
      a.type = "button";
      a.className = "stop";
      a.dataset.kind = s.kind;
      a.title = `${s.name} · ${s.kind}（OSM）`;
      a.setAttribute("aria-label", a.title);
      overlay.append(a);
      pins.push({ at: vec(s.at[0], s.at[1], 0.015), a });
    }
    update();
  }
  function update() {
    if (!outcome) return;
    nodes.forEach((n, k) => {
      const r = outcome!.results[k];
      n.card.querySelector("b")!.textContent =
        r.step.tool === "overlay" ? `叠加排除 · ≥ ${r.step.value} 公顷` : condition(r.step);
      n.card.querySelector("span")!.textContent =
        r.step.tool === "overlay" ? `${outcome!.patches.length} 处候选场地` : `${Math.round(r.share * 100)}% 陆地满足`;
      n.card.classList.toggle("selected", n.id === focus);
    });
    pins.forEach(({ a }) => a.classList.toggle("selected", a.className.startsWith("patch") && +a.textContent! === picked));
  }
  function render(light: number) {
    if (!active || !mesh) return;
    if (day !== light) {
      day = light;
      paint();
    }
    const w = el.clientWidth,
      h = el.clientHeight,
      p = new T.Vector3();
    const screen = (v: T.Vector3) => {
      p.copy(v).project(camera);
      return [((1 + p.x) * w) / 2, ((1 - p.y) * h) / 2];
    };
    for (const { at, a } of pins) {
      const [x, y] = screen(at);
      a.style.left = x + "px";
      a.style.top = y + "px";
      a.hidden = x < 0 || y < 0 || x > w || y > h;
    }
    const blocked: Box[] = [];
    const panel = document.querySelector("#portal[open]")?.getBoundingClientRect(),
      box = el.getBoundingClientRect();
    if (panel) blocked.push([panel.left - box.left, panel.top - box.top, panel.right - box.left + 8, panel.bottom - box.top]);
    blocked.push([0, h - 70, w, h]);
    const compact = w < 760;
    const shifts: number[][] = [];
    for (const dy of [-96, -170, -40, 60, -250, 140])
      for (const dx of [0, -150, 150, -300, 300, -450, 450]) shifts.push([dx, dy]);
    shifts.sort((a, b) => Math.hypot(a[0], a[1] * 1.4) - Math.hypot(b[0], b[1] * 1.4));
    const points: string[] = [];
    for (const n of nodes) {
      const [x, y] = screen(n.at);
      const cw = n.card.offsetWidth || 150,
        ch = n.card.offsetHeight || 48;
      let chosen: [number, number] | undefined,
        fallback: [number, number] = [x, y - 96],
        least = Infinity;
      for (const [u, v] of shifts) {
        const cx = x + u * (compact ? 0.5 : 1),
          cy = y + v * (compact ? 0.6 : 1);
        const r: Box = [cx - cw / 2, cy - ch / 2, cx + cw / 2, cy + ch / 2];
        const out = r[0] < 4 || r[1] < 4 || r[2] > w - 4 || r[3] > h - 4;
        const overlaps = blocked.filter((b) => hit(r, b)).length + (out ? 2 : 0);
        if (!overlaps) {
          chosen = [cx, cy];
          break;
        }
        if (overlaps < least) {
          least = overlaps;
          fallback = [cx, cy];
        }
      }
      const [cx, cy] = chosen ?? fallback;
      blocked.push([cx - cw / 2 - 6, cy - ch / 2 - 6, cx + cw / 2 + 6, cy + ch / 2 + 6]);
      n.card.style.left = cx + "px";
      n.card.style.top = cy + "px";
      n.card.classList.toggle("crowded", !chosen);
      n.leader.setAttribute("x1", String(x));
      n.leader.setAttribute("y1", String(y));
      n.leader.setAttribute("x2", String(cx));
      n.leader.setAttribute("y2", String(cy + ch / 2));
      points.push(cx + "," + cy);
    }
    links?.setAttribute("points", points.join(" "));
  }
  function clear() {
    if (mesh) {
      scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
      texture?.dispose();
    }
    mesh = texture = undefined;
    active = false;
    chain = outcome = undefined;
    nodes = [];
    pins = [];
    overlay.replaceChildren(svg);
    svg.replaceChildren();
    el.classList.remove("has-analysis");
  }
  return {
    render,
    isActive: () => active,
    clear() {
      if (!active) return;
      clear();
      draw();
    },
    // Scene objects were already disposed by the map when the tile changed.
    detach() {
      mesh = texture = undefined;
      if (active) clear();
    },
    show(next: Chain, result: Outcome, rebuild: boolean) {
      if (rebuild && mesh) clear();
      chain = next;
      outcome = result;
      active = true;
      el.classList.add("has-analysis");
      build();
      draw();
    },
    points() {
      if (!outcome) return [];
      return [...outcome.patches.slice(0, 3).map((p) => vec(p.at[0], p.at[1])), ...nodes.map((n) => n.at)];
    },
    focus(id: string, patch = 0) {
      focus = id;
      picked = patch;
      paint();
      update();
      draw();
    },
  };
}
