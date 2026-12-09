# PRD.md --- Binance 公域带单监控与跟单系统

> 文档版本：0.1.0\
> 日期：2026-12-09\
> 产品代号：CopyPulse（暂定）\
> 当前阶段：MVP / V1\
> 产品类型：全栈 Web 应用 + 后台采集服务\
> 核心原则：先验证公域数据采集速度与完整性，再做可视化，最后才接入真实跟单。

------------------------------------------------------------------------

## 1. 产品概述

### 1.1 产品定位

CopyPulse 是一个面向个人使用的 Binance Futures
公域带单交易员监控系统。用户可以添加多个公开带单交易员，通过 Binance
网页端公开数据接口持续采集其操作记录，识别订单/成交变化，并将变化转换为统一事件，实时打印到终端；在采集链路验证稳定后，再通过
Web 页面查看交易员、事件流和推算持仓。后续版本再允许用户配置自己的
Binance API Key，将经过风险控制的信号转化为跟单订单。

### 1.2 核心目标

V1 首先回答三个问题：

1.  能否稳定获取多个指定交易员的公域带单操作记录？
2.  从 Binance
    公开接口首次返回新记录，到本地程序检测到该记录，延迟是多少？
3.  能否正确区分新订单、订单更新、部分成交、完全成交、开仓、加仓、减仓和平仓？

**首要目标不是承诺"1
秒内拿到交易员真实成交"，而是尽可能缩短本地采集间隔，并实测 Binance
上游数据可见延迟。**
公开网页接口不是官方承诺的实时推送接口，数据在上游何时更新不由本项目控制。

### 1.3 非目标（V1 不做）

-   不执行真实交易，不保存交易权限 API Key。
-   不承诺 1 秒以内的端到端成交发现延迟。
-   不监控全站所有交易员；仅支持用户手动添加的多个 Portfolio。
-   不做 AI 策略分析、自动策略蒸馏、回测和收益预测。
-   不将 Binance 行情 WebSocket 当作交易员成交事件来源。
-   不把推算持仓伪装成 Binance 官方实时持仓。
-   不绕过登录、验证码、访问控制或其他安全机制；不使用未经授权的账户数据。

------------------------------------------------------------------------

## 2. 用户与核心使用流程

### 2.1 目标用户

个人开发者 / 交易研究者，希望观察多个 Binance Futures
公域带单交易员的实际操作，积累原始交易事件，为后续复盘和可选跟单做准备。

### 2.2 核心流程

1.  用户在 Binance Copy Trading 页面找到公开交易员。
2.  用户复制交易员主页链接或 Portfolio ID。
3.  在本项目配置交易员 ID、昵称和启用状态。
4.  启动 Monitor Worker。
5.  Worker 并发轮询公开订单历史接口，保存原始响应并识别新增/更新记录。
6.  事件通过终端结构化打印；同一事件不得重复输出。
7.  用户检查延迟、字段完整性、重复率和漏单情况。
8.  采集验证通过后，启动 Web 页面查看交易员列表、事件时间线和推算持仓。

------------------------------------------------------------------------

## 3. 版本规划与范围

### Phase 0 --- 接口验证 / CLI Spike（最优先）

**目标：**
不开发页面，先验证接口可用性、字段结构、更新行为、并发能力和延迟。

交付： - 可配置多个 Portfolio ID。 - 调用 Binance 公域 `order-history`
接口。 - 保存原始 JSON 响应。 - 识别新增订单和订单更新。 -
终端打印结构化事件。 - 输出每次请求耗时、HTTP 状态、数据条数、最新
`orderUpdateTime`、检测时间。 - 支持限速、超时、重试、退避和优雅退出。

验收： - 至少配置 3 个不同交易员，连续运行 60 分钟。 - 无未处理异常导致
Worker 退出。 - 同一订单更新版本不重复打印；更新内容发生变化时输出
`ORDER_UPDATED`。 - 原始响应可用于排查字段变化。 - 输出 P50 / P95 / P99
请求耗时和本地检测延迟。 - 明确记录接口可见延迟的测量局限。

### Phase 1 --- 可视化监控 MVP

**目标：** 将已验证的采集事件展示到 Web 页面。

范围： - 交易员管理（新增、编辑、启停、删除）。 -
实时事件流（新订单、订单更新、成交状态变化）。 -
订单详情与原始字段查看。 -
采集健康状态、最近成功时间、错误率、请求耗时。 -
推算持仓视图（必须标注"本地推算"及可信状态）。 - 本地历史事件查询。

