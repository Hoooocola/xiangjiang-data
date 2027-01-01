import * as T from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { points, palette, inTile, type Feature } from "./spatial";

type Tile = { x: number; z: number; X: number; Z: number; point?: number[] };
export function researchLayer(
  el: HTMLElement,
  scene: T.Scene,
  camera: T.OrthographicCamera,
  ctrl: OrbitControls,
  terrain: () => {
    tile: Tile;
    ground: (x: number, z: number) => number;
    land: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>;
    overview: boolean;
  },
  draw: () => void,
) {
  const overlay = document.createElement("div");
  overlay.className = "research-geometry";
  const ns = "http://www.w3.org/2000/svg";
  const paths = document.createElementNS(ns, "svg");
  overlay.append(paths);
  el.append(overlay);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let active = false,
    busy = false,
    selected = "",
    opacity = 1,
    day = false;
  let objects: Feature[] = [];
  let plots: {
    feature: Feature;
    path: SVGPathElement;
    pin: HTMLButtonElement;
    coords: T.Vector3[];
    at: T.Vector3;
  }[] = [];
  let raf = 0,
    previous = 0;
  let flight:
    | undefined
    | {
        start: number;
        from: T.Vector3;
        to: T.Vector3;
        zoom: number;
        end: number;
        angle: number;
        polar: number;
        radius: number;
      };
  const click = (id: string) => el.dispatchEvent(new CustomEvent("objectpick", { detail: id }));
  // While a study is running, a contour sweep spreads from the summit (hill tiles only, off under reduced motion).
  const sweeping = () => active && busy && !reduced.matches && !terrain().overview;
  let sweepStart = 0;
  function sweep(now: number) {
    const { land, tile } = terrain();
    const u = land?.material.uniforms;
    if (!u?.scan) return;
    const on = sweeping();
    if (on && !sweepStart) sweepStart = now;
    if (!on) sweepStart = 0;
    u.scan.value = on ? Math.min(1, (now - sweepStart) / 900) : 0;
    u.scanTime.value = on ? (now - sweepStart) / 1000 : 0;
    const at = tile.point ? [tile.point[0] - tile.x, tile.point[1] - tile.z] : [0, 0];
    u.scanAt.value.set(at[0], at[1]);
  }
  function schedule() {
    if (!raf && !document.hidden && (flight || sweeping())) raf = requestAnimationFrame(tick);
  }
  function tick(now: number) {
    raf = 0;
    if (!flight && now - previous < 40) {
      schedule();
      return;
    }
    previous = now;
    sweep(now);
    if (flight) {
      const f = flight,
        t = reduced.matches ? 1 : Math.min(1, (now - f.start) / 960),
        k = t * t * (3 - 2 * t);
      ctrl.target.lerpVectors(f.from, f.to, k);
      camera.zoom = T.MathUtils.lerp(f.zoom, f.end, k);
      camera.position
        .setFromSphericalCoords(f.radius, T.MathUtils.lerp(f.polar, 0.78, k), f.angle)
        .add(ctrl.target);
      camera.updateProjectionMatrix();
      camera.lookAt(ctrl.target);
      if (t === 1) flight = undefined;
      ctrl.update();
    } else draw();
    schedule();
  }
  function interrupt() {
    flight = undefined;
  }
  function frame(id?: string, overviewIntro = false) {
    if (!active) return;
    const plot = plots.find((v) => v.feature.object.id === id);
    if (id && !plot) return;
    const focus = (plot ? [plot] : plots).flatMap((p) => p.coords);
    // On a hill tile keep the summit in the framing, so the target hill stays the subject of the view.
    const { tile, ground, overview } = terrain();
    if (!plot && !overview && tile.point && focus.length) {
      const x = tile.point[0] - tile.x,
        z = tile.point[1] - tile.z;
      focus.push(new T.Vector3(x, ground(x, z), z));
    }
    fit(focus, !!plot, overviewIntro);
  }
  // Shared by the analysis layer: fly the existing camera so the points sit beside the docked panel.
  function fit(focus: T.Vector3[], tight = false, overviewIntro = false) {
    const { overview } = terrain();
    if (!focus.length) return;
    const box = new T.Box3().setFromPoints(focus),
      to = box.getCenter(new T.Vector3()),
      size = box.getSize(new T.Vector3());
    const span = Math.max(camera.right - camera.left, 0.1),
      h = camera.top - camera.bottom;
    const mobile = el.clientWidth <= 760;
    const occupied = document.querySelector("#portal")?.getBoundingClientRect();
    const fraction = mobile
      ? Math.min(0.68, Math.max(busy ? 0.5 : 0, (occupied?.height || 0) / el.clientHeight))
      : Math.min(0.46, (occupied?.width || 0) / el.clientWidth);
    const extent = Math.hypot(size.x, size.z) + size.y;
    const end = T.MathUtils.clamp(
      Math.min(span * (mobile ? 0.78 : 0.87 - fraction), h * (mobile ? 0.88 - fraction : 0.83)) /
        Math.max(extent, overview ? 6 : 1.15),
      ctrl.minZoom,
      overview ? 3.65 : tight ? 1.48 : 1.06,
    );
    const angle = ctrl.getAzimuthalAngle(),
      direction = new T.Vector3(Math.cos(angle), 0, -Math.sin(angle));
    if (mobile)
      to.addScaledVector(
        new T.Vector3(Math.sin(angle), 0, Math.cos(angle)),
        (fraction * h * 0.5) / end / Math.cos(0.78),
      );
    else to.addScaledVector(direction, (-fraction * span * 0.5) / end);
    if (overviewIntro && !reduced.matches) {
      camera.zoom = 0.69;
      camera.updateProjectionMatrix();
    }
    flight = {
      start: performance.now(),
      from: ctrl.target.clone(),
      to,
      zoom: camera.zoom,
      end,
      angle,
      polar: ctrl.getPolarAngle(),
      radius: camera.position.distanceTo(ctrl.target),
    };
    schedule();
  }
  let lit = "";
  function rebuild() {
    const { tile: t, ground, overview } = terrain();
    let order = 0;
    overlay.replaceChildren(paths);
    paths.replaceChildren();
    plots = [];
    for (const feature of objects) {
      const o = feature.object;
      if (!inTile(o, t)) continue;
      const xy = points(o, t),
        coords: T.Vector3[] = [];
      const add = (x: number, z: number) =>
        coords.push(new T.Vector3(x, ground(x, z) + (overview ? 0.07 : 0.012), z));
      xy.forEach(([x, z], i) => {
        if (i) {
          const [a, b] = xy[i - 1],
            n = Math.min(70, Math.ceil(Math.hypot(a - x, b - z) / (t.X / 220)));
          for (let j = 1; j < n; j++) add(a + ((x - a) * j) / n, b + ((z - b) * j) / n);
        }
        add(x, z);
      });
      const path = document.createElementNS(ns, "path");
      path.dataset.object = o.id;
      path.classList.add(o.geometry!.type);
      if (
        o.precision === "概略位置" ||
        feature.refs.every((r) => r.kind === "仅回答提及" || r.kind === "问题提及")
      )
        path.classList.add("uncertain");

      const fresh = !!lit && feature.refs.some((r) => r.part === lit);
      if (fresh) {
        // Places found by the direction that just finished light up one after another.
        path.classList.add("fresh");
        path.style.animationDelay = order * 110 + "ms";
      }
      paths.append(path);
      const pin = document.createElement("button");
      if (fresh) {
        pin.classList.add("fresh");
        pin.style.animationDelay = order++ * 110 + "ms";
      }
      pin.type = "button";
      pin.classList.toggle("uncertain", path.classList.contains("uncertain"));
      pin.dataset.object = o.id;
      pin.textContent = o.name;
      pin.title = o.description;
      pin.onclick = () => click(o.id);
      overlay.append(pin);
      const at = coords[Math.floor(coords.length / 2)];
      plots.push({ feature, path, pin, coords, at });
    }
  }
  function render(light: number, labels: boolean) {
    if (!active) return;
    day = !!light;
    const w = el.clientWidth,
      h = el.clientHeight,
      proj = new T.Vector3();
    function screen(p: T.Vector3) {
      proj.copy(p).project(camera);
      return [Math.round(((1 + proj.x) * w) / 2), Math.round(((1 - proj.y) * h) / 2)];
    }
    const visible: number[][] = [];
    for (const { feature: f, path, pin, coords, at } of [...plots].sort(
      (a, b) => +(b.feature.object.id === selected) - +(a.feature.object.id === selected),
    )) {
      const on = f.object.id === selected;
      const color = on ? (day ? "#4830ff" : "#8b7dff") : day ? "#262626" : palette[f.layer] || "#d4d4d4";
      if (coords.length > 1) {
        path.setAttribute(
          "d",
          "M" +
            coords.map((p) => screen(p).join(",")).join("L") +
            (f.object.geometry?.type === "Polygon" ? "Z" : ""),
        );
        path.style.color = color;
        path.classList.toggle("selected", on);
      }
      const [x, y] = screen(at);
      pin.style.left = x + "px";
      pin.style.top = y + "px";
      pin.style.color = color;
      pin.classList.toggle("selected", on);
      pin.hidden = !labels || x < 0 || x > w || y < 0 || y > h;
      const compact =
        !on && visible.some(([u, v]) => Math.abs(u - x) < (w < 760 ? 63 : 96) && Math.abs(v - y) < 31);
      pin.classList.toggle("compact", compact);
      pin.setAttribute("aria-label", f.object.name);
      if (!compact) visible.push([x, y]);
    }
  }
  function clear() {
    if (!active) return;
    cancelAnimationFrame(raf);
    raf = 0;
    flight = undefined;
    busy = false;
    active = false;
    selected = "";
    objects = [];
    plots = [];
    overlay.replaceChildren(paths);
    paths.replaceChildren();
    el.classList.remove("has-research", "scanning");
    sweep(performance.now());
    draw();
  }
  reduced.addEventListener("change", () => {
    if (active) {
      draw();
      schedule();
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) schedule();
  });
  el.addEventListener("manual", interrupt);
  return {
    render,
    clear,
    frame,
    fit,
    interrupt,
    isActive: () => active,
    pickLine(x: number, y: number) {
      if (!active) return false;
      const rect = el.getBoundingClientRect(),
        p = new DOMPoint(x - rect.left, y - rect.top);
      const plot = plots.find((v) => v.coords.length > 1 && v.path.isPointInStroke(p));
      if (!plot) return false;
      click(plot.feature.object.id);
      return true;
    },
    contains: (o: Feature["object"]) => inTile(o, terrain().tile),
    select(id: string) {
      selected = id;
      draw();
    },
    updateForFollow(loading: boolean) {
      if (!active) return;
      busy = loading;
      el.classList.toggle("scanning", busy);
      sweep(performance.now());
      draw();
      schedule();
    },
    update(next: Feature[], loading: boolean, alpha: number, fresh = "") {
      const first = !active;
      if (first) {
        active = true;
        el.classList.add("has-research");
      }
      busy = loading;
      opacity = alpha;
      overlay.style.opacity = String(opacity);
      el.classList.toggle("scanning", busy);
      objects = next;
      lit = fresh;
      rebuild();
      lit = "";
      sweep(performance.now());
      draw();
      schedule();
      if (first) frame(undefined, true);
    },
  };
}
