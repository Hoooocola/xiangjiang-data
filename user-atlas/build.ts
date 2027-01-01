import { catalog, writeEditor } from "./spatial-catalog";
import { roadTiles } from "./roads";
import tiles from "./geo.json";
import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { createRequire } from "node:module";
import { encodeCity } from "./buildings-data";
import { builtMask } from "./built-mask";
const read = (file: string) => fs.readFileSync(file, "utf8");
const out = process.argv[2];
if (!out) throw Error("Please provide an output directory");
const target = path.resolve(out);
const requireFromTsx = createRequire(createRequire(import.meta.url).resolve("tsx"));
const es = requireFromTsx("esbuild");
const meta = JSON.parse(read("user-atlas/data/context.json"));
const source = JSON.parse(read("user-atlas/data/xiangjiang.geojson"));
const { buffer, count, parts } = encodeCity(meta.buildings, source.features);
const data = gzipSync(Buffer.from(buffer.buffer)).toString("base64");
const extra = roadTiles(tiles, JSON.parse(read("user-atlas/data/environment.json")).features);
const connected = process.argv.includes("--connected");
const built = Object.fromEntries(
  Object.entries(tiles)
    .filter(([k]) => k !== "all")
    .map(([k, t]) => [k, builtMask(t, meta.buildings, source.features)]),
);
if (connected) writeEditor(path.resolve(target, ".."), source, extra);
const js = es.buildSync({
  define: {
    ATLAS_CATALOG: JSON.stringify(connected ? catalog(source) : []),
    ATLAS_CONNECTED: String(connected),
    ATLAS_ROADS: JSON.stringify(extra),
    ATLAS_BUILT: JSON.stringify(built),
  },
  write: false,
  bundle: true,
  minify: true,
  target: "es2021",
  entryPoints: ["user-atlas/index.ts"],
}).outputFiles[0].text;
const html = read("user-atlas/page.html")
  .replace(
    "/*style*/",
    () =>
      read("user-atlas/style.css") +
      (connected ? read("user-atlas/portal.css") + read("user-atlas/design.css") : ""),
  )
  .replace("/*js*/", () => js.replace(/<\/script/gi, "<\\/script"))
  .replace(
    "<!--lic-->",
    () =>
      "<pre>" +
      ["three", "lucide-react"].map((n) => read("node_modules/" + n + "/LICENSE")).join("\n") +
      "</pre>",
  )
  .replace(
    "</body>",
    () => '<script type="application/octet-stream" id="cityData">' + data + "</script></body>",
  );
fs.mkdirSync(target, { recursive: true });
fs.writeFileSync(path.join(target, "index.html"), html);
console.log({
  estimated: count[0],
  height: count[1],
  levels: count[2],
  parts,
  boxes: meta.buildings.length,
  bytes: Buffer.byteLength(html),
});
