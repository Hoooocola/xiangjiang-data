// Delivery 2a: four trusted spatial tools on the local hill tile grid, plus the chain runner.
// All functions are pure; inputs are the packaged DEM/water/road rasters and OSM transit stops.
import { project } from "../src/experience/geo";
import transit from "./transit.json";

export type TileData = {
  name: string;
  w: number;
  h: number;
  X: number;
  Z: number;
  x: number;
  z: number;
  dem: string;
  water: string;
};
export type Grid = {
  w: number;
  h: number;
  X: number;
  Z: number;
  cell: number;
  elev: Float32Array;
  water: Uint8Array;
  road: Uint8Array;
  built: Uint8Array;
};
export type Stop = { id: number; name: string; kind: string; at: [number, number] };
export type ToolId = "slope" | "nearest" | "walk" | "overlay";
// op "ge" keeps cells at or above the threshold (steep slopes, far from stops). Default "le".
export type Op = "le" | "ge";
export type Step = { id: string; tool: ToolId; value: number; why: string; op?: Op };
export type Chain = {
  question: string;
  tile: string;
  steps: Step[];
  source: string;
  unsupported: string[];
  // Set for library methods, so results are named after the method (e.g. 陡坡保育范围), not as activity sites.
  subject?: string;
};
export type Patch = {
  id: number;
  area: number;
  at: [number, number];
  slope: number;
  stop?: Stop;
  distance: number;
  minutes: number;
};
export type StepResult = { step: Step; mask: Uint8Array; share: number; summary: string };
export type Outcome = {
  results: StepResult[];
  final: Uint8Array;
  patches: Patch[];
  stops: Stop[];
  report: { headline: string; lines: string[]; caveats: string[] };
};

export const tools: Record<
  ToolId,
  { name: string; param: string; unit: string; min: number; max: number; step: number; fallback: number }
> = {
  slope: { name: "坡度", param: "地表坡度", unit: "°", min: 2, max: 45, step: 1, fallback: 15 },
  nearest: {
    name: "最近设施",
    param: "距公共交通站点直线距离",
    unit: "米",
    min: 100,
    max: 3000,
    step: 50,
    fallback: 800,
  },
  walk: {
    name: "步行可达",
    param: "自公共交通站点步行",
    unit: "分钟",
    min: 3,
    max: 30,
    step: 1,
    fallback: 10,
  },
  overlay: {
    name: "叠加排除",
    param: "最小场地面积",
    unit: "公顷",
    min: 0.1,
    max: 10,
    step: 0.1,
    fallback: 0.5,
  },
};

const decode = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export function makeGrid(tile: TileData, roads?: string, built?: string): Grid {
  const { w, h, X, Z } = tile;
  const dem = new Int16Array(decode(tile.dem).buffer);
  const wet = decode(tile.water);
  const elev = new Float32Array(w * h),
    water = new Uint8Array(w * h),
    roadMask = new Uint8Array(w * h),
    builtMask = new Uint8Array(w * h);
  const bits = built ? decode(built) : new Uint8Array(0);
  for (let i = 0; i < w * h; i++) {
    elev[i] = dem[i] / 10;
    water[i] = wet[i] > 127 ? 1 : 0;
    builtMask[i] = (bits[i >> 3] >> (i & 7)) & 1;
  }
  const grid = { w, h, X, Z, cell: (X * 1000) / (w - 1), elev, water, road: roadMask, built: builtMask };
  if (roads) {
    const seg = new Int16Array(decode(roads).buffer);
    for (let j = 0; j < seg.length; j += 5) {
      const [x, z, u, v] = [seg[j + 1], seg[j + 2], seg[j + 3], seg[j + 4]].map((n) => n / 7000);
      const n = Math.max(1, Math.ceil((Math.hypot(u - x, v - z) * 1000) / (grid.cell / 2)));
      for (let k = 0; k <= n; k++) {
        const i = index(grid, x + ((u - x) * k) / n, z + ((v - z) * k) / n);
        if (i >= 0) roadMask[i] = 1;
      }
    }
  }
  return grid;
}
// Local tile coordinates are kilometres from the tile centre; rows run north (−Z) to south.
export function index(g: Grid, x: number, z: number) {
  const a = Math.round((x / g.X + 0.5) * (g.w - 1)),
    b = Math.round((z / g.Z + 0.5) * (g.h - 1));
  return a < 0 || b < 0 || a >= g.w || b >= g.h ? -1 : b * g.w + a;
}
export const position = (g: Grid, i: number): [number, number] => [
  ((i % g.w) / (g.w - 1) - 0.5) * g.X,
  (Math.floor(i / g.w) / (g.h - 1) - 0.5) * g.Z,
];

