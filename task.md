# CopyPulse 任务书

文档来源：`docs/PRD.md` 0.1.0（2026-12-09）  
产品：CopyPulse，Binance Futures 公域带单监控  
当前阶段：Phase 0 采集验证；云端操作台已可查看任务和维护交易员清单

这份任务书把 PRD 拆成可以按顺序领取的工程任务。字段语义以真实接口响应为准，参考仓库里的字段描述只作为研究线索。

## 1. 运行位置

项目放在云端仓库里。浏览器打开 `apps/web` 即可查看任务、添加公开 Portfolio ID。交易员清单保存在当前浏览器，采集进程还不会读取它，也不会向 Binance 发请求。

```bash
pnpm install
pnpm --filter @copypulse/web dev
pnpm check
```

采集器校验命令：

```bash
cp traders.example.json traders.json
pnpm --filter @copypulse/collector check -- --config ./traders.json
```

## 2. 执行门禁

按下面的顺序做。上一阶段的验收没有通过，就不开始下一阶段。

| 顺序 | 阶段 | 进入条件 | 完成时用户能看到 |
| --- | --- | --- | --- |
| 0 | 接口验证 / CLI | 现在 | 终端里出现多个交易员的订单变化、耗时和观测延迟 |
| 1 | 可视化监控 | Phase 0 验收通过 | 页面上的交易员、事件流、订单和采集健康状态来自数据库 |
| 2 | 持仓重建与复盘 | Phase 1 可用 | 开平仓是推算结果，并标出可信状态 |
| 3 | 可选自动跟单 | Phase 0–2 稳定后单独立项 | 先 Testnet，风控和用户确认之后才考虑真实下单 |

Phase 3 不在当前实现范围内。跟单必须单独开启，默认不保存交易权限密钥。

## 3. 当前实现

| 能力 | 状态 |
| --- | --- |
| pnpm workspace、Turborepo、TypeScript、ESLint、Prettier、Vitest | 已落地 |
| 标准订单 / 事件 / 交易员配置模型 | 已落地，金额字段是字符串 |
| 环境变量解析，默认轮询间隔 1000ms，并发上限 10 | 已落地 |
| 日志脱敏（密钥、Cookie、Authorization） | 已落地 |
| `order-history` 公开请求的 URL、方法和请求头构造 | 已落地，不发送请求 |
| 订单键、版本摘要、事件去重键 | 纯函数已落地，未接入采集循环 |
| Drizzle 表结构 | 草案已落地，未连接 SQLite，未做迁移 |
| Collector `check` / `dev` / `once` | 只校验配置后退出 |
| 云端操作台 | 可查看任务和维护浏览器内交易员清单 |
| 真实接口采集、延迟报告、事件推送、持仓推算、跟单 | 未开始 |

## 4. 下一步

领取 **P0-2.2**，再做 **P0-2.3**。

用一个公开 Portfolio ID 手动请求 `POST /lead-portfolio/order-history`，把原始响应存成 Fixture，再根据这份响应写字段映射。映射完成前，不把猜测的字段名写进业务判断。

手动请求限制：

- 只打公开接口，不带 Cookie、Token 或账号请求头。
- 不绕过登录、验证码、访问控制或地域限制。
- 不放进 CI。CI 使用 Mock 和 Fixture。
- 保存响应体，不保存请求头里的任何身份信息。

## 5. 任务索引

状态：已完成、部分完成、未开始、阻塞。

