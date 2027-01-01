# 湘江 2035 · 山地研究平台

一个 Next.js 应用，包含两个前端和一个后端，部署为同一个 Railway 服务。使用 Node.js 24 与 SQLite。

| 部分 | 网址 | 代码 |
|---|---|---|
| 首页 | `/` | `app/page.tsx`、`app/home-terrain.tsx` |
| 用户端地图（提问、报告、空间分析、方案推演） | `/atlas` | `user-atlas/`，由 `npm run build:atlas` 打包为 `public/atlas/index.html` |
| 训练台（9 个专业 Agent 的规则、知识库、评测、发布） | `/agent-studio` | `app/agent-studio`、`src/agent-studio` |
| 后端接口（研究、账号、报告、分析、方法提案） | `/atlas-api`、`/agent-studio/api` | `app/atlas-api`、`src/atlas`、`src/agent-studio` |

用户端地图于 2026-12-31 从私有仓库 Hoooocola/xiangjiang-2035 迁入（来源提交 2f9e332，V1.7），此后只在本仓库开发。`user-atlas/data/` 是打包所需的 OSM 与 Overture 数据，许可见该目录的 README。`public/atlas/` 与 `public/space/` 是生成物，不提交。

## 本地启动

使用 Node.js 24，在仓库根目录运行 `npm install` 和 `npm run dev`，打开 http://127.0.0.1:3000/agent-studio 。首次启动仅在自己的本机创建管理员并私下保存登录码。

- 在团队管理中邀请成员并分配方向。获授权成员可发布所负责方向，管理员可回退和管理账号。
- 默认只检索工作区已录入的正文。外部链接用于追溯，命中资料不代表事实已核实。
- 个人模型由成员自行填写服务商、模型 ID 和自己的 Key。Key 保留在当前页面内存，运行时经服务端转发。模型会收到问题、规则和命中片段。按所用服务商计费。
- 用户端地图：运行 `npm run build:atlas` 生成 `public/atlas/index.html` 后，`npm run dev` 即可打开 http://127.0.0.1:3000/atlas 。修改 `user-atlas/` 后需重新生成。
- 在独立数据目录中运行测试。执行 `npm test`、`npm run typecheck`、`npm run build` 验证。

## 部署

Dockerfile 使用单实例，在 /data 挂持久卷，使用 HTTPS。首次对外开放前，先在受控环境初始化管理员，或通过私有部署环境变量 STUDIO_ADMIN_SHA256 设置随机高熵登录码的 SHA-256 十六进制摘要。设置 STUDIO_ORIGIN 为实际站点来源。不要开放未初始化的服务。保留 STUDIO_DATA_DIR 指向的数据目录，定期备份，切勿上传账号、密钥、数据库或个人资料。

## 地形研究画布预览

本地运行 `npm run dev`，访问 http://127.0.0.1:3000/preview 。演示数据保留在当前页面内存中，刷新重置，不调用外部模型。团队登录仍位于 /agent-studio。两处界面共用地形组件。