### Phase 2 --- 交易状态重建与复盘

范围： - 基于订单成交数量重建 LONG / SHORT / BOTH 方向的持仓变化。 -
识别开仓、加仓、减仓、平仓及反手。 - 同一交易轮次关联。 - K 线复盘、CSV
导出、按交易员/交易对/时间筛选。 - 历史补采、断线补偿、数据完整性检查。

### Phase 3 --- 可选自动跟单

**必须在 Phase 0--2 稳定后单独立项，不属于当前 MVP。**

范围： - 用户自行配置 Binance API Key / Secret。 -
仅后端保存密钥，前端不得读取 Secret。 - 先支持 Binance Futures Testnet /
模拟模式，再考虑真实账户。 - 用户明确启用单个交易员跟单。 -
支持交易对白名单、最大仓位、最大杠杆、单笔风险、每日亏损上限、最大同时持仓数、紧急停止。 -
下单前检查余额、精度、最小下单量、持仓模式和风险限制。 -
记录信号、风控决策、请求参数、交易所响应及最终订单状态。 - API Key
默认禁止提现权限；启用交易权限前进行明确确认，建议配置 IP 白名单。

------------------------------------------------------------------------

## 4. 数据源与接口策略

### 4.1 首选数据源：Binance 网页端公域 Copy Trading 接口

目前可研究的接口前缀：

``` text
https://www.binance.com/bapi/futures/v1/friendly/future/copy-trade/
```

首要接口：

``` http
POST /lead-portfolio/order-history
```

用途： - 获取指定 `portfolioId` 的公开操作 / 订单历史。 - 作为 MVP
首要采集源。 - 以订单唯一标识及更新时间检测新记录和记录变化。

参考请求体（实际字段需以运行时抓包/接口响应验证为准）：

``` json
{
  "portfolioId": "<PORTFOLIO_ID>",
  "pageNumber": 1,
  "pageSize": 50
}
```

建议请求头（仅用于模拟正常网页公开请求；不得伪造身份或绕过访问控制）：

``` http
Content-Type: application/json
clienttype: web
Origin: https://www.binance.com
Referer: https://www.binance.com/
User-Agent: <正常浏览器 User-Agent>
```

接口属于网页端非公开稳定契约的接口，可能发生字段、路径、访问策略或限流变化。必须实现
Provider Adapter，不能让业务逻辑直接依赖原始响应结构。

### 4.2 辅助接口

  --------------------------------------------------------------------------------------------------
  接口                                      用途                      MVP 使用方式
  ----------------------------------------- ------------------------- ------------------------------
  `POST /home-page/query-list`              公域交易员列表 / 排行榜   非必需；MVP 由用户手动输入
                                                                      Portfolio ID

  `POST /lead-portfolio/detail`             交易员资料                低频刷新昵称、类型、展示信息

  `POST /lead-portfolio/position-history`   历史已关闭/部分关闭持仓   补充校验，不作为实时持仓源

  `POST /lead-portfolio/transfer-history`   资金划转历史              暂不采集
  --------------------------------------------------------------------------------------------------

`position-history`
不应被视为当前实时持仓接口。实时持仓展示优先由订单事件重建，并明确标记推算可信度。

### 4.3 官方 API 与公域接口的边界

Binance 官方 Futures / Spot API 中的用户订单、账户成交和 User Data
Stream，主要服务于 API Key
所属账户，不能直接订阅其他公域交易员的私有成交事件。

因此： - 监控其他交易员：使用公开网页数据源或合规第三方数据服务。 -
监控自己的账户：后续可使用官方 API 和 User Data Stream。 - 自己的账户
User Data Stream 不等于目标交易员的实时流。

### 4.4 第三方数据服务备选

Kopyon 提供 Binance Copy Trading 的 REST、WebSocket、Webhook
数据服务，可作为备用 Provider 或对照测试源。

建议先做接口对照，不在 MVP 中强制依赖付费服务： - 同一 Portfolio ID
同时采集直连接口与第三方接口。 -
对比字段、事件覆盖、更新频率和端到端延迟。 - 第三方 WebSocket
只代表第三方服务推送，不代表 Binance 原生推送。 - 评估 API
Key、价格、额度、数据来源、服务 SLA 和数据使用条款后再决定是否接入。

