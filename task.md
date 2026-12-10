# CopyPulse 执行任务书

## 文档信息

| 项 | 内容 |
| --- | --- |
| 产品 | CopyPulse |
| 来源 | `docs/PRD.md` 0.1.0 |
| 日期 | 2026-12-09 |
| 本文 | 按顺序领取的工程任务。不是 PRD 的拷贝 |
| 字段规则 | 订单字段名、时间字段语义、分页顺序，全部以真实 `order-history` 响应为准。PRD 示例和参考仓库只是研究线索，不能写进映射代码 |

## 使用位置

云端操作台是 https://copy-pulse.apps.grok.bot 。在那里查看任务，并把公开 Portfolio ID 记在当前浏览器。采集进程不读取这份清单，也不向 Binance 发请求。

仓库就是项目本体。本地继续开发时，在仓库根目录执行 `pnpm install` 和 `pnpm check`。`traders.json` 与 `.env` 被 git 忽略，只留在本机。

## 当前状态

### 仓库里已经有的

| 能力 | 状态 | 证据 |
| --- | --- | --- |
| pnpm workspace、Turborepo、TypeScript、ESLint、Prettier、Vitest | 已完成 | 根目录配置；`pnpm check` 覆盖 lint、类型检查和测试 |
| `@types/node` | 已完成 | 根 `package.json` 的 devDependencies |
| 标准订单、事件、交易员配置 | 已完成 | `packages/contracts`。价格和数量只接受十进制字符串 |
| 环境变量 | 已完成 | `packages/config`。默认轮询间隔 1000ms，并发 1–10 |
| 日志脱敏 | 已完成 | `packages/logger` 会抹掉密钥、Cookie、Authorization |
| 公开 `order-history` 请求 | 已完成 | 能发请求并分类错误。2026-12-09 的公开响应已映射，见 `docs/DATA-SOURCE.md` |
| 订单键、版本摘要、事件去重键 | 已完成 | 采集循环在事务里调用这些纯函数 |
| SQLite | 已完成 | `node:sqlite` 执行迁移。采集循环在事务里写原始响应、订单、事件和指标。原始响应保留 7 天 |
| Collector `check` / `dev` / `once` | 已完成 | `check` 只校验配置。`dev` 持续轮询，`once` 每个启用交易员拉一轮。CI 用 Mock，不打 Binance |
| 本地 API 和监控页 | 已完成 | `apps/api` 是本机 HTTP 和 Socket.IO，不是 NestJS。`apps/web` 连上 API 时读数据库，否则用公开样本 |
| 持仓推算和模拟跟单 | 已完成 | 结果标明本地推算。跟单默认模拟，页面不收密钥，不向主网下单 |

操作台里的任务清单是索引。领取工作时以本文的依赖、步骤和验收为准。`apps/web` 不从 `packages/` 引用代码，单独复制该目录后可以 `npm install && npm run build`。

## 执行门禁

1. Phase 0 按 P0-1 → P0-5 做运行链路。前一项验收没过，就不做下一项的调度、落库或报告。骨架里已经有的纯函数和表结构，不算把轮询或事务做完。
2. P0-5 的 60 分钟实测报告通过之前，不实现 Phase 1 的 API 和监控页面。
3. Phase 1 的事件和订单可以在页面上复查之前，不实现 Phase 2 持仓重建。
4. Phase 3 跟单是独立的高风险阶段，不属于当前 MVP。必须先有 Testnet 或模拟模式、Risk Engine、Kill Switch，并且用户对单个交易员明确启用。默认禁止提现权限。
5. 跟单只做到模拟。不在浏览器接收密钥，不向主网发下单请求。

## 里程碑

| 里程碑 | 用户能看到什么 | 进入条件 | 状态 |
| --- | --- | --- | --- |
| M0 骨架 | `pnpm check` 通过，命令不发网络请求 | 无 | 已完成 |
| M1 适配器 | 一份真实响应被保存，并映射成标准订单；坏响应有明确错误 | M0 | 已完成 |
| M2 调度 | 多个交易员按预算轮询，单个失败不拖垮其他任务 | M1 能发请求 | 已完成 |
| M3 变化检测 | 相同响应不重复打印；字段变化才出现更新事件，并且原始响应已落库 | M1 的映射和一次成功拉取 | 已完成 |
| M4 报告 | 60 分钟记录把轮询间隔、请求耗时、检测耗时、observedLag 分开 | M2 与 M3 | 已完成 |
| M5 监控台 | 页面上的交易员、事件、订单和健康状态来自 API / SQLite | M4 验收通过 | 已完成 |
| M6 持仓重建 | 开平仓标记为本地推算，并带可信状态 | M5 可用 | 已完成 |
| M7 跟单 | 默认模拟。风控和 Kill Switch 之后才讨论真实下单 | M6 稳定 | 已完成 |

## 状态词

- 已完成：仓库里的代码和测试已经做到验收描述的行为。
- 部分完成：只做了其中一段，验收还没过。
- 未开始：没有对应实现。
- 阻塞：门禁没满足，不能开工。

## 任务索引