- 发送问题时用本地地名表识别书堂山、麻潭山、谷山、鹅羊山、秀峰山、岳麓山、凤凰山、天马山、狮峰山、大王山和昭山。无新地名时保留上座山，多个目标时提示手动切换。切换与调试结果独立，检索无结果时保留证据缺口。地形上下文只供画布使用，未改变模型请求和原有检索接口。
- 点击山名或指南针上方的设置按钮，可切换或锁定目标，查看高程来源和显示比例，选择静止、轻动态、完整动态。桌面完整动态模式在收起浮窗、退出输入、关闭证据卡后空闲约 10 秒开始微幅运镜，拖动或缩放接管视角。移动端默认轻动态。跟随减少动效偏好，后台暂停。
- 资料卡可查看原文、加入规则、编辑保存。⌘K 或 Ctrl+K 打开常用操作。浮动面板可拖动调节，Esc 逐层返回。示例点位与 AI 步道配图用于演示，不属于实测资料。没有坐标的检索结果只列出文本。
- 地表切片和湘江掩膜共约 1.55 MB，按山体从本地站点读取并缓存。参见[来源、许可、精度与复现参数](public/relief/README.md)。基于 [Three.js OrbitControls](https://threejs.org/docs/pages/OrbitControls.html) 实时渲染。参考 [scroll-world](https://github.com/oso95/scroll-world) 的连续转场思路，未使用外部视频模型。

## 个人模型库和对比调试

在团队工作区底部打开模型菜单。添加连接支持 17 个预设和自定义地址。连接可复用，个人和当前 Agent 分别设置单模型默认项。在本机记住配置为可选项，不包含 Key；更换服务商、协议或自定义地址后必须重新提供 Key。请勿把敏感信息放进昵称、模型 ID 或地址。

- 模型列表按需读取，预设可勾选自动获取。部分服务商未提供兼容列表，或需要手输部署 ID。测试连接会发一条短消息，不带团队材料，可能计费。模型必须支持文本对话。温度和 Top P 默认省略，深度思考开关仅用于 DeepSeek。
- 支持 OpenAI Chat Completions 和 Anthropic Messages。自定义接口必须是可信的公网 HTTPS 域名、默认端口、具备公网 IPv4 解析，不支持跳转或任意鉴权头。转发前校验解析结果并固定连接地址。服务商将收到对应的 Key 和请求内容。参考 [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html)、[DeepSeek](https://api-docs.deepseek.com/api/list-models/)、[Claude](https://platform.claude.com/docs/en/api/models/list)、[Gemini](https://ai.google.dev/gemini-api/docs/openai)。无新增 SDK 或代理服务。
- 对比勾选 2–3 项，确认调用次数与发送范围后执行。同一份草稿下并行提问，等所有请求结束后以同一个 revision 提交，标注逐条独立。单独重试要求原配置和相同草稿，保留原失败记录。多人同时修改时仍执行版本冲突检查，上游已完成的请求仍可能计费。批量评测沿用单模型模式。历史记录新增可选字段，SQLite 无迁移。
- 地图只显示山名，点击可查看研究类型、建议调查和参考资料。研究线索来自《湘江沿岸十一山研究地图》，不写入知识库或模型上下文。四份既有切片不变。未修改主地图、相机、认证或线上数据。
- 验收使用独立数据库、模拟接口、Chrome 昼夜和窄屏。运行 npm test、npm run lint、npm run typecheck、npm run build 以及 shasum -a 256 -c public/relief/SHA256SUMS。未逐家验证真实付费账户。回退时重新部署基线 ec67fa2 并保留数据卷，旧界面按单条展示历史。

## 湘江 2035 用户端

同一 Railway 服务提供 /atlas 和 /atlas-api，训练台入口保持 /agent-studio。Dockerfile 在构建时运行 user-atlas/build.ts 生成 /atlas 与 /space，部署无需另一个仓库。用 Railway CLI 直接上传本地目录时，加 --no-gitignore 或先运行 npm run build:atlas 均可；镜像构建会重新生成。以下各节记录迁入前的历史，其中“地图仓库某分支”的说法指迁入前的来源。

- 保持原单实例、域名与 /data。启动时 scripts/atlas-preflight.mjs 对已有 training.sqlite 做只读校验，首次生成卷内 before-atlas-v1.sqlite 一致性备份。生产卷若缺少原库则拒绝启动。个人账号、登录会话、报告与调查笔记存入独立 atlas.sqlite。回退应用选择先前成功部署，不覆盖当前数据卷。卷内备份不提供异地容灾。
- 发布动作显式标记 atlas，同事在自己负责的方向确认发布即可供用户端调用。已有团队内部版本保持私密。管理员激活内部版会停止该方向对外服务，已保存的报告保留原有片段。资料为训练台已有的可公开材料，命中不代表核实。
- 用户个人登录码仅发放一次，务必妥善保管。AI 使用个人模型，限已有预设服务商，规则和命中片段将转发至所选服务，密钥仅在请求中处理。先并行处理五个方向，再运行四个分析方向。缺失版本和无证据不编造结果。追问沿用存档内容。公开研究使用明确授权的初始报告。公开及个人列表展示最近 100 项。调查笔记只供本人查看。情景推演仍为示例。
- 采用已有 Next.js、Node SQLite 与模型服务，参考 [SQLite 备份](https://nodejs.org/api/sqlite.html#sqlitebackupsourcepath-options)、[Railway 持久卷](https://docs.railway.com/volumes) 和 [OWASP 会话管理](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)。未增加依赖或引入其他模型中转服务。
- npm test 中 tests/atlas.test.ts 使用独立临时库和模拟模型验证发布权限、旧版隔离、并行、失败分支、追问、公开撤回及个人数据隔离。上线后仅做匿名读取复核，严禁将内部草稿作为探测数据发布。

## V1.3 空间标注

联机版训练台 codex/studio-spatial-research 配合用户端 codex/atlas-spatial-research 构建。运行用户端 build.ts --connected 后同时带上 public/space 和 public/atlas，两个目录都是本地生成物。发布前检查训练台可加载 /space/catalog.json 和各山图幅。生成物来源与许可见用户端 README。地图来自项目内 OSM、Overture 等现有数据。编辑器遵循 RFC 7946，使用现有依赖。

资料编辑器的空间对象区支持选择已有对象、点线面绘制、单要素 GeoJSON 导入及待核实记录。每份资料最多 12 项。对象以版本快照复用，修改一份资料不会追溯变更其他版本。成员只可复用获授权方向的对外发布对象、当前草稿及公开底图库。编辑后点击添加并关联，再应用到草稿、保存、确认发布。切勿提交敏感坐标。命中时对象的描述、来源、精度和几何都对外提供，转发模型仅附简短地点信息。旧资料不需要数据库迁移。需要回退时切换上一次应用部署并保留卷，旧版会忽略新字段，回退期间暂停编辑含标注资料。

独立临时库检查权限、版本快照和端到端发布。npm test 包含坐标顺序、面闭合与自交、输入范围和模型上下文测试。目录生成后运行全量测试可检查每个内置对象。无真实模型费用。V1.4 空间计算与情景推演未包含。

## V1.4 交付 1 · 研究规划与研究主编

配合用户端 codex/atlas-research-brief。`src/atlas/brief.ts` 先用规则识别问题类型（事实、比较、原因、选址、综合），再选择需要调用的方向并记录理由；未选中的方向不检索、不调用，以节省个人额度。各方向完成后，研究主编调用 1 次（输出上限 3200 tokens），把结果整合为结构化报告：核心判断、可信度、关键依据、章节、比较表、来源不一致、证据缺口、地名和局限。引用只接受本次证据编号，服务端映射回片段，无效编号会被丢弃。主编失败或输出无法解析时退回本地整理，并在报告中写明原因。流式事件新增 kind、skipped、reason 和 stage。报告新增可选字段 kind、skipped、brief，无需迁移 SQLite。旧版用户端会忽略这些字段。

`src/atlas/acceptance.ts` 为固定的 10 道验收题。`npm test` 覆盖题型路由、引用映射、坏输出回退和端到端调用次数（模拟模型）。真实模型质量需用个人模型逐题人工验收。

推理模型（OpenAI 的 o 系列、gpt-5 及以上；DeepSeek 未关闭思考时）会把内部推理计入输出上限（`max_completion_tokens` / `max_tokens`），上限过小时正文为空。服务端对这类模型在设定上限之外额外预留 25,000 token（总计不超过 32,768），按实际用量计费；研究主编超时调到 180 秒。仍被截断时会提示“推理过程用完了输出上限”。参考 [OpenAI 推理指南](https://developers.openai.com/api/docs/guides/reasoning)。

## 方案推演与大王山示例

首页和地图通过 /atlas#design 打开参数化方案。配套地图使用 codex/atlas-design-scenarios，发布前按上文构建联机地图，将 public/atlas 和 public/space 一起打包。客户端在本地完成选址、路径、步行估算和汇报回放。公开文本仅在浏览器中匹配地名。首页保留历史桥梁情景，常态地图计算已排除 2026 年 7 月报道停运的植物公园站。

用户可自行选择调用一次个人模型解析创建或修改指令。/atlas-api 的 design 操作要求登录及个人模型配置，只将地点和指令作为用户数据传给已有模型接口。服务端使用 Zod 严格验证参数。坐标、步行时间和额外字段不能作为参数返回。无新增依赖、环境变量或数据库迁移。测试使用独立临时库和模拟模型响应。回退时同时恢复上一版应用与配套地图，保留原数据卷。
