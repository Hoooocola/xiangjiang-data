# 湘江 2035 用户端 V1.1 · 智能城市图谱

> 2026-12-31 起本目录迁入 Hoooocola/xiangjiang-data（来源 xiangjiang-2035 提交 2f9e332）。打包数据改放 `user-atlas/data/`，在仓库根目录运行 `npm run build:atlas`。下文中“湘江地图仓库”“某分支”“public/data/”等说法是迁入前的记录。

## 版本范围与审核

本地功能分支 `codex/atlas-urban-v11`。基线为用户端 Sites 第 1 版 c0fb8b2，与归档的单页 HTML 哈希一致。沿用归档中已有的 page.html、style.css、index.ts、map.ts、geo.json、icons.json。此前工作区未跟踪这套独立静态源文件，所以 Git 中显示为新增目录。用户端仍以独立单页运行，未接入 Next 路由。没有修改 /experience、训练台、数据库、基础 GIS、共享坐标、高程或 AOI。未发布或推送。在负责人审阅视觉证据及差异前保留线上版本。

| 文件 | 变更 |
| --- | --- |
| page.html、style.css | 顶栏 68 → 52 px，1512 宽时提问框 720 → 540 px，保留标题、研究示例、快捷入口、昼夜、图层和署名。按 CSS 尺寸调整，不使用全局缩放。 |
| index.ts、selection.ts | 多行问题、Shift + Enter、输入法保护、地点切换、十一山精确名称识别、比较与清除。点击标注选中，再次点击进入局部。比较方向来自已有资料。 |
| map.ts、labels.ts | 保留原正交相机参数及 OrbitControls。局部返回恢复全域视角，报告跟随遇手势中断。标注锚点仍由原投影确定，文字避让独立计算。 |
| city.ts、buildings-data.ts、roads.ts | GPU 实例化定向体块、合批多边形屋顶和侧面、落地采样、接触阴影近似、蓝色反馈、桥梁与局部道路。拾取使用副相机 1 像素缓冲区，不改变主视角。 |
| build.ts、geo.json、icons.json | 复用原用户端地形与图标，离线构建时打包现有项目数据。使用已安装的 tsx、esbuild、Three.js，未新增依赖。 |
| measure.mjs、verify.mjs、tests/urban-atlas.test.ts | 固定视口截图、WebGL 计数与本地性能抽样、交互回归、投影及几何单元检查。 |

默认延续原用户端夜间主题，点击右上日月图标切换白模。原型没有正式账号或预览权限判定，保留“设计预览”及数字键 1–4。原有报告、任务、收藏、个人分支和推演预算仍属于当页示例。任意问题不会触发真实模型或产生真实研究结果。没有新增虚构扫描、证据关联或建筑用途。

## 来源、精度与局限