------------------------------------------------------------------------

## 5. 延迟定义与性能目标

### 5.1 必须区分的延迟

  -----------------------------------------------------------------------
  指标                                定义
  ----------------------------------- -----------------------------------
  `exchangeEventTime`                 Binance
                                      响应中订单记录的更新时间，例如
                                      `orderUpdateTime` / `updatedAt`

  `requestStartedAt`                  本地请求开始时间

  `responseReceivedAt`                本地完整收到响应时间

  `detectedAt`                        本地首次识别出新订单/新版本的时间

  `eventPublishedAt`                  内部事件发布完成时间
  -----------------------------------------------------------------------

本地可测： -
`requestDurationMs = responseReceivedAt - requestStartedAt` -
`detectProcessingMs = eventPublishedAt - responseReceivedAt` -
`observedLagMs = detectedAt - exchangeEventTime`

`observedLagMs` 受服务器时钟偏差、Binance
上游更新时间和数据语义影响，不能单独当作纯采集延迟。启动时记录本机与可信时间源的时钟偏差；所有时间内部使用
UTC。

### 5.2 目标值

Phase 0 的目标是测量，不是预先承诺：

-   本地轮询间隔：目标 1 秒，可配置；受限流和响应耗时影响时自动降频。
-   采集请求耗时：记录 P50/P95/P99，不设未经实测的保证值。
-   新记录处理：响应收到后 100ms
    内完成标准化、去重和终端输出（本地性能目标）。
-   事件丢失：通过重叠窗口 +
    定期补采降低风险；无法保证上游未公开或已被截断的记录可被发现。
-   并发：支持 3、5、10 个交易员压测；并发数受限流策略动态控制。

**关键验收：**
报告必须分别给出"本地轮询间隔""接口响应耗时""首次可见后的检测耗时""观测到的交易时间差"，不可只报告一个"实时延迟"。

### 5.3 调度策略

-   每个交易员独立维护
    `nextPollAt`、`lastSuccessAt`、`lastSeenOrderTime`。
-   使用有界并发队列，不对所有交易员无上限并发。
-   初始间隔建议
    1,000ms，配置项可调整；不得在未确认接口限额前默认更激进。
-   请求失败使用指数退避 + 随机抖动；429 遵守 `Retry-After`（若返回）。
-   请求成功但数据无变化时，按策略保持或逐步放宽间隔。
-   发生新记录时，可短暂提高该交易员的采集优先级，但必须遵守总请求预算。
-   使用重叠时间窗口或重复拉取最新分页，确保边界时间内的更新不会因游标推进而漏掉。
-   不把 `pageNumber=1` 的固定结果视为完整历史；历史补采另走低频任务。

------------------------------------------------------------------------

## 6. 事件识别与数据模型

### 6.1 原始数据优先

每次响应先保存原始
JSON（可配置保留期限），再做字段映射。接口字段可能变化，解析失败时保留原始响应并发出
`PARSER_SCHEMA_CHANGED`，不能静默丢弃。

### 6.2 标准订单模型

``` ts
interface PublicTraderOrder {
  source: 'BINANCE_COPY_TRADING';
  traderId: string;
  orderId: string;
  symbol: string;
  side?: 'BUY' | 'SELL';
  positionSide?: 'BOTH' | 'LONG' | 'SHORT';
  orderType?: string;
  status?: string;
  price?: string;
  quantity?: string;
  executedQuantity?: string;
  avgPrice?: string;
  realizedPnl?: string;
  createdAt?: number;
  updatedAt?: number;
  raw: Record<string, unknown>;
}
```

说明： - 数量、价格、盈亏使用字符串或 Decimal，禁止用 JS
浮点数进行资金计算。 - 上游字段名可能是 `orderUpdateTime`、`updatedAt`
或其他名称，Adapter 负责映射。 -
不假设每条记录都包含成交数量、成交均价或最终状态；缺失字段必须保留为
`null`。

### 6.3 事件类型

``` ts
type MonitorEventType =
  | 'ORDER_DISCOVERED'
  | 'ORDER_UPDATED'
  | 'ORDER_PARTIALLY_FILLED'
  | 'ORDER_FILLED'
  | 'POSITION_OPENED_INFERRED'
  | 'POSITION_INCREASED_INFERRED'
  | 'POSITION_REDUCED_INFERRED'
  | 'POSITION_CLOSED_INFERRED'
  | 'POSITION_REVERSED_INFERRED'
  | 'COLLECTOR_ERROR'
  | 'PARSER_SCHEMA_CHANGED';
```

