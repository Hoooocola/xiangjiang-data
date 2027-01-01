import { index, nearest, position, slope, walk, type Cache, type Grid } from "./analysis";
import { validateIntent, type Intent } from "./design-intent";

export type NodeSpec = { cell: number; height: number };
export type Spec = { waterfront: boolean; gentle: boolean; nodes: NodeSpec[] };
export type Plan = ReturnType<typeof evaluate>;
export type Site = ReturnType<typeof prepareDesign>;
const distance = (g: Grid, i: number, j: number) =>
  Math.hypot((i % g.w) - (j % g.w), Math.floor(i / g.w) - Math.floor(j / g.w)) * g.cell;
// First water cell per row on the largest contiguous water body. 大王山 lies west of the river.
function bank(g: Grid, west: boolean) {
  const seen = new Uint8Array(g.water.length);
  let largest: number[] = [];
  for (let i = 0; i < seen.length; i++) {
    if (!g.water[i] || seen[i]) continue;
    const group = [i];
    seen[i] = 1;
    for (let k = 0; k < group.length; k++) {
      const n = group[k];
      for (const j of [n - 1, n + 1, n - g.w, n + g.w]) {
        if (!g.water[j] || seen[j] || Math.abs((n % g.w) - (j % g.w)) > 1) continue;
        group.push(j);
        seen[j] = 1;
      }
    }
    if (group.length > largest.length) largest = group;
  }
  const edge = new Int32Array(g.h).fill(-1);
  if (largest.length * g.cell * g.cell < 100000) return edge;
  for (const i of largest) {
    const r = Math.floor(i / g.w);
    if (edge[r] < 0 || (west ? i < edge[r] : i > edge[r])) edge[r] = i;
  }
  return edge;
}
export function prepareDesign(cache: Cache, tile: string, waterfront: boolean, gentle: boolean) {
  const { grid: g } = cache;
  const buses = cache.stops.filter((s) => s.kind === "公交" && index(g, ...s.at) >= 0);
  const stops = buses.length ? buses : cache.stops.filter((s) => index(g, ...s.at) >= 0);
  const near = nearest(g, stops),
    baseline = walk(g, stops, 180);
  const incline = (cache.slope ??= slope(g));
  const west = tile === "dawang" || !["shutang", "matan", "xiufeng", "eyang", "zhao"].includes(tile);
  const edge = waterfront ? bank(g, west) : null;
  const valid = new Uint8Array(g.water.length),
    allowed = valid.slice(),
    cells: number[] = [];
  const limit = gentle ? 8 : 15;
  for (let i = 0; i < allowed.length; i++) {
    if (g.water[i] || g.built[i] || (!g.road[i] && incline[i] > (gentle ? 15 : 25))) continue;
    allowed[i] = 1;
    if (
      g.road[i] ||
      incline[i] > limit ||
      i % g.w < 1 ||
      i % g.w >= g.w - 1 ||
      i < g.w ||
      i >= allowed.length - g.w
    )
      continue;
    if (edge) {
      const e = edge[Math.floor(i / g.w)],
        d = (e - i) * (west ? 1 : -1) * g.cell;
      if (e < 0 || d < (gentle ? 60 : 30) || d > 300) continue;
    }
    if (gentle && [1, -1, g.w, -g.w].some((off) => g.water[i + off])) continue;
    valid[i] = 1;
    cells.push(i);
  }
  return { g, tile, buses, stops, near, baseline, incline, valid, allowed, cells, waterfront, gentle, limit };
}
function tree(site: Site, i: number) {
  const { g, allowed } = site,
    previous = new Int32Array(allowed.length).fill(-1);
  const time = walk(g, [{ id: 0, at: position(g, i), name: "假设节点", kind: "设计" }], 120, {
    allowed,
    previous,
  });
  return { time, previous };
}
function routes(site: Site, nodes: NodeSpec[]) {
  const path = [nodes[0].cell];
  for (let n = 1; n < nodes.length; n++) {
    const start = nodes[n - 1].cell,
      end = nodes[n].cell;
    const { previous } = tree(site, start);
    const segment = [];
    for (let j = end; j !== start; j = previous[j]) {
      if (j < 0) throw Error("找不到避开水体和建筑的连续路径，请调整节点位置或放宽条件。");
      segment.push(j);
    }
    path.push(...segment.reverse());
  }
  return path;
}
export function evaluate(site: Site, spec: Spec) {
  const { g, near, stops, baseline } = site;
  if (
    spec.waterfront !== site.waterfront ||
    spec.gentle !== site.gentle ||
    !Array.isArray(spec.nodes) ||
    spec.nodes.length < 2 ||
    spec.nodes.length > 5 ||
    spec.nodes.some(
      ({ cell, height }, k) =>
        !Number.isInteger(cell) ||
        !site.valid[cell] ||
        !Number.isFinite(height) ||
        height < 1 ||
        height > 30 ||
        spec.nodes.slice(0, k).some((point) => distance(g, point.cell, cell) < 80),
    )
  )
    throw Error("节点超出可选范围或间距不足 80 米。");
  const path = routes(site, spec.nodes),
    road = g.road.slice();
  let length = 0,
    reuse = 0;
  path.forEach((i, k) => {
    road[i] = 1;
    if (k) {
      const d = distance(g, i, path[k - 1]);
      length += d;
      if (g.road[i] && g.road[path[k - 1]]) reuse += d;
    }
  });
  const after = walk({ ...g, road }, stops, 180);
  const nodes = spec.nodes.map(({ cell, height }) => ({
    cell,
    height,
    at: position(g, cell),
    stop: stops[near.which[cell]]?.name,
    distance: near.distance[cell],
    slope: site.incline[cell],
    baseline: baseline[cell],
    minutes: after[cell],
  }));
  return { spec, nodes, path, length, reuse };
}
export function generate(site: Site, raw: Intent) {
  const { count = 3, height = 6 } = validateIntent(raw, false);
  const { g, cells, near, incline, baseline } = site;
  const centre = Math.floor(g.water.length / 2);
  const spacing = Math.min(520, (g.Z * 1000) / (count + 2));
  const score = (i: number) =>
    distance(g, i, centre) * 0.4 +
    incline[i] * 14 +
    Math.min(1600, near.distance[i]) * 0.26 +
    Math.min(60, baseline[i]) * 4;
  const sorted = [...cells].sort((a, b) => score(a) - score(b));
  // Never fall back to arbitrary points if the selected bank or path is missing.
  const covered = new Uint8Array(g.water.length);
  for (const seed of sorted) {
    if (covered[seed]) continue;
    const { time } = tree(site, seed);
    const candidates = sorted.filter((i) => Number.isFinite(time[i]));
    for (const i of candidates) covered[i] = 1;
    if (candidates.length < count) continue;
    const picked = [seed];
    while (picked.length < count) {
      let best = -1,
        cost = Infinity;
      for (const i of candidates) {
        const gap = Math.min(...picked.map((j) => distance(g, i, j)));
        if (gap < Math.max(80, spacing * 0.36)) continue;
        const v = score(i) * 0.45 + Math.abs(gap - spacing) + time[i] * 7;
        if (v < cost) {
          cost = v;
          best = i;
        }
      }
      if (best < 0) break;
      picked.push(best);
    }
    if (picked.length !== count) continue;
    const nodes = picked.sort((a, b) => a - b).map((cell) => ({ cell, height }));
    return evaluate(site, { waterfront: site.waterfront, gentle: site.gentle, nodes });
  }
  throw Error("该图幅没有足够的连续候选场地。请减少节点数量，或去掉滨江限定后重试。");
}
export function revise(site: Site, current: Plan, raw: Intent, selected?: number) {
  const intent = validateIntent(raw, true);
  const { g, cells, near, baseline } = site;
  const nodes = current.spec.nodes.map((n) => ({ ...n }));
  const chosen = intent.node !== undefined ? intent.node - 1 : selected;
  const indices = chosen === undefined ? nodes.map((_, k) => k) : [chosen];
  let best = -1,
    target = -1,
    cost = Infinity;
  for (const k of indices) {
    const node = nodes[k];
    if (!node) throw Error("找不到该编号，请选择已有节点。");
    if (!intent.move) {
      best = k;
      target = node.cell;
      break;
    }
    if (intent.move === "bus" && !site.buses.length) throw Error("本图幅无已收录公交站，无法按公交调整。");
    const from = node.cell,
      { time } = tree(site, from);
    const dir = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0], bus: [0, 0] }[intent.move];
    const extent = intent.meters ?? 120;
    for (const i of cells) {
      const shift = distance(g, i, from);
      if (
        shift < g.cell * 0.9 ||
        !Number.isFinite(time[i]) ||
        nodes.some((n, j) => j !== k && distance(g, i, n.cell) < 100)
      )
        continue;
      let score: number;
      if (intent.move === "bus") {
        if (
          shift > 390 ||
          !(near.distance[i] < near.distance[from] - g.cell / 2) ||
          !(baseline[i] < baseline[from])
        )
          continue;
        score = near.distance[i] - near.distance[from] + shift * 0.38 + baseline[i] * 4;
      } else {
        const dx = ((i % g.w) - (from % g.w)) * g.cell,
          dz = (Math.floor(i / g.w) - Math.floor(from / g.w)) * g.cell;
        score = Math.hypot(dx - dir[0] * extent, dz - dir[1] * extent);
        if (score > Math.max(g.cell, extent * 0.4) || dx * dir[0] + dz * dir[1] <= 0) continue;
      }
      if (score < cost) {
        cost = score;
        best = k;
        target = i;
      }
    }
  }
  if (best < 0) throw Error("没有找到符合条件的移动位置，原方案已保留。试试其他节点或方向。");
  const node = nodes[best],
    height = intent.half ? node.height / 2 : (intent.height ?? node.height);
  if (height < 1) throw Error("调整后高度不足 1 米，请指定 1–30 米的高度。");
  if (node.cell === target && node.height === height) throw Error("该节点已经是这个高度。");
  nodes[best] = { cell: target, height };
  return {
    plan: evaluate(site, { ...current.spec, nodes }),
    changed: best,
    moved: distance(g, current.nodes[best].cell, target),
  };
}