- 复用项目 src/experience/geo.ts。WGS84 原点 112.965、28.195，X 东 Z 南。工程坐标每单位 100 米，转为用户端千米。全域 Mapzen / Tilezen，局部 Copernicus GLO-30 地表高程。地图有垂直放大，地表可能已包含树冠和建筑。城市是背景体量，不可量测。
- public/data/xiangjiang.geojson 为 © OpenStreetMap contributors，2026-10-20 快照，ODbL 1.0。15,970 条建筑要素，分解为 16,052 个轮廓部分，保留内院孔洞。626 条可解析标注高度、395 条按层数乘 3.2 米，其余 14,949 条取项目原有 12 米占位值。标注高度未独立实测。
- public/data/context.json 为 Overture Maps Foundation 2026-09-23.1。142,157 个预制旋转包围盒，坐标范围 112.73–113.08、27.92–28.49，项目按沿江约 7 公里筛选并排除 OSM 中心采集区。清单仅 290 条有高度或层数依据，其余默认 12 米，原始记录未逐栋细分高度出处。外围轮廓为简化体量。© Overture Maps Foundation、OpenStreetMap contributors，ODbL 1.0。上游含 Qian Shi 等，Zenodo，2023，CC BY 4.0，[来源](https://doi.org/10.5281/zenodo.8174931)。详见 data/context/manifest.json、docs/ASSET_LICENSES.md 和 [ODbL](https://opendatacommons.org/licenses/odbl/1-0/)。保留归属及派生数据库共享义务。
- 合计 158,209 个可渲染部分，不等于独立建筑数量。按局部图幅中心落入规则装载，研究选择仅影响颜色。全域楼高视觉放大 8 倍、局部 2.4 倍。按实际地形三角面插值，以中心和轮廓顶点高低范围确定墙底和屋顶，采用下沉裙边。遮蔽使用地面接触纹理近似。坡面较陡、岸线栅格与矢量数据精度不一，可能局部相交、墙体偏高或临水体量压线。未逐栋验证，无人工挪位或新增虚构楼宇。
- public/data/environment.json 的 Overture 路网和 bridge 属性用于显示道路和桥梁线。保留主干道，补充局部路径，图幅内分段裁切。没有精确桥面标高、桥墩或自创地标。蓝色渐变是选中山体附近的视觉提示，不代表证据、权属或研究边界。选择功能使用公开几何，无真实建筑业务关联。
- 设计调研参考 [Felt](https://felt.com/)、[Mapbox 立体建筑示例](https://docs.mapbox.com/mapbox-gl-js/example/3d-buildings/)、[Geist](https://vercel.com/geist/)、[Linear](https://linear.app/)、[Notion](https://www.notion.com/)、[Claude](https://claude.ai/)、[Cursor](https://cursor.com/) 和 [LangSmith](https://www.langchain.com/langsmith)。只参考图层、信息层级、输入与状态反馈，未复制组件或接入服务。Three.js 和 Lucide 许可保留于页面内。

## 验收

本机 Chrome、Apple M3 / ANGLE Metal、DPR 1、浏览器 100% 缩放、1512 × 860。原版与新版分别独立启动浏览器，每版重载 3 次。同机位、同缩放次数，原顶栏变矮使地图可用高度增加 16px。截图是实际浏览器画面。另测 820 × 1024、390 × 844，检查 320 至 1440 宽度。只模拟移动端，未实机验证 Safari 或低端 GPU。

| 本地抽样 | 原版 | V1.1 |
| --- | ---: | ---: |
| 单文件字节 | 4,347,752 | 8,785,303 |
| 页面标记就绪后至下一帧的导航累计时间中位数 | 198 ms | 298 ms |
| 缩放加同步读回每轮中间样本的中位数 | 4 ms | 7 ms |
| 首页常规绘制调用 | 2 | 5 |
| 首页提交三角形 | 636,560 | 2,367,950 |
| Chrome 抽样 JS 堆 | 33 MiB | 125 MiB |

新版就绪等待建筑完成。缩放每轮交替触发 14 次，剔除前两次，取排序后第 7 个样本。GPU 同步读回增加开销，不能换算成真实 FPS。堆值为 performance.memory 抽样，受垃圾回收和 Chrome 量化影响，不代表稳定占用或独立显存。未测公网加载、长时间压力和真实显存峰值。建筑一次解压，按需渲染，缩放时保持完整几何，尚未做分块细节替换。文件、堆和绘制成本均上升，弱设备仍需专项验证。

桌面及窄屏交互检查通过，包含输入与聚焦、多山选择及移除、十一山局部加载、地图手动旋转与恢复、建筑开关和点选、昼夜、报告点位联动、示例追问、情景节点和预算、触屏操作。相机沿用原版即时移动，无长时飞行动画。页面未捕获新增控制台错误。原 QA 脚本运行审批超时，改用当前目录 verify.mjs 执行上述检查。类型检查通过。Lint 无错误，prototype-html/js/app.js 保留两个无关警告。92 项单测通过，26 项数据库集成用例跳过。未运行无关 Next 生产构建或数据库测试。

## 复现与回退

在项目根目录执行。Chrome 验收脚本使用已有 Playwright 环境，可用 PLAYWRIGHT_PATH 指向宿主提供的 Playwright 包。OUT 是任务外部输出目录，BASE 是保存原版 index.html 的目录。

```sh
node --import tsx user-atlas/build.ts "$OUT/preview"
pnpm typecheck
pnpm lint
pnpm test
node user-atlas/measure.mjs before "$OUT" "$BASE"
node user-atlas/measure.mjs after "$OUT" "$OUT/preview"
node user-atlas/verify.mjs "$OUT"
```

发布前请复核灯光、地形接合、建筑数据许可及性能差异。交互中可从“图层”单独关闭三维建筑。完整回退可继续使用原 Sites 第 1 版。若后续合并，在独立分支回退本轮提交并走审核，无须更换数据源或迁移数据库。

## V1.1 联机版本

本节更新上文的本地预览状态。联机分支 `codex/atlas-connect` 与训练台分支 `codex/studio-atlas` 配套。执行 `node --import tsx user-atlas/build.ts <训练台发布目录>/public/atlas --connected`，由训练台同源提供 /atlas 和 /atlas-api。无 --connected 时保持原独立示例。未改地形、坐标和相机。保留原数据归属及依赖许可。部署只带生成的 HTML 和训练台的已审核范围文件，不上传地图项目历史、数据库、测试目录或凭证。

真实提问按用户确认的选项执行访客检索、个人本地报告或个人付费模型研究。示例和情景推演仍为演示。真实报告与地图按山名联动，未核实点位不落图。个人登录码与团队账号分开，个人模型仅在页面内存配置。公开只包含初始报告，后续追问和调查笔记私有。报告按当次版本记录，已发布片段可被访客检索。旧团队发布需要负责人或获授权成员重新明确发布。

验证覆盖两个仓库的类型、lint 与单测，以及 Chrome 下的游客检索、注册退出、私有保存、公开与撤回、认领笔记、模型配置刷新清空、成员发布后匿名检索、十一山地图回归与窄屏。第三方模型用模拟响应，未扣费。无新依赖。服务回退时恢复上一份 Railway 部署，原卷保留，旧用户端预览可继续单独访问。

### 个人模型选择

`codex/atlas-model-picker` 配合训练台 `codex/studio-model-directory`。个人模型提供常用项、手动 ID 和显式读取列表。用户选择读取时由登录用户本人提供 Key，服务端复用已有 listModels，仅允许访问预设地址。不调用生成接口，列表只代表服务商返回了该 ID，无法保证对话权限。切换服务商清空输入并丢弃过期响应。无数据库改动。回退可恢复上一份成对发布包。

常用 ID 参考 [DeepSeek](https://api-docs.deepseek.com/quick_start/pricing)、[百炼](https://help.aliyun.com/zh/model-studio/models)、[Kimi](https://platform.kimi.com/docs/get-api-key)、[智谱](https://docs.bigmodel.cn/cn/guide/start/model-overview)、[OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini)、[Claude](https://platform.claude.com/docs/en/about-claude/models/overview) 和 [Grok](https://docs.grok.com/)。上线前使用独立测试库、模拟模型目录、桌面和窄屏 Chrome 验证。未使用真实 Key。

2026-12-21 更新：OpenAI 常用项改为官方文档可查的 `gpt-6.3-astra`、`gpt-6.2-sol`、`gpt-6-luna`、`gpt-5.4-mini`（参考 [GPT-6.3 Astra](https://developers.openai.com/api/docs/models/gpt-6.3-astra)、[全部模型](https://developers.openai.com/api/docs/models/all)）。填好 Key 后离开输入框会自动读取一次服务商列表，列表过滤向量、语音、图像、实时等非文本对话型号，常用项排在前面。常用项只是建议，账号是否可用以服务商返回的列表和实际调用为准。

## V1.2 与 V1.3 空间研究联动

用户端在 codex/atlas-spatial-research，训练台在 codex/studio-spatial-research。两个分支共同构成一套联机版本。请先在干净的暂存目录导出训练台，再在本项目执行以下命令，第二个命令只用于生成本地验收页。

```sh
node --import tsx user-atlas/build.ts "$STUDIO/public/atlas" --connected
node user-atlas/review-spatial.mjs "$STUDIO/public/atlas/index.html" "$REVIEW/index.html"
```

联机包要同时包含 public/atlas/index.html 和 public/space 下的目录与 11 幅标注参考数据，保留现有 /data 挂载。后者由 build.ts 在构建联机包时生成。不要上传 .git、.data、密钥、工作区、测试库或演示夹具。验收页使用本地模拟流，不连接服务、不记录研究。需要恢复上版时选择前一个应用部署，保留原卷。旧服务端缺少空间字段的解析逻辑，回退期间应暂停编辑带标注的资料，防止重新保存时丢失新字段。

- 用户端沿用 Three.js、OrbitControls、WGS84 局部投影和地表插值，研究界面通过流式事件显示九项任务。等待时使用地表扫描和粒子，结束后停止。滚动跟随、手动中断、双向定位、透明度和证据筛选只作用于研究状态。跨图幅使用已有全域地图。地名高亮按完整名称匹配，重名不自动选定。回答和问题提及、来源命中及人工关联分开标识。点位与路径依据空间对象，模型文本不生成几何。
- 资料的可选 objects 字段随版本和命中片段快照保存。旧记录由当前底图库按名称匹配，不改写旧报告。数据编辑支持 WGS84 单点、折线和无内环简单面，最多 256 顶点，不能导入投影坐标或把地点关联当作精确定位。缺少几何的对象不落图。
- 初始库从 11 山标注点、项目 OSM 数据派生，包括 [巴溪洲](https://www.openstreetmap.org/way/390252201) 与 [山塘站轨道停靠点](https://www.openstreetmap.org/node/6147461112)。© OpenStreetMap contributors，2026-10-20 项目快照，ODbL 1.0。道路底图和水体沿用上方来源和许可，山体标注是概略位置。经投影和几何检验有 145 个可用对象。几何为参考，不能推断许可、真实步行路线或可视域。未新增外部服务或依赖。实现参考 [Three.js Points](https://threejs.org/docs/pages/Points.html)、[GeoJSON](https://www.rfc-editor.org/rfc/rfc7946) 和 [Mapbox Storytelling](https://github.com/mapbox/storytelling) 的章节交互。
- 本机 Chrome 测试覆盖十一山、地图拖动与接管、昼夜、窄屏、资料画线、授权成员发布、匿名检索、报告和叠加图层互选、模拟等待以及结果保存。真实模型服务与生产库未用于本地测试。未实机验证手机与 Safari。V1.4 尚待实现路网可达性、视域、冲突、空间估值和未来推演。

## V1.4 交付 1 · 可信的研究回答

用户端在 codex/atlas-research-brief，训练台在 codex/studio-research-brief，两者需配套构建，构建命令同上。报告先给问题类型、可信度和核心判断，关键依据带来源编号，点击编号可展开研究过程并定位原文片段。主编列出的地名按对象库精确匹配后落图，无法定位的写入证据缺口。旧报告没有 brief 字段，仍按原版式显示。

研究等待改为三段步骤，地表扫描线与粒子扫掠已移除（map.ts 只删除了扫描 uniform 和着色分支，相机、坐标、地形未改）。配色见 docs/DESIGN_SYSTEM.md「V1.4 用户端视觉规范」：界面与地图模型统一为黑白灰，强调色 `#4830FF`（负责人 2026-12-21 授权调整地图色调，相机、坐标、高程和几何未改）。`review-spatial.mjs` 的模拟流加入了规划理由、主编阶段和模拟 brief，地址加 `#比较` 可查看比较表版式。模拟内容会明确标注“未调用模型”。

验证：类型检查、lint 和 93 项单测通过（26 项数据库用例跳过），新增 tests/atlas-brief.test.ts。本机 Chrome 检查了选址夜间 1512×860、比较日间 1512×860 完整动效、选址夜间 390×844：核心判断都在首屏，来源编号可跳转原文，地点按钮能联动地图卡片，页面无横向溢出、无控制台错误。没有真实模型调用，也没有实机验证 Safari。回退时撤销本分支，并同时回退训练台分支。

## V1.5 交付 2 · 会计算、可修改的地图

用户端在 codex/atlas-spatial-analysis，训练台在 codex/studio-spatial-analysis，构建命令同上。研究选项新增「空间分析」：选 1 座山并提问，AI（调用 1 次，只给出工具与阈值）或规则解析建立「坡度 → 最近站点 → 步行可达 → 叠加排除」分析链，结果在本地计算并贴在地形上，节点悬浮于对应区域，改参数即时重算，地图与报告同步。详见 docs/ROADMAP.md「交付 2 记录」。

数据：`transit.json` 为 2026-12-21 Overpass 导出的 OSM 公交站、地铁站和磁浮站（© OpenStreetMap contributors，ODbL 1.0），只含名称、类型和坐标；建筑栅格构建时从现有 Overture/OSM 数据生成。算法参考 [gdaldem slope（Horn 1981）](https://gdal.org/programs/gdaldem.html) 与 [Tobler 徒步函数](https://en.wikipedia.org/wiki/Tobler%27s_hiking_function)，未新增依赖。回退：撤销本分支并重新部署上一版 Railway 发布包。

## V1.6 方案推演与公开资料匹配

在联机版 `/atlas#design` 打开方案推演，或从「开始研究」进入。配套训练台使用 `codex/studio-design-scenarios`。构建命令沿用 V1.3 的 `--connected`，将生成的 `public/atlas/index.html` 单独复制到本机也能离线打开。离线支持规则解析、空间计算、公开文本匹配及演示。模型、团队检索和账号需要同源服务。

1. 选大王山，输入「在大王山滨江区域生成三个小型公共活动节点，用慢行路径串联，尽量减少对生态空间的干扰」。本地解析或个人模型生成受限参数。个人模型需用户主动点击，每次请求计一次调用。坐标、路径、距离和时间在本地计算。
2. 输入「把其中一个节点移到更靠近公交的位置，建筑高度降低一半」。也可点选节点或指定编号和方向，例如「将 2 号节点向北移动 100 米，高度改为 4 米」。对比基准是初稿，修改失败保留原状态。可撤销上一步并恢复初稿。
3. 通过「汇报场景」一键建立现状、初稿、对比三幕，或旋转、缩放、切换昼夜及图层后逐幕保存，最多五幕。每个山体的场景单独存在该浏览器的本地存储，未写入服务器。共享电脑上的同一浏览器可以访问这些场景，避免在标题中记录个人资料。文件路径或浏览器变化可能导致存储隔离。使用方向键翻页，Esc 退出，浏览器不开放全屏时仍可在页面内播放。
4. 通过「导入公开资料」读取 1 MB 内的 UTF-8 TXT、MD 或 CSV。浏览器对照 145 个内置对象提取候选名称，最多展示 160 项。仅存在唯一几何匹配时提供定位，待核对象不生成坐标。只读本地文件，原文不上传。此方法不能代替完整的地名实体识别。

大王山案例按主水面西岸每行格网估算滨江范围。低干扰选址采用离岸约 60–300 米、坡度不超过 8° 的条件，避开水体、道路和建筑栅格。普通模式为 15°，滨江最低距离约 30 米。按与图幅中心的距离、坡度、站距、步行时间筛选候选格，优先连通且分散的位置。采用已有步行函数和前驱格串联，避免切穿阻挡格的对角。路径按连续道路速度做假设，用现状和叠加慢行路径两套栅格分别估算时间。按最近站统计直线距离，按图幅内全部公交站计算最短步行时间，两者可以来自不同站。地形分辨率、站牌位置和缺测道路会影响结果。未考虑客流、权属、生态红线、防洪许可和居民意愿。设计节点、18 × 12 米示意体量和路径只表达假设。默认高度 6 米，支持 1–30 米，图示高度经夸张处理。

地形、路网和建筑的来源与许可沿用 V1.5。[新湖南 2026 年 7 月 3 日报道](https://changsha.voc.com.cn/news/202607/33066500.html)标明植物公园站停运。保留 OSM 原始站点清单，在常态计算中排除该站，复运需运营方公告核实。历史首页桥梁案例保留原口径。复用 [Three.js OrbitControls](https://threejs.org/docs/pages/OrbitControls.html)、[Fullscreen API](https://developer.mozilla.org/en-US/docs/Web/API/Fullscreen_API) 和浏览器文件读取能力，无新增依赖。
