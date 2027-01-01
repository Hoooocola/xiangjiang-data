import { researchLayer } from "./research-layer";
import { analysisLayer } from "./analysis-layer";
import { designLayer } from "./design-layer";
export type Viewpoint = { position: number[]; target: number[]; zoom: number };
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { positionLabels } from "./labels";
import data from "./geo.json";
import { cityPayload, makeCity } from "./city";
declare const ATLAS_ROADS: Record<string, string>;
type Tile = Pick<typeof data.all, "name" | "w" | "h" | "X" | "Z" | "x" | "z" | "dem" | "water"> & {
  roads?: string;
};
type Hill = Tile & Pick<typeof data.eyang, "point" | "brief" | "kind" | "study" | "source">;
const { all: overview, ...hills } = data;
export const tiles: Record<string, Hill> = hills;
const areas: Record<string, Tile> = { all: overview, ...tiles };
type Options = {
  count?: number;
  area?: number;
  active?: number;
  ghost?: boolean;
  streets?: boolean;
  mask?: boolean;
  show?: boolean;
  buildings?: boolean;
  places?: string[];
};
type Anchor = { obj: T.Vector3; a: HTMLButtonElement; id: string | number; kind: string };
import { decodeBytes as bytes } from "./city";
export function mount(el: HTMLElement, select: (id: string | number) => void) {
  const canvas = el.querySelector("canvas")!,
    renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 500),
    scene = new T.Scene(),
    ctrl = new OrbitControls(camera, canvas);
  ctrl.enablePan = false;
  ctrl.minPolarAngle = 0.1;
  ctrl.maxPolarAngle = 1.33;
  ctrl.minZoom = 0.65;
  ctrl.maxZoom = 3.8;
  ctrl.rotateSpeed = 0.62;
  const pts = [
    [-0.23, -0.73],
    [0.08, -0.21],
    [0.55, 0.62],
    [1.02, -0.49],
    [0.29, -0.95],
  ];
  const info = ["北侧接驳口", "林下休息点", "滨江入口", "社区一侧", "步道起点"];
  let current = "",
    scale = 1,
    home = false,
    layout = 1,
    light = 0,
    active = 1,
    quantity = 3,
    coverage = 800,
    mask = true,
    ghost = true,
    streets = true,
    showAnnotations = true,
    width = 1,
    height = 1,
    turn = -1,
    polar = 1;
  let land: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>, base: (x: number, z: number) => number;
  let route: T.Group,
    plans: T.Group,
    network: T.Group,
    ring: T.Group,
    anchors: Anchor[] = [],
    blocks: T.Group[] = [];
  let foundation: (x: number, z: number) => number;
  let buildings = true,
    places: string[] = [],
    rawCity: Float32Array | undefined,
    city: ReturnType<typeof makeCity> | undefined;
  let previous: { pos: T.Vector3; target: T.Vector3; zoom: number } | undefined;
  function attachCity() {
    if (!rawCity || !current) return;
    city = makeCity(rawCity, areas[current], foundation, home);
    scene.add(city.group);
    city.group.children.forEach((mesh) => mesh.layers.enable(1));
    land.material.uniforms.contact.value = city.texture;
    el.dataset.chosen = el.dataset.hover = "0";
    el.dataset.count = String(city.count);
    draw();
  }
  window.addEventListener(
    "DOMContentLoaded",
    () => {
      requestAnimationFrame(() =>
        cityPayload()
          .then((bytes) => {
            rawCity = bytes;
            attachCity();
            document.documentElement.dataset.buildings = "ready";
          })
          .catch((err) => {
            document.documentElement.dataset.buildings = "failed";
            console.error("无法读取建筑图层", err);
          }),
      );
    },
    { once: true },
  );
  const vtx = `attribute float river;varying vec3 p,n;varying float m;varying vec2 tex;void main(){p=position;n=normal;tex=uv;m=river;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`;
  const frag = `varying vec3 p,n;varying float m;varying vec2 tex;
 uniform float day,overview,shadows,scan,scanTime; uniform vec2 scanAt; uniform sampler2D contact;uniform bool picking;
 float contour(float f){
 float w=max(.0001,fwidth(f));
 return (1.-smoothstep(.08*w,.77*w,abs(fract(f+.5)-.5)))*(1.-smoothstep(.63,1.28,w));
 }
 void main(){
 vec3 N=normalize(n);float sh=clamp(dot(N,normalize(vec3(-.65,.65,-.4))),0.,1.);
 float h=max(0.,p.y*mix(2.2,.55,overview));float high=smoothstep(0.,1.16,h);
 float edge=pow(1.-abs(dot(normalize(cameraPosition-p),N)),3.);
 float iso=p.y*mix(148.,5.4,overview);
 float lines=.47*contour(iso)+.42*contour(iso*.2);
 float sun=sh*sh*(.26+.74*high);
 vec3 col=vec3(.066)+vec3(.12)*high+vec3(.27)*sun;
 col+=vec3(.6)*(lines*(.39+sun*.95+.21*high)+.38*edge);
 vec3 pale=vec3(.95)-vec3(.36)*((1.-sh)*(.34+high*.52)+lines*.65)+sun*.14;
 vec2 q=p.xz*mix(1.,.055,overview);
 float line=q.x*.73-q.y*.62;
 float wind=sin(q.y*14.+q.x*4.)+sin(q.y*38.+q.x*14.+sin(q.x*50.));
 float shine=pow(.5+.5*cos(6.*line+sin(3.3*q.x)+wind*.12),5.);
 float waterLine=sin(line*620.+sin(q.x*17.)*3.+wind*.7);
 float wave=.10+.035*waterLine+.38*shine*(.8+.2*waterLine)+.095*cos(line*20.+wind*.14);
 vec3 stream=mix(vec3(.026,.027,.03)+vec3(.15,.153,.16)*wave, vec3(.78,.785,.8)+wave*.1,day);
 vec3 c=mix(mix(col,pale,day),stream,smoothstep(.3,.64,m));
 c+=vec3(.56)*.51*(1.-smoothstep(.0,.18,abs(m-.5)))*(1.-day*1.45);
 float border=max(abs(tex.x-.5),abs(tex.y-.5))*2.;
 float fade=1.-smoothstep(mix(.78,.66,overview),1.,border);
 fade*=1.-smoothstep(.42,.94,length(tex-.5)*1.4);
 c*=1.-.31*shadows*texture2D(contact,tex).r;
 if(scan>0.){
 float r=length(p.xz-scanAt),k=fract(scanTime*.3),R=k*2.9;
 float front=(1.-smoothstep(0.,.2,abs(r-R)))*(1.-k*k)+.22*(1.-smoothstep(0.,.07,abs(r-R+.32)))*(1.-k);
 float glow=scan*front*(.22+1.35*lines)*(1.-smoothstep(.3,.64,m));
 c=mix(c,mix(vec3(.62,.56,1.),vec3(.28,.19,1.),day),clamp(glow,0.,.85));
 }
 gl_FragColor=picking?vec4(0.,0.,0.,1.):vec4(c,fade);
 }`;
  function dispose(obj: T.Scene) {
    obj.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Line) {
        o.geometry.dispose();
        for (const m of [o.material].flat()) m.dispose();
      }
    });
    city?.texture.dispose();
    city = undefined;
    obj.clear();
  }
  const vec = (x: number, z: number, y = 0) => new T.Vector3(x, base(x, z) + y, z);
  function wire(verts: T.Vector3[], color: number, opacity = 1, closed = false) {
    const g = new T.BufferGeometry().setFromPoints(verts);
    return new T.Line(
      g,
      new T.LineBasicMaterial({ color, transparent: true, opacity, depthTest: !closed, depthWrite: false }),
    );
  }
  function marker(x: number, z: number, html: string, kind: string, id: number | string, raise = 0) {
    const a = document.createElement("button");
    a.className = "pin " + kind;
    a.innerHTML = html;
    a.dataset.id = String(id);
    a.onclick = () => select(id);
    el.querySelector(".labels")!.append(a);
    anchors.push({ obj: vec(x, z, raise), a, id, kind });
    return a;
  }
  function create(id: string) {
    if (home && id !== "all")
      previous = { pos: camera.position.clone(), target: ctrl.target.clone(), zoom: camera.zoom };
    research.clear();
    analysis.detach();
    design.clear(false);
    research.interrupt();
    dispose(scene);
    el.querySelector(".labels")!.replaceChildren();
    anchors = [];
    blocks = [];
    current = id;
    home = id === "all";
    const d = areas[id];
    const { w, h, X, Z } = d;
    const dem = new Int16Array(bytes(d.dem).buffer),
      water = bytes(d.water);
    const raw = new Float32Array(w * h),
      wet = new Float32Array(w * h);
    const lift = home ? 0.014 : 0.0053;
    for (let i = 0; i < raw.length; i++) {
      const a = i % w,
        b = Math.floor(i / w);
      const v =
        a > 0 && a < w - 1 && b > 0 && b < h - 1
          ? (dem[i] * 4 + dem[i - 1] + dem[i + 1] + dem[i - w] + dem[i + w]) / 8
          : dem[i];
      wet[i] = water[i] / 255;
      raw[i] = Math.max(-0.026, (v / 10 - 26.5) * lift) * (1 - wet[i]);
    }
    const sample = (x: number, z: number, field = raw) => {
      const xx = Math.max(0, Math.min(w - 1.001, (x / X + 0.5) * (w - 1))),
        zz = Math.max(0, Math.min(h - 1.001, (z / Z + 0.5) * (h - 1)));
      const a = Math.floor(xx),
        b = Math.floor(zz),
        u = xx - a,
        v = zz - b,
        i = b * w + a;
      return (
        (field[i] * (1 - u) + field[i + 1] * u) * (1 - v) +
        (field[i + w] * (1 - u) + field[i + w + 1] * u) * v
      );
    };
    base = sample;
    const grid = new T.PlaneGeometry(X, Z, home ? w - 1 : 338, home ? h - 1 : 338);
    grid.rotateX(-Math.PI / 2);
    const pos = grid.attributes.position,
      river = new T.BufferAttribute(new Float32Array(pos.count), 1);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i);
      pos.setY(i, base(x, z));
      river.setX(i, sample(x, z, wet));
    }
    grid.setAttribute("river", river);
    grid.computeVertexNormals();
    // PlaneGeometry splits each cell from lower-left to upper-right. For the
    // foundations use those very triangles, not an interpolated height texture.
    const cols = grid.parameters.widthSegments,
      rows = grid.parameters.heightSegments;
    foundation = (x, z) => {
      const a = T.MathUtils.clamp((x / X + 0.5) * cols, 0, cols - 0.00001);
      const b = T.MathUtils.clamp((z / Z + 0.5) * rows, 0, rows - 0.00001);
      const j = Math.floor(b) * (cols + 1) + Math.floor(a),
        tx = a % 1,
        tz = b % 1;
      const ne = pos.getY(j + 1),
        sw = pos.getY(j + cols + 1);
      return tx + tz < 1
        ? pos.getY(j) * (1 - tx - tz) + ne * tx + sw * tz
        : pos.getY(j + cols + 2) * (tx + tz - 1) + ne * (1 - tz) + sw * (1 - tx);
    };

    land = new T.Mesh(
      grid,
      new T.ShaderMaterial({
        uniforms: {
          contact: { value: null },
          shadows: { value: 0 },
          picking: { value: false },
          day: { value: light },
          overview: { value: home ? 1 : 0 },
          scan: { value: 0 },
          scanTime: { value: 0 },
          scanAt: { value: new T.Vector2() },
        },
        vertexShader: vtx,
        fragmentShader: frag,
        transparent: true,
        side: T.DoubleSide,
        forceSinglePass: true,
      }),
    );
    land.renderOrder = -20;
    land.layers.enable(1);
    scene.add(land);
    network = new T.Group();
    scene.add(network);
    if (home && d.roads) {
      const path = new Int16Array(bytes(d.roads).buffer),
        v = [];
      let i = 0;
      const k = 700;
      while (i < path.length) {
        const size = path[i++];
        let last;
        for (let j = 0; j < size; j++) {
          const x = path[i++] / k,
            z = path[i++] / k;
          const p = vec(x, z, home ? 0.04 : 0.006);
          if (last && Math.max(Math.abs(x / X), Math.abs(z / Z)) < 0.435) v.push(last, p);
          last = p;
        }
      }
      const net = new T.LineSegments(
        new T.BufferGeometry().setFromPoints(v),
        new T.LineBasicMaterial({
          color: light ? 0x5c5c5c : 0xb0b0b0,
          transparent: true,
          opacity: home ? 0.28 : 0.4,
          depthWrite: false,
        }),
      );
      network.add(net);
    }
    const extra = new Int16Array(bytes(ATLAS_ROADS[id]).buffer);
    const roads: T.Vector3[] = [],
      bridges: T.Vector3[] = [];
    for (let j = 0; j < extra.length; j += 5) {
      const bridge = extra[j],
        k = home ? 700 : 7000;
      const x = extra[j + 1] / k,
        z = extra[j + 2] / k,
        u = extra[j + 3] / k,
        v = extra[j + 4] / k;
      const delta = bridge ? (home ? 0.034 : 0.012) : 0.003;
      const n = Math.max(1, Math.ceil(Math.hypot(x - u, z - v) / (home ? 0.085 : 0.022)));
      let last = vec(x, z, delta);
      for (let b = 1; b <= n; b++) {
        const p = vec(x + ((u - x) * b) / n, z + ((v - z) * b) / n, delta);
        (bridge ? bridges : roads).push(last, p);
        last = p;
      }
    }
    for (const verts of [roads, bridges]) {
      if (!verts.length) continue;
      const bridge = verts === bridges;
      const line = new T.LineSegments(
        new T.BufferGeometry().setFromPoints(verts),
        new T.LineBasicMaterial({
          color: light ? 0x5c5c5c : 0xb0b0b0,
          transparent: true,
          opacity: bridge ? 0.89 : 0.44,
          depthWrite: false,
        }),
      );
      line.renderOrder = -14;
      network.add(line);
    }
    if (home) {
      const offsets = [
        [-48, 33],
        [18, 77],
        [4, 51],
        [-50, -55],
        [58, -42],
        [-62, 66],
        [12, 109],
        [79, 62],
        [-28, 62],
        [46, 101],
        [30, -43],
      ];
      Object.entries(tiles).forEach(([k, o], i) => {
        const a = marker(
          o.point[0] - d.x,
          o.point[1] - d.z,
          "<b>" + o.name + "</b><i></i>",
          "hill",
          k,
          0.045,
        );
        a.dataset.offset = offsets[i].join(",");
      });
    } else {
      marker(tiles[id].point[0] - d.x, tiles[id].point[1] - d.z, d.name, "summit", id, 0.042);
      if (id === "eyang") {
        const center = [0.32, -0.06],
          v = [];
        ring = new T.Group();
        scene.add(ring);
        for (const r of [1, 1.02]) {
          const line = [];
          for (let a = 0; a <= 256; a++) {
            const t = (a * Math.PI) / 128;
            line.push(vec(center[0] + r * Math.cos(t), center[1] + r * Math.sin(t), 0.017));
          }
          const w = wire(line, light ? 0x4830ff : 0x8b7dff, r === 1 ? 1 : 0.44, true);
          w.renderOrder = 3;
          ring.add(w);
          if (r === 1) {
            const rim = new T.Mesh(
              new T.TubeGeometry(new T.CatmullRomCurve3(line), 360, 0.0025, 5, false),
              new T.MeshBasicMaterial({ color: 0x8b7dff, transparent: true, opacity: 0.9, depthTest: false }),
            );
            rim.renderOrder = 4;
            ring.add(rim);
          }
        }
        const field = new T.CircleGeometry(1, 128, 0, Math.PI * 2);
        field.rotateX(-Math.PI / 2);
        const arr = field.attributes.position;
        for (let i = 0; i < arr.count; i++) {
          const x = arr.getX(i) + center[0],
            z = arr.getZ(i) + center[1];
          arr.setXYZ(i, x, base(x, z) + 0.018, z);
        }
        ring.add(
          new T.Mesh(
            field,
            new T.MeshBasicMaterial({
              color: 0x4830ff,
              transparent: true,
              depthTest: false,
              opacity: 0.07,
              depthWrite: false,
              side: T.DoubleSide,
            }),
          ),
        );
        pts.forEach(([x, z], i) => {
          marker(x, z, "<em>0" + (i + 1) + "</em><b>" + info[i] + "</b>", "poi", i, 0.025);
        });
        route = new T.Group();
        scene.add(route);
        const curve = new T.CatmullRomCurve3(
          [
            pts[0],
            [-0.09, -0.52],
            [-0.04, -0.42],
            pts[1],
            [0.28, -0.08],
            [0.36, 0.2],
            [0.45, 0.29],
            [0.44, 0.54],
            pts[2],
          ].map(([x, z]) => new T.Vector3(x, 0, z)),
        );
        for (const p of curve.getPoints(180)) v.push(vec(p.x, p.z, 0.024));
        const ribbon = new T.CatmullRomCurve3(v);
        for (const [r, a, col] of [
          [0.017, 0.21, 0x4830ff],
          [0.007, 1, 0x6f5cff],
          [0.003, 1, 0xdcd7ff],
        ]) {
          const tube = new T.Mesh(
            new T.TubeGeometry(ribbon, 240, r, 6, false),
            new T.MeshBasicMaterial({
              color: col,
              transparent: true,
              depthWrite: false,
              depthTest: false,
              opacity: a,
            }),
          );
          tube.renderOrder = 5 - r;
          route.add(tube);
        }

        const dashed = new T.Line(
          new T.BufferGeometry().setFromPoints(v),
          new T.LineDashedMaterial({
            color: light ? 0x4830ff : 0xb3a9ff,
            dashSize: 0.03,
            gapSize: 0.015,
            transparent: true,
            depthTest: false,
          }),
        );
        dashed.computeLineDistances();
        dashed.renderOrder = 6;
        route.add(dashed);
        plans = new T.Group();
        scene.add(plans);
        pts.forEach(([x, z]) => {
          const group = new T.Group();
          plans.add(group);
          blocks.push(group);
          group.position.copy(vec(x, z, 0.022));
          const pad = new T.CylinderGeometry(0.14, 0.14, 0.008, 48);
          const disc = new T.Mesh(
            pad,
            new T.MeshBasicMaterial({ color: 0x8b7dff, depthTest: false, transparent: true, opacity: 0.26 }),
          );
          disc.renderOrder = 7;
          group.add(disc);
          const boundary = wire(
            Array.from(
              { length: 65 },
              (_, n) =>
                new T.Vector3(0.14 * Math.cos((n * Math.PI) / 32), 0, 0.14 * Math.sin((n * Math.PI) / 32)),
            ),
            0xe4e0ff,
            0.98,
            true,
          );
          boundary.renderOrder = 7;
          group.add(boundary);
          const material = new T.MeshBasicMaterial({
            color: light ? 0x4830ff : 0x8b7dff,
            transparent: true,
            opacity: 0.36,
            depthTest: false,
            depthWrite: false,
          });
          for (let j = 0; j < 3; j++) {
            const box = new T.BoxGeometry(0.082, 0.037, 0.066),
              mesh = new T.Mesh(box, material),
              edges = new T.LineSegments(
                new T.EdgesGeometry(box),
                new T.LineBasicMaterial({
                  color: light ? 0x3a26cc : 0xe4e0ff,
                  transparent: true,
                  depthTest: false,
                }),
              );
            mesh.renderOrder = 8;
            edges.renderOrder = 9;
            mesh.position.set((j - 1) * 0.057, j * 0.013, 0.034 * (j % 2));
            edges.position.copy(mesh.position);
            group.add(mesh, edges);
          }
        });
      }
    }
    if (home && previous) {
      ctrl.target.copy(previous.target);
      camera.position.copy(previous.pos);
      camera.zoom = previous.zoom;
      previous = undefined;
      ctrl.update();
      resize();
    } else reset();
    attachCity();
  }
  function reset() {
    turn = home ? -1.59 : layout === 2 ? -1.13 : layout === 4 ? -0.54 : -0.88;
    polar = home ? 0.8 : layout === 2 ? 0.57 : layout === 4 ? 1.03 : 0.91;
    camera.zoom = 1;
    ctrl.target.set(home ? 0 : 0.21, home ? 7.8 : 0.14, home ? -0.9 : 0);
    camera.position.setFromSphericalCoords(home ? 128 : 12, polar, turn).add(ctrl.target);
    camera.lookAt(ctrl.target);
    ctrl.update();
    resize();
  }
  function resize() {
    width = el.clientWidth;
    height = el.clientHeight;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(1.7, Math.max(1.25, devicePixelRatio)));
    renderer.setSize(width, height, false);
    const ratio = width / height;
    scale = home
      ? Math.max(64, ratio * 30)
      : Math.max(2.58, ratio * 2.45) * (layout === 2 ? 1.09 : layout === 4 ? 0.98 : 1);
    if (home && ratio < 1.02) scale = 45;
    camera.left = -scale / 2;
    camera.right = scale / 2;
    camera.top = scale / ratio / 2;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    draw();
  }
  const research = researchLayer(
    el,
    scene,
    camera,
    ctrl,
    () => ({ tile: areas[current], ground: foundation, land, overview: home }),
    draw,
  );
  const analysis = analysisLayer(
    el,
    scene,
    camera,
    () => ({ tile: areas[current], ground: foundation, overview: home }),
    draw,
  );
  const design = designLayer(el, scene, camera, (x, z) => foundation(x, z), draw);
  function draw() {
    if (!land || !width || !height) return;
    network.visible = streets;
    if (city) {
      city.group.visible = buildings;
      city.uniforms.day.value = light;
      city.uniforms.detail.value = home ? Math.min(1, camera.zoom / 4) : 1;
      const d = areas[current];
      city.highlight(
        (home ? places : [current]).map((k) => [tiles[k].point[0] - d.x, tiles[k].point[1] - d.z]),
      );
    }
    land.material.uniforms.shadows.value = city && buildings ? 1 : 0;
    if (current === "eyang") {
      ring.visible = !research.isActive() && !design.isActive() && mask && layout !== 4;
      route.visible = layout === 3 || (layout === 4 && ghost);
      plans.visible = layout === 4 && ghost;
      blocks.forEach((b, i) => {
        b.visible = i < quantity;
        b.scale.setScalar(Math.sqrt(coverage / 800));
      });
    }
    land.material.uniforms.day.value = light;
    renderer.render(scene, camera);
    research.render(light, showAnnotations);
    analysis.render(light);
    design.render(showAnnotations);
    anchors.forEach(({ obj, a, kind, id }) => {
      const v = obj.clone().project(camera);
      a.style.left = (v.x + 1) * width * 0.5 + "px";
      a.style.top = (1 - v.y) * height * 0.5 + "px";
      if (kind === "hill") a.setAttribute("aria-pressed", String(places.includes(String(id))));
      a.hidden =
        (home && width < 800 && !["gu", "yuelu", "eyang", "dawang", ...places].includes(String(id))) ||
        !showAnnotations ||
        (kind === "poi" &&
          (design.isActive() ||
            research.isActive() ||
            layout === 2 ||
            (layout === 4 && !ghost) ||
            +id >= (layout === 4 ? quantity : 3)));
      if (kind === "poi") {
        a.classList.toggle("chosen", id === active);
        a.querySelector("b")!.textContent =
          layout === 4 ? ["换乘驿站", "林下活动台", "滨江休息点", "社区驿站", "起点补给站"][+id] : info[+id];
      }
    });
    if (home && showAnnotations) positionLabels(anchors, width, height);
    const length = scale / camera.zoom / width;
    const dist =
      [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20].filter((n) => n / length < 100).pop() || 0.01;
    el.style.setProperty("--distance", dist / length + "px");
    el.style.setProperty("--direction", -ctrl.getAzimuthalAngle() + "rad");
    el.querySelector(".scale b")!.textContent = dist >= 1 ? dist + " km" : Math.round(dist * 1000) + " m";
  }
  const target = new T.WebGLRenderTarget(1, 1);
  const rgba = new Uint8Array(4);
  function pick(x: number, y: number) {
    if (!buildings || !city?.count) return 0;
    const box = canvas.getBoundingClientRect();
    const probe = camera.clone();
    probe.layers.set(1);
    probe.setViewOffset(width, height, Math.floor(x - box.left), Math.floor(y - box.top), 1, 1);
    const last = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(target);
      city.uniforms.picking.value = land.material.uniforms.picking.value = true;
      renderer.render(scene, probe);
      renderer.readRenderTargetPixels(target, 0, 0, 1, 1, rgba);
      return rgba[0] + 256 * rgba[1] + 65536 * rgba[2];
    } finally {
      renderer.setRenderTarget(last);
      city.uniforms.picking.value = land.material.uniforms.picking.value = false;
    }
  }
  let down: PointerEvent | null = null,
    timer = 0;
  function hover(id: number) {
    if (!city || city.uniforms.hovered.value === id) return;
    city.uniforms.hovered.value = id;
    el.dataset.hover = String(id);
    draw();
  }
  canvas.addEventListener("pointermove", (e) => {
    clearTimeout(timer);
    if (e.buttons || e.pointerType === "touch" || !city?.count) return;
    timer = window.setTimeout(() => hover(pick(e.clientX, e.clientY)), 100);
  });
  canvas.addEventListener("pointerleave", () => {
    clearTimeout(timer);
    hover(0);
  });
  canvas.addEventListener("pointerdown", (e) => {
    clearTimeout(timer);
    down = e.isPrimary && e.button === 0 ? e : null;
  });
  canvas.addEventListener("pointercancel", () => {
    down = null;
  });
  canvas.addEventListener("pointerup", (e) => {
    if (
      !city ||
      !down ||
      down.pointerId !== e.pointerId ||
      Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) > 4
    )
      return;
    down = null;
    if (research.pickLine(e.clientX, e.clientY)) return;
    const id = pick(e.clientX, e.clientY);
    city.uniforms.chosen.value = city.uniforms.chosen.value === id ? 0 : id;
    city.uniforms.hovered.value = 0;
    el.dataset.chosen = String(city.uniforms.chosen.value);
    draw();
  });
  ctrl.addEventListener("change", () => {
    clearTimeout(timer);
    if (city) city.uniforms.hovered.value = 0;
    draw();
  });
  ctrl.addEventListener("start", () => el.dispatchEvent(new CustomEvent("manual")));
  new ResizeObserver(resize).observe(el);
  return {
    research,
    analysis,
    design,
    snapshot: (): Viewpoint => ({
      position: camera.position.toArray(),
      target: ctrl.target.toArray(),
      zoom: camera.zoom,
    }),
    restore: (v: Viewpoint) => {
      research.interrupt();
      ctrl.target.fromArray(v.target);
      camera.position.fromArray(v.position);
      camera.zoom = T.MathUtils.clamp(v.zoom, ctrl.minZoom, ctrl.maxZoom);
      camera.updateProjectionMatrix();
      camera.lookAt(ctrl.target);
      ctrl.update();
      draw();
    },
    tile: () => current,
    set: (id: string, n: number) => {
      research.clear();
      layout = n;
      if (current !== id) create(id);
      else reset();
    },
    focus: (index: number) => {
      if (current !== "eyang" || layout !== 3) return;
      ctrl.target.set(0.21, 0.14, 0);
      camera.position.setFromSphericalCoords(12, 0.91, [-0.98, -0.88, -0.68][index]).add(ctrl.target);
      camera.lookAt(ctrl.target);
      ctrl.update();
      draw();
    },
    theme: (v: boolean) => {
      light = +v;
      network?.children.forEach(
        (o) => o instanceof T.LineSegments && o.material.color.setHex(light ? 0x5c5c5c : 0xb0b0b0),
      );
      draw();
    },
    reset: () => {
      if (design.isActive()) research.fit(design.points());
      else if (analysis.isActive()) research.fit(analysis.points());
      else if (research.isActive()) research.frame();
      else reset();
    },
    zoom: (k: number) => {
      el.dispatchEvent(new CustomEvent("manual"));
      camera.zoom = T.MathUtils.clamp(camera.zoom * k, 0.65, 3.8);
      camera.updateProjectionMatrix();
      draw();
    },
    options: (o: Options) => {
      if (o.places) {
        if (o.places.join() === places.join()) return;
        places = [...o.places];
      }
      if (o.buildings !== undefined) {
        buildings = o.buildings;
        if (!buildings && city) {
          city.uniforms.chosen.value = city.uniforms.hovered.value = 0;
          el.dataset.chosen = el.dataset.hover = "0";
        }
      }
      if (o.count !== undefined) quantity = o.count;
      if (o.area !== undefined) coverage = o.area;
      if (o.active !== undefined) active = o.active;
      if (o.ghost !== undefined) ghost = o.ghost;
      if (o.streets !== undefined) streets = o.streets;
      if (o.mask !== undefined) mask = o.mask;
      if (o.show !== undefined) showAnnotations = o.show;
      draw();
    },
  };
}
