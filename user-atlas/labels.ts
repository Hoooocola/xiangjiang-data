// Only the text and its leader move. The projected anchor always stays at the map point.
type Label = { a: HTMLButtonElement };
type Box = [number, number, number, number];
function overlaps(a: Box, b: Box) {
  return a[0] < b[2] && a[1] < b[3] && a[2] > b[0] && a[3] > b[1];
}
export function positionLabels(anchors: Label[], width: number, height: number) {
  const visible = anchors.filter(({ a }) => !a.hidden);
  const blocked: Box[] = [
    [0, height - 96, 175, height],
    [width - 76, height - 170, width, height],
  ];
  const compact = width < 760;
  const cy = height * (compact ? 0.31 : 0.34);
  const hw = Math.min(width * 0.48, 278);
  blocked.push([width / 2 - hw, cy - (compact ? 105 : 101), width / 2 + hw, cy + (compact ? 106 : 101)]);
  const items = visible.map(({ a }) => ({
    a,
    x: parseFloat(a.style.left),
    y: parseFloat(a.style.top),
    chosen: a.getAttribute("aria-pressed") === "true",
  }));
  for (const { x, y } of items) blocked.push([x - 7, y - 7, x + 7, y + 7]);
  for (const { a, x, y } of items.sort((a, b) => Number(b.chosen) - Number(a.chosen))) {
    const [dx, dy] = a.dataset.offset!.split(",").map(Number);
    const b = a.querySelector("b")!,
      line = a.querySelector("i")!;
    const onScreen = x >= 0 && x <= width && y >= 0 && y <= height;
    a.style.visibility = onScreen ? "" : "hidden";
    if (!onScreen) continue;
    const shifts = [
      [dx, dy],
      [-dx, dy],
      [dx, -dy],
      [0, 38],
      [0, -38],
      [54, 26],
      [-54, 26],
      [50, -45],
      [-50, -45],
      [0, 83],
      [0, -83],
      [83, 0],
      [-83, 0],
    ];
    let placed = false;
    for (const [u, v] of shifts) {
      const box: Box = [x + u - 32, y + v - 14, x + u + 32, y + v + 14];
      if (
        box[0] < 0 ||
        box[1] < 0 ||
        box[2] > width ||
        box[3] > height ||
        blocked.some((r) => overlaps(box, r))
      )
        continue;
      blocked.push(box);
      a.style.setProperty("--x", u + "px");
      a.style.setProperty("--y", v + "px");
      a.style.setProperty("--ang", Math.atan2(v, u) + "rad");
      a.style.setProperty("--len", Math.hypot(u, v) - 13 + "px");
      placed = true;
      break;
    }
    b.hidden = line.hidden = !placed;
    a.setAttribute("aria-label", b.textContent!);
  }
}
