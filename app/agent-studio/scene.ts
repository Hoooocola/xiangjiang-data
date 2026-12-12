import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { height, river, sites } from "./landscape";

const vs = `
varying vec3 p,n;
void main(){
 p=position;n=normal;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const fs = `
varying vec3 p,n;
uniform float day,sweep;
float contours(float scale){
 float f=p.y*scale;
 float width=max(.001,fwidth(f));
 return (1.-smoothstep(width*.14,width*.72,abs(fract(f+.5)-.5)))*(1.-smoothstep(.54,1.28,width));
}
void main(){
 vec3 N=normalize(n);
 float s=clamp(dot(N,normalize(vec3(-.52,.62,-.43))),0.,1.);
 float high=smoothstep(.08,3.3,p.y);
 float light=pow(s,3.)*(.45+.60*high);
 float edge=pow(1.-abs(dot(normalize(cameraPosition-p),N)),3.);
 float lines=contours(36.)*.43+contours(7.2)*.35;
 float pulse=1.-smoothstep(.0,1.9,abs(length(p.xz)-sweep));
 vec3 dark=mix(vec3(.046,.065,.106),vec3(.196,.266,.454),light)+vec3(.05,.068,.128)*high;
 dark+=vec3(.57,.65,.87)*(lines*(.19+.84*light+high*.16)+.35*edge);
 vec3 pale=vec3(.91,.936,.99)-vec3(.44,.38,.18)*((1.-s)*(.40+high*.56)+lines*.60)+light*.18;
 vec3 color=mix(dark,pale,day);
 color+=vec3(.27,.33,.68)*pulse*(.4+lines)*(1.-1.45*day);
 if(p.y<.002){
 float shimmer=sin(p.z*114.+sin(p.x*4.))*.026+.12*pow(max(0.,cos(p.x*.92)),5.);
 color=mix(vec3(.052,.083,.14),vec3(.44,.62,.86),day)+shimmer;
 color+=smoothstep(-.045,.002,p.y)*.36;
 }
 float fade=1.-smoothstep(.67,1.,length(p.xz/vec2(12.4,8.9)));
 gl_FragColor=vec4(color,fade);
}`;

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
  camera.position.set(0, 12.3, 17.5);
  controls.target.set(0, 1, 0);
  controls.minPolarAngle = 0.22;
  controls.maxPolarAngle = 1.36;
  controls.minZoom = 0.68;
  controls.maxZoom = 3.8;
  controls.enablePan = false;
  controls.rotateSpeed = 0.66;
  controls.update();
  controls.saveState();
  const grid = new T.PlaneGeometry(25, 18, 480, 350);
  grid.rotateX(-Math.PI / 2);
  const points = grid.attributes.position;
  for (let i = 0; i < points.count; i++)
    points.setY(i, height(points.getX(i), points.getZ(i)));
  grid.computeVertexNormals();
  const uniforms = { day: { value: Number(day) }, sweep: { value: -10 } };
  const land = new T.ShaderMaterial({
    uniforms,
    vertexShader: vs,
    fragmentShader: fs,
    transparent: true,
    side: T.DoubleSide,
    forceSinglePass: true,
  });
  const mesh = new T.Mesh(grid, land);
  mesh.renderOrder = -2;
  scene.add(mesh);
  const vector = (x: number, z: number, offset = 0.045) =>
    new T.Vector3(x, Math.max(0, height(x, z)) + offset, z);
  const anchors = sites.map(([x, z]) => vector(x, z));
  const inks: T.LineBasicMaterial[] = [];
  function path(coords: T.Vector3[], dotted = false, opacity = 0.75) {
    const style = {
      color: day ? 0x364bbc : 0xd2e1ff,
      transparent: true,
      opacity,
    };
    const ink = dotted
      ? new T.LineDashedMaterial({ ...style, dashSize: 0.06, gapSize: 0.045 })
      : new T.LineBasicMaterial(style);
    inks.push(ink);
    const line = new T.Line(new T.BufferGeometry().setFromPoints(coords), ink);
    line.computeLineDistances();
    scene.add(line);
  }
  const trail = new T.CatmullRomCurve3(
    [
      sites[2],
      [-4.25, 3.25],
      [-3.31, 3.35],
      [-2.78, 2.77],
      [-1.2, 2.66],
      [-1.6, 2.25],
      [0.35, 2.06],
      [0.43, 1.42],
      [1.49, 1.35],
      [1.3, 0.9],
      sites[1],
      [2.06, -0.6],
      [0.3, -0.52],
      [-0.45, -1.34],
      [-1.2, -0.77],
      sites[0],
    ].map(([x, z]) => new T.Vector3(x, 0, z)),
  );
  const route = trail.getPoints(640).map((p) => vector(p.x, p.z, 0.075));
  path(route, true, 1);
  const ribbon = new T.BufferGeometry();
  const band: number[] = [];
  for (let i = 0; i < route.length; i++) {
    const v = route[i],
      t = route[Math.min(i + 1, route.length - 1)]
        .clone()
        .sub(route[Math.max(0, i - 1)]);
    const s = new T.Vector3(-t.z, 0, t.x).normalize().multiplyScalar(0.019);
    band.push(v.x - s.x, v.y, v.z - s.z, v.x + s.x, v.y, v.z + s.z);
  }
  ribbon.setAttribute("position", new T.Float32BufferAttribute(band, 3));
  ribbon.setIndex(
    Array.from({ length: route.length - 1 }, (_, i) => {
      const k = i * 2;
      return [k, k + 1, k + 2, k + 1, k + 3, k + 2];
    }).flat(),
  );
  const highlight = new T.Mesh(
    ribbon,
    new T.MeshBasicMaterial({
      color: day ? 0x4557d1 : 0xbdccff,
      side: T.DoubleSide,
      transparent: true,
      opacity: 0.87,
    }),
  );
  highlight.visible = false;
  scene.add(highlight);
  for (const d of [0.61, 0.69, 1.25, -0.64]) {
    path(
      Array.from({ length: 528 }, (_, i) => {
        const x = i / 32 - 7.25;
        return vector(x, river(x) - d, 0.023);
      }),
      false,
      0.42,
    );
  }
  // A few schematic streets, bridge decks and roof edges along the river.
  const edges: T.Vector3[] = [];
  for (const x of [4.34, 4.42, 4.5, -3.2, -3.13]) {
    edges.push(
      new T.Vector3(x, 0.19, river(x) - 0.84),
      new T.Vector3(x + 0.42, 0.19, river(x) + 0.67),
    );
  }
  for (let i = 0; i < 310; i++) {
    const x = -7.8 + 15.6 * ((i * 0.618034) % 1),
      z = river(x) - 0.86 - 0.34 * ((i * 0.357) % 1);
    if (Math.cos(x * 2.3) < -0.4 || height(x, z) > 0.25) continue;
    const w = 0.025 + 0.056 * ((i * 1.76) % 1),
      h = 0.035 + 0.102 * ((i * 1.31) % 1);
    const base = vector(x, z, 0);
    const roof = [
      [-w, -0.042],
      [w, -0.042],
      [w, 0.042],
      [-w, 0.042],
    ].map(([a, b]) => new T.Vector3(x + a, base.y + h, z + b));
    roof.forEach((v, j) =>
      edges.push(v, roof[(j + 1) % 4], v, v.clone().setY(base.y)),
    );
  }
  const town = new T.LineSegments(
    new T.BufferGeometry().setFromPoints(edges),
    new T.LineBasicMaterial({
      color: day ? 0x4e63ab : 0xc0d3fa,
      transparent: true,
      opacity: 0.46,
    }),
  );
  scene.add(town);
  let width = 1,
    H = 1,
    anim = 0,
    active = false;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function render() {
    highlight.visible =
      !!stage.querySelector(".evfoot button:disabled") &&
      !!stage.querySelector(".pos1.active");
    camera.updateMatrixWorld();
    renderer.render(scene, camera);
    anchors.forEach((a, i) => {
      const v = a.clone().project(camera);
      const node = stage.querySelector<HTMLElement>(
        '[data-anchor="' + i + '"]',
      );
      if (node) {
        node.style.left = ((v.x + 1) * width) / 2 + "px";
        node.style.top = ((1 - v.y) * H) / 2 + "px";
      }
    });
    stage.style.setProperty("--bearing", -controls.getAzimuthalAngle() + "rad");
    const link = stage.querySelector("svg.leader path");
    const pin = stage.querySelector<HTMLElement>(".anchor.active");
    const card = stage.querySelector<HTMLElement>(".evidence");
    if (link && pin && card) {
      const x = pin.offsetLeft,
        y = pin.offsetTop - 18;
      if (x < 0 || x > width || y < 0 || y > H) {
        link.removeAttribute("d");
        return;
      }
      const tx =
        card.offsetLeft +
        (x > card.offsetLeft + card.offsetWidth / 2 ? card.offsetWidth : 0);
      const ty = card.offsetTop + 65;
      link.setAttribute("d", `M${x} ${y} L${(tx + x) / 2} ${ty} H${tx}`);
    } else link?.removeAttribute("d");
  }
  function resize() {
    width = stage.clientWidth;
    H = stage.clientHeight;
    if (!width || !H) return;
    const view =
      width < 760
        ? Math.max(13, Math.min(17, (10.7 * H) / width))
        : Math.max(12.1, Math.min(17.2, (18 * H) / width));
    camera.left = -(camera.right = (view * width) / H / 2);
    if (width < 760) {
      camera.left -= 0.64;
      camera.right -= 0.64;
    }
    camera.bottom = -(camera.top = view / 2);
    if (width < 760) {
      camera.bottom -= 0.55;
      camera.top -= 0.55;
    }
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.setSize(width, H, false);
    render();
  }
  function tick(t: number) {
    uniforms.sweep.value =
      active && !reduced.matches ? (t % 2450) / 170 - 1.6 : -10;
    render();
    if (active && !reduced.matches) anim = requestAnimationFrame(tick);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  resize();
  controls.addEventListener("change", render);
  return {
    render,
    scan(on: boolean) {
      active = on;
      cancelAnimationFrame(anim);
      tick(performance.now());
    },
    theme(light: boolean) {
      uniforms.day.value = +light;
      highlight.material.color.setHex(light ? 0x4557d1 : 0xbdccff);
      inks.forEach((i) => i.color.setHex(light ? 0x364bbc : 0xd2e1ff));
      town.material.color.setHex(light ? 0x4e63ab : 0xc0d3fa);
      render();
    },
    zoom(multiplier: number) {
      if (!multiplier) controls.reset();
      else camera.zoom = T.MathUtils.clamp(camera.zoom * multiplier, 0.68, 3.8);
      camera.updateProjectionMatrix();
      render();
    },
    dispose() {
      cancelAnimationFrame(anim);
      observer.disconnect();
      controls.dispose();
      scene.traverse((obj) => {
        if (obj instanceof T.Mesh || obj instanceof T.Line) {
          obj.geometry.dispose();
          obj.material.dispose();
        }
      });
      renderer.dispose();
    },
  };
}
