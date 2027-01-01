import { project, type Feature } from "../src/experience/geo";

// Segment clipping avoids a false chord when a road leaves and re-enters the tile.
export function clipRoad(x: number, z: number, u: number, v: number, w: number, h: number) {
  let start = 0,
    end = 1;
  for (const [a, b] of [
    [x + w, x - u],
    [w - x, u - x],
    [z + h, z - v],
    [h - z, v - z],
  ]) {
    if (!b && a < 0) return;
    if (b < 0) start = Math.max(start, a / b);
    if (b > 0) end = Math.min(end, a / b);
    if (start >= end) return;
  }
  return [x + (u - x) * start, z + (v - z) * start, x + (u - x) * end, z + (v - z) * end];
}
export function roadTiles(
  tiles: Record<string, { x: number; z: number; X: number; Z: number }>,
  roads: Feature[],
) {
  const paths = roads.flatMap((f) =>
    f.geometry.type === "LineString"
      ? [
          {
            bridge: f.properties.bridge === "yes",
            points: f.geometry.coordinates.map((p) => project(p).map((v) => v / 10)),
          },
        ]
      : [],
  );
  return Object.fromEntries(
    Object.entries(tiles).map(([name, t]) => {
      const buffer: number[] = [];
      const home = name === "all";
      const factor = home ? 700 : 7000;
      for (const { points, bridge } of paths) {
        if (home && !bridge) continue;
        for (let j = 1; j < points.length; j++) {
          const [x, z] = points[j - 1],
            [u, v] = points[j];
          if (
            Math.min(x, u) > t.x + t.X / 2 ||
            Math.max(x, u) < t.x - t.X / 2 ||
            Math.min(z, v) > t.z + t.Z / 2 ||
            Math.max(z, v) < t.z - t.Z / 2
          )
            continue;
          const seg = clipRoad(x - t.x, z - t.z, u - t.x, v - t.z, t.X * 0.49, t.Z * 0.49);
          if (seg) buffer.push(+bridge, ...seg.map((v) => Math.round(v * factor)));
        }
      }
      return [name, Buffer.from(new Int16Array(buffer).buffer).toString("base64")];
    }),
  );
}