// Keep the OSM inventory intact. Exclude the closed stop from ordinary-service scenarios.
// https://changsha.voc.com.cn/news/202607/33066500.html (2026-07-03)
export const suspendedStop = 10882560846;
export function stopsFor(tile: TileData, margin = 1.5): Stop[] {
  const list: Stop[] = [];
  for (const [id, name, kind, lon, lat] of transit.stops as [number, string, string, number, number][]) {
    if (id === suspendedStop) continue;
    const [px, pz] = project([lon, lat]);
    const at: [number, number] = [px / 10 - tile.x, pz / 10 - tile.z];
    if (Math.abs(at[0]) <= tile.X / 2 + margin && Math.abs(at[1]) <= tile.Z / 2 + margin)
      list.push({ id, name, kind, at });
  }
  return list;
}

// Tool 1 · slope in degrees, Horn (1981) 3×3 kernel as in gdaldem. Water neighbours reuse the centre height.
export function slope(g: Grid) {
  const { w, h, elev, water, cell } = g,
    out = new Float32Array(w * h);
  for (let b = 0; b < h; b++)
    for (let a = 0; a < w; a++) {
      const i = b * w + a;
      const e = (da: number, db: number) => {
        const j = Math.min(h - 1, Math.max(0, b + db)) * w + Math.min(w - 1, Math.max(0, a + da));
        return water[j] ? elev[i] : elev[j];
      };
      const dx = (e(1, -1) + 2 * e(1, 0) + e(1, 1) - (e(-1, -1) + 2 * e(-1, 0) + e(-1, 1))) / (8 * cell);
      const dz = (e(-1, 1) + 2 * e(0, 1) + e(1, 1) - (e(-1, -1) + 2 * e(0, -1) + e(1, -1))) / (8 * cell);
      out[i] = (Math.atan(Math.hypot(dx, dz)) * 180) / Math.PI;
    }
  return out;
}

// Tool 2 · straight-line distance (m) to the nearest facility and which one it is.
export function nearest(g: Grid, stops: Stop[]) {
  const distance = new Float32Array(g.w * g.h).fill(Infinity),
    which = new Int32Array(g.w * g.h).fill(-1);
  for (let i = 0; i < distance.length; i++) {
    const [x, z] = position(g, i);
    stops.forEach((s, k) => {
      const d = Math.hypot(s.at[0] - x, s.at[1] - z) * 1000;
      if (d < distance[i]) {
        distance[i] = d;
        which[i] = k;
      }
    });
  }
  return { distance, which };
}

// Tool 3 · walking minutes from facilities. 8-neighbour Dijkstra with Tobler's hiking function;
// off-road ×0.6, mapped roads and bridges at full speed, water impassable otherwise.
export function walk(
  g: Grid,
  stops: Stop[],
  limit = 60,
  route?: { allowed: Uint8Array; previous: Int32Array },
) {
  const { w, h, elev, water, road, cell } = g,
    n = w * h;
  const time = new Float32Array(n).fill(Infinity);
  const heap: number[] = [],
    keys: number[] = [];
  const push = (i: number, t: number) => {
    heap.push(i);
    keys.push(t);
    let c = heap.length - 1;
    while (c > 0) {
      const p = (c - 1) >> 1;
      if (keys[p] <= keys[c]) break;
      [heap[p], heap[c], keys[p], keys[c]] = [heap[c], heap[p], keys[c], keys[p]];
      c = p;
    }
  };
  const pop = () => {
    const top = heap[0],
      key = keys[0];
    const lastI = heap.pop()!,
      lastK = keys.pop()!;
    if (heap.length) {
      heap[0] = lastI;
      keys[0] = lastK;
      let c = 0;
      for (;;) {
        const l = 2 * c + 1,
          r = l + 1;
        let m = c;
        if (l < heap.length && keys[l] < keys[m]) m = l;
        if (r < heap.length && keys[r] < keys[m]) m = r;
        if (m === c) break;
        [heap[m], heap[c], keys[m], keys[c]] = [heap[c], heap[m], keys[c], keys[m]];
        c = m;
      }
    }
    return [top, key];
  };
  const blocked = (i: number) => (route ? !route.allowed[i] : water[i] === 1 && road[i] === 0);
  for (const s of stops) {
    const i = index(g, s.at[0], s.at[1]);
    if (i >= 0 && (!route || !blocked(i)) && time[i] > 0) {
      time[i] = 0;
      push(i, 0);
    }
  }
  const moves = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  while (heap.length) {
    const [i, t] = pop();
    if (t > time[i] || t > limit) continue;
    const a = i % w,
      b = (i - a) / w;
    for (const [da, db] of moves) {
      const u = a + da,
        v = b + db;
      if (u < 0 || v < 0 || u >= w || v >= h) continue;
      const j = v * w + u;
      if (blocked(j) || (route && da && db && (blocked(i + da) || blocked(i + db * w)))) continue;
      const run = cell * (da && db ? Math.SQRT2 : 1);
      const rise = blocked(i) || water[j] ? 0 : elev[j] - elev[i];
      const factor = road[i] && road[j] ? 1 : 0.6;
      const kmh = 6 * Math.exp(-3.5 * Math.abs(rise / run + 0.05)) * factor;
      const next = t + run / ((kmh * 1000) / 60);
      if (Math.fround(next) < time[j]) {
        if (route) route.previous[j] = i;
        time[j] = next;
        push(j, time[j]);
      }
    }
  }
  return time;
}

