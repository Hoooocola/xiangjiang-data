import * as T from "three";

type Ground = (x: number, z: number) => number;
type Area = { x: number; z: number; X: number; Z: number };
export type Points = Array<[number, number]>;

export function decodeBytes(s: string) {
  const binary = atob(s);
  const buffer = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) buffer[i] = binary.charCodeAt(i);
  return buffer;
}
export async function cityPayload() {
  const script = document.getElementById("cityData")!;
  const bytes = decodeBytes(script.textContent!);
  script.remove();
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Float32Array(await new Response(stream).arrayBuffer());
}

const vertexShader = `
#ifdef BLOCKS
attribute vec4 plan;
attribute vec4 lift;
#else
attribute vec2 feature;
#endif
uniform vec2 focus[11];
uniform int focusCount;
uniform float radius;
varying float heightPart, influence, identifier;
varying vec3 point;
void main(){
  #ifdef BLOCKS
  vec2 xy=plan.xy+position.x*plan.zw+position.z*vec2(-plan.w,plan.z)*lift.x;
  point=vec3(xy.x,mix(lift.y,lift.z,position.y),xy.y);
  identifier=lift.w;
  heightPart=position.y;
  #else
  point=position;
  identifier=feature.x;
  heightPart=feature.y;
  #endif
  float d=999.;
  for(int k=0;k<11;k++){if(k>=focusCount)break;d=min(d,distance(point.xz,focus[k]));}
  influence=1.-smoothstep(radius*.2,radius,d);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
}`;
const fragmentShader = `
varying float heightPart,influence,identifier;
varying vec3 point;
uniform float day,hovered,chosen,detail;
uniform bool picking;
void main(){
  if(picking){
    float u=floor(identifier+.5);
    gl_FragColor=vec4(mod(u,256.),mod(floor(u/256.),256.),floor(u/65536.),255.)/255.;
    return;
  }
  vec3 n=normalize(cross(dFdx(point),dFdy(point)));
  float sun=dot(n,normalize(vec3(-.52,.72,-.46)));
  float roof=step(.88,n.y);
  float light=.5+.5*sun;
  float ao=smoothstep(0.,.62,heightPart);
  vec3 dark=mix(vec3(.082),vec3(.4),light)+vec3(.09)*roof;
  vec3 pale=mix(vec3(.5),vec3(.955),light)+vec3(.086)*roof;
  vec3 c=mix(dark,pale,day)*mix(.69,1.,ao);
  c=mix(c,mix(vec3(.545,.49,1.),vec3(.282,.188,1.),day),influence*.32);
  float rim=(1.-roof)*smoothstep(.1,.92,1.-(1.-heightPart)/max(fwidth(heightPart),.00001));
  c+=rim*mix(.055,.165,detail);
  if(abs(chosen-identifier)<.4||abs(hovered-identifier)<.4){
    bool picked=abs(chosen-identifier)<.4;
    vec3 stroke=picked?vec3(.282,.188,1.):vec3(.78);
    c=mix(c,stroke,picked?.67:.36);
    c=mix(c,picked?vec3(.69,.64,1.):vec3(.88),roof*.91);
    c=mix(c,stroke,rim);
  }
  gl_FragColor=vec4(c,1.);
}`;

