import { type Spatial, placements } from "./spatial";
import type { mount } from "./map";
declare const ATLAS_CATALOG: Spatial[];
// Public UTF-8 material stays in the browser. Preserve unmatched candidates for manual follow-up.
export function resolveDocument(text: string, catalog: Spatial[]) {
  const names = new Set<string>();
  for (const item of catalog) if (item.name.length >= 2 && text.includes(item.name)) names.add(item.name);
  for (const piece of text.split(/[，。、；：！？\s,;:!?「」《》“”【】\[\]"()（）{}]+/)) {
    const tail = piece.split(/位于|前往|途经|经过|沿着|到达|附近|进入|至|从|和|与|在|到|及|沿|向|距|经/);
    for (const word of tail) {
      const name = word.match(
        /^[\u3400-\u9fff]{1,18}?(?:公园|湿地|广场|大桥|码头|车站|大道|街道|社区|景区|小学|中学|大学|美术馆|博物馆|图书馆|纪念馆|水库|入口|村|山|路|江|河|洲|站|桥|岛|湖|街|湾|港|镇|区|县|市)(?=$|的|附近|周边|以|设|建|有|开|内|外)/,
      )?.[0];
      if (name) names.add(name);
    }
    if (names.size > 160) break;
  }
  return placements([...names].slice(0, 160), [], catalog);
}
export function documentPanel(view: ReturnType<typeof mount>, root: HTMLElement) {
  root.innerHTML = `<p>选择一份公开的 UTF-8 文本、Markdown 或 CSV 文件，最大 1 MB。仅在本机提取候选地名。核对后可点击已匹配对象定位。</p><input aria-label="选择公开资料" type="file" accept=".txt,.md,.csv"><p role="status"></p><div class="doc-results"></div>`;
  const input = root.querySelector("input")!,
    list = root.querySelector<HTMLElement>(".doc-results")!,
    msg = root.querySelector<HTMLElement>("[role=status]")!;
  let epoch = 0;
  input.onchange = async () => {
    const n = ++epoch,
      file = input.files?.[0];
    list.replaceChildren();
    view.research.clear();
    msg.textContent = "";
    if (!file) return;
    try {
      if (!/\.(txt|md|csv)$/i.test(file.name) || file.size > 1024 * 1024)
        throw Error("请选择 1 MB 内的 TXT、MD 或 CSV 文件。");
      const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      if (n !== epoch) return;
      const rows = resolveDocument(text, ATLAS_CATALOG);
      const objects = rows.flatMap((r) =>
        r.state === "已定位" && r.object && view.research.contains(r.object) ? [r.object] : [],
      );
      const shown = new Set(objects.map((o) => o.id));
      msg.textContent = `识别 ${rows.length} 个候选地名，${shown.size} 个唯一匹配，其余请核实。${!rows.length ? "请确认文件中包含完整地名。" : ""}`;
      if (objects.length)
        view.research.update(
          objects.map((object) => ({ object, refs: [], layer: "spatial" })),
          false,
          1,
        );
      for (const r of rows) {
        const item = document.createElement("p");
        const o = r.object;
        if (o && shown.has(o.id) && r.state === "已定位") {
          const b = document.createElement("button");
          b.type = "button";
          b.textContent = r.name + " · " + o.precision;
          b.onclick = () => {
            view.research.select(o.id);
            view.research.frame(o.id);
          };
          item.append(b, document.createTextNode(o.source));
        } else
          item.textContent =
            r.name + " · " + (r.state === "仅定位上级" ? "仅匹配上级，位置待核" : "未能定位");
        list.append(item);
      }
    } catch {
      if (n === epoch) msg.textContent = "请使用 1 MB 内的 UTF-8 TXT、MD 或 CSV 文件。";
    }
  };
  return () => {
    epoch++;
    view.research.clear();
  };
}