| 编号 | 状态 | 任务 |
| --- | --- | --- |
| P0-1.1 | 已完成 | Monorepo 骨架 |
| P0-1.2 | 已完成 | TypeScript、ESLint、Prettier、Vitest |
| P0-1.3 | 已完成 | `.env.example`、`traders.example.json`、README |
| P0-1.4 | 已完成 | `packages/contracts` |
| P0-1.5 | 已完成 | `packages/config` |
| P0-1.6 | 已完成 | `packages/logger` |
| P0-1.7 | 部分完成 | `packages/database` 表结构草案 |
| P0-1.8 | 已完成 | Collector 配置校验命令 |
| P0-2.1 | 部分完成 | 公开 `order-history` 请求构造 |
| P0-2.2 | 未开始 | 发送请求并分类超时、429、5xx、非法 JSON |
| P0-2.3 | 未开始 | 真实 Fixture 与字段映射 |
| P0-2.4 | 未开始 | 解析失败时发出 `PARSER_SCHEMA_CHANGED` |
| P0-3.1 | 部分完成 | 从文件读取多个交易员 |
| P0-3.2 | 未开始 | 有界并发队列 |
| P0-3.3 | 未开始 | 每个交易员独立的轮询状态 |
| P0-3.4 | 未开始 | 间隔、指数退避、抖动、Retry-After |
| P0-3.5 | 未开始 | 重叠窗口，避免翻页漏更新 |
| P0-3.6 | 未开始 | 优雅退出 |
| P0-3.7 | 未开始 | 至少 3 个交易员连续运行 60 分钟 |
| P0-4.1 | 部分完成 | 订单键、版本摘要、去重键 |
| P0-4.2 | 未开始 | 识别新订单和订单更新 |
| P0-4.3 | 未开始 | 事务写入原始响应、订单和事件 |
| P0-4.4 | 未开始 | 分页边界与重复响应测试 |
| P0-5.1 | 未开始 | 终端事件行 |
| P0-5.2 | 未开始 | 耗时分位数和 observedLag |
| P0-5.3 | 未开始 | 60 分钟实测报告 |
| P1-1 | 阻塞 | 交易员 API |
| P1-2 | 阻塞 | 事件、订单、采集状态 API |
| P1-3 | 阻塞 | Socket.IO 推送 |
| P1-4 | 阻塞 | 监控页面接上真实数据 |
| P2-1 | 阻塞 | 持仓推算 |
| P2-2 | 阻塞 | 复盘、筛选、CSV |
| P3-1 | 阻塞 | Testnet 跟单立项 |
| P3-2 | 阻塞 | 风控、幂等和 Kill Switch |

## 6. Phase 0

### P0-1 项目骨架

验收：在仓库根目录执行 `pnpm install`、`pnpm lint`、`pnpm test`、`pnpm typecheck` 都成功。

已完成的范围：

- `apps/collector`、`apps/api`、`apps/web`
- `packages/contracts`、`config`、`logger`、`domain`、`binance-copy`、`database`
- 根脚本 `pnpm check`

P0-1.7 还剩：连接 SQLite、生成迁移、规定原始响应保留期限。放到 P0-4.3，不单独阻塞 P0-2。

### P0-2 Binance Copy Trading Adapter

依赖：P0-1。  
范围：`packages/binance-copy`。Adapter 只做 HTTP、解析和字段映射，不写数据库，不决定业务事件。

P0-2.1 已完成的部分：

- 路径：`/bapi/futures/v1/friendly/future/copy-trade/lead-portfolio/order-history`
- 请求体：`portfolioId`、`pageNumber`、`pageSize`（1–50）
- 请求头只包含 `accept`、`content-type`、`clienttype`、`origin`、`referer`、`user-agent`
- 测试确认没有 Cookie、Authorization、CSRF

P0-2.2 发送与错误分类：

1. 用 undici 或 `fetch` 发送 P0-2.1 的请求，超时使用 `COLLECTOR_REQUEST_TIMEOUT_MS`。
2. 记录 `requestStartedAt`、`responseReceivedAt`、HTTP 状态、耗时。
3. 把超时、429、5xx、网络失败、非法 JSON、空响应分成明确错误码。
4. 429 读取 `Retry-After`。没有这个头时交给调度器做指数退避。
5. 日志不打印请求头和响应里的身份字段。

验收：Mock 覆盖超时、429、500、非法 JSON。无效 Portfolio ID 的真实响应也被记录成 Fixture，并有明确错误，不抛未处理异常。

P0-2.3 字段映射：

