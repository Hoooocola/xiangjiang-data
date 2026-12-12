import { useEffect, useRef } from "react";

import { useDay } from "./theme";
export function Terrain() {
  const day = useDay();
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(3, 0, 0, 3, 0, 0);
    ctx.clearRect(0, 0, 300, 142);

    // Parallel slices of an illustrative mountain, ordered back to front.
    const height = (x: number, depth: number) => {
      const summit = (center: number, distance: number, width: number) =>
        Math.exp(
          -(((x - center) / width) ** 2 + ((depth - distance) / 18) ** 2),
        );
      const mountains =
        78 * summit(158, 22, 31) +
        44 * summit(98, 31, 34) +
        36 * summit(204, 29, 30);
      return (
        72 +
        depth * 1.15 -
        mountains *
          (1 +
            0.05 * Math.sin(x / 7 + depth / 8) +
            0.025 * Math.sin(x / 3 - depth / 6))
      );
    };
    const fade = ctx.createLinearGradient(8, 0, 292, 0);
    fade.addColorStop(0, "#858fff00");
    fade.addColorStop(0.28, "#7e89ef");
    fade.addColorStop(0.53, day ? "#4653b8" : "#c4c8ff");
    fade.addColorStop(0.74, "#8791fe");
    fade.addColorStop(1, "#858fff00");
    for (let x = 10; x < 300; x += 10)
      for (let y = 12; y < 133; y += 10) {
        ctx.fillStyle = "#9ca4ff32";
        ctx.fillRect(x, y, 1, 1);
      }
    for (let depth = 0; depth <= 51; depth++) {
      ctx.beginPath();
      for (let x = 8; x <= 292; x++) ctx.lineTo(x, height(x, depth));
      ctx.strokeStyle = fade;
      ctx.globalAlpha = 0.16 + 0.78 * Math.sin((Math.PI * depth) / 52);
      ctx.lineWidth = 0.76;
      ctx.stroke();
      ctx.lineTo(292, 142);
      ctx.lineTo(8, 142);
      ctx.fillStyle = day ? "#ffffff" : "#18191d";
      ctx.globalAlpha = 1;
      ctx.fill();
    }
  }, [day]);
  return <canvas aria-hidden ref={ref} width={900} height={426} />;
}
