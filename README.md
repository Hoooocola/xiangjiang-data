# 湘江 2035 · 研究台（A3）

独立于主 Next.js 应用的研究台：把「提问 → 计划 → 证据 → 简报 → 反馈」跑通。
A3 支持**长沙任意一座山**：先解析地名，再用 DeepSeek 联网检索约束/连接，最后基于真实证据卡生成三个选项和简报。

## 运行

```bash
cd studio
npm install
npm run dev
```

- Vite：http://127.0.0.1:5173
- API：http://127.0.0.1:8787
- 只跑前端（示例数据）：`npm run dev:web`

真实检索需要在 `studio/.env.local` 填 DeepSeek key：

```
LLM_BASE_URL=https://api.deepseek.com
LLM_API_KEY=sk-...
LLM_MODEL=deepseek-flash
SEARCH_API_KEY=
```

> `.env.local` 是隐藏文件；Finder 里按 `Cmd + Shift + .` 显示。key 只在服务端读，不提交。

## A3 怎么跑

1. `/new` 输入研究问题和山名（如 岳麓山、鹅羊山、大王山、尖山）。
2. 点 **解析地点**：
   - 岳麓山、天马山等本地地名表有坐标的，标“已校核”；
   - 其他山名由 DeepSeek 联网解析，标“未校核”；
   - 找不到坐标也可以按名称继续，简报会标明地点未校核。
3. 创建研究 → 研究计划 → **运行真实研究（约束 + 连接）**。
4. 采集完成 → 审校 → **生成简报（真实综合）**：DeepSeek 基于真实卡重写三个选项。
5. 人审 → 发布 → 打开浅色简报。

## 真实检索与综合

- 约束、连接两组任务接 `deepseek_web_search`；每轮约 1–2 分钟。
- 来源 URL 做可达性检查；小红书、公众号、知乎等自动降级为“估算”，并标注“待官方核验”。
- 找不到来源的卡标 `gap`，不进入结论。
- JSON 解析失败会自动再跑一次“证据卡整理器”；搜索阶段空内容会报错，可重试。
- 综合接口单独调用 DeepSeek JSON mode，只用真实卡；每个选项至少引用 2 张卡。
- 综合失败会显示错误，可重试或“用示例建议”。

## 数据与状态

- `src/mock.ts`：示例会话、示例卡、示例建议。
- `server/index.ts`：Hono API、地点解析、DeepSeek、URL 校验、SSE、综合。
- `src/machine.ts`：14 状态机；`src/machine.test.ts` 7 个测试。
- 会话持久化：浏览器 `localStorage`，键 `xiangjiang.studio.sessions.v1`。

## 截图

![A3 采集 · 岳麓山](screenshots/a3-collect.png)

![A3 人审 · 真实综合](screenshots/a3-review.png)

![A3 简报 · 岳麓山](screenshots/a3-brief.png)

## 验收

- `npm run build`：通过（tsc + vite）。
- `npm test`：7 个状态机测试通过。
- 地点解析：岳麓山（已校核）、鹅羊山（名称匹配）、尖山（模型解析，7 秒）。
- 岳麓山真实检索：17 张卡（12 真实 + 5 示例），3 个缺口；三个选项由真实卡综合。
- 综合接口：3 个选项，evidenceIds 均为真实卡。
- 桌面 1440px、窄屏 500px 截图。

## A3 边界

- 地点坐标不是测绘成果；本地地名表只给研究定位，模型解析的坐标标“未校核”。
- 约束、连接真实检索；资源、产品、反馈仍为示例卡；三个选项基于真实卡，但容量/投资仍需可行性研究。
- URL 可达不等于内容真实；自媒体已降级，仍需人审。
- 不接地图、数据库、登录；不做 GIS 坡度/视域计算。

## 下一轮（A4）

- 视觉打磨、移动端细节、错误态与加载态。
- 真实卡与示例卡的边界更清楚；简报导出/打印校验。
- 演示脚本、README、交接说明；仍未并入主应用。