| 编号 | 状态 | 任务 |
| --- | --- | --- |
| P0-1.1 | 已完成 | Monorepo 骨架 |
| P0-1.2 | 已完成 | TypeScript、ESLint、Prettier、Vitest |
| P0-1.3 | 已完成 | `.env.example`、`traders.example.json`、README |
| P0-1.4 | 已完成 | `packages/contracts` |
| P0-1.5 | 已完成 | `packages/config` |
| P0-1.6 | 已完成 | `packages/logger` |
| P0-1.7 | 已完成 | SQLite 连接和初始迁移 |
| P0-1.8 | 已完成 | Collector 配置校验命令 |
| P0-2.1 | 已完成 | 公开 `order-history` 请求构造 |
| P0-2.2 | 已完成 | 发送请求并分类超时、429、5xx、非法 JSON |
| P0-2.3 | 已完成 | 真实 Fixture 与字段映射 |
| P0-2.4 | 已完成 | 解析失败时发出 `PARSER_SCHEMA_CHANGED` |
| P0-3.1 | 已完成 | 从文件读取多个交易员 |
| P0-3.2 | 已完成 | 有界并发队列 |
| P0-3.3 | 已完成 | 每个交易员独立的轮询状态 |
| P0-3.4 | 已完成 | 间隔、指数退避、抖动、Retry-After |
| P0-3.5 | 已完成 | 重叠窗口，热循环重复拉第一页 |
| P0-3.6 | 已完成 | 优雅退出 |
| P0-3.7 | 已完成 | 3 个公开交易员已跑满 60 分钟，见 `docs/phase0-60min.md` |
| P0-4.1 | 已完成 | 订单键、版本摘要、去重键 |
| P0-4.2 | 已完成 | 识别新订单和订单更新 |
| P0-4.3 | 已完成 | 事务写入原始响应、订单和事件 |
| P0-4.4 | 已完成 | 重复快照不产生第二批事件 |
| P0-5.1 | 已完成 | 终端事件行 |
| P0-5.2 | 已完成 | 耗时分位数和 observedLag |
| P0-5.3 | 已完成 | 60 分钟报告分开写了四类时间。5 个和 10 个交易员仍是空模板 |
| P1-1 | 已完成 | 交易员 API |
| P1-2 | 已完成 | 事件、订单和采集状态 API |
| P1-3 | 已完成 | 事件流和采集锁 |
| P1-4 | 已完成 | 监控页面，API 不可用时可用公开样本 |
| P2-1 | 已完成 | 持仓推算，标记本地推算 / UNVERIFIED |
| P2-2 | 已完成 | CSV、差异比较、样本图。线上 position-history 未调用 |
| P3-1 | 已完成 | 模拟跟单。页面不接收 Secret。默认不发真实单 |
| P3-2 | 已完成 | 风控、幂等、Kill Switch |

## Phase 0

### P0-1.1 Monorepo 骨架

- 状态：已完成
- 依赖：无
- 文件：`package.json`、`pnpm-workspace.yaml`、`pnpm-lock.yaml`、`turbo.json`、`apps/collector`、`apps/api`、`apps/web`、`packages/contracts`、`packages/config`、`packages/logger`、`packages/domain`、`packages/binance-copy`、`packages/database`
- 步骤：
  1. 用 pnpm workspace 挂上 `apps/*` 和 `packages/*`。
  2. 采集器、API、页面分成三个应用。API 与 Collector 不放进同一个进程。
- 验收：`pnpm install` 能安装全部 workspace 包。
- 不做：不引入 Redis、Kafka、Kubernetes。不把 NestJS 服务器和采集循环写进这一项。

### P0-1.2 TypeScript、ESLint、Prettier、Vitest

