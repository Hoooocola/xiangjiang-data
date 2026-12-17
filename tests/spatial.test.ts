import { expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { geometry, importGeometry, spatial } from "@/src/agent-studio/spatial";
import {
  agents,
  configSchema,
  template,
  retrieve,
  promptHit,
} from "@/src/agent-studio/training";
it("keeps WGS84 object snapshots on hits and sends only place context to models", () => {
  const raw = {
    id: "test",
    name: "测试入口",
    hill: "大王山",
    precision: "概略位置",
    description: "测试",
    source: "测试底图",
    geometry: { type: "Point", coordinates: [112.9, 28.1] },
  };
  const obj = spatial.parse(raw);
  const draft = template(agents[0]);
  draft.knowledge = [{ title: "资料", body: "正文", url: "", objects: [obj] }];
  const found = retrieve(configSchema.parse(draft), "大王山")[0];
  expect(found.objects?.[0]).toEqual(obj);
  expect(JSON.stringify(promptHit(found))).not.toContain("coordinates");
  expect(spatial.safeParse({ ...raw, precision: "待核实" }).success).toBe(
    false,
  );
  expect(
    spatial.safeParse({
      ...raw,
      precision: "仅知所属山体",
      geometry: undefined,
    }).success,
  ).toBe(true);
  expect(spatial.safeParse({ ...raw, source: "" }).success).toBe(false);
});
it("rejects inverted coordinates, self-intersections and unknown CRS", () => {
  const a = [112.92, 28.1],
    b = [112.921, 28.11],
    c = [112.921, 28.1],
    d = [112.92, 28.11];
  const polygon = (points: number[][]) => ({
    type: "Polygon",
    coordinates: [points],
  });
  expect(geometry.safeParse(polygon([a, b, c, d, a])).success).toBe(false);
  expect(geometry.safeParse(polygon([a, c, b, d, a])).success).toBe(true);
  expect(
    geometry.safeParse({ type: "Point", coordinates: [28.1, 112.9] }).success,
  ).toBe(false);
  expect(() =>
    importGeometry({
      type: "Feature",
      crs: {},
      geometry: polygon([a, c, b, d, a]),
    }),
  ).toThrow();
  expect(
    importGeometry({
      type: "FeatureCollection",
      features: [{ type: "Feature", geometry: polygon([a, c, b, d, a]) }],
    }).type,
  ).toBe("Polygon");
});
it.runIf(existsSync("public/space/catalog.json"))(
  "validates every seeded object",
  () => {
    const entries = JSON.parse(
      readFileSync("public/space/catalog.json", "utf8"),
    );
    expect(
      entries
        .filter((v: unknown) => !spatial.safeParse(v).success)
        .map((v: { name: string }) => v.name),
    ).toEqual([]);
  },
);
