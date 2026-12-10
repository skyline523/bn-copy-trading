# 数据源记录

这份记录只写 2026-12-09 一次公开请求里实际出现的内容。字段名没有从参考仓库补全。

## 采集

| 项 | 值 |
| --- | --- |
| 时间 | 2026-12-09 22:18（Asia/Shanghai） |
| 方法 | `POST` |
| 路径 | `/bapi/futures/v1/friendly/future/copy-trade/lead-portfolio/order-history` |
| 请求体 | `portfolioId`、`pageNumber: 1`、`pageSize: 5` |
| Portfolio ID | `5237550357789132545`，来自同一次会话里公开排行榜返回的 `leadPortfolioId`，`portfolioType` 为 `PUBLIC` |
| HTTP | 200 |
| 原文 | `packages/binance-copy/fixtures/order-history/2026-12-09-public.json` |

请求头只有 `accept`、`content-type`、`clienttype`、`origin`、`referer`、`user-agent`。没有 Cookie、Token 或账号头。响应头没有保存。

另一次无效 ID `not-a-real-portfolio` 返回 HTTP 400，正文是 `code=000002`、`message=illegal parameter`、`success=false`、`data=null`。原文在 `invalid-portfolio-400.json`。这次请求也不进入 CI。

## 响应里出现的键

顶层：`code`、`message`、`messageDetail`、`data`、`success`。

`data`：`indexValue`（字符串）、`total`（整数，这次是 1973）、`list`（数组，这次 5 条）。

`list` 里每条记录的键：

`symbol`、`baseAsset`、`quoteAsset`、`side`、`type`、`positionSide`、`executedQty`、`avgPrice`、`totalPnl`、`orderUpdateTime`、`orderTime`。

这次响应没有 `orderId`，也没有委托价格、委托数量或订单状态。数量和价格在 JSON 里是数字，并且带 8 位小数，例如 `executedQty` 为 `0.20500000`。映射时按原文保留成十进制字符串，不用 JavaScript 浮点数。

## 映射

| 标准字段 | 来源 |
| --- | --- |
| `symbol` | `symbol` |
| `side` | `side` |
| `positionSide` | `positionSide` |
| `orderType` | `type` |
| `executedQuantity` | `executedQty` |
| `avgPrice` | `avgPrice` |
| `realizedPnl` | `totalPnl` |
| `createdAt` | `orderTime` |
| `updatedAt` | `orderUpdateTime` |
| `price`、`quantity`、`status` | 响应里没有这些键，保持 `null` |
| `orderId` | 没有上游订单 ID。fallback 用 `symbol + side + positionSide + type + orderTime` 的摘要，并标记 `confidence: fallback`。成交数量和 `orderUpdateTime` 变化时仍视为同一订单的更新 |

`baseAsset` 和 `quoteAsset` 留在 `raw` 里，没有单独的标准字段。

如果记录缺少这次出现过的键，或这些键的类型变了，解析返回 `PARSER_SCHEMA_CHANGED`，并保留整段原始文本。其他仍然符合这次结构的记录会留下。`success: false` 视为上游拒绝，不是字段结构变化。
