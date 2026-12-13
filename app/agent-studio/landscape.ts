import {
  extent,
  gridSize as N,
  ranges,
  type Mountain,
} from "@/src/agent-studio/mountains";
const cache = new Map<Mountain, Promise<ReturnType<typeof surface>>>();
export function loadSurface(id: Mountain) {
  const known = cache.get(id);
  if (known) return known;
  const data = Promise.all(
    ["dem", "water"].map(async (ext) => {
      const response = await fetch("/relief/" + id + "." + ext);
      if (!response.ok) throw Error("地表网格载入失败");
      return response.arrayBuffer();
    }),
  )
    .then(([a, b]) => surface(id, new Int16Array(a), new Uint8Array(b)))
    .catch((err) => {
      cache.delete(id);
      throw err;
    });
  cache.set(id, data);
  return data;
}
export function surface(id: Mountain, raw: Int16Array, water: Uint8Array) {
  if (raw.length !== N * N || water.length !== N * N)
    throw Error("网格尺寸错误");
  const { span, level, scale, bank } = ranges[id];
  const h = new Float32Array(raw.length),
    mask = new Float32Array(raw.length);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const k = j * N + i;
      let value = raw[k];
      if (i > 0 && i < N - 1 && j > 0 && j < N - 1) {
        value =
          (raw[k] * 4 + raw[k - 1] + raw[k + 1] + raw[k - N] + raw[k + N]) / 8;
      }
      mask[k] = water[k] / 255;
      h[k] =
        Math.max(-1.6, ((value * 0.1 - level) * extent * scale) / span) *
        (1 - mask[k]);
    }
  const sample = (array: Float32Array, x: number, z: number) => {
    const px = Math.max(0, Math.min(N - 1.0001, (x / extent + 0.5) * (N - 1)));
    const pz = Math.max(0, Math.min(N - 1.0001, (z / extent + 0.5) * (N - 1)));
    const col = Math.floor(px),
      row = Math.floor(pz),
      u = px - col,
      v = pz - row,
      k = row * N + col;
    return (
      (1 - v) * ((1 - u) * array[k] + u * array[k + 1]) +
      v * ((1 - u) * array[k + N] + u * array[k + N + 1])
    );
  };
  return {
    altitude: (x: number, z: number) => sample(h, x, z),
    water: (x: number, z: number) => sample(mask, x, z),
    focusX: -bank * extent * 0.105,
  };
}