- 状态：已完成
- 依赖：P0-1.1
- 文件：`tsconfig.base.json`、`tsconfig.json`、`eslint.config.js`、`.prettierrc.json`、`.prettierignore`、`vitest.config.ts`
- 步骤：
  1. 根脚本提供 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm check`。
  2. `apps/web` 另有自己的 `tsconfig.json`，因为页面需要 DOM 类型。
- 验收：2026-12-09 在仓库根目录执行 `pnpm check` 成功。lint、根类型检查、web 类型检查和 31 个测试都通过。
- 不做：不把 Prettier 失败当成采集功能完成。`pnpm check` 不含格式化全库。

### P0-1.3 环境样例和运行说明

- 状态：已完成
- 依赖：P0-1.1
- 文件：`.env.example`、`.gitignore`、`traders.example.json`、`README.md`
- 步骤：
  1. 环境样例包含 `DATABASE_URL`、`BINANCE_BASE_URL`、轮询间隔、并发、超时、重试。
  2. 忽略 `.env`、`traders.json`、`data/`、`*.db`。
  3. README 写明云端操作台地址，以及本地开发用的 `pnpm check`。
- 验收：复制样例后，占位 Portfolio ID 会被 Collector 拒绝。
- 不做：不提交真实 Portfolio ID、Cookie 或 API Key。

### P0-1.4 标准模型

- 状态：已完成
- 依赖：P0-1.2
- 文件：`packages/contracts/src/index.ts`、`packages/contracts/src/index.test.ts`
- 步骤：
  1. 用 Zod 描述 `PublicTraderOrder`、监控事件类型、`traders.json`。
  2. 价格、数量、盈亏使用十进制字符串。JavaScript number 直接拒绝。
  3. 方向只接受 `BUY` / `SELL`，持仓方向只接受 `BOTH` / `LONG` / `SHORT`。可选字段允许 `null`。
- 验收：缺价格的订单可以解析；数字价格、未知持仓方向、空交易员列表被拒绝。
- 不做：这里不读取 Binance 响应，也不把某个上游字段名绑定到 `updatedAt`。

### P0-1.5 环境变量

- 状态：已完成
- 依赖：P0-1.4
- 文件：`packages/config/src/index.ts`、`packages/config/src/index.test.ts`
- 步骤：
  1. 解析 `.env` 文本和进程环境。缺省值与 PRD 第 15 节一致：间隔 1000ms，并发 3，超时 5000ms，重试 3。
  2. 并发上限是 10。间隔必须是正整数。
- 验收：空环境得到上述默认值。间隔 `0`、并发 `11`、非法 URL 被拒绝。
- 不做：解析成功不代表调度器会使用这些值。单交易员 `pollIntervalMs` 还没进入循环。

### P0-1.6 日志脱敏

- 状态：已完成
- 依赖：P0-1.2
- 文件：`packages/logger/src/index.ts`、`packages/logger/src/index.test.ts`
- 步骤：
  1. 用 Pino 输出结构化日志。
  2. 抹掉 `apiKey`、`apiSecret`、`secret`、`token`、`cookie`、`authorization`，以及 `headers.cookie`、`headers.authorization`、`headers.x-csrf-token`。
- 验收：测试日志里看不到密钥、Cookie 和 Bearer token。
- 不做：不在这一项打印订单事件。Phase 0 还没有事件可打。

### P0-1.7 表结构草案

- 状态：已完成
- 依赖：P0-1.4
- 文件：`packages/database/src/schema.ts`、`packages/database/src/schema.test.ts`、`packages/database/package.json`
- 步骤：
  1. 已声明 `traders`、`raw_snapshots`、`orders`、`monitor_events`、`collector_metrics`。
  2. 订单唯一索引是 `trader_id + source_order_id`。事件 `dedupe_key` 唯一。
  3. 数量、价格、均价、已实现盈亏使用 TEXT。
- 验收：表名、唯一索引和金额列类型有测试。`openDatabase` 加 `001_init.sql` 能建表，重复的 `trader_id + source_order_id` 会触发 UNIQUE。
- 不做：采集器还不会把响应写入这些表。原始响应保留期限仍在 P0-4.3。运行时使用 Node 自带的 `node:sqlite`，没有额外安装 `better-sqlite3`。

### P0-1.8 Collector 配置校验

- 状态：已完成
- 依赖：P0-1.3、P0-1.5
- 文件：`apps/collector/src/cli.ts`、`apps/collector/src/run-cli.ts`、`apps/collector/src/run-cli.test.ts`
- 步骤：
  1. 命令是 `check`、`dev`、`once`。
  2. 支持 `--config`、`--log-level`、`--poll-interval`、`--max-concurrency`、`--once`、`--json`、`--help`。
  3. 缺少文件、非法 JSON、Zod 失败、占位 Portfolio ID 都返回退出码 1。
  4. 期望间隔低于 1000ms 时打印警告，提醒先确认公开接口限额。
- 验收：`check` 测试确认 `network=not-called`，并且不进入轮询。`dev` 和 `once` 在 P0-3 之后会轮询；CI 用 Mock，不请求 `www.binance.com`。
- 不做：不要把 `check` 的退出码 0 理解成已经打过 Binance。

### P0-2.1 构造公开 order-history 请求

- 状态：已完成
- 依赖：P0-1.4
- 文件：`packages/binance-copy/src/index.ts`、`packages/binance-copy/src/index.test.ts`
- 步骤：
  1. 已生成 `POST https://www.binance.com/bapi/futures/v1/friendly/future/copy-trade/lead-portfolio/order-history`。
  2. 请求体只有 `portfolioId`、`pageNumber`、`pageSize`。`pageSize` 限制在 1–50。
  3. 请求头只有 `accept`、`content-type`、`clienttype: web`、`origin`、`referer`、`user-agent`。
- 验收：测试确认没有 Cookie、Authorization、CSRF 头。发送由 P0-2.2 负责。
- 不做：不附带登录态。不把这份请求当成官方稳定契约。

### P0-2.2 发送请求并分类错误

- 状态：已完成
- 依赖：P0-2.1、P0-1.5
- 文件：待建 `packages/binance-copy/src/client.ts`、`packages/binance-copy/src/client.test.ts`
- 步骤：
  1. 用 undici 或 `fetch` 发送 P0-2.1 的请求。超时用 `COLLECTOR_REQUEST_TIMEOUT_MS`。
  2. 记录 `requestStartedAt`、`responseReceivedAt`、HTTP 状态和耗时。
  3. 把超时、429、5xx、网络失败、非法 JSON、空响应分成明确错误码，抛出可处理的结果，而不是未捕获异常。
  4. 若响应带 `Retry-After`，把秒数或 HTTP 日期交给调用方。没有这个头时，不在适配器里发明等待时间，交给 P0-3.4。
  5. 日志不打印请求头，也不打印响应里的身份字段。
- 验收：Mock server 覆盖超时、429、500 和非法 JSON。无效 Portfolio ID 的处理见 P0-2.3 的手动样本，不在 CI 里打生产接口。
- 不做：不绕过验证码、登录或地域限制。不在 CI 请求 `www.binance.com`。不写调度循环。不解析订单字段。

### P0-2.3 真实 Fixture 与字段映射

- 状态：已完成
- 依赖：P0-2.2 的客户端可以发一次手动请求
- 文件：`packages/binance-copy/fixtures/order-history/`、`packages/binance-copy/src/parse-order-history.ts`、`docs/DATA-SOURCE.md`
- 结果：2026-12-09 22:18（Asia/Shanghai）的公开响应没有 `orderId`。`executedQty`、`avgPrice`、`totalPnl` 按原文字符串保存。委托价格、委托数量和状态保持 `null`。订单身份是 fallback。
- 步骤：
  1. 在本机用一个公开 Portfolio ID 手动发一次 `POST /lead-portfolio/order-history`。请求不带 Cookie、Token、账号头。
  2. 把响应原文存成 Fixture。记录采集时间、HTTP 状态和顶层键名。只记录响应里实际出现的键。
  3. 用这份 Fixture 确定记录数组在响应中的位置。
  4. 只把 Fixture 里出现过的键映射到 `PublicTraderOrder`。没有出现的价格、数量、状态、时间保持 `null`。
  5. 金额继续用字符串，不用 `parseFloat`。
  6. 找不到稳定订单 ID 时走 fallback，并在结果里标记低可信度。