// Both meshes retain the exact local origin. No per-feature scene objects.
// Use a roof above the highest corner and skirts below the lowest corner.
export function makeCity(raw: Float32Array, d: Area, ground: Ground, home: boolean) {
  const group = new T.Group();
  const focus = Array.from({ length: 11 }, () => new T.Vector2(999, 999));
  const uniforms = {
    focusCount: { value: 0 },
    focus: { value: focus },
    radius: { value: home ? 1.5 : 0.68 },
    day: { value: 0 },
    hovered: { value: 0 },
    chosen: { value: 0 },
    picking: { value: false },
    detail: { value: 0 },
  };
  const material = (boxes: boolean) =>
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms,
      defines: boxes ? { BLOCKS: 1 } : {},
      side: boxes ? T.FrontSide : T.DoubleSide,
      transparent: true,
      forceSinglePass: true,
    });
  const inside = (x: number, z: number) => Math.abs(x) < d.X / 2 && Math.abs(z) < d.Z / 2;
  const heightScale = home ? 0.008 : 0.0024;
  const boxes = raw[0],
    capacity = home ? boxes : Math.min(boxes, 16384);
  let a = new Float32Array(capacity * 4),
    b = new Float32Array(capacity * 4);
  let count = 0,
    i = 1;
  // Accumulate inexpensive baked contact occlusion, sampled by the existing land shader.
  const size = home ? 2048 : 1024;
  const shade = new Uint8Array(size * size);
  function shadow(x: number, z: number, span: number) {
    const u = ((x / d.X + 0.5) * size) | 0,
      v = ((0.5 - z / d.Z) * size) | 0;
    const r = Math.min(18, Math.max(1, Math.ceil((span * size) / d.X)));
    for (let j = -r; j <= r; j++)
      for (let k = -r; k <= r; k++) {
        if (u + k < 0 || u + k >= size || v + j < 0 || v + j >= size) continue;
        const idx = (v + j) * size + u + k;
        shade[idx] = Math.max(shade[idx], Math.max(0, 215 * (1 - (j * j + k * k) / (r + 0.45) ** 2)));
      }
  }
  for (let id = 1; id <= boxes; id++, i += 6) {
    const x = raw[i] - d.x,
      z = raw[i + 1] - d.z;
    if (!inside(x, z)) continue;
    const w = raw[i + 2],
      dep = raw[i + 3],
      r = raw[i + 4],
      h = raw[i + 5];
    const u = Math.cos(r) * w,
      v = Math.sin(r) * w,
      t = dep / w;
    const dx = (u - v * t) / 2,
      dz = (v + u * t) / 2,
      ex = (u + v * t) / 2,
      ez = (v - u * t) / 2;
    const y0 = ground(x + dx, z + dz),
      y1 = ground(x - dx, z - dz);
    const y2 = ground(x + ex, z + ez),
      y3 = ground(x - ex, z - ez),
      mid = ground(x, z);
    const bottom = Math.min(y0, y1, y2, y3, mid) - 0.001;
    const top = Math.max(y0, y1, y2, y3, mid) + h * heightScale;
    if (count * 4 === a.length) {
      const grow = (src: Float32Array) => {
        const dst = new Float32Array(src.length * 2);
        dst.set(src);
        return dst;
      };
      a = grow(a);
      b = grow(b);
    }
    a.set([x, z, u, v], count * 4);
    b.set([t, bottom, top, id], count * 4);
    shadow(x, z, 0.68 * Math.sqrt(w * dep));
    count++;
  }
  const rects = count;
  if (count) {
    const g = new T.InstancedBufferGeometry();
    g.setAttribute(
      "position",
      new T.Float32BufferAttribute(
        [
          -0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5, -0.5, 1, -0.5, 0.5, 1, -0.5, 0.5, 1, 0.5,
          -0.5, 1, 0.5,
        ],
        3,
      ),
    );
    g.setIndex([4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0]);
    g.setAttribute("plan", new T.InstancedBufferAttribute(a.subarray(0, count * 4), 4));
    g.setAttribute("lift", new T.InstancedBufferAttribute(b.subarray(0, count * 4), 4));
    g.instanceCount = count;
    const mesh = new T.Mesh(g, material(true));
    mesh.frustumCulled = false;
    mesh.renderOrder = -12;
    group.add(mesh);
  }
  // Count first so there is never an unbounded JS array and a second GPU
  // upload copy of the same coordinates. A local tile allocates only its parts.
  let vertices = 0,
    indices = 0;
  const parts: number[] = [];
  for (let cursor = i; cursor < raw.length; ) {
    const n = raw[cursor + 3],
      nt = raw[cursor + 4],
      start = cursor + 5,
      end = start + n * 3;
    let x0 = Infinity,
      x1 = -Infinity,
      z0 = Infinity,
      z1 = -Infinity;
    for (let j = start; j < end; j += 3) {
      const x = raw[j] - d.x,
        z = raw[j + 1] - d.z;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      z0 = Math.min(z0, z);
      z1 = Math.max(z1, z);
    }
    const cx = (x0 + x1) / 2,
      cz = (z0 + z1) / 2;
    if (inside(cx, cz)) {
      parts.push(cursor, cx, cz, Math.sqrt((x1 - x0) * (z1 - z0)) * 0.58);
      vertices += n * 2;
      indices += n * 6 + nt * 3;
    }
    cursor = end + nt * 3;
  }
  const pos = new Float32Array(vertices * 3);
  const feature = new Float32Array(vertices * 2);
  const index = new Uint32Array(indices);
  let vertex = 0,
    offset = 0;
  for (let part = 0; part < parts.length; part += 4) {
    i = parts[part];
    const id = raw[i] + boxes + 1,
      h = raw[i + 1],
      n = raw[i + 3],
      nt = raw[i + 4];
    i += 5;
    const start = i,
      end = i + 3 * n;
    i = end + 3 * nt;
    const cx = parts[part + 1],
      cz = parts[part + 2];
    let min = ground(cx, cz),
      max = min;
    for (let j = start; j < end; j += 3) {
      const y = ground(raw[j] - d.x, raw[j + 1] - d.z);
      min = Math.min(min, y);
      max = Math.max(max, y);
    }
    const first = vertex;
    for (let j = start; j < end; j += 3) {
      const x = raw[j] - d.x,
        z = raw[j + 1] - d.z,
        at = vertex,
        to = at + raw[j + 2] * 2;
      pos.set([x, min - 0.001, z, x, max + h * heightScale, z], vertex * 3);
      feature.set([id, 0, id, 1], vertex * 2);
      vertex += 2;
      index.set([at, to, at + 1, to, to + 1, at + 1], offset);
      offset += 6;
    }
    for (let j = end; j < i; j++) index[offset++] = first + 2 * raw[j] + 1;
    shadow(cx, cz, parts[part + 3]);
    count++;
  }
  if (index.length) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(pos, 3));
    g.setAttribute("feature", new T.BufferAttribute(feature, 2));
    g.setIndex(new T.BufferAttribute(index, 1));
    const mesh = new T.Mesh(g, material(false));
    mesh.renderOrder = -12;
    group.add(mesh);
  }
  const texture = new T.DataTexture(shade, size, size, T.RedFormat);
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return {
    group,
    texture,
    uniforms,
    count,
    rects,
    highlight(points: Points) {
      uniforms.focusCount.value = points.length;
      points.forEach((pt, i) => focus[i].set(...pt));
    },
  };
}
