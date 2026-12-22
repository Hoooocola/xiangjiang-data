"use client";
import { useEffect, useState, useRef } from "react";
import { ranges, type Mountain } from "@/src/agent-studio/mountains";
import {
  geometry,
  importGeometry,
  spatial,
  vertices,
  type Spatial,
  type XY,
  type Geometry,
} from "@/src/agent-studio/spatial";

type Sheet = {
  x: number;
  z: number;
  X: number;
  Z: number;
  w: number;
  h: number;
  lines: number[];
  water: string;
};
const k = 111.32 * Math.cos((28.195 * Math.PI) / 180);
const position = ([a, b]: XY, t: Sheet): XY => [
  0.5 + ((a - 112.965) * k - t.x) / t.X,
  0.5 + ((28.195 - b) * 111.32 - t.z) / t.Z,
];
const coordinate = (x: number, y: number, t: Sheet): XY => [
  +(112.965 + (t.x + (x - 0.5) * t.X) / k).toFixed(7),
  +(28.195 - (t.z + (y - 0.5) * t.Z) / 111.32).toFixed(7),
];
function draw(
  canvas: HTMLCanvasElement,
  t: Sheet,
  paths: XY[][],
  points: XY[],
  area: boolean,
) {
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#121e33";
  c.fillRect(0, 0, 640, 640);
  const water = atob(t.water);
  c.fillStyle = "#274979";
  for (let i = 0; i < water.length; i++)
    if (water.charCodeAt(i) > 118)
      c.fillRect(
        ((i % t.w) * 640) / t.w,
        (Math.floor(i / t.w) * 640) / t.h,
        640 / t.w + 1,
        640 / t.h + 1,
      );
  c.strokeStyle = "#5d759a";
  c.lineWidth = 0.85;
  c.beginPath();
  for (let i = 0; i < t.lines.length; i += 5) {
    const px = (j: number) => (0.5 + t.lines[i + j] / (7000 * t.X)) * 640;
    c.moveTo(px(1), px(2));
    c.lineTo(px(3), px(4));
  }
  c.stroke();
  const line = (path: XY[], color: string, fill: boolean) => {
    c.strokeStyle = color;
    c.lineWidth = 3;
    c.beginPath();
    for (const p of path) {
      const [x, y] = position(p, t);
      c.lineTo(x * 640, y * 640);
    }
    if (fill) {
      c.closePath();
      c.fillStyle = "#99bbff44";
      c.fill();
    }
    c.stroke();
    for (const p of path.length <= 1 || color === "#ffcf8b" ? path : []) {
      const [x, y] = position(p, t);
      c.beginPath();
      c.arc(x * 640, y * 640, 6, 0, 7);
      c.fillStyle = color;
      c.fill();
    }
  };
  paths.forEach((p) => line(p, "#aec4ff", false));
  line(points, "#ffcf8b", area);
  c.fillStyle = "white";
  c.font = "23px system-ui";
  c.fillText("↑ 北", 18, 33);
}
export function GeometryEditor({
  value,
  onChange,
  focus,
  pool,
  agent,
}: {
  value: Spatial[];
  onChange: (o: Spatial[]) => void;
  focus: Mountain;
  pool: Spatial[];
  agent: string;
}) {
  const [sheet, setSheet] = useState<Sheet>(),
    [hill, setHill] = useState(focus),
    [library, setLibrary] = useState<Spatial[]>([]);
  const [query, setQuery] = useState(""),
    [message, setMessage] = useState("");
  const [type, setType] = useState<Geometry["type"] | "none">("Point"),
    [points, setPoints] = useState<XY[]>([]);
  const [name, setName] = useState(""),
    [source, setSource] = useState(""),
    [description, setDescription] = useState("");
  const [precision, setPrecision] = useState<Spatial["precision"]>("概略位置");
  const canvas = useRef<HTMLCanvasElement>(null);
  const current = ranges[hill].name;
  useEffect(() => {
    let active = true;
    const get = (u: string) => fetch(u).then((r) => r.json());
    Promise.all([
      get("/space/catalog.json"),
      get("/agent-studio/api?id=" + agent + "&objects")
        .then((s) => s.objects || [])
        .catch(() => []),
    ])
      .then(([a, b]) => {
        if (active) setLibrary([...a, ...b]);
      })
      .catch(() => {
        if (active) setMessage("对象库未载入，仍可手动关联。");
      });
    return () => {
      active = false;
    };
  }, [agent]);
  useEffect(() => {
    let active = true;
    fetch("/space/" + hill + ".json")
      .then((r) => r.json())
      .then((t) => {
        if (active) setSheet(t);
      })
      .catch(() => {
        if (active) setMessage("地图未载入，请稍后重试。");
      });
    return () => {
      active = false;
    };
  }, [hill]);
  useEffect(() => {
    if (canvas.current && sheet)
      draw(
        canvas.current,
        sheet,
        [...library.filter((o) => o.id === "hill-" + hill), ...value].flatMap(
          (o) => (o.geometry ? [vertices(o.geometry)] : []),
        ),
        points,
        type === "Polygon",
      );
  }, [library, sheet, value, points, type, hill]);
  const candidates = Array.from(
    new Map([...library, ...pool].map((o) => [o.id, o])).values(),
  ).filter(
    (o) =>
      !value.some((v) => v.id === o.id) &&
      (query ? o.name.includes(query) : o.hill === current),
  );
  function add(obj: Spatial) {
    const valid = spatial.safeParse(obj);
    if (!valid.success) {
      setMessage(
        "请检查名称、来源、说明、坐标及精度。线至少两点，面至少三点且不能自交。",
      );
      return;
    }
    if (value.length >= 12) {
      setMessage("每份资料最多关联 12 个对象。");
      return;
    }
    onChange([...value, valid.data]);
    setMessage("已关联，请应用到草稿并保存。");
    setQuery("");
    setPoints([]);
    setName("");
    setSource("");
    setDescription("");
  }
  function create() {
    const g =
      type === "none"
        ? undefined
        : geometry.safeParse({
            type,
            coordinates:
              type === "Point"
                ? points[0]
                : type === "Polygon"
                  ? [[...points, points[0]]]
                  : points,
          });
    if (g && !g.success) {
      setMessage("请在范围内绘制有效的点、线或简单面。");
      return;
    }
    add({
      name,
      hill: current,
      source,
      description,
      id: crypto.randomUUID(),
      precision,
      geometry: g?.data,
    });
  }
  return (
    <details className="geometry-editor">
      <summary>空间对象 · {value.length} 项</summary>
      <p>仅关联支持原文的地点。发布后对象及定位来源将随命中片段公开。</p>
      {value.map((o) => (
        <div className="row" key={o.id}>
          <span>
            {o.name} · {o.precision}
          </span>
          <button
            type="button"
            onClick={() => onChange(value.filter((v) => v.id !== o.id))}
          >
            移除
          </button>
        </div>
      ))}
      <label>
        关联山体
        <select
          value={hill}
          onChange={(e) => {
            if (e.target.value === hill) return;
            setSheet(undefined);
            setHill(e.target.value as Mountain);
            setPoints([]);
            setMessage("");
          }}
        >
          {Object.entries(ranges).map(([k, v]) => (
            <option key={k} value={k}>
              {v.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        对象库
        <input
          value={query}
          placeholder="搜索全部山体、站点或建筑"
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="object-pool">
        {candidates.map((o) => (
          <button
            type="button"
            key={o.id}
            title={o.description + " · " + o.source}
            onClick={() => add(o)}
          >
            ＋ {o.name} · {o.hill} · {o.precision}
          </button>
        ))}
        {!candidates.length && "未找到对象，可在下方新建"}
      </div>
      <label>
        新建空间对象
        <select
          value={type}
          onChange={(e) => {
            setType(e.target.value as typeof type);
            setPoints([]);
            setPrecision(e.target.value === "none" ? "待核实" : "概略位置");
          }}
        >
          <option value="Point">点 · 在地图上标记</option>
          <option value="LineString">线 · 按顺序绘制路径</option>
          <option value="Polygon">面 · 沿边界绘制，自动闭合</option>
          <option value="none">暂无准确位置</option>
        </select>
      </label>
      {type !== "none" && (
        <>
          <canvas
            ref={canvas}
            width={640}
            height={640}
            aria-label="空间标注底图"
            onClick={(e) => {
              if (!sheet) return;
              const b = e.currentTarget.getBoundingClientRect(),
                p = coordinate(
                  (e.clientX - b.left) / b.width,
                  (e.clientY - b.top) / b.height,
                  sheet,
                );
              if (points.length >= 255) return;
              setPoints(type === "Point" ? [p] : [...points, p]);
              setMessage("");
            }}
          />
          <p>
            © OpenStreetMap contributors · Overture Maps · ODbL 1.0
            <br />
            北向上 · 图宽 {sheet?.X} km · WGS84 · {points.length} 个顶点
          </p>
          <div className="row">
            <button
              type="button"
              onClick={() => setPoints(points.slice(0, -1))}
            >
              撤销一点
            </button>
            <button type="button" onClick={() => setPoints([])}>
              清空绘制
            </button>
          </div>
          <label>
            导入 GeoJSON · 单个点、线或简单面
            <input
              type="file"
              accept=".json,.geojson"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                try {
                  if (f.size > 128000 || !sheet) throw Error();
                  const data = JSON.parse(await f.text()),
                    g = importGeometry(data);
                  const coords = vertices(g);
                  if (
                    coords.some((p) =>
                      position(p, sheet).some((n) => n < 0 || n > 1),
                    )
                  )
                    throw Error();
                  setType(g.type);
                  setPoints(
                    g.type === "Polygon" ? coords.slice(0, -1) : coords,
                  );
                  if (typeof data.properties?.name === "string")
                    setName(data.properties.name.slice(0, 60));
                  setMessage("已导入，请核对位置和精度。");
                } catch {
                  setMessage(
                    "请使用当前图幅内 WGS84 经纬度，最多 256 个顶点，单要素、无内环且不自交。",
                  );
                }
              }}
            />
          </label>
        </>
      )}
      <label>
        对象名称
        <input
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label>
        精度
        <select
          value={precision}
          onChange={(e) => setPrecision(e.target.value as typeof precision)}
        >
          {(type === "none"
            ? ["待核实", "仅知所属山体"]
            : ["概略位置", "有坐标依据"]
          ).map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <label>
        定位来源
        <input
          value={source}
          maxLength={500}
          placeholder="资料名称、日期或可公开网址"
          onChange={(e) => setSource(e.target.value)}
        />
      </label>
      <label>
        对象说明
        <input
          value={description}
          maxLength={240}
          placeholder="与资料的关系及位置局限"
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>
      <button type="button" onClick={create}>
        添加并关联对象
      </button>
      <p role="status">{message}</p>
    </details>
  );
}