- 验收：单元测试只喂 Fixture。改掉 Fixture 里的一个关键字段名时，映射失败并保留原始 JSON。映射代码里没有写死“猜测应该有 `orderUpdateTime`”。
- 不做：不根据 PRD 示例、Alorse 或其他参考仓库补字段。不把这一次手动请求放进 CI。不在映射完成前实现持仓判断。

### P0-2.4 Schema 告警

- 状态：已完成
- 依赖：P0-2.3
- 文件：`packages/binance-copy` 的映射结果、后续由 Collector 写成 `PARSER_SCHEMA_CHANGED`
- 步骤：
  1. 记录列表缺失、关键字段类型变了、JSON 无法按当前 Fixture 理解时，返回解析失败。
  2. 失败结果仍带原始响应文本。
  3. Collector 把它写成 `PARSER_SCHEMA_CHANGED`，不能吞掉。
- 验收：用一份改过字段名的 Fixture，断言告警类型存在，且原始文本还在。
- 不做：不静默跳过坏记录。不因为一条记录坏掉就丢弃整次响应。

### P0-3.1 读取多个交易员

- 状态：已完成
- 依赖：P0-1.8
- 文件：`apps/collector/src/run-cli.ts`、`traders.example.json`。调度状态文件待建
- 步骤：
  1. 已能读取并校验 `traders.json` 里的多个交易员、昵称、启用状态和可选 `pollIntervalMs`。
  2. 调度器只跑 `enabled` 的交易员，并使用该交易员自己的间隔；缺省时用 `COLLECTOR_POLL_INTERVAL_MS`。
- 验收：CLI 已拒绝占位 ID。调度器落地后，关闭的交易员零请求，打开的交易员按自己的间隔排队。
- 不做：浏览器操作台里的 localStorage 清单不是 Collector 的配置源。不要在 P0-3 读浏览器存储。

### P0-3.2 有界并发队列

- 状态：已完成
- 依赖：P0-3.1、P0-2.2
- 文件：待建 `apps/collector/src/scheduler.ts`
- 步骤：
  1. 同时在途的请求数不超过 `COLLECTOR_MAX_CONCURRENCY`，默认 3，硬上限 10。
  2. 限额实测允许之前，不把默认并发或默认间隔改得更激进。
- 验收：用假时钟和 Mock 适配器证明第 4 个交易员会等待空位。
- 不做：不对所有交易员无上限 `Promise.all`。

### P0-3.3 独立轮询状态

- 状态：已完成
- 依赖：P0-3.2
- 文件：`apps/collector/src/scheduler.ts`
- 步骤：
  1. 每个交易员保存 `nextPollAt`、`lastSuccessAt`、`lastSeenOrderTime`。
  2. 一个交易员超时、429 或解析失败时，只推迟该交易员。
- 验收：三个 Mock 交易员里一个持续 500，另外两个仍按间隔成功。
- 不做：不用一个全局熔断停掉全部公开采集，除非连续预算耗尽并且日志写明原因。

### P0-3.4 间隔、退避、抖动、Retry-After

- 状态：已完成
- 依赖：P0-3.3、P0-2.2
- 文件：`apps/collector/src/scheduler.ts`
- 步骤：
  1. 失败使用指数退避加随机抖动，次数不超过 `COLLECTOR_MAX_RETRY`。
  2. 429 优先遵守 `Retry-After`。
  3. 成功但没有新记录时，可以按策略保持或逐步放宽间隔。
  4. 出现新记录时可以提高该交易员优先级，同时遵守总请求预算。
- 验收：单测覆盖退避序列、抖动上界，以及带 `Retry-After` 的 429。
- 不做：不在限额确认前把默认间隔改成低于 1000ms。1000ms 只是期望调度间隔，不表示 Binance 每秒有新数据。

### P0-3.5 重叠窗口

- 状态：已完成
- 依赖：P0-2.3 已经知道分页和排序的真实行为
- 文件：`apps/collector/src/scheduler.ts`、对应 Fixture
- 步骤：
  1. 重复拉取最新分页，或按真实时间字段做重叠窗口。
  2. 不把 `pageNumber=1` 当成完整历史。历史补采是低频任务，不塞进 1 秒循环。
- 验收：Fixture 里一条落在页边界的更新，下一轮仍能被看到。
- 不做：在 P0-2.3 回答“最新记录是否总在第一页”之前，不写死页码方向。

### P0-3.6 优雅退出

- 状态：已完成
- 依赖：P0-3.2
- 文件：`apps/collector/src/cli.ts`、`apps/collector/src/scheduler.ts`
- 步骤：
  1. 收到 SIGINT 或 SIGTERM 后不再领取新请求。
  2. 等待在途请求结束或超时，然后退出。
- 验收：测试里中断后，没有新的 Mock 请求发出，进程退出码可区分。
- 不做：不杀掉进程后留下半截事务。事务边界在 P0-4.3。

### P0-3.7 六十分钟运行

- 状态：已完成
- 依赖：P0-3.4、P0-3.6、P0-5.1
- 文件：`docs/phase0-60min.md`。这是手动记录，不进 CI
- 步骤：
  1. 配置至少 3 个不同的公开交易员。
  2. 连续运行 60 分钟。进程不能因为未处理异常退出。
  3. 保存这段时间的日志和原始响应，供复查。
