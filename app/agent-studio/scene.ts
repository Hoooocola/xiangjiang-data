import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  extent,
  ranges,
  type Mountain,
  type Motion,
} from "@/src/agent-studio/mountains";
import { loadSurface } from "./landscape";
const vs = `
attribute float river;
varying vec3 p,n;
varying float water;
void main(){
 p=position;n=normal;water=river;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const fs = `
varying vec3 p,n;
varying float water;
uniform float reveal,screenHeight,day,sweep,time,energy,opacity,interval;
float contours(float scale){
 float f=p.y*scale;
 float width=max(.001,fwidth(f));
 return (1.-smoothstep(width*.12,width*.74,abs(fract(f+.5)-.5)))*(1.-smoothstep(.55,1.28,width));
}
void main(){
 vec3 N=normalize(n);
 float s=clamp(dot(N,normalize(vec3(-.65,.58,-.42))),0.,1.);
 float high=smoothstep(.03,3.1,p.y);
 float light=pow(s,3.)*(.4+.76*high);
 float edge=pow(1.-abs(dot(normalize(cameraPosition-p),N)),3.);
 float lines=contours(interval)*.46+contours(interval*.2)*.37;
 float pulse=1.-smoothstep(.0,1.9,abs(length(p.xz)-sweep));
 float glow=.5+.5*sin(time*.63+p.y*2.7+p.x*.76+p.z*.53);
 float ridge=1.-smoothstep(.0,1.4,abs(mod(time*1.8,36.)-18.-p.z-.45*p.x));
 float ambient=energy*((glow-.5)*.28*(lines+.15)+ridge*(.32+lines)*(.12+.77*high+.6*edge));
 vec3 dark=mix(vec3(.046,.065,.106),vec3(.19,.25,.435),light)+vec3(.05,.068,.128)*high;
 dark+=vec3(.57,.65,.87)*(lines*(.30+.86*light+high*.19)+.35*edge);
 vec3 pale=vec3(.88,.915,.99)-vec3(.44,.38,.18)*((1.-s)*(.40+high*.56)+lines*.60)+light*.15;
 vec3 color=mix(dark,pale,day);
 color+=vec3(.27,.33,.68)*(pulse*(.4+lines)+ambient)*(1.-1.45*day);
 float ripple=sin(p.x*109.+sin(p.z*8.-time*.6)*1.4+time*.9+sin(p.z*25.+p.x*16.+time*.8)*1.2);
 float wind=sin(p.z*12.+time*.75+p.x*4.)+sin(p.z*38.+time*.68+sin(p.x*50.));
 float sheen=pow(.5+.5*cos(p.z*.91+p.x*.37+wind*.13+sin(time*.33+p.x)*.36),4.);
 float shimmer=.012*ripple+(.08+.08*ripple+.022*wind)*sheen;
 vec3 stream=mix(vec3(.052,.083,.14),vec3(.44,.62,.86),day)+shimmer;
 color=mix(color,stream,smoothstep(.32,.55,water));
 color+=vec3(.4,.49,.68)*.58*(1.-smoothstep(.0,.1,abs(water-.43)));
 float fade=1.-smoothstep(.62,1.,length(p.xz)/12.48);
 fade*=1.-smoothstep(.83,1.,gl_FragCoord.y/screenHeight);
 gl_FragColor=vec4(color,fade*opacity*(1.-smoothstep(reveal*6.-1.,reveal*6.+.3,p.y)));
}`;
const clamp = T.MathUtils.clamp;
const smooth = (x: number) => T.MathUtils.smoothstep(x, 0, 1);
export function mountScene(
  canvas: HTMLCanvasElement,
  stage: HTMLElement,
  day: boolean,
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
  });
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-10, 10, 6, -6, 0.1, 100);
  const controls = new OrbitControls(camera, canvas);
  controls.minPolarAngle = 0.22;
  controls.maxPolarAngle = 1.36;
  controls.minZoom = 0.68;
  controls.maxZoom = 3.8;
  controls.enablePan = false;
  controls.rotateSpeed = 0.66;
  const grid = new T.PlaneGeometry(extent, extent, 360, 360);
  grid.rotateX(-Math.PI / 2);
  const points = grid.attributes.position;
  const river = new T.BufferAttribute(new Float32Array(points.count), 1);
  grid.setAttribute("river", river);
  const uniforms = {
    reveal: { value: 1 },
    screenHeight: { value: 1 },
    day: { value: +day },
    sweep: { value: -10 },
    time: { value: 0 },
    energy: { value: 0 },
    opacity: { value: 0 },
    interval: { value: 31 },
  };
  const land = new T.ShaderMaterial({
    uniforms,
    vertexShader: vs,
    fragmentShader: fs,
    transparent: true,
    side: T.DoubleSide,
    forceSinglePass: true,
  });
  const mesh = new T.Mesh(grid, land);
  scene.add(mesh);
  let anchors: T.Vector3[] = [];
  let current: Mountain | undefined,
    serial = 0,
    disposed = false,
    mode: Motion = "light",
    active = false;
  let width = 1,
    H = 1,
    anim = 0,
    interacting = false,
    scanStart = 0,
    lastFrame = 0,
    lastTouch = performance.now(),
    phase = 0,
    framing = 0;
  let zoomBase = 1,
    baseBearing = 0,
    basePolar = 1,
    travel: {
      start: number;
      id: Mountain;
      data: Awaited<ReturnType<typeof loadSurface>>;
      changed: boolean;
    } | null = null;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const world = stage.parentElement!;
  function bearing() {
    return Math.atan2(
      camera.position.x - controls.target.x,
      camera.position.z - controls.target.z,
    );
  }
  function pause() {
    lastTouch = performance.now();
    baseBearing = bearing();
    basePolar = controls.getPolarAngle();
  }
  function orbit(angle: number, polar: number) {
    camera.position
      .setFromSphericalCoords(20, polar, angle)
      .add(controls.target);
    camera.lookAt(controls.target);
  }
  function install(
    id: Mountain,
    data: Awaited<ReturnType<typeof loadSurface>>,
  ) {
    const spec = ranges[id];
    current = id;
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i),
        z = points.getZ(i);
      points.setY(i, data.altitude(x, z));
      river.setX(i, data.water(x, z));
    }
    points.needsUpdate = true;
    river.needsUpdate = true;
    grid.computeVertexNormals();
    grid.computeBoundingSphere();
    uniforms.interval.value =
      spec.span / (extent * spec.scale * (id === "yuelu" ? 2 : 1));
    const site = (x: number, z: number) =>
      new T.Vector3(x, data.altitude(x, z) + 0.07, z);
    // Only the four explicitly labelled demo observations use illustrative offsets.
    anchors = [
      [-3.6, -1.5],
      [2.8, 0.8],
      [-5.2, 3],
      [2.7, 3.95],
    ].map(([a, b]) =>
      site(
        a * Math.cos(spec.bearing) + b * Math.sin(spec.bearing),
        -a * Math.sin(spec.bearing) + b * Math.cos(spec.bearing),
      ),
    );
    anchors.push(site(data.focusX, 0));
    controls.target.set(0, 1.18, 0);
    camera.zoom = 1;
    zoomBase = 1;
    orbit(spec.bearing, 0.965);
    controls.update();
    controls.saveState();
    pause();
    stage.dataset.shown = id;
    frame();
  }
  function project() {
    camera.updateMatrixWorld();
    anchors.forEach((a, i) => {
      const v = a.clone().project(camera);
      const node = stage.querySelector<HTMLElement>(
        '[data-anchor="' + i + '"]',
      );
      if (node) {
        let left = ((v.x + 1) * width) / 2,
          top = ((1 - v.y) * H) / 2;
        if (i === 4) {
          left = clamp(left, 70, width - 70);
          top = clamp(top, 18, H - 128);
        }
        node.style.left = left + "px";
        node.style.top = top + "px";
      }
    });
    stage.style.setProperty("--bearing", -bearing() + "rad");
    const link = stage.querySelector("svg.leader path"),
      pin = stage.querySelector<HTMLElement>(".anchor.active"),
      card = stage.querySelector<HTMLElement>(".evidence");
    if (link && pin && card) {
      const x = pin.offsetLeft,
        y = pin.offsetTop - 18;
      if (x < 0 || x > width || y < 0 || y > H) {
        link.removeAttribute("d");
        return;
      }
      const tx =
          card.offsetLeft +
          (x > card.offsetLeft + card.offsetWidth / 2 ? card.offsetWidth : 0),
        ty = card.offsetTop + 65;
      link.setAttribute("d", `M${x} ${y} L${(tx + x) / 2} ${ty} H${tx}`);
    } else link?.removeAttribute("d");
  }
  function render(updateLabels = true) {
    if (disposed || document.hidden) return;
    renderer.render(scene, camera);
    if (updateLabels) project();
  }
  // Reframe the visible slot without changing the user's orbit or zoom.
  function frame() {
    const narrow = width <= 760;
    const slots = Array.from(
      world.querySelectorAll<HTMLElement>(".floating:not(.immersive)"),
    ).filter((n) => n.offsetWidth);
    const gaps: [[number, number], ...[number, number][]] = [[0, width]];
    if (!narrow)
      for (const el of slots) {
        const x = el.offsetLeft,
          end = x + el.offsetWidth;
        if (
          el.offsetTop > H * 0.56 ||
          el.offsetTop + el.offsetHeight < H * 0.28
        )
          continue;
        for (let i = gaps.length - 1; i >= 0; i--) {
          const [a, b] = gaps[i];
          if (x < b && end > a)
            gaps.splice(i, 1, [a, Math.max(a, x)], [Math.min(b, end), b]);
        }
      }
    const [a, b] = gaps.sort((p, q) => q[1] - q[0] - (p[1] - p[0]))[0];
    const focus = b - a > 110 ? (a + b) / 2 : width / 2;
    const view = narrow
      ? Math.max(13, Math.min(20, (10.7 * H) / width))
      : Math.max(12.1, Math.min(17.2, (18 * H) / width));
    const wide = ((view * width) / H) * (1 + 0.17 * (1 - (b - a) / width));
    const offset = (wide * (0.5 - focus / width)) / camera.zoom;
    camera.left = -wide / 2 + offset;
    camera.right = wide / 2 + offset;
    camera.bottom = (-wide * H) / width / 2;
    camera.top = -camera.bottom;
    camera.updateProjectionMatrix();
    if (current && b - a > 110 && b - a < width) {
      camera.updateMatrixWorld();
      const x = ((anchors[4].clone().project(camera).x + 1) * width) / 2;
      const d = ((x - focus) * wide) / (width * camera.zoom);
      camera.left += d;
      camera.right += d;
      camera.updateProjectionMatrix();
    }
    render();
  }
  const layout = () => {
    cancelAnimationFrame(framing);
    framing = requestAnimationFrame(frame);
  };
  const panels = new ResizeObserver(layout);
  function watch() {
    panels.disconnect();
    world.querySelectorAll(".floating").forEach((n) => panels.observe(n));
    layout();
  }
  const observer = new ResizeObserver(() => {
    width = stage.clientWidth;
    H = stage.clientHeight;
    if (!width || !H) return;
    renderer.setPixelRatio(Math.min(width < 760 ? 1.5 : 2, devicePixelRatio));
    renderer.setSize(width, H, false);
    uniforms.screenHeight.value = canvas.height;
    frame();
  });
  observer.observe(stage);
  const changes = new MutationObserver(watch);
  changes.observe(world, { childList: true });
  world.addEventListener("pointermove", layoutWhenDragging);
  function layoutWhenDragging(e: PointerEvent) {
    if (e.buttons && (e.target as HTMLElement).closest(".floating")) layout();
  }
  function settle() {
    if (travel && !travel.changed) install(travel.id, travel.data);
    travel = null;
    uniforms.reveal.value = 1;
    uniforms.opacity.value = current ? 1 : 0;
    stage.removeAttribute("data-flying");
    camera.zoom = zoomBase;
    camera.updateProjectionMatrix();
    project();
  }
  function start() {
    if (travel) settle();
    interacting = true;
    pause();
    render();
  }
  function end() {
    interacting = false;
    pause();
    wake();
  }
  function touch() {
    pause();
    wake();
  }
  function change() {
    zoomBase = camera.zoom;
    render();
  }
  function tick(now: number) {
    anim = 0;
    if (disposed || document.hidden) return;
    const enabled = mode !== "off" && !reduced.matches;
    const idle = now - lastTouch;
    const reading =
      world.querySelector(".floating,.evidence") ||
      document.querySelector("dialog[open],aside.shown") ||
      document.activeElement?.matches("input,textarea,select");
    const dt = Math.min(0.2, Math.max(0, (now - lastFrame) / 1000));
    if (travel) {
      const t = enabled ? (now - travel.start) / 1450 : 1;
      if (t >= 0.39 && !travel.changed) {
        travel.changed = true;
        install(travel.id, travel.data);
      }
      const fade = t < 0.39 ? 1 - smooth(t / 0.39) : smooth((t - 0.39) / 0.61);
      uniforms.reveal.value = t < 0.39 ? 1 : fade;
      uniforms.opacity.value = fade;
      camera.zoom = zoomBase * (0.86 + 0.14 * fade);
      camera.updateProjectionMatrix();
      if (t >= 1) settle();
    } else if (
      enabled &&
      mode === "full" &&
      !reading &&
      !active &&
      !interacting &&
      idle > 10000
    ) {
      const angle =
        baseBearing +
        0.102 *
          Math.sin(((idle - 10000) * Math.PI) / 36000) *
          smooth((idle - 10000) / 3300);
      orbit(angle, basePolar);
    }
    if (enabled && !interacting) phase += dt * (reading ? 0.64 : 1);
    uniforms.time.value = phase;
    uniforms.energy.value = enabled
      ? reading || mode === "light"
        ? 0.64
        : 1
      : 0;
    uniforms.sweep.value =
      active && enabled ? ((now - scanStart) % 1700) / 120 - 1.5 : -10;
    lastFrame = now;
    render(
      !!travel ||
        !!stage.hasAttribute("data-flying") ||
        (!reading && mode === "full" && idle >= 10000) ||
        !enabled,
    );
    if (enabled && !interacting && !world.classList.contains("focus")) wake();
  }
  function loop(now: number) {
    if (!travel && !active && now - lastFrame < (mode === "light" ? 78 : 46)) {
      anim = requestAnimationFrame(loop);
      return;
    }
    tick(now);
  }
  function wake() {
    if (!anim && !disposed && !document.hidden)
      anim = requestAnimationFrame(loop);
  }
  function visibility() {
    cancelAnimationFrame(anim);
    anim = 0;
    touch();
  }
  controls.addEventListener("start", start);
  controls.addEventListener("end", end);
  controls.addEventListener("change", change);
  document.addEventListener("visibilitychange", visibility);
  reduced.addEventListener("change", visibility);
  world.addEventListener("pointerdown", touch, true);
  document.addEventListener("keydown", touch);
  watch();
  return {
    render() {
      render();
      wake();
    },
    async show(id: Mountain) {
      const token = ++serial;
      if (travel) settle();
      stage.dataset.loading = id;
      try {
        const data = await loadSurface(id);
        if (disposed || token !== serial) return;
        if (
          current &&
          id !== current &&
          !reduced.matches &&
          mode !== "off" &&
          !interacting
        ) {
          stage.dataset.flying = id;
          travel = { start: performance.now(), id, data, changed: false };
        } else if (id !== current) {
          install(id, data);
          uniforms.opacity.value = 1;
        }
        wake();
      } catch (e) {
        if (token === serial && !disposed) throw e;
      } finally {
        if (token === serial) delete stage.dataset.loading;
      }
    },
    motion(value: Motion) {
      mode = value;
      touch();
    },
    scan(on: boolean) {
      if (on && !active) scanStart = performance.now();
      active = on;
      touch();
    },
    theme(light: boolean) {
      uniforms.day.value = +light;
      render();
    },
    zoom(multiplier: number) {
      if (travel) settle();
      if (!multiplier) controls.reset();
      else camera.zoom = clamp(camera.zoom * multiplier, 0.68, 3.8);
      zoomBase = camera.zoom;
      pause();
      frame();
    },
    dispose() {
      disposed = true;
      serial++;
      cancelAnimationFrame(anim);
      cancelAnimationFrame(framing);
      observer.disconnect();
      changes.disconnect();
      panels.disconnect();
      document.removeEventListener("visibilitychange", visibility);
      reduced.removeEventListener("change", visibility);
      world.removeEventListener("pointerdown", touch, true);
      document.removeEventListener("keydown", touch);
      world.removeEventListener("pointermove", layoutWhenDragging);
      controls.dispose();
      grid.dispose();
      land.dispose();
      renderer.dispose();
    },
  };
}