// Tool 4 · overlay: AND of inputs, minus excluded layers, split into 8-connected patches ≥ minimum area.
export function overlay(g: Grid, include: Uint8Array[], exclude: Uint8Array[], minHa: number) {
  const n = g.w * g.h,
    mask = new Uint8Array(n),
    label = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) mask[i] = include.every((m) => m[i]) && !exclude.some((m) => m[i]) ? 1 : 0;
  const area = (g.cell * g.cell) / 10000;
  const groups: number[][] = [];
  for (let i = 0; i < n; i++) {
    if (!mask[i] || label[i] >= 0) continue;
    const cells = [i];
    label[i] = groups.length;
    for (let k = 0; k < cells.length; k++) {
      const c = cells[k],
        a = c % g.w,
        b = (c - a) / g.w;
      for (let db = -1; db <= 1; db++)
        for (let da = -1; da <= 1; da++) {
          const u = a + da,
            v = b + db,
            j = v * g.w + u;
          if (u < 0 || v < 0 || u >= g.w || v >= g.h || !mask[j] || label[j] >= 0) continue;
          label[j] = groups.length;
          cells.push(j);
        }
    }
    groups.push(cells);
  }
  const kept = groups.filter((c) => c.length * area >= minHa);
  mask.fill(0);
  for (const c of kept) for (const i of c) mask[i] = 1;
  return { mask, groups: kept, cellHa: area };
}

const ids: Record<ToolId, string> = { slope: "s1", nearest: "s2", walk: "s3", overlay: "s4" };
const clamp = (tool: ToolId, v: unknown) => {
  const t = tools[tool],
    n = typeof v === "number" && Number.isFinite(v) ? v : t.fallback;
  return Math.round(Math.min(t.max, Math.max(t.min, n)) / t.step) * t.step;
};
// Validates a model- or rule-made chain: known tools only, each once, overlay last.
export function normalize(
  raw: { steps?: { tool?: unknown; value?: unknown; why?: unknown; op?: unknown }[]; unsupported?: unknown },
  question: string,
  tile: string,
  source: string,
): Chain | undefined {
  const seen = new Set<ToolId>();
  const steps: Step[] = [];
  for (const s of raw.steps ?? []) {
    const tool = s?.tool as ToolId;
    if (!(tool in tools) || tool === "overlay" || seen.has(tool)) continue;
    seen.add(tool);
    const step: Step = { id: ids[tool], tool, value: clamp(tool, s.value), why: String(s.why ?? "").slice(0, 120) };
    if (s.op === "ge") step.op = "ge";
    steps.push(step);
  }
  if (!steps.length) return;
  const last = raw.steps?.find((s) => s?.tool === "overlay");
  steps.push({
    id: ids.overlay,
    tool: "overlay",
    value: clamp("overlay", last?.value),
    why: String(last?.why ?? "取各条件的交集，排除水体、现有建筑和道路，保留足够大的连续场地。").slice(
      0,
      120,
    ),
  });
  const unsupported = Array.isArray(raw.unsupported)
    ? raw.unsupported
        .map((v) => String(v).slice(0, 40))
        .filter(Boolean)
        .slice(0, 5)
    : [];
  return { question, tile, steps, source, unsupported };
}

