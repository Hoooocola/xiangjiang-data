# 用户端地图打包数据

`npm run build:atlas` 读取本目录文件生成 `public/atlas/index.html` 和 `public/space/`。文件于 2026-12-31 从 xiangjiang-2035 原样复制，未修改内容。

| 文件 | 来源 | 许可与署名 |
|---|---|---|
| `xiangjiang.geojson` | OpenStreetMap，2026-10-20 项目快照，湘江沿岸建筑与地物 | © OpenStreetMap contributors，[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) |
| `outer-3.json` | OpenStreetMap API 导出（外围区域节点，用于空间对象库） | © OpenStreetMap contributors，ODbL 1.0 |
| `context.json` | Overture Maps 2026-09-23.1 建筑，简化为旋转包围盒，清单见 `context-manifest.json` | © Overture Maps Foundation、OpenStreetMap contributors，ODbL 1.0；上游含 Qian Shi 等，[doi:10.5281/zenodo.8174931](https://doi.org/10.5281/zenodo.8174931)，CC BY 4.0 |
| `environment.json` | Overture base/transportation 与 ESA WorldCover，清单见 `environment-manifest.json` | ODbL 1.0 / CC BY 4.0；© ESA WorldCover 2021, contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium |

`../geo.json` 中各山地形来自 Copernicus GLO-30（局部）和 Mapzen Terrain Tiles（全域），`../transit.json` 为 2026-12-21 Overpass 导出的 OSM 站点，许可同上。ODbL 要求保留署名，并以相同许可提供派生数据库。简化体量不是真实建筑模型，高度多为 12 米占位值。应用代码没有声明开源许可证，公开可见不等于授权复用。