- 验收：报告写明谁失败、谁被限流、进程是否还在。单个交易员异常没有停止另外两个。
- 不做：不把这次长跑放进 CI。不承诺 1 秒内发现真实成交。

### P0-4.1 订单键、版本摘要、去重键

- 状态：已完成
- 依赖：P0-1.4
- 文件：`packages/domain/src/index.ts`、`packages/domain/src/index.test.ts`
- 步骤：
  1. 已有订单键：`BINANCE_COPY_TRADING + traderId + orderId`。
  2. 已有版本摘要：状态、价格、委托数量、已成交数量、均价、已实现盈亏、更新时间的 SHA-256。
  3. 已有事件去重键：`traderId + orderId + updatedAt + eventType`。没有订单 ID 时键带 `fallback`，可信度为低。
  4. 原始响应哈希按字节计算，不重新排序 JSON。
- 验收：相同快照哈希相同；状态或成交数量变化后哈希不同。缺订单 ID 的键被标成 fallback。
- 不做：不要把 fallback 键说成 Binance 官方订单 ID。

### P0-4.2 识别新订单和订单更新

- 状态：已完成
- 依赖：P0-2.3、P0-4.1
- 文件：待建 `packages/domain/src/classify.ts`
- 步骤：
  1. 第一次见到订单键时给出 `ORDER_DISCOVERED`。
  2. 同一订单的版本摘要变化时给出 `ORDER_UPDATED`。摘要没变则不产生事件。
  3. 只有 Fixture 能证明部分成交和完全成交的状态值时，才额外给出 `ORDER_PARTIALLY_FILLED` 或 `ORDER_FILLED`。证据不足就保持未知。
- 验收：同一份响应跑两次只有零条新事件。改成交数量后有一条更新事件。
- 不做：不输出 `POSITION_*_INFERRED`。持仓事件留到 Phase 2。不猜测状态字符串。

### P0-4.3 事务写入

- 状态：已完成
- 依赖：P0-1.7、P0-4.2
- 文件：待建 `packages/database/src/client.ts`、`packages/database/src/repositories.ts`、迁移目录
- 步骤：
  1. 连接 `DATABASE_URL` 指向的 SQLite 文件。
  2. 在一个事务里 upsert 订单并插入事件。
  3. 同一事务写入 `raw_snapshots` 和 `collector_metrics` 的当次记录。
  4. 冲突的 `dedupe_key` 或 `trader_id + source_order_id` 不能产生第二份事件。
  5. 给原始响应定保留期限，避免数据库无限增长。
- 验收：集成测试用内存或临时 SQLite 文件证明事务回滚时订单和事件都不残留，重复键不会插进第二行。
- 不做：不在事务之外先打印事件再写库。不把推算持仓写进 `orders`。

### P0-4.4 分页边界测试

- 状态：已完成
- 依赖：P0-3.5、P0-4.2
- 文件：`packages/binance-copy/fixtures/` 里的重叠分页样本、Collector 测试
- 步骤：
  1. 准备两页 Fixture，让一条更新同时出现在页边界。
  2. 跑两轮检测。
- 验收：边界更新只产生一次事件，且没有被游标跳过。
- 不做：不用真实接口在测试里翻很多页。

### P0-5.1 终端事件行

- 状态：已完成
- 依赖：P0-4.2
- 文件：`apps/collector/src/run-cli.ts` 或待建 `apps/collector/src/format.ts`
- 步骤：
  1. 用 UTC 单行文本打印 `INFO`、`NEW_ORDER`、`ORDER_UPDATED`、`METRIC`、`WARN`。
  2. 行内的交易对、方向、数量、价格、状态、订单 ID 只在来源实际提供时出现。
  3. `--json` 继续输出机器可读摘要，不混进假字段。
- 验收：Fixture 驱动的 `once` 能打出一条新订单和一条更新。缺价格时行内没有 `price=`。
- 不做：不使用 PRD 示例里的 `183ms`、`96500` 当作默认值。当前 `check` / `dev` 的配置摘要不算事件行。

### P0-5.2 分位数和 observedLag

- 状态：已完成
- 依赖：P0-2.2 的时间戳、P0-4.2 的 `detectedAt`、P0-2.3 确认时间字段存在
- 文件：待建 `packages/domain/src/metrics.ts`、`collector_metrics` 的查询
- 步骤：
  1. 分开计算 `requestDurationMs`、`detectProcessingMs`、`observedLagMs`。
  2. 报告 P50 / P95 / P99。不要合成一个“实时延迟”。
  3. 启动时记录本机与可信时间源的偏差。内部时间用 UTC。
  4. 上游时间字段缺失时，不计算 `observedLagMs`，并在报告里写明缺失。
- 验收：固定样本的分位数可单测。响应收到后的本地标准化、去重和终端输出以 100ms 为本地性能目标，这不是上游可见延迟的承诺。
- 不做：在真实响应证明字段含义之前，不把 `orderUpdateTime` 写成“最后成交时间”。

### P0-5.3 六十分钟实测报告

- 状态：已完成
- 依赖：P0-3.7、P0-5.2
- 文件：`docs/phase0-60min.md`，以及 3 / 5 / 10 个交易员的压测记录模板
- 步骤：
  1. 至少 3 个交易员跑满 60 分钟。
  2. 报告本地轮询间隔、请求耗时分位数、首次可见后的检测耗时、observedLag 分位数。
  3. 写明重复事件、可疑漏单、429、进程异常。
  4. 写明哪些上游延迟本项目测不到。
  5. 留下 5 个和 10 个交易员的记录模板。模板先不填假数据。