1. 手动对至少一个有效公开 Portfolio ID 抓一份原始响应，存入 `packages/binance-copy/fixtures/`。
2. 用这份 Fixture 确定记录列表的位置，以及订单 ID、交易对、方向、状态、数量、价格、更新时间的真实字段名。
3. 映射成 `PublicTraderOrder`。缺失字段保持 `null`。
4. 数量、价格、盈亏保持字符串。
5. 找不到稳定 `orderId` 时走 fallback，并标记低可信度。

验收：Fixture 测试能映射出标准订单。换一个字段名时解析失败并保留原始 JSON。

P0-2.4 Schema 告警：

- 解析失败发出 `PARSER_SCHEMA_CHANGED`。
- 原始响应仍然保存。
- 不允许静默丢弃。

### P0-3 多交易员调度

依赖：P0-2.2。  
范围：`apps/collector`。

每个交易员独立维护 `nextPollAt`、`lastSuccessAt`、`lastSeenOrderTime`。

1. P0-3.1：继续使用 `traders.json`。单交易员的 `pollIntervalMs` 在调度器里生效。CLI 里该项目前只被接受，尚未生效。
2. P0-3.2：有界并发，默认 `COLLECTOR_MAX_CONCURRENCY=3`，不超过 10，直到限额实测允许提高。
3. P0-3.3：一个交易员失败、超时或 429 时，其他交易员继续。
4. P0-3.4：失败使用指数退避加随机抖动。429 遵守 `Retry-After`。成功但无变化时可以逐步放宽间隔。出现新记录时可以提高该交易员优先级，同时遵守总请求预算。
5. P0-3.5：重复拉取最新分页或使用重叠时间窗口。`pageNumber=1` 不是完整历史。历史补采另走低频任务。
6. P0-3.6：SIGINT / SIGTERM 时停止领取新请求，等待在途请求，然后退出。
7. P0-3.7：至少 3 个不同公开交易员连续运行 60 分钟。进程不因未处理异常退出。

默认间隔 1000ms。这是期望调度间隔，不代表 Binance 每秒都有新数据。限额确认前，不把默认值改得更短。

### P0-4 订单变化检测

依赖：P0-2.3 和 P0-3 的单次拉取。  
范围：`packages/domain`、`packages/database`、`apps/collector`。

已有纯函数：

- 订单键：`source + traderId + orderId`
- 版本摘要：状态、价格、委托数量、已成交数量、均价、已实现盈亏、更新时间
- 事件去重键：`traderId + orderId + updatedAt + eventType`
- 没有稳定 `orderId` 时，去重键标记为 `fallback`

尚未完成：

1. 同一响应重复处理不产生第二条事件。
2. 同一订单的状态、成交数量或更新时间变化时输出 `ORDER_UPDATED`。新订单输出 `ORDER_DISCOVERED`。
3. 能区分部分成交和完全成交时，再输出 `ORDER_PARTIALLY_FILLED` / `ORDER_FILLED`。字段不足以判断时保持未知，不猜测。
4. 订单 upsert 和事件写入放在同一个 SQLite 事务里。唯一约束是 `trader_id + source_order_id` 和 `dedupe_key`。
5. 用重叠分页 Fixture 证明边界上的更新不会被游标跳过。
6. 原始响应按保留期限清理，避免数据库无限增长。

持仓类事件 `POSITION_*_INFERRED` 留到 Phase 2。Phase 0 不输出它们。

### P0-5 CLI 与性能报告

依赖：P0-4。  
范围：`apps/collector`、`docs/` 下的实测记录。

终端使用单行文本，时间用 UTC。示例：

```text
[13:10:01.125Z] [INFO] trader=Trader-A poll=success duration=183ms records=20
[13:10:01.312Z] [NEW_ORDER] trader=Trader-A symbol=BTCUSDT side=BUY qty=0.015 price=96500 orderId=123
[13:10:01.313Z] [METRIC] trader=Trader-A observedLag=742ms processing=2ms
```

字段必须来自实际响应。没有的字段不显示，不补假值。

指标分开报告，不能合成一个“实时延迟”：

