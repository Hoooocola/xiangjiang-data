// Only design parameters cross the model boundary. Coordinates and metrics are local.
export type Intent = {
  count?: number;
  height?: number;
  waterfront?: boolean;
  gentle?: boolean;
  node?: number;
  move?: "bus" | "east" | "west" | "north" | "south";
  meters?: number;
  half?: boolean;
};
export const example = "在大王山滨江区域生成三个小型公共活动节点，用慢行路径串联，尽量减少对生态空间的干扰";
export const revision = "把其中一个节点移到更靠近公交的位置，建筑高度降低一半";
export function validateIntent(value: unknown, edit: boolean): Intent {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("没有识别到方案参数");
  const raw = value as Record<string, unknown>;
  const out: Intent = {};
  const fields = edit
    ? ["height", "node", "move", "meters", "half"]
    : ["count", "height", "waterfront", "gentle"];
  for (const [key, v] of Object.entries(raw)) {
    if (!fields.includes(key)) throw Error("指令中含有不支持的参数");
    if (key === "height" || key === "meters" || key === "node" || key === "count") {
      const [min, max] =
        key === "height" ? [1, 30] : key === "meters" ? [10, 1000] : key === "count" ? [2, 5] : [1, 5];
      if (
        typeof v !== "number" ||
        !Number.isFinite(v) ||
        v < min ||
        v > max ||
        (key !== "height" && !Number.isInteger(v))
      )
        throw Error(
          {
            height: "高度支持 1–30 米",
            meters: "移动距离支持 10–1000 米",
            node: "请指定 1–5 号节点",
            count: "支持生成 2–5 个节点",
          }[key],
        );
      out[key] = v;
    } else if (
      key === "move" &&
      (v === "bus" || v === "east" || v === "west" || v === "north" || v === "south")
    )
      out.move = v;
    else if ((key === "half" || key === "waterfront" || key === "gentle") && typeof v === "boolean")
      out[key] = v;
    else throw Error("无法使用这些方案参数");
  }
  if (
    edit &&
    ((!out.move && !out.height && !out.half) ||
      (out.half && out.height) ||
      (out.meters && (!out.move || out.move === "bus")))
  )
    throw Error("请指定移动方向、靠近公交站或调整高度，例如“将 2 号节点向北移动 100 米，高度改为 4 米”。");
  return out;
}
export function readIntent(text: string, edit: boolean): Intent {
  const q = text
    .normalize("NFKC")
    .replace(/\s/g, "")
    .replace(/两/g, "二")
    .replace(/[一二三四五六七八九]?十[一二三四五六七八九]?|[一二三四五六七八九]/g, (c) => {
      const n = (v: string) => (v ? "零一二三四五六七八九".indexOf(v) : 0);
      const [a, b] = c.split("十");
      return String(c.includes("十") ? (n(a) || 1) * 10 + n(b) : n(c));
    });
  const out: Intent = {};
  const height =
    q.match(
      /(?:高度?|层高|体量)(?:调|降|升|设|改|设置|增加|降低|调整)?(?:为|至|成|到)?(\d+(?:\.\d+)?)(?:米|m)/i,
    ) ?? q.match(/(\d+(?:\.\d+)?)(?:米|m)高/i);
  if (height) out.height = Number(height[1]);
  if (!edit) {
    const count = q.match(
      /(\d+)(?:个|处|座|组)?(?:小型|公共|活动|休憩|文化|服务|景观|滨江|休闲|的|游憩|观景|空间)*(?:节点|场地|驿站|亭|平台)/,
    );
    if (!count && !/节点|驿站|公共活动|慢行|步道|方案/.test(q)) throw Error("请说明希望设计的节点或慢行路径");
    out.count = count ? +count[1] : 3;
    out.waterfront = /滨江|沿江|沿岸|滨水|江畔|江边|岸边|亲水|河岸/.test(q);
    out.gentle = /生态|低干扰|保护|低影响|避让/.test(q);
  } else {
    const node = q.match(/第?(\d+)(?:号|个|处)(?:活动)?节点|节点(?:编号)?0?(\d+)|(\d+)号/);
    if (node && !/其中1个节点|任意1个节点/.test(q)) out.node = +(node[1] ?? node[2] ?? node[3]);
    if (/公交|公共交通|站点|车站/.test(q) && /近|移向|移到|挪到/.test(q)) out.move = "bus";
    const dir = q.match(/(?:向|往|朝)(东|西|南|北)(?:侧|边|方)?(?:平移|移动|移|挪动|挪)?(\d+)?/);
    if (dir) {
      out.move = (["east", "west", "south", "north"] as const)["东西南北".indexOf(dir[1])];
      if (dir[2]) out.meters = +dir[2];
    }
    if (/1半|减半|降低50%|降至50%|缩小50%/.test(q)) out.half = true;
  }
  return validateIntent(out, edit);
}
