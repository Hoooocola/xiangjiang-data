import { z } from "zod";
import { ranges } from "./mountains";
const coord = z.tuple([
  z.number().min(112.711).max(113.175),
  z.number().min(27.836).max(28.554),
]);
export type XY = z.infer<typeof coord>;
const ring = z.array(coord).min(4).max(256).refine(validRing);
function validRing(p: XY[]) {
  if (p.length < 4 || String(p[0]) !== String(p.at(-1))) return false;
  const corners = p.slice(0, -1);
  if (new Set(corners.map(String)).size !== corners.length) return false;
  const cross = (a: XY, b: XY, c: XY) =>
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
          (k) =>
            Math.max(a[k], b[k]) < Math.min(c[k], d[k]) ||
            Math.max(c[k], d[k]) < Math.min(a[k], b[k]),
        )
      )
        continue;
      if (
        cross(a, b, c) * cross(a, b, d) <= 0 &&
        cross(c, d, a) * cross(c, d, b) <= 0
      )
        return false;
    }
  }
  return Math.abs(area) > 1e-13;
}
export const geometry = z.discriminatedUnion("type", [
  z.object({ type: z.literal("Point"), coordinates: coord }),
  z.object({
    type: z.literal("LineString"),
    coordinates: z
      .array(coord)
      .min(2)
      .max(256)
      .refine((v) => new Set(v.map(String)).size >= 2),
  }),
  z.object({
    type: z.literal("Polygon"),
    coordinates: z.array(ring).length(1),
  }),
]);
export const spatial = z
  .object({
    id: z.string().regex(/^[a-zA-Z0-9_-]{1,90}$/),
    name: z.string().trim().min(1).max(60),
    hill: z
      .string()
      .refine((n) => Object.values(ranges).some((v) => v.name === n)),
    description: z.string().trim().min(1).max(240),
    source: z.string().trim().min(1).max(500),
    precision: z.enum([
      "有坐标依据",
      "公开底图",
      "概略位置",
      "仅知所属山体",
      "待核实",
    ]),
    geometry: geometry.optional(),
  })
  .refine(
    (v) => !!v.geometry === !["仅知所属山体", "待核实"].includes(v.precision),
  );
export type Spatial = z.infer<typeof spatial>;
export type Geometry = z.infer<typeof geometry>;
export const vertices = (g: Geometry): XY[] =>
  g.type === "Point"
    ? [g.coordinates]
    : g.type === "Polygon"
      ? g.coordinates[0]
      : g.coordinates;
export function importGeometry(raw: unknown) {
  const file = z
    .object({
      type: z.string(),
      crs: z.never().optional(),
      geometry: z.unknown().optional(),
      features: z.array(z.unknown()).length(1).optional(),
    })
    .parse(raw);
  const item =
    file.type === "FeatureCollection"
      ? z
          .object({
            type: z.literal("Feature"),
            geometry: z.unknown(),
            crs: z.never().optional(),
          })
          .parse(file.features?.[0])
      : file;
  return geometry.parse(item.type === "Feature" ? item.geometry : raw);
}
