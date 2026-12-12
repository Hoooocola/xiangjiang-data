// Bound the LCS matrix even for a 16k-character draft with one word per line.
export function lineDiff(previous: string, current: string) {
  const a = previous.split("\n"),
    b = current.split("\n");
  const result: { sign: string; text: string }[] = [];
  if (a.length * b.length > 350000)
    return [
      { sign: "−", text: previous },
      { sign: "+", text: current },
    ];
  const d = Array.from(
    { length: a.length + 1 },
    () => new Uint16Array(b.length + 1),
  );
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) {
      d[i][j] =
        a[i] === b[j]
          ? 1 + d[i + 1][j + 1]
          : Math.max(d[i + 1][j], d[i][j + 1]);
    }
  let i = 0,
    j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && a[i] === b[j]) {
      result.push({ sign: " ", text: a[i++] });
      j++;
    } else if (i < a.length && (j === b.length || d[i + 1][j] >= d[i][j + 1]))
      result.push({ sign: "−", text: a[i++] });
    else result.push({ sign: "+", text: b[j++] });
  }
  return result;
}