必须区分： - 交易所明确返回的事实（订单记录、状态、数量）。 -
本地根据订单记录推算的结果（持仓方向、剩余数量、交易轮次）。 -
无法确定的状态（`UNKNOWN`），不可强行分类。

### 6.4 去重与版本更新

-   订单主键优先使用 `source + traderId + orderId`。
-   同一订单的不同更新时间/状态视为同一订单的新版本，不是新订单。
-   保存 `payloadHash` 或关键字段快照，判断是否发生实质变化。
-   事件唯一键建议：`traderId + orderId + updatedAt + eventType`。
-   如果上游没有稳定 `orderId`，进入 fallback
    组合键模式，并在日志中标记低可信度。
-   数据库事务中完成订单 upsert 和事件写入，避免重复发布。

### 6.5 持仓推算

V1 不要求准确重建全部持仓。Phase 2 再实现： - 按
`traderId + symbol + positionSide` 分组。 -
仅根据可确认的成交数量更新仓位。 - 区分订单方向与持仓方向；单向持仓
`BOTH` 与双向持仓 `LONG/SHORT` 分别处理。 - 部分成交只累计已成交数量。 -
对历史起点不完整、订单缺失、方向冲突或数据断层的仓位标记
`UNVERIFIED`。 - 以 Binance
历史持仓作为可用时的校验来源，不将其当作实时源。

------------------------------------------------------------------------

## 7. 技术栈

采用 TypeScript 全栈 Monorepo，优先降低 MVP
复杂度，采集器独立进程运行，后续可以横向扩展。

  ----------------------------------------------------------------------------------
  层级                    技术                    选择理由
  ----------------------- ----------------------- ----------------------------------
  Monorepo                pnpm workspace +        统一管理前后端、共享类型和任务
                          Turborepo               

  前端                    React 19 + Vite +       快速构建监控台
                          TypeScript              

  UI                      Tailwind CSS +          快速搭建数据密集型后台
                          shadcn/ui               

  状态管理                Zustand                 管理筛选、监控配置和页面状态

  图表                    ECharts（Phase 2）      后续做收益、仓位和统计图

  后端 API                NestJS + Fastify        模块边界清晰，适合后台服务
                          Adapter                 

  采集 Worker             Node.js + TypeScript +  独立进程、高并发
                          undici                  HTTP、复用共享类型

  实时推送                Socket.IO               将 Worker 事件推送到 Web 页面

  数据库                  SQLite + Drizzle ORM    单机 MVP 易部署、易备份

  日志                    Pino                    结构化日志和性能记录

  校验                    Zod                     请求参数、环境变量和接口响应校验

  测试                    Vitest                  单元测试、Adapter 和事件状态测试

  代码规范                ESLint + Prettier       统一质量门禁

  运行环境                Node.js LTS             本地优先，后续可迁移云端
  ----------------------------------------------------------------------------------

### 7.1 为什么暂时不用 Redis / Kafka / 微服务

-   初期监控目标数量有限，单机内存队列 + SQLite 足够验证采集链路。
-   先避免引入 Redis、Kafka、Kubernetes 等额外运维成本。
-   当需要多实例采集、跨进程事件总线、任务分布式调度时，再引入 Redis
    Streams 或 NATS。
-   不将 NestJS API 和 Collector
    强行放在同一个进程；两者独立启动、共享数据库和领域类型。

### 7.2 项目目录建议

``` text
copypulse/
├─ apps/
│  ├─ web/                 # React 监控台
│  ├─ api/                 # NestJS HTTP API + Socket.IO Gateway
│  └─ collector/           # 独立采集 Worker / CLI
├─ packages/
│  ├─ contracts/           # Zod Schema、DTO、事件协议
│  ├─ domain/              # 订单、事件、持仓领域逻辑
│  ├─ binance-copy/        # Binance 公域接口 Adapter
│  ├─ database/            # Drizzle Schema、Repository
│  ├─ config/              # 环境变量和配置
│  └─ logger/              # Pino 封装
├─ docs/
│  ├─ PRD.md
│  └─ DATA-SOURCE.md
├─ scripts/
├─ .env.example
├─ package.json
├─ pnpm-workspace.yaml
├─ turbo.json
└─ README.md
```

