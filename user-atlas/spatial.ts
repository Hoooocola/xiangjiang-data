import { project, type Coordinate } from "../src/experience/geo";
type Geometry =
  | { type: "Point"; coordinates: Coordinate }
  | { type: "LineString"; coordinates: Coordinate[] }
  | { type: "Polygon"; coordinates: Coordinate[][] };
export type Spatial = {
  id: string;
  name: string;
  hill: string;
  source: string;
  description: string;
  precision: string;
  geometry?: Geometry;
};
declare const ATLAS_CATALOG: Spatial[];
export type Hit = { title: string; excerpt: string; url: string; objects?: Spatial[] };
export type Part = {
  id: string;
  name: string;
  version?: number;
  status: string;
  reason?: string;
  answer?: string;
  error?: string;
  hits: Hit[];
};
export type Reference = {
  object: Spatial;
  part: string;
  hit: number;
  kind: "资料关联" | "地名匹配" | "仅回答提及" | "研究对象" | "问题提及";
};
export type Feature = { object: Spatial; refs: Reference[]; layer: string };
type Tile = { x: number; z: number; X: number; Z: number };
export function points(o: Spatial, t: Tile): Coordinate[] {
  const g = o.geometry;
  if (!g) return [];
  const path = g.type === "Point" ? [g.coordinates] : g.type === "Polygon" ? g.coordinates[0] : g.coordinates;
  return path.map((p) => {
    const [x, z] = project(p);
    return [x / 10 - t.x, z / 10 - t.z];
  });
}
export const inTile = (o: Spatial, t: Tile) =>
  !!o.geometry && points(o, t).every(([x, z]) => Math.abs(x) <= t.X / 2 && Math.abs(z) <= t.Z / 2);
export const palette: Record<string, string> = {
  brief: "#f5f5f5",
  constraints: "#ff5757",
  connectivity: "#c4c4c4",
  resources: "#d4d4d4",
  feedback: "#a1a1a1",
  business: "#e8e8e8",
  gaps: "#ffca57",
  valuation: "#bdbdbd",
  audit: "#ededed",
  spatial: "#8b7dff",
};
export function references(parts: Part[], places: string[], catalog = ATLAS_CATALOG, query = "") {
  const refs: Reference[] = [];
  const extra = parts.flatMap((p) => p.hits.flatMap((h) => h.objects ?? []));
  const pool = Array.from(new Map([...catalog, ...extra].map((o) => [o.id, o])).values());
  const unique = pool.filter((o) => pool.filter((v) => v.name === o.name).length === 1);
  const add = (object: Spatial, part: string, hit: number, kind: Reference["kind"]) =>
    refs.push({ object, part, hit, kind });
  for (const part of parts) {
    part.hits.forEach((hit, i) => {
      for (const o of hit.objects || []) add(o, part.id, i, "资料关联");
      for (const o of unique)
        if ((hit.title + " " + hit.excerpt).includes(o.name) && !hit.objects?.some((v) => v.id === o.id))
          add(o, part.id, i, "地名匹配");
    });
    for (const o of unique)
      if (part.answer?.includes(o.name) && !refs.some((r) => r.part === part.id && r.object.id === o.id))
        add(o, part.id, -1, "仅回答提及");
  }
  for (const o of catalog)
    if (o.id.startsWith("hill-") && places.includes(o.name)) add(o, "scope", -1, "研究对象");
  for (const o of unique)
    if (query.includes(o.name) && !refs.some((r) => r.object.id === o.id)) add(o, "scope", -1, "问题提及");
  return refs;
}
export function groupFeatures(
  refs: Reference[],
  disabled: Set<string>,
  selected: string,
  verifiedOnly = false,
) {
  const result = new Map<string, Feature>();
  for (const ref of refs) {
    const { object: o, part } = ref;
    if (
      disabled.has(part) ||
      !o.geometry ||
      (verifiedOnly && (ref.kind === "仅回答提及" || ref.kind === "问题提及" || o.precision === "概略位置"))
    )
      continue;
    const entry = result.get(o.id) ?? { object: o, layer: part, refs: [] as Reference[] };
    if (part === selected) entry.layer = part;
    entry.refs.push(ref);
    result.set(o.id, entry);
  }
  return [...result.values()];
}
export type Placement = { name: string; state: "已定位" | "仅定位上级" | "未能定位"; object?: Spatial };
// Delivery 1c: match editor-reported place names to the object library. Only exact, unique names are located.
export function placements(names: string[], parts: Part[], catalog = ATLAS_CATALOG): Placement[] {
  const extra = parts.flatMap((p) => p.hits.flatMap((h) => h.objects ?? []));
  const pool = Array.from(new Map([...catalog, ...extra].map((o) => [o.id, o])).values());
  const named = (n: string) => pool.filter((o) => o.name === n);
  return Array.from(new Set(names.map((n) => n.trim()).filter(Boolean))).map((name) => {
    const exact = named(name);
    if (exact.length === 1 && exact[0].geometry) return { name, state: "已定位", object: exact[0] };
    const parent = pool
      .filter((o) => o.geometry && o.name.length >= 2 && name !== o.name && name.includes(o.name))
      .filter((o) => named(o.name).length === 1)
      .sort((a, b) => b.name.length - a.name.length)[0];
    return parent ? { name, state: "仅定位上级", object: parent } : { name, state: "未能定位" };
  });
}