- 验收：读报告的人能区分四类时间。没有未处理异常把进程打退出。
- 不做：不把报告数字写成产品承诺。不在 CI 跑这 60 分钟。

Phase 0 完成时，一条命令可以持续监控多个公开 Portfolio ID。终端能看到订单变化、来源里真实存在的字段、耗时和观测延迟。重复数据不重复打印。失败、限流和字段变化都能看出来。结束后能用日志和原始响应复查。

## Phase 1

Phase 1 的页面和 API 已经能在本地一起用。60 分钟线上报告仍以 `docs/phase0-60min.md` 为准。

Web 只调用本项目 API 和 Socket.IO，浏览器不直接请求 Binance。操作台 localStorage 里的交易员要迁移到 API 和 SQLite，不能把两套数据说成同一份。

本地开发用一个脚本同时启动 API、Collector 和 Web。MVP 用单实例锁，避免两个 Collector 监控同一个交易员。

### P1-1 交易员 API

- 状态：已完成
- 依赖：P0-5.3、P0-4.3
- 文件：`apps/api/src/server.ts`。本机使用 Node HTTP，不使用 NestJS
- 步骤：
  1. `GET /api/traders` 列表。
  2. `POST /api/traders` 新增 Portfolio ID 或币安主页 URL、昵称、启用状态、期望间隔。
  3. `PATCH /api/traders/:id` 修改名称、启停、采集间隔。
  4. `DELETE /api/traders/:id`。
  5. `POST /api/traders/:id/test` 只发一次公开请求，走 P0-2 适配器。
- 验收：可以增改启停和删除。测试接口有超时和错误码，不启动持续轮询。
- 不做：不在 Phase 0 报告通过前开工。不接收交易 API Key。

### P1-2 事件、订单和采集状态 API

- 状态：已完成
- 依赖：P1-1、P0-4.3、P0-5.2
- 文件：`apps/api` 查询模块
- 步骤：
  1. `GET /api/events` 分页，可按交易员、交易对、事件类型、时间筛选。
  2. `GET /api/orders` 分页，可按时间筛选。返回委托数量和已成交数量两个字段。
  3. `GET /api/collector/status` 返回运行状态、最近成功时间、最近错误。
  4. `GET /api/collector/metrics` 返回成功率、P50 / P95、错误率。
- 验收：空库返回空列表而不是假事件。筛选条件和数据库里的行一致。
- 不做：不在 API 进程里直接刮 Binance 页面。

### P1-3 推送和采集控制

- 状态：已完成
- 依赖：P1-2、P0-3
- 文件：`apps/api` 的 Socket.IO gateway、Collector 单实例锁
- 步骤：
  1. Collector 写数据库。API 订阅内部事件或读取 Outbox，再用 Socket.IO 推送。
  2. `POST /api/collector/start` 与 `POST /api/collector/stop` 只在本地单机模式控制那个采集进程。
  3. 单实例锁保证同一个交易员不会被两个 Collector 同时监控。
- 验收：集成测试能收到一条推送。第二个 Collector 启动时被锁拒绝。
- 不做：不让多个采集器抢同一个 Portfolio。不把行情 WebSocket 当成交易员成交来源。

### P1-4 四个监控页面

- 状态：已完成
- 依赖：P1-2、P1-3
- 文件：`apps/web` 的 Phase 1 路由。现有操作台可以留下当任务板，但数据源要换成 API
- 步骤：
  1. 总览：启用交易员数、Collector 运行状态、最近成功时间、最近 1 分钟成功率、请求耗时 P50 / P95、最近发现事件数。
  2. 交易员管理：新增 Portfolio ID 或主页 URL、昵称、启用 / 暂停、期望间隔、最近成功时间、最近错误、最近事件时间。删除前确认。
  3. 实时事件：时间倒序。按交易员、交易对、事件类型筛选。显示上游更新时间、本地发现时间、观测延迟。新事件可以高亮，同时用文字标出事件类型。点击能看原始 JSON 和标准字段。
  4. 订单：订单 ID、交易员、交易对、方向、持仓方向、委托数量、成交数量、价格、状态、上游更新时间。支持分页和时间筛选。委托数量和已成交数量分开显示。
- 验收：断网只影响 Binance 采集，页面仍能读本地 API。事件类型不单靠颜色区分。
- 不做：浏览器不调用 `bapi`。不把操作台 localStorage 里的数量说成采集结果。不展示伪装成官方实时持仓的数字。

## Phase 2

Phase 1 的事件和订单可以复查。持仓是本地推算，不是官方实时持仓。V1 不要求在 Phase 0 重建全部持仓。

### P2-1 持仓推算

- 状态：已完成
- 依赖：P1-4、P0-2.3 已经说清成交数量字段
- 文件：`packages/domain/src/position.ts`
- 步骤：
  1. 按 `traderId + symbol + positionSide` 分组。
  2. 只把可确认的已成交数量计入仓位。部分成交不把委托数量算进去。
  3. `BOTH` 与 `LONG` / `SHORT` 分开处理。订单方向和持仓方向不是同一个字段。
  4. 识别开仓、加仓、减仓、平仓、反手。方向冲突、起点不完整或中间断层时结果是 `UNKNOWN`，仓位标记 `UNVERIFIED`。
  5. 页面写明“本地推算”，并显示可信状态。
- 验收：Fixture 能覆盖单向持仓和双向持仓的最少样本。无法确定的样本不会被强行分类。
- 不做：不把推算结果写成 Binance 官方实时持仓。不在 Phase 0 终端输出这些事件。

### P2-2 复盘和补采