### 7.3 关键模块边界

-   `binance-copy`：只负责 HTTP
    请求、响应解析、字段映射；不负责数据库和业务事件。
-   `collector`：调度交易员采集任务，计算差异，调用领域层。
-   `domain`：订单版本识别、事件分类、持仓推算；不依赖 Binance SDK。
-   `database`：保存原始响应、订单、事件和交易员配置。
-   `api`：提供 CRUD、查询、健康状态和 Socket.IO 推送。
-   `web`：只消费 API / Socket.IO，不直接请求 Binance 公域接口。

------------------------------------------------------------------------

## 8. 数据库设计（MVP）

### traders

  字段               类型          说明
  ------------------ ------------- ----------------------
  id                 TEXT          内部 UUID
  portfolio_id       TEXT UNIQUE   Binance Portfolio ID
  nickname           TEXT          用户自定义名称
  enabled            BOOLEAN       是否监控
  poll_interval_ms   INTEGER       期望轮询间隔
  created_at         INTEGER       创建时间
  updated_at         INTEGER       更新时间

### raw_snapshots

  字段           类型        说明
  -------------- ----------- ---------------
  id             TEXT        UUID
  trader_id      TEXT        内部交易员 ID
  requested_at   INTEGER     请求时间
  received_at    INTEGER     响应时间
  status_code    INTEGER     HTTP 状态
  duration_ms    INTEGER     请求耗时
  payload_json   TEXT        原始响应 JSON
  payload_hash   TEXT        响应摘要
  error_code     TEXT NULL   错误码

### orders

  字段                  类型           说明
  --------------------- -------------- ---------------------
  id                    TEXT           内部 UUID
  trader_id             TEXT           内部交易员 ID
  source_order_id       TEXT           上游订单 ID
  symbol                TEXT           合约交易对
  side                  TEXT NULL      BUY / SELL
  position_side         TEXT NULL      BOTH / LONG / SHORT
  status                TEXT NULL      上游状态
  quantity              TEXT NULL      原始数量
  executed_quantity     TEXT NULL      已成交数量
  price                 TEXT NULL      委托价格
  avg_price             TEXT NULL      成交均价
  realized_pnl          TEXT NULL      已实现盈亏
  created_at_exchange   INTEGER NULL   上游创建时间
  updated_at_exchange   INTEGER NULL   上游更新时间
  payload_hash          TEXT           版本摘要
  raw_json              TEXT           原始订单数据
  first_seen_at         INTEGER        本地首次发现时间
  last_seen_at          INTEGER        本地最近发现时间

唯一约束：`trader_id + source_order_id`。

### monitor_events

  字段                  类型           说明
  --------------------- -------------- ---------------
  id                    TEXT           UUID
  trader_id             TEXT           内部交易员 ID
  order_id              TEXT NULL      关联订单
  event_type            TEXT           事件类型
  event_time_exchange   INTEGER NULL   上游时间
  detected_at           INTEGER        本地发现时间
  payload_json          TEXT           标准事件数据
  dedupe_key            TEXT UNIQUE    事件去重键

### collector_metrics

保存每次采集的交易员、请求开始/结束时间、状态码、耗时、记录数、最新上游时间、错误类型和退避状态。后续可按时间窗口聚合
P50/P95/P99。

------------------------------------------------------------------------

## 9. CLI 输出规范（Phase 0 核心交付）

建议使用结构化、可读的单行日志：

``` text
[21:10:01.125] [INFO] trader=Trader-A poll=success duration=183ms records=20
[21:10:01.312] [NEW_ORDER] trader=Trader-A symbol=BTCUSDT side=BUY qty=0.015 price=96500 orderId=123
[21:10:01.313] [METRIC] trader=Trader-A observedLag=742ms processing=2ms
[21:10:02.104] [ORDER_UPDATED] trader=Trader-B symbol=ETHUSDT status=FILLED orderId=456
[21:10:02.105] [METRIC] trader=Trader-B observedLag=1180ms processing=1ms
[21:10:03.000] [WARN] trader=Trader-C code=429 retryIn=3000ms
```

字段必须来自实际响应；示例数值仅用于展示格式，不代表接口实测值。

CLI 命令建议：