| 指标 | 定义 |
| --- | --- |
| `requestDurationMs` | 响应收完时间减请求开始时间 |
| `detectProcessingMs` | 事件发布完成时间减响应收完时间 |
| `observedLagMs` | 本地首次发现时间减上游订单时间 |

`observedLagMs` 包含时钟偏差和上游更新延迟。启动时记录本机与可信时间源的偏差。内部时间全部使用 UTC。

本地性能目标：响应收到后 100ms 内完成标准化、去重和终端输出。这不是上游可见延迟的承诺。

验收命令：

```bash
pnpm --filter @copypulse/collector check
pnpm --filter @copypulse/collector dev -- --config ./traders.json
pnpm --filter @copypulse/collector once -- --config ./traders.json
```

还要支持 `--log-level`、`--poll-interval`、`--max-concurrency`、`--json`。这些参数已经能解析；轮询行为仍未实现。

P0-5.3 交付一份 60 分钟记录，至少包含 3 个交易员，并保留 5 个和 10 个交易员的压测记录模板。报告写明：

- 本地轮询间隔
- 请求耗时 P50 / P95 / P99
- 首次可见后的检测耗时
- observedLag 的分位数
- 重复事件、可疑漏单、429 和进程异常
- 上游可见延迟测不到的部分

Phase 0 完成标准：一条命令持续监控多个 Portfolio ID，终端能看到订单变化、来源字段、耗时和观测延迟；重复数据不重复打印；失败、限流和字段变化都能看出来；结束后能用日志和原始响应复查。

## 7. Phase 1

阻塞条件：P0-5.3 的实测报告通过。

Web 只调用本项目 API 和 Socket.IO，不直接请求 Binance。当前操作台里的交易员清单是浏览器本地数据，Phase 1 要换成 API 和 SQLite，不能把两套数据假装成同一份。

| 编号 | 范围 | 验收 |
| --- | --- | --- |
| P1-1 | `GET/POST /api/traders`，`PATCH/DELETE /api/traders/:id`，`POST /api/traders/:id/test` | 能增改启停和删除。删除前确认。测试接口只打一次公开请求 |
| P1-2 | `GET /api/events`、`GET /api/orders`、`GET /api/collector/status`、`GET /api/collector/metrics` | 分页、按交易员、交易对、时间和事件类型筛选 |
| P1-3 | Collector 写库，API 经事件或 Outbox 用 Socket.IO 推送 | 新事件到达页面。单实例锁，避免两个 Collector 监控同一个交易员 |
| P1-4 | 总览、交易员、实时事件、订单四个页面 | 展示启用数、运行状态、最近成功时间、1 分钟成功率、P50/P95、最近事件数。事件同时用文字标类型。订单区分委托数量和已成交数量。原始 JSON 可展开 |

本地启动方式是一个开发脚本同时拉起 API、Collector 和 Web。

## 8. Phase 2

阻塞条件：Phase 1 的事件和订单可以复查。

| 编号 | 任务 | 验收 |
| --- | --- | --- |
| P2-1 | 按 `traderId + symbol + positionSide` 用已成交数量推算 LONG / SHORT / BOTH | 只累计可确认的成交量。部分成交不把委托数量算进仓位。数据断层标记 `UNVERIFIED`。页面写明“本地推算” |
| P2-2 | 识别开仓、加仓、减仓、平仓、反手，并关联同一轮交易 | 方向冲突或起点不完整时结果为 `UNKNOWN` |
| P2-3 | 可用时用 `position-history` 校验，不把它当实时持仓 | 校验差异可见 |
| P2-4 | K 线复盘、CSV、按交易员 / 交易对 / 时间筛选、历史补采和完整性检查 | 导出的数量和价格仍是十进制字符串 |

`position-history` 和 `transfer-history` 都不是实时持仓源。资金划转 Phase 2 仍不采集。

## 9. Phase 3

阻塞条件：Phase 0–2 稳定，并且单独确认要做跟单。当前任务书只保留门禁，不实现下单。