- 状态：已完成
- 依赖：P2-1
- 文件：`GET /api/orders.csv`、`POST /api/positions/compare`、页面样本图。历史页由调度器每 10 次顺带拉第 2 页，不调用线上 position-history
- 步骤：
  1. 同一交易轮次要能关联。
  2. 按交易员、交易对、时间筛选。CSV 里的数量和价格仍是十进制字符串。
  3. K 线复盘使用 ECharts，放在这一阶段，不提前进 Phase 0。
  4. 历史补采、断线补偿和完整性检查走低频任务。
  5. `POST /lead-portfolio/position-history` 只在可用时做校验，不作为实时持仓源。差异要可见。
- 验收：导出文件能对上筛选结果。校验差异有记录。
- 不做：不采集 `transfer-history`。不做 AI 策略、回测和收益预测。

## Phase 3

跟单默认模拟。不保存交易密钥，不连接主网交易接口。Testnet 模式没有凭证时不会发单。

### P3-1 密钥、Testnet、显式启用

- 状态：已完成
- 依赖：Phase 2 的持仓和订单可以复查
- 文件：`packages/domain/src/risk.ts`、`copy_settings`、`copy_orders`。没有交易 SDK，也没有主网下单
- 步骤：
  1. API Key 和 Secret 只放后端，用系统密钥或 KMS 加密。前端不能读取 Secret。
  2. 默认禁止提现权限。建议配置 IP 白名单。
  3. 交易权限默认关闭。开启前要有明确确认。
  4. 先支持 Binance Futures Testnet 或模拟模式。
  5. 用户按单个交易员显式启用跟单。未启用的交易员只监控。
- 验收：测试能证明前端包里没有 Secret。未启用的交易员不会产生下单请求。真实账户开关在 Testnet 路径通过之前不存在。
- 不做：不把监控用的公开请求和交易 API Key 混在一个客户端里。不在日志里打印密钥。

### P3-2 风控、幂等、Kill Switch

- 状态：已完成
- 依赖：P3-1
- 文件：`packages/domain/src/risk.ts`、`copy_orders.signal_key`
- 步骤：
  1. 下单前检查余额、精度、最小下单量、持仓模式。
  2. 检查交易对白名单、最大仓位、最大杠杆、单笔风险、每日亏损上限、最大同时持仓数、单交易员仓位。
  3. 提供全局 Kill Switch。触发后停止新下单。
  4. 记录信号、风控决定、请求参数、交易所响应和最终订单状态。
  5. 用幂等键加订单状态核对。重复到达的监控事件不能重复下单。
- 验收：同一信号重放只对应一个交易所订单。Kill Switch 打开时风控直接拒绝。任一限制越界都不会发单。
- 不做：不因监控事件重复而补单。不在风控未实现时打开真实交易。

## 测试矩阵

CI 只用 Mock 和 Fixture。真实公开接口只允许手动、限速的冒烟，不进常规 CI。

| 层级 | 用例 | 对应任务 | 现状 |
| --- | --- | --- | --- |
| 单元 | 十进制字符串拒绝 JavaScript number，可选金额可为 null | P0-1.4 | 已有 |
| 单元 | 交易员配置至少一条，Portfolio ID 会 trim | P0-1.4、P0-1.8 | 已有 |
| 单元 | 环境默认值和非法间隔、并发 | P0-1.5 | 已有 |
| 单元 | 日志不含密钥、Cookie、Authorization | P0-1.6 | 已有 |
| 单元 | 请求构造不含身份头，pageSize 超限被拒绝 | P0-2.1 | 已有 |
| 单元 | 订单键、版本摘要、原始字节哈希、去重键和 fallback | P0-4.1 | 已有 |
| 单元 | 表名、订单唯一索引、金额列为 TEXT | P0-1.7 | 已有 |
| 单元 | Collector 缺文件、占位 ID、过短间隔；`check` 不轮询 | P0-1.8 | 已有 |
| 单元 | 操作台拒绝占位 ID、重复 ID 和低于 1000ms 的间隔 | 本地操作台 | 已有。这不是采集测试 |
| 单元 | 原始响应字段映射，缺字段保持 null | P0-2.3 | 已有 |
| 单元 | 重复响应去重、新订单、订单更新 | P0-4.2 | 已有 |
| 单元 | 订单状态转换；证据不足时不分类 | P0-4.2 | 已有。样本没有状态字段，不输出 FILLED |
| 单元 | `BOTH` / `LONG` / `SHORT` 持仓处理 | P2-1 | 已有 |
| 集成 | 超时、429、5xx、非法 JSON | P0-2.2 | 已有。用 Mock，不打生产 |
| 集成 | 多交易员并发时单个失败互不影响 | P0-3.3 | 已有 |
| 集成 | SQLite 事务和唯一约束 | P0-4.3 | 已有 |
| 集成 | Collector 重启后的状态恢复 | P0-3.3、P0-4.3 | 已有。订单版本留在 SQLite，锁会释放 |
| 集成 | Socket.IO 推送 | P1-3 | 已有 |
| 手动冒烟 | 一个真实公开 Portfolio ID，记录时间和响应摘要 | P0-2.3 | 已有，见 `docs/DATA-SOURCE.md` |
| 手动冒烟 | 3 个交易员 60 分钟 | P0-5.3 | 已有，见 `docs/phase0-60min.md` |
| 手动冒烟 | 5 个和 10 个交易员的压测记录 | P0-5.3 | 未跑。模板留空，不填假数据 |

## 必须用真实响应回答

下列问题在看到对应的原始响应或 60 分钟记录之前，答案都是“未回答”。不要根据 PRD 示例填一个看起来合理的结论。