``` bash
# 启动监控
pnpm --filter @copypulse/collector dev

# 仅验证接口连通性和响应结构，不启动持续轮询
pnpm --filter @copypulse/collector check

# 指定配置文件 / 交易员集合
pnpm --filter @copypulse/collector dev -- --config ./traders.json
```

终端同时提供： - `--log-level` - `--poll-interval` -
`--max-concurrency` - `--once` - `--json`

CLI 是 Phase 0 的主要交付物，必须在 Web 页面之前完成。

------------------------------------------------------------------------

## 10. API 设计（Phase 1）

  Method   Path                       说明
  -------- -------------------------- --------------------------
  GET      `/api/traders`             交易员列表
  POST     `/api/traders`             新增交易员
  PATCH    `/api/traders/:id`         修改名称、启停、采集间隔
  DELETE   `/api/traders/:id`         删除监控目标
  POST     `/api/traders/:id/test`    测试单次接口请求
  GET      `/api/events`              分页查询事件
  GET      `/api/orders`              分页查询订单
  GET      `/api/collector/status`    采集器运行状态
  GET      `/api/collector/metrics`   延迟和错误指标
  POST     `/api/collector/start`     本地模式下启动/恢复采集
  POST     `/api/collector/stop`      停止采集

Collector 和 API 的部署模式： - 本地单机：由开发脚本同时启动
API、Collector、Web。 - Collector 通过数据库写入事件，API
订阅内部事件或读取事件 Outbox，再通过 Socket.IO 推送。 - 不建议让多个
Collector 实例同时监控同一个 trader；MVP 使用单实例锁。

------------------------------------------------------------------------

## 11. Web 页面需求（Phase 1）

### 11.1 总览页

展示： - 当前启用交易员数量。 - Collector 运行状态。 -
最近一次成功采集时间。 - 最近 1 分钟请求成功率。 - 请求耗时 P50/P95。 -
最近发现事件数量。

### 11.2 交易员管理页

-   新增 Portfolio ID / 币安主页 URL。
-   自定义昵称。
-   启用 / 暂停。
-   设置期望轮询间隔。
-   显示最近成功时间、最近错误、最近事件时间。
-   删除前确认。

### 11.3 实时事件页

-   按时间倒序显示新订单和订单更新。
-   按交易员、交易对、事件类型筛选。
-   显示上游更新时间、本地发现时间、观测延迟。
-   新事件高亮，但不能仅依赖颜色传达事件类型。
-   点击查看原始 JSON 与标准化字段。

### 11.4 订单页

-   订单
    ID、交易员、交易对、方向、持仓方向、数量、成交数量、价格、状态、上游更新时间。
-   支持分页和时间筛选。
-   明确区分委托数量与已成交数量。

------------------------------------------------------------------------

## 12. 安全、合规与稳定性

### MVP

-   仅采集无需个人账户授权的公开信息。
-   不收集、不存储其他用户的 Cookie、Token 或私有账户数据。
-   不绕过验证码、访问控制或地域限制。
-   遵守 Binance 网站条款、接口限制和适用法律法规。
-   请求限速、429 退避、超时、熔断和错误日志。
-   环境变量不提交 Git；日志不得打印密钥或敏感请求头。
-   对原始响应设置保留策略，避免无限增长。

### 自动跟单阶段

-   API Key / Secret 只存后端，使用系统密钥或 KMS 加密。
-   默认禁止提现权限，建议绑定 IP 白名单。
-   交易权限默认关闭，用户主动开启。
-   支持 Testnet / 模拟跟单优先。
-   每笔下单前经过 Risk Engine。
-   设置总仓位、单交易员仓位、单笔风险、杠杆上限、每日亏损上限。
-   提供全局 Kill Switch。
-   所有跟单动作保留审计记录。
-   不因监控事件重复到达而重复下单；必须实现幂等键和订单状态核对。

------------------------------------------------------------------------

## 13. 测试计划

### Unit Tests

-   原始响应字段映射。
-   订单主键和版本变化识别。
-   重复响应去重。
-   订单状态转换。
-   `BOTH` / `LONG` / `SHORT` 方向处理。
-   订单缺少可选字段时的兼容性。
-   事件分类与未知状态处理。

### Integration Tests

-   Binance Adapter 请求与响应解析。
-   HTTP 超时、429、5xx、无效 JSON。
-   交易员并发采集。
-   SQLite 事务与唯一约束。
-   Collector 重启后的状态恢复。
-   Socket.IO 事件推送。

