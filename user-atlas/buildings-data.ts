import { ShapeUtils, Vector2 } from "three";
import { project, polygons, type Feature } from "../src/experience/geo";

export type Block = [number, number, number, number, number, number];
export function heightFor(tags: Record<string, string>): [number, number] {
  const meters = Number(tags.height?.trim().replace(/\s*m$/i, ""));
  const floors = Number(tags["building:levels"]);
  if (meters > 0 && meters < 700) return [meters, 1];
  if (floors > 0 && floors <= 180) return [floors * 3.2, 2];
  return [12, 0];
}

// Source id is the immutable row in the local Overture extract, or OSM feature index.
// Layout in km (X east, Z south), same origin as the existing user map.
export function encodeCity(context: Block[], features: Feature[]) {
  const boxes: number[] = [],
    footprints: number[] = [],
    count = [0, 0, 0];
  let parts = 0;
  for (const [x, z, w, d, az, h] of context) boxes.push(x / 10, z / 10, w / 10, d / 10, az, h);
  for (const [id, f] of features.entries()) {
    if (!f.properties.building || f.properties.building === "no") continue;
    const [height, method] = heightFor(f.properties);
    count[method]++;
    for (const polygon of polygons(f)) {
      const rings = polygon.map((path) => {
        const pts = path.map((p) => {
          const [x, z] = project(p);
          return new Vector2(x / 10, z / 10);
        });
        if (pts.length && pts[0].equals(pts[pts.length - 1])) pts.pop();
        return pts;
      });
      const [outer, ...holes] = rings;
      const triangles = ShapeUtils.triangulateShape(outer, holes);
      if (!triangles.length) throw Error("Untriangulable footprint " + f.id);
      const pts = rings.flat();
      footprints.push(id, height, method, pts.length, triangles.length);
      for (const ring of rings) {
        let start = 0;
        for (const [i, p] of ring.entries()) {
          footprints.push(p.x, p.y, i === ring.length - 1 ? start : 1);
          start--;
        }
      }
      for (const t of triangles) footprints.push(...t);
      parts++;
    }
  }
  return { buffer: new Float32Array([context.length, ...boxes, ...footprints]), count, parts };
}