| 问题 | 现在能说的话 | 影响 |
| --- | --- | --- |
| `order-history` 返回的是订单、成交，还是合并后的操作记录？ | 2026-12-09 和这次 60 分钟样本都没有 `orderId`、委托价、委托量和状态。不能据此断定它是完整订单、成交还是合并记录 | P0-2.3、P0-4.2 |
| `orderId` 是否稳定？同一订单更新时哪些字段会变？ | 响应里没有 `orderId`。fallback 用 `symbol + side + positionSide + type + orderTime`。成交数量变化时，同一 fallback 键会记成更新。这不是官方订单 ID 的稳定性证明 | P0-4.1、P0-4.2 |
| 最新记录是否总在第一页？分页排序是否稳定？ | 抽查到的第一页按 `orderTime` 从新到旧排列。接口没有给出排序契约，所以热循环重复拉第一页，不把页码方向写成保证 | P0-3.5、P0-4.4 |
| 3、5、10 个交易员按 1 秒期望间隔会不会 429？ | 3 个交易员的 60 分钟记录见 `docs/phase0-60min.md`。5 个和 10 个没有跑 | P0-3.4、P0-5.3 |
| `orderUpdateTime` 或其他时间字段表示下单、最后更新，还是最后成交？ | 字段名是 `orderTime` 和 `orderUpdateTime`。抽查里两者经常相同。含义没有被证明 | P0-5.2 |
| PUBLIC、SIGNAL，以及隐藏持仓的交易员是否都能返回操作记录？ | 只测过公开排行榜上的 Portfolio。SIGNAL 和隐藏持仓没有请求 | P0-2.3、P0-5.3 |
| 同一交易员的部分成交是否会产生多次记录更新？ | 响应没有状态字段，不能识别部分成交。同一 fallback 键的成交数量变化会产生 `ORDER_UPDATED` | P0-4.2 |

## 风险和任务

| 风险 | 落到哪项 |
| --- | --- |
| 网页接口不是稳定公开契约，路径或字段会变 | P0-2.1 隔离请求，P0-2.3 保存 Fixture，P0-2.4 发出 Schema 告警 |
| 上游数据延迟，无法保证 1 秒内发现真实成交 | P0-5.2 分开报告四类时间，P0-5.3 写明测不到的部分 |
| 多交易员并发触发限流 | P0-3.2 有界并发，P0-3.4 退避和请求预算 |
| 分页截断漏掉较早或边界上的记录 | P0-3.5 重叠窗口，P0-4.4 用 Fixture 证明，历史补采不进秒级循环 |
| 隐藏或未公开的交易，公域拿不到 | 报告数据边界。不推测缺失记录，不绕过访问控制 |
| 订单语义不足以推算持仓 | P2-1 把事实和推算分开，不能确定时用 `UNKNOWN` / `UNVERIFIED` |
| 时钟偏差让延迟失真 | P0-5.2 使用 UTC，并记录与可信时间源的偏差 |
| 第三方 WebSocket 看起来像实时，源数据仍可能滞后 | MVP 不接入 Kopyon。以后若对照，单独测端到端延迟，不把它当成 Binance 原生推送 |

官方 Futures API 和 User Data Stream 只代表密钥所属账户，不能订阅其他交易员的私有成交。监控其他交易员继续用公开网页数据。

## 模块边界

| 模块 | 负责 | 不负责 |
| --- | --- | --- |
| `packages/binance-copy` | 公开 HTTP、解析、映射 | 数据库、事件去重、调度 |
| `packages/domain` | 版本比较、事件分类；Phase 2 以后的持仓推算 | Binance SDK |
| `packages/database` | 原始响应、订单、事件、交易员、指标 | 请求 Binance |
| `apps/collector` | 调度、差异、调用领域层和仓储 | 页面 |
| `apps/api` | CRUD、查询、健康状态、Socket.IO | 直接刮页面 |
| `apps/web` | 展示和操作本项目数据 | 浏览器直接请求 Binance |

## 下一步

3 个公开交易员的 60 分钟记录在 `docs/phase0-60min.md`。5 个和 10 个交易员的压测模板保持空白。

跟单默认是模拟。Testnet 凭证不会从页面进入，代码也不会向主网发下单请求。

## 安全约束

- 只采集不需要个人账户授权的公开信息。
- 不收集、不存储其他人的 Cookie、Token 或私有账户数据。请求构造测试已经检查这些头不存在。
- 不绕过登录、验证码、访问控制或地域限制。
- 遵守 Binance 网站条款、接口限额和适用法律。429 要退避，不能靠换头继续打。
- `.env` 和 `traders.json` 不进 Git。日志不打印密钥和敏感请求头。
- 价格、数量、盈亏用十进制字符串或 Decimal，不用 JavaScript 浮点数做资金计算。
- 跟单阶段默认禁止提现权限。交易权限默认关闭。当前只有模拟；没有凭证时 Testnet 也不发单。每笔模拟决定经过风控。必须有 Kill Switch 和幂等键。

## 验证记录

2026-12-09 在仓库根目录执行 `pnpm check`：

- `pnpm lint` 通过。
- `pnpm typecheck` 通过，包括根 `tsc` 和 `apps/web` 的 `tsc`。
- Vitest 11 个文件、31 个测试通过。

这次检查没有向 Binance 发请求。`check` 仍断言 `network=not-called`。`dev` 和 `once` 的轮询由后续测试用 Mock 覆盖。

2026-12-10 再次执行 `pnpm check`：lint、根类型检查、`apps/web` 类型检查和 Vitest 通过。另外把只有 `apps/web` 的目录复制出来，执行 `npm install && npm run build` 通过。CI 仍然不请求 Binance。