// Rule planner used without a personal model; it reads explicit numbers from the question.
export function rulePlan(question: string, tile: string): Chain | undefined {
  const num = (re: RegExp) => {
    const m = question.match(re);
    return m ? Number(m[1]) : undefined;
  };
  const steps: { tool: ToolId; value?: number; why: string }[] = [];
  if (/坡度|平缓|平坦|陡/.test(question))
    steps.push({
      tool: "slope",
      value: num(/坡度[^\d]{0,6}(\d+(?:\.\d+)?)\s*(?:°|度)/) ?? num(/(\d+(?:\.\d+)?)\s*(?:°|度)/),
      why: "问题限定了地形坡度，先筛出足够平缓的地表。",
    });
  if (/公共交通|公交|地铁|轨道|站点|车站|磁浮/.test(question)) {
    steps.push({
      tool: "nearest",
      value: num(/(\d+)\s*(?:米|m)\b/),
      why: "“靠近站点”先用直线距离划出缓冲范围，并记录每处最近的站点。",
    });
    steps.push({
      tool: "walk",
      value: num(/(\d+)\s*分钟/),
      why: "直线距离会穿过水面和陡坡，再用步行时间确认确实走得到。",
    });
  }
  const unsupported = ["生态", "视线", "噪声", "人流", "权属", "地价"].filter((k) => question.includes(k));
  return normalize({ steps, unsupported }, question, tile, "规则解析 · 未调用模型");
}

export type Cache = {
  grid: Grid;
  stops: Stop[];
  slope?: Float32Array;
  near?: ReturnType<typeof nearest>;
  walk?: Float32Array;
};
export function prepare(tile: TileData, roads?: string, built?: string): Cache {
  return { grid: makeGrid(tile, roads, built), stops: stopsFor(tile) };
}
const pct = (m: Uint8Array, valid: Uint8Array) => {
  let a = 0,
    b = 0;
  for (let i = 0; i < m.length; i++)
    if (!valid[i]) {
      b++;
      if (m[i]) a++;
    }
  return b ? a / b : 0;
};
const fmt = (v: number, d = 0) =>
  v.toLocaleString("zh-CN", { maximumFractionDigits: d, minimumFractionDigits: d });
export const sign = (s: Pick<Step, "op">) => (s.op === "ge" ? "≥" : "≤");
export const keep = (s: Pick<Step, "op" | "value">, v: number) => (s.op === "ge" ? v >= s.value : v <= s.value);
// One condition in words, shared by the report, the map nodes and the method library.
export function condition(s: Pick<Step, "tool" | "op" | "value">) {
  const o = sign(s);
  return s.tool === "slope"
    ? `坡度 ${o} ${s.value}°`
    : s.tool === "nearest"
      ? `距站点 ${o} ${s.value} 米`
      : s.tool === "walk"
        ? `步行 ${o} ${s.value} 分钟`
        : `场地 ≥ ${s.value} 公顷`;
}

