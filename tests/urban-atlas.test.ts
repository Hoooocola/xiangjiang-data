import { describe, expect, it } from "vitest";
import { heightFor, encodeCity } from "../user-atlas/buildings-data";
import { clipRoad } from "../user-atlas/roads";
import { makeCity } from "../user-atlas/city";
import { namedHills, toggleHill } from "../user-atlas/selection";
import type { Feature } from "../src/experience/geo";

describe("Urban atlas V1.1", () => {
  it("separates tagged heights, derived levels and illustrative fallback", () => {
    expect(heightFor({ height: "38 m", "building:levels": "9" })).toEqual([38, 1]);
    expect(heightFor({ height: "unknown", "building:levels": "5" })).toEqual([16, 2]);
    expect(heightFor({ height: "-2" })).toEqual([12, 0]);
  });
  it("uses WGS84 origin, preserves holes, orientation, count and base range", () => {
    const f: Feature = {
      id: "way/1",
      type: "Feature",
      properties: { building: "yes", height: "20" },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [112.965, 28.195],
            [112.966, 28.195],
            [112.966, 28.196],
            [112.965, 28.196],
            [112.965, 28.195],
          ],
          [
            [112.9652, 28.1952],
            [112.9652, 28.1956],
            [112.9655, 28.1956],
            [112.9655, 28.1952],
            [112.9652, 28.1952],
          ],
        ],
      },
    };
    const { buffer, parts, count } = encodeCity(
      [
        [1, -1, 0.2, 0.3, Math.PI / 2, 12],
        [5, 2, 0.2, 0.3, 0, 16],
      ],
      [f],
    );
    expect(count).toEqual([0, 1, 0]);
    expect(parts).toBe(1);
    const city = makeCity(buffer, { x: 0, z: 0, X: 2, Z: 2 }, (x, z) => x - z, true);
    expect(city.count).toBe(3);
    const [rects, osm] = city.group.children as import("three").Mesh[];
    const plan = rects.geometry.attributes.plan,
      lift = rects.geometry.attributes.lift;
    expect(plan.getX(0)).toBeCloseTo(0.1);
    expect(plan.getW(0)).toBeCloseTo(0.02);
    expect(lift.getY(0)).toBeLessThan(0.175);
    expect(lift.getZ(0)).toBeCloseTo(0.225 + 0.096);
    expect(osm.geometry.index?.count).toBe(8 * 6 + 8 * 3);
    const pts = osm.geometry.attributes.position;
    expect(pts.getX(0)).toBeCloseTo(0);
    expect(pts.getZ(4)).toBeLessThan(0);
    city.highlight([[0.1, 0.3]]);
    expect(city.uniforms.focus.value[0].x).toBe(0.1);
    expect(city.count).toBe(3);
  });
  it("clips road crossings without moving or joining endpoints", () => {
    expect(clipRoad(-2, 0, 2, 0, 1, 1)).toEqual([-1, 0, 1, 0]);
    expect(clipRoad(-2, 2, 2, 2, 1, 1)).toBeUndefined();
  });
  it("keeps selections in question order and removes individual comparison points", () => {
    const ids = namedHills("比较谷山、岳麓山和谷山", { y: { name: "岳麓山" }, g: { name: "谷山" } });
    expect(ids).toEqual(["g", "y"]);
    expect(toggleHill(ids, "y")).toEqual(["g"]);
    expect(toggleHill(["a", "b", "c"], "d")).toEqual(["a", "b", "c", "d"]);
  });
});
