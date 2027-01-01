import * as T from "three";
import type { Plan, Site } from "./design";
import { position } from "./analysis";

export type Phase = "base" | "before" | "after" | "diff";
export type DesignDisplay = { phase: Phase; route: boolean; mass: boolean; selected: number };

// The model stays in local tile kilometres. DOM labels use independent screen coordinates.
export function designLayer(
  el: HTMLElement,
  scene: T.Scene,
  camera: T.OrthographicCamera,
  ground: (x: number, z: number) => number,
  draw: () => void,
) {
  const overlay = document.createElement("div");
  overlay.className = "design-markers";
  el.append(overlay);
  let group: T.Group | undefined;
  let anchors: { pin: HTMLButtonElement; v: T.Vector3 }[] = [];
  let focus: T.Vector3[] = [];
  function clear(redraw = true) {
    if (!group) return;
    group.removeFromParent();
    group.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Line) {
        o.geometry.dispose();
        for (const m of [o.material].flat()) m.dispose();
      }
    });
    group = undefined;
    anchors = [];
    focus = [];
    overlay.replaceChildren();
    el.classList.remove("has-design");
    if (redraw) draw();
  }
  const surface = ([x, z]: [number, number], raise = 0.009) => new T.Vector3(x, ground(x, z) + raise, z);
  function show(site: Site, before: Plan, after: Plan, display: DesignDisplay) {
    clear(false);
    const layer = new T.Group();
    group = layer;
    scene.add(layer);
    el.classList.add("has-design");
    const { phase, route, mass, selected } = display,
      plan = phase === "before" ? before : after;
    focus = plan.nodes.map((n) => surface(n.at));
    if (phase === "base") {
      draw();
      return;
    }
    const line = (points: T.Vector3[], old = false) => {
      if (points.length < 2) return;
      const geometry = new T.BufferGeometry().setFromPoints(points);
      const mat = old
        ? new T.LineDashedMaterial({
            color: 0x989898,
            dashSize: 0.025,
            gapSize: 0.014,
            depthTest: false,
            transparent: true,
          })
        : new T.LineBasicMaterial({ color: 0xe4e0ff, depthTest: false, transparent: true });
      const l = new T.Line(geometry, mat);
      l.computeLineDistances();
      l.renderOrder = 12;
      layer.add(l);
    };
    const trail = (p: Plan) => p.path.map((i) => surface(position(site.g, i)));
    const solid = (
      geometry: T.BufferGeometry,
      at: T.Vector3,
      color: number,
      alpha: number,
      order: number,
    ) => {
      const obj = new T.Mesh(
        geometry,
        new T.MeshBasicMaterial({
          color,
          opacity: alpha,
          transparent: true,
          depthTest: false,
          depthWrite: false,
        }),
      );
      obj.position.copy(at);
      obj.renderOrder = order;
      layer.add(obj);
      return obj;
    };
    if (phase === "diff") {
      if (route) line(trail(before), true);
      before.nodes.forEach((n, k) => {
        const dest = plan.nodes[k];
        if (n.cell === dest.cell && n.height === dest.height) return;
        const v = surface(n.at);
        focus.push(v);
        if (n.cell !== dest.cell) {
          line([v, surface(dest.at)], true);
          solid(new T.RingGeometry(0.021, 0.026, 40).rotateX(-Math.PI / 2), v, 0x999999, 0.95, 13);
        }
        if (mass) {
          const h = n.height * 0.0053;
          const wire = new T.LineSegments(
            new T.EdgesGeometry(new T.BoxGeometry(0.018, h, 0.012)),
            new T.LineBasicMaterial({ color: 0x999999, transparent: true, depthTest: false }),
          );
          wire.position.copy(v);
          wire.position.y += h / 2;
          wire.renderOrder = 14;
          layer.add(wire);
        }
      });
    }
    if (route) {
      const points = trail(plan);
      const path = new T.CurvePath<T.Vector3>();
      for (let i = 1; i < points.length; i++) path.add(new T.LineCurve3(points[i - 1], points[i]));
      solid(
        new T.TubeGeometry(path, points.length * 3, 0.006, 6, false),
        new T.Vector3(),
        0x4830ff,
        0.94,
        10,
      );
      line(points);
    }
    plan.nodes.forEach((n, k) => {
      const v = surface(n.at),
        h = mass ? n.height * 0.0053 : 0;
      solid(new T.CylinderGeometry(0.028, 0.028, 0.002, 40), v, 0x8b7dff, 0.5, 13);
      solid(
        new T.RingGeometry(0.024, 0.028, 40).rotateX(-Math.PI / 2),
        v,
        k === selected ? 0xffffff : 0x4830ff,
        1,
        14,
      );
      if (mass) {
        const top = v.clone();
        top.y += h / 2;
        const obj = solid(new T.BoxGeometry(0.018, h, 0.012), top, 0x4830ff, 0.96, 15);
        const edges = new T.LineSegments(
          new T.EdgesGeometry(obj.geometry),
          new T.LineBasicMaterial({ color: 0xe4e0ff, transparent: true, depthTest: false }),
        );
        edges.position.copy(top);
        edges.renderOrder = 16;
        layer.add(edges);
      }
      const pin = document.createElement("button");
      pin.type = "button";
      pin.className = "design-pin";
      pin.dataset.node = String(k + 1);
      pin.setAttribute("aria-pressed", String(selected === k));
      pin.setAttribute("aria-label", `选择 ${k + 1} 号节点，高 ${n.height} 米`);
      pin.innerHTML = `<b>0${k + 1}</b><span>${n.height} m</span>`;
      pin.onclick = () => el.dispatchEvent(new CustomEvent("designpick", { detail: k }));
      overlay.append(pin);
      anchors.push({ pin, v: surface(n.at, h + 0.015) });
    });
    draw();
  }
  function render(labels: boolean) {
    const used: number[][] = [];
    for (const { pin, v } of anchors) {
      const p = v.clone().project(camera),
        x = (el.clientWidth * (1 + p.x)) / 2,
        y = (el.clientHeight * (1 - p.y)) / 2;
      pin.hidden = !labels || Math.abs(p.x) > 1 || Math.abs(p.y) > 1;
      if (pin.hidden) continue;
      const overlap = (u: number, v: number) =>
        used.some(([a, b]) => Math.abs(u - a) < 78 && Math.abs(v - b) < 34);
      let offset = 0;
      for (const dx of [0, 82, -82, 164, -164]) {
        if (x + dx > 38 && x + dx < el.clientWidth - 38 && !overlap(x + dx, y)) {
          offset = dx;
          break;
        }
      }
      pin.style.left = x + offset + "px";
      pin.style.top = y + "px";
      pin.style.setProperty("--leader-length", Math.hypot(16, offset) + "px");
      pin.style.setProperty("--leader-angle", Math.atan2(offset, 16) + "rad");
      used.push([x + offset, y]);
    }
  }
  return {
    show,
    clear,
    render,
    isActive: () => !!group,
    points: (k?: number) => (k === undefined ? focus : focus.slice(k, k + 1)),
  };
}
