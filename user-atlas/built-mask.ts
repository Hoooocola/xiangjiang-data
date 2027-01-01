// Build-time rasters of existing building footprints per hill tile, bit-packed, for the overlay exclusion tool.
import { inRing, polygons, project, type Feature } from "../src/experience/geo";
import type { Block } from "./buildings-data";

type Tile = { w: number; h: number; X: number; Z: number; x: number; z: number };
export function builtMask(t: Tile, context: Block[], features: Feature[]) {
  const { w, h, X, Z } = t,
    cell = X / (w - 1),
    bits = new Uint8Array(Math.ceil((w * h) / 8));
  const mark = (x: number, z: number) => {
    const a = Math.round(((x - t.x) / X + 0.5) * (w - 1)),
      b = Math.round(((z - t.z) / Z + 0.5) * (h - 1));
    if (a < 0 || b < 0 || a >= w || b >= h) return;
    const i = b * w + a;
    bits[i >> 3] |= 1 << (i & 7);
  };
  const inside = (x: number, z: number, pad = 0) => Math.abs(x - t.x) <= X / 2 + pad && Math.abs(z - t.z) <= Z / 2 + pad;
  for (const [bx, bz, bw, bd, az] of context) {
    const [x, z, sw, sd] = [bx / 10, bz / 10, bw / 10, bd / 10];
    if (!inside(x, z, 0.1)) continue;
    const cos = Math.cos(az),
      sin = Math.sin(az);
    const nu = Math.max(1, Math.ceil(sw / (cell / 2))),
      nv = Math.max(1, Math.ceil(sd / (cell / 2)));
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        const u = (i / nu - 0.5) * sw,
          v = (j / nv - 0.5) * sd;
        mark(x + u * cos - v * sin, z + u * sin + v * cos);
      }
  }
  for (const f of features) {
    if (!f.properties.building || f.properties.building === "no") continue;
    for (const polygon of polygons(f)) {
      const ring = polygon[0].map((p) => {
        const [x, z] = project(p);
        return [x / 10, z / 10] as [number, number];
      });
      if (!ring.some(([x, z]) => inside(x, z))) continue;
      ring.forEach(([x, z]) => mark(x, z));
      const xs = ring.map((p) => p[0]),
        zs = ring.map((p) => p[1]);
      for (let x = Math.min(...xs); x <= Math.max(...xs); x += cell / 2)
        for (let z = Math.min(...zs); z <= Math.max(...zs); z += cell / 2) if (inRing(x, z, ring)) mark(x, z);
    }
  }
  return Buffer.from(bits).toString("base64");
}