### Live Smoke Tests

-   使用真实公开 Portfolio ID。
-   每次测试记录测试时间和接口响应摘要。
-   不在 CI 中高频请求真实接口。
-   CI 使用 Mock Server / Fixture。
-   真实接口测试通过手动命令执行，并受限速保护。

------------------------------------------------------------------------

## 14. Phase 0 开发任务与验收清单

按以下顺序实现，前一项未验收不进入后一项。

### P0-1 项目骨架

-   [ ] 初始化 pnpm + Turborepo Monorepo。
-   [ ] 建立 `apps/collector` 和共享 `packages/contracts`。
-   [ ] 配置 TypeScript、ESLint、Prettier、Vitest。
-   [ ] 配置 `.env.example` 和运行说明。

验收：`pnpm install`、`pnpm lint`、`pnpm test` 正常执行。

### P0-2 Binance Copy Trading Adapter

-   [ ] 实现 `order-history` 请求封装。
-   [ ] 支持 Portfolio ID、分页参数。
-   [ ] 实现请求超时和响应校验。
-   [ ] 保存原始响应 Fixture。
-   [ ] 将上游字段映射为标准订单模型。
-   [ ] 输出接口字段缺失和 Schema 变化告警。

验收：至少一个有效公开 Portfolio ID 能返回并解析真实响应；无效
ID、429、5xx 和无效 JSON 均有明确处理。

### P0-3 多交易员调度

-   [ ] 从配置文件读取多个交易员。
-   [ ] 实现有界并发队列。
-   [ ] 实现独立轮询状态。
-   [ ] 实现请求间隔配置。
-   [ ] 实现超时、指数退避、随机抖动。
-   [ ] 实现 429 降频和 Retry-After 处理。
-   [ ] 实现优雅退出。

验收：至少 3 个交易员持续运行 60 分钟，单个交易员异常不影响其他任务。

### P0-4 订单变化检测

-   [ ] 使用 `traderId + orderId` 识别订单。
-   [ ] 对同订单更新做版本比较。
-   [ ] 识别新增记录和订单状态变化。
-   [ ] 实现事件去重。
-   [ ] 处理分页边界和重叠查询。
-   [ ] 保存原始响应与标准事件。

验收：重复拉取相同响应不会重复输出；订单字段发生变化时能输出更新事件。

### P0-5 CLI 与性能报告

-   [ ] 输出新订单和更新订单。
-   [ ] 输出请求耗时、记录数量、错误码。
-   [ ] 输出 observedLag（如上游时间字段有效）。
-   [ ] 输出 P50 / P95 / P99。
-   [ ] 提供 `check`、`dev`、`once` 命令。
-   [ ] 编写 3 / 5 / 10 个交易员压测记录模板。

验收：完成至少 60
分钟实测报告，明确接口可见延迟、请求耗时、漏单/重复情况和限流情况。

------------------------------------------------------------------------

## 15. Phase 0 配置示例

`.env.example`：

``` dotenv
NODE_ENV=development
LOG_LEVEL=info
DATABASE_URL=file:./data/copypulse.db

BINANCE_BASE_URL=https://www.binance.com
COLLECTOR_POLL_INTERVAL_MS=1000
COLLECTOR_MAX_CONCURRENCY=3
COLLECTOR_REQUEST_TIMEOUT_MS=5000
COLLECTOR_MAX_RETRY=3
```

`traders.json`：

``` json
{
  "traders": [
    {
      "portfolioId": "REPLACE_WITH_PUBLIC_PORTFOLIO_ID",
      "nickname": "Trader A",
      "enabled": true
    },
    {
      "portfolioId": "REPLACE_WITH_PUBLIC_PORTFOLIO_ID",
      "nickname": "Trader B",
      "enabled": true
    }
  ]
}
```

配置中的 1 秒是期望调度间隔，不代表 Binance
一定会在每秒提供新数据。实际调度器必须根据响应耗时、429
和整体请求预算调整。

------------------------------------------------------------------------

