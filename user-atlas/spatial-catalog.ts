import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { project, unproject, type Coordinate, type SceneData } from "../src/experience/geo";
import tiles from "./geo.json";
import { roadTiles } from "./roads";

// Package the same local projection and clipping data for both user and editor.
export function catalog(source: SceneData) {
  const list = [];
  const hills = Object.fromEntries(Object.entries(tiles).filter(([, v]) => "point" in v)) as Record<
    string,
    typeof tiles.dawang
  >;
  for (const [id, t] of Object.entries(hills)) {
    list.push({
      id: "hill-" + id,
      name: t.name,
      hill: t.name,
      description: t.brief,
      source: t.source,
      precision: "概略位置",
      geometry: { type: "Point", coordinates: unproject([t.point[0] * 10, t.point[1] * 10]) },
    });
  }
  const near = (p: Coordinate) => {
    const [x, z] = project(p);
    const d = (h: typeof tiles.dawang) => Math.hypot(x / 10 - h.point[0], z / 10 - h.point[1]);
    return Object.values(hills).sort((a, b) => d(a) - d(b))[0].name;
  };
  const names = new Map<string, number>();
  for (const f of source.features) names.set(f.properties.name, 1 + (names.get(f.properties.name) || 0));
  for (const f of source.features) {
    const { name, place, building, highway } = f.properties,
      g = f.geometry;
    if (!name || g.type === "MultiPolygon" || list.some((o) => o.name === name)) continue;
    if (
      place !== "island" &&
      (!/^[\u4e00-\u9fff]{4,22}$/.test(name) ||
        names.get(name) !== 1 ||
        !/(博物馆|美术馆|图书馆|体育馆|公园|书院|大桥|大道|路|街|剧院|文化馆|纪念馆|车站|广场|大学|医院|中学|小学|南门|北门|东门|西门)$/.test(
          name,
        ))
    )
      continue;
    if (g.type === "Polygon" && g.coordinates.length !== 1) continue;
    const path = g.type === "Polygon" ? g.coordinates[0] : g.coordinates;
    if (path.length > 256 || path.length < (g.type === "Polygon" ? 4 : 2)) continue;
    if (path.some(([a, b]) => a < 112.711 || a > 113.175 || b < 27.836 || b > 28.554)) continue;
    if (g.type === "Polygon" && !validRing(path)) continue;
    list.push({
      id: "osm-" + f.id.replace("/", "-"),
      name,
      hill: name === "巴溪洲" ? "大王山" : near(path[0]),
      description:
        (place === "island" ? "洲岛轮廓" : building ? "建筑轮廓" : highway ? "道路片段" : "地图要素") +
        " · 最近研究山体仅用于索引",
      source: "https://www.openstreetmap.org/" + f.id,
      precision: "公开底图",
      geometry: g,
    });
  }
  type Node = { id: number; lat: number; lon: number; tags?: { name: string; railway: string } };
  const node = (JSON.parse(readFileSync("user-atlas/data/outer-3.json", "utf8")).elements as Node[]).find(
    (n) => n.id === 6147461112 && n.tags?.name === "山塘" && n.tags.railway === "stop",
  );
  if (!node) throw Error("Missing OSM rail stop");
  list.push({
    id: "osm-node-" + node.id,
    name: "山塘站",
    hill: "大王山",
    description: "地铁停靠点，出入口位置另需核实",
    source: "https://www.openstreetmap.org/node/" + node.id,
    precision: "公开底图",
    geometry: { type: "Point", coordinates: [node.lon, node.lat] },
  });
  return list;
}
export function writeEditor(path: string, source: SceneData, roads: ReturnType<typeof roadTiles>) {
  const dir = join(path, "space");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "catalog.json"), JSON.stringify(catalog(source)));
  for (const [id, t] of Object.entries(tiles)) {
    if (id === "all") continue;
    const road = Buffer.from(roads[id], "base64"),
      v = new Int16Array(road.buffer, road.byteOffset, road.length / 2);
    const { x, z, X, Z, w, h, water } = t;
    writeFileSync(join(dir, id + ".json"), JSON.stringify({ x, z, X, Z, w, h, water, lines: Array.from(v) }));
  }
}

function validRing(p: Coordinate[]) {
  if (p.length < 4 || String(p[0]) !== String(p.at(-1))) return false;
  const corners = p.slice(0, -1);
  if (new Set(corners.map(String)).size !== corners.length) return false;
  const cross = (a: Coordinate, b: Coordinate, c: Coordinate) =>
    (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
  let area = 0;
  for (let i = 0; i < corners.length; i++) {
    const a = p[i],
      b = p[i + 1];
    area += cross(p[0], a, b);
    for (let j = i + 2; j < corners.length; j++) {
      if (!i && j === corners.length - 1) continue;
      const c = p[j],
        d = p[j + 1];
      if (
        [0, 1].some(
          (k) => Math.max(a[k], b[k]) < Math.min(c[k], d[k]) || Math.max(c[k], d[k]) < Math.min(a[k], b[k]),
        )
      )
        continue;
      if (cross(a, b, c) * cross(a, b, d) <= 0 && cross(c, d, a) * cross(c, d, b) <= 0) return false;
    }
  }
  return Math.abs(area) > 1e-13;
}