// Runs the whole chain. Expensive rasters are cached per tile, so changing a threshold only re-masks and re-overlays.
export function run(chain: Chain, cache: Cache, place: string): Outcome {
  const g = cache.grid,
    n = g.w * g.h;
  const results: StepResult[] = [];
  const conditions: Uint8Array[] = [];
  let patches: Patch[] = [];
  let final = new Uint8Array(n);
  const has = (t: ToolId) => chain.steps.some((s) => s.tool === t);
  if (has("slope")) cache.slope ??= slope(g);
  if (has("nearest") || has("walk") || has("overlay")) cache.near ??= nearest(g, cache.stops);
  if (has("walk"))
    cache.walk ??= walk(
      g,
      cache.stops.filter((s) => index(g, s.at[0], s.at[1]) >= 0),
    );
  for (const step of chain.steps) {
    const mask = new Uint8Array(n);
    let summary = "";
    if (step.tool === "slope") {
      for (let i = 0; i < n; i++) mask[i] = keep(step, cache.slope![i]) ? 1 : 0;
      summary = `${condition(step)} 的陆地占 ${fmt(pct(mask, g.water) * 100)}%`;
    } else if (step.tool === "nearest") {
      for (let i = 0; i < n; i++) mask[i] = keep(step, cache.near!.distance[i]) ? 1 : 0;
      summary = `距 ${cache.stops.length} 个站点直线 ${sign(step)} ${step.value} 米的陆地占 ${fmt(pct(mask, g.water) * 100)}%`;
    } else if (step.tool === "walk") {
      for (let i = 0; i < n; i++) mask[i] = keep(step, cache.walk![i]) ? 1 : 0;
      summary =
        step.op === "ge"
          ? `步行 ≥ ${step.value} 分钟（含不可达）的陆地占 ${fmt(pct(mask, g.water) * 100)}%`
          : `${step.value} 分钟步行可达的陆地占 ${fmt(pct(mask, g.water) * 100)}%`;
    } else {
      const { mask: kept, groups, cellHa } = overlay(g, conditions, [g.water, g.built, g.road], step.value);
      mask.set(kept);
      final = kept;
      patches = groups
        .map((cells, k) => {
          let sx = 0,
            sz = 0,
            ss = 0;
          for (const i of cells) {
            const [x, z] = position(g, i);
            sx += x;
            sz += z;
            ss += cache.slope?.[i] ?? 0;
          }
          const c: [number, number] = [sx / cells.length, sz / cells.length];
          const centre = cells.reduce((best, i) => {
            const [x, z] = position(g, i),
              [bx, bz] = position(g, best);
            return Math.hypot(x - c[0], z - c[1]) < Math.hypot(bx - c[0], bz - c[1]) ? i : best;
          }, cells[0]);
          const near = cells.reduce(
            (best, i) => (cache.near!.distance[i] < cache.near!.distance[best] ? i : best),
            cells[0],
          );
          return {
            id: k,
            area: cells.length * cellHa,
            at: position(g, centre),
            slope: cache.slope ? ss / cells.length : NaN,
            stop: cache.stops[cache.near!.which[near]],
            distance: cache.near!.distance[near],
            minutes: cache.walk ? cells.reduce((m, i) => Math.min(m, cache.walk![i]), Infinity) : NaN,
          };
        })
        .sort((a, b) => b.area - a.area)
        .map((p, k) => ({ ...p, id: k + 1 }));
      const total = patches.reduce((s, p) => s + p.area, 0);
      summary = patches.length
        ? `叠加并排除水体、现有建筑和道路后得到 ${patches.length} 处 ≥ ${step.value} 公顷的连续场地，合计 ${fmt(total, 1)} 公顷`
        : `叠加后没有 ≥ ${step.value} 公顷的连续场地`;
    }
    if (step.tool !== "overlay") conditions.push(mask);
    results.push({ step, mask, share: pct(mask, g.water), summary });
  }
  const total = patches.reduce((s, p) => s + p.area, 0);
  const top = patches.slice(0, 3).map((p) => {
    const bits = [`${fmt(p.area, 1)} 公顷`];
    if (Number.isFinite(p.slope)) bits.push(`平均坡度 ${fmt(p.slope, 1)}°`);
    if (p.stop)
      bits.push(
        `最近站点「${p.stop.name}」（${p.stop.kind}）直线约 ${fmt(Math.round(p.distance / 10) * 10)} 米`,
      );
    if (Number.isFinite(p.minutes)) bits.push(`步行约 ${fmt(Math.max(1, Math.round(p.minutes)))} 分钟`);
    return `场地 ${p.id}：${bits.join("，")}`;
  });
  const conditionsText = chain.steps
    .filter((s) => s.tool !== "overlay")
    .map(condition)
    .join("、");
  return {
    results,
    final,
    patches,
    stops: cache.stops,
    report: {
      headline: patches.length
        ? `${place}图幅内按「${conditionsText}」筛出 ${patches.length} 处${chain.subject ? `「${chain.subject}」连续区域` : "潜在活动场地"}，合计约 ${fmt(total, 1)} 公顷。`
        : `${place}图幅内没有同时满足「${conditionsText}」的连续${chain.subject ? "区域" : "场地"}，可放宽条件后重算。`,
      lines: [...results.map((r) => r.summary), ...top],
      caveats: [
        `地形为 Copernicus GLO-30 地表模型（约 ${fmt(g.cell)} 米栅格），包含树冠和建筑，坡度会偏陡或偏缓。`,
        "按常态站点估算，未计当日停运或班次。OSM 轨道站点为车站中心。",
        ...(chain.tile === "dawang" ? ["植物公园站在 2026 年 7 月被报道停运，本次排除。"] : []),
        "步行时间按 Tobler 徒步函数估算，道路外按 0.6 倍速度，未考虑围墙、权属、过街和台阶。",
        "建筑来自 Overture/OSM 轮廓栅格化，道路来自 Overture 路网，缺测建筑不会被排除。",
        "结果是计算筛选的候选范围，不代表可建设、已获许可或实际适合开展活动。",
      ],
    },
  };
}