## 16. 风险与待验证事项

  -------------------------------------------------------------------------------------
  风险                       影响                    处理方式
  -------------------------- ----------------------- ----------------------------------
  网页端接口非稳定公开契约   接口路径/字段可能变化   Adapter 隔离、Fixture、Schema 告警

  上游数据延迟               无法保证 1              实测 observedLag，报告分位数
                             秒内发现真实成交        

  请求限流                   多交易员并发采集失败    有界并发、退避、请求预算

  分页数据截断               漏掉较早记录            重叠窗口、定期补采、分页校验

  隐藏或未公开交易           公域无法获取            显示数据覆盖边界，不推测缺失记录

  订单记录语义不完整         无法准确推算持仓        事实与推算分离，UNKNOWN 状态

  时钟偏差                   延迟统计失真            UTC、时钟同步、记录时钟偏差

  第三方服务数据延迟         WebSocket               对照直连接口并测量端到端延迟
                             看似实时但源数据滞后    
  -------------------------------------------------------------------------------------

### 上线前必须回答

-   `order-history`
    返回的是订单、成交还是合并后的操作记录？字段语义需用真实响应验证。
-   `orderId` 是否稳定唯一？同一订单更新时哪些字段会变化？
-   最新记录是否始终出现在第一页？分页排序是否稳定？
-   对 3 / 5 / 10 个交易员，1 秒期望轮询间隔是否会触发 429？
-   `orderUpdateTime` 表示下单时间、最后更新时间还是最后成交时间？
-   不同类型（PUBLIC / SIGNAL）和隐藏持仓交易员是否都能返回操作记录？
-   同一交易员的部分成交是否会产生多次记录更新？

------------------------------------------------------------------------

## 17. 参考项目与资料

### GitHub 项目

1.  **Alorse/copy-trading-intel**\
    https://github.com/Alorse/copy-trading-intel\
    参考：Binance
    公域接口路径、排行榜、订单历史和持仓历史数据采集。适合作为接口研究入口，不应直接把其字段描述视为官方契约。

2.  **RRWWZZ/yingcapital-position-monitor**\
    https://github.com/RRWWZZ/yingcapital-position-monitor\
    参考：多个交易员配置、`order-history`
    调用、订单时间字段、去重和通知。仓库采用 2 分钟 GitHub Actions
    触发，不满足本项目低延迟要求；只借鉴数据采集与处理思路。

3.  **Ibook000/binance-copy-trading-review**\
    https://github.com/Ibook000/binance-copy-trading-review\
    参考：公开流水、持仓推算、历史复盘、数据覆盖和可信度标记。其复盘能力属于后续阶段，不作为
    Phase 0 的实时性依据。

4.  **hgnx/binance-position-tracking-bot**\
    https://github.com/hgnx/binance-position-tracking-bot\
    https://github.com/hgnx/binance-position-tracking-bot\
    参考：交易员仓位监控和 Telegram
    通知思路。需自行验证其数据源和轮询频率。

### API / 数据服务参考

-   Binance Futures Copy Trading API 文档（官方账户侧 API）：\
    https://developers.binance.me/en/docs/catalog/advanced-trading-copy-trading/api/rest-api\
    注意：官方账户侧 API 不等于其他交易员公域订单流。

-   Binance Copy Trading Leaderboard FAQ：\
    https://www.binance.com/en/support/faq/detail/6951d8ca9bb840299d8c54399ad6e03f

-   Kopyon Binance Copy Trading API：\
    https://kopyon.com/docs/binance-copy-trading/\
    https://kopyon.com/binance-copy-trading-api/\
    可作为 REST / WebSocket / Webhook
    备选数据源；第三方推送速度需独立实测。

------------------------------------------------------------------------

## 18. 最终交付定义

### Phase 0 完成标准

用户运行一条命令后，能够持续监控多个指定 Portfolio ID，并在终端看到：

-   哪个交易员发生了什么订单变化。
-   对应交易对、方向、数量、价格和状态（仅展示源数据实际提供的字段）。
-   上游订单时间、本地发现时间、请求耗时和观测延迟。
-   重复数据不会重复打印。
-   请求失败、限流、接口字段变化能够被明确发现。
-   结束运行后可以通过日志和原始响应复查。

**Phase 0 通过后才进入 Web 页面开发。Web
页面通过后才进入持仓重建与复盘。自动跟单作为独立高风险阶段，必须经过
Testnet、风控和用户明确授权。**

这份 PRD
的首要成功标准是：证明数据源可用、采集可持续、延迟可测、事件可追溯，而不是提前承诺无法由本项目控制的
1 秒级上游实时性。