| 编号 | 门禁 |
| --- | --- |
| P3-1 | 密钥只进后端，用系统密钥或 KMS 加密。前端不能读 Secret。默认无提现权限，建议 IP 白名单。交易权限默认关闭 |
| P3-2 | 先 Binance Futures Testnet 或模拟模式。用户按交易员显式开启 |
| P3-3 | 下单前检查余额、精度、最小下单量、持仓模式、交易对白名单、最大仓位、最大杠杆、单笔风险、每日亏损、最大同时持仓数 |
| P3-4 | 全局 Kill Switch。信号、风控决定、请求参数、交易所响应和最终状态全部留审计记录 |
| P3-5 | 幂等键加订单状态核对。重复的监控事件不能重复下单 |

## 10. 测试

### 单元测试

- 字段映射和可选字段缺失
- 订单主键、版本变化、重复响应
- 状态转换，以及 `BOTH` / `LONG` / `SHORT`
- 未知状态不强行分类
- 金额字符串拒绝 JavaScript number

### 集成测试

- Adapter 的超时、429、5xx、非法 JSON
- 多交易员并发时单个失败不影响其他任务
- SQLite 事务和唯一约束
- Collector 重启后的状态恢复
- Socket.IO 推送

### 手动冒烟

- 使用真实公开 Portfolio ID
- 记录测试时间和响应摘要
- 受请求预算限制
- 不进入 CI 的常规高频任务

## 11. 必须用真实响应回答

下面这些问题在 P0-2.3 和 P0-5.3 关闭。关闭前不写死结论。

| 问题 | 影响的任务 |
| --- | --- |
| `order-history` 返回的是订单、成交，还是合并操作记录？ | P0-2.3、P0-4.2 |
| `orderId` 是否稳定？更新时哪些字段变化？ | P0-4.1、P0-4.2 |
| 最新记录是否总在第一页？排序是否稳定？ | P0-3.5、P0-4.4 |
| 3、5、10 个交易员按 1 秒期望间隔会不会 429？ | P0-3.4、P0-5.3 |
| `orderUpdateTime` 是下单、最后更新，还是最后成交？ | P0-5.2 |
| PUBLIC / SIGNAL、隐藏持仓是否都能返回记录？ | P0-2.3、P0-5.3 |
| 部分成交是否会多次更新同一条记录？ | P0-4.2 |

## 12. 风险与对应任务

| 风险 | 处理任务 |
| --- | --- |
| 网页接口路径或字段变化 | P0-2.4，Fixture 和 Adapter 隔离 |
| 上游延迟不受本项目控制 | P0-5.2，分开报告四类时间 |
| 多交易员触发限流 | P0-3.2、P0-3.4 |
| 分页截断造成漏记 | P0-3.5、P0-4.4 |
| 未公开交易无法获取 | 报告数据边界，不补造记录 |
| 订单语义不足以推算持仓 | Phase 2 才做，事实和推算分开 |
| 时钟偏差扭曲延迟 | P0-5.2 记录时钟偏差，内部使用 UTC |
| 第三方 WebSocket 看起来像实时，源数据仍可能滞后 | MVP 不接入。以后若对照，单独测量端到端延迟 |

第三方服务 Kopyon 只作为备选对照，不进入当前依赖。官方 Futures API 和 User Data Stream 只代表密钥所属账户，不能订阅其他交易员的私有成交。

## 13. 模块边界

| 模块 | 负责 | 不负责 |
| --- | --- | --- |
| `packages/binance-copy` | 公开 HTTP、解析、映射 | 数据库、事件去重、调度 |
| `packages/domain` | 版本比较、事件分类、以后的持仓推算 | Binance SDK |
| `packages/database` | 原始响应、订单、事件、交易员、指标 | 请求 Binance |
| `apps/collector` | 调度、差异、调用领域层和仓储 | 页面 |
| `apps/api` | CRUD、查询、健康状态、Socket.IO | 直接刮页面 |
| `apps/web` | 展示和操作本项目数据 | 浏览器直接请求 Binance |

当前 `apps/web` 是云端操作台：任务状态写在前端数据里，交易员清单在浏览器本地。它还不是 Phase 1 的监控台。
