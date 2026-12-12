// Dimensionless synthetic terrain for studio only. No surveyed coordinates.
const smooth = (t: number) => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
};
function hash(x: number, z: number) {
  let h = Math.imul(x, 374761393) + Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
}
function noise(x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z),
    u = smooth(x - i),
    v = smooth(z - j);
  return (
    (1 - v) * ((1 - u) * hash(i, j) + u * hash(i + 1, j)) +
    v * ((1 - u) * hash(i, j + 1) + u * hash(i + 1, j + 1))
  );
}
export function river(x: number) {
  return 4.48 - 0.32 * x + 0.34 * Math.sin(0.97 * x) + 0.22 * Math.cos(1.7 * x);
}
export function height(x: number, z: number) {
  const r = river(x) - z;
  const dx = x + 0.52 * noise(x * 0.54, z * 0.54),
    dz = z + 0.54 * noise(x * 0.48 + 7, z * 0.48);
  const peak = (a: number, b: number, w: number, d: number) =>
    Math.exp(-(((dx - a) / w) ** 2 + ((dz - b) / d) ** 2));
  const h =
    3.18 * peak(1.72, -3, 3.5, 2.74) +
    2.45 * peak(-2.8, -1.4, 2.65, 2.25) +
    1.6 * peak(-6.4, 1.45, 3.25, 2.6) +
    1.46 * peak(5.7, -1.5, 3.4, 2.7) +
    1.51 * peak(0.5, 0.43, 2.12, 2.05) +
    0.4 * peak(-1, 1.5, 2.6, 1.24) +
    0.94 * peak(-7, -4, 2.6, 2.6) +
    1.2 * peak(6, 6.25, 4, 2);
  let f = 0,
    amp = 0.67;
  let a = dx * 0.63,
    b = dz * 0.63;
  for (let i = 0; i < 7; i++) {
    f += amp * (0.33 - Math.abs(noise(a, b)));
    const old = a;
    a = 1.58 * a + 1.24 * b + 17;
    b = -1.24 * old + 1.58 * b + 2;
    amp *= 0.53;
  }
  const bank = Math.abs(r) - (0.49 + 0.07 * Math.cos(x * 2));
  return (
    -0.06 +
    0.13 * smooth((bank + 0.15) / 0.3) +
    smooth((bank - 0.1) / 1.55) *
      Math.max(0.01, h * (1.05 + 0.44 * f) + 0.15 + f * 0.22)
  );
}
export const sites = [
  [-2.66, -1.45],
  [2.52, 0.27],
  [-5.2, 3.58],
  [2.32, 2.67],
  [1.7, -3],
];
