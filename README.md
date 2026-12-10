# CopyPulse

Binance Futures 公域带单监控。采集、本地 API 和页面已经能一起用。跟单默认是模拟，不会向主网下单。

产品需求在 [docs/PRD.md](docs/PRD.md)。可执行任务和验收清单在 [task.md](task.md)。60 分钟实测记录在 [docs/phase0-60min.md](docs/phase0-60min.md)。

## 云端操作台

打开 https://copy-pulse.apps.grok.bot 查看任务。页面连上本地 API 时读写数据库里的交易员、事件和订单；API 不在时，可以用 2026-12-09 的公开样本演练。浏览器不请求 Binance。

## 环境

- Node.js 22 或更新的 LTS
- pnpm 10（仓库声明了 `packageManager`）

## 常用命令

```bash
pnpm install
pnpm check          # lint + typecheck + test
pnpm test
pnpm lint
pnpm typecheck

cp traders.example.json traders.json
# 把 REPLACE_WITH_PUBLIC_PORTFOLIO_ID 换成公开 Portfolio ID

pnpm --filter @copypulse/collector check -- --config ./traders.json
pnpm --filter @copypulse/collector dev -- --config ./traders.json
pnpm --filter @copypulse/api dev
pnpm dev:stack
```

`check` 只校验配置，不发网络请求。`dev` 和 `once` 会轮询公开 `order-history`。`pnpm dev:stack` 同时启动 API 和页面；本机有 `traders.json` 时也会启动采集器。

本地页面：

```bash
pnpm --filter @copypulse/web dev
```

开发服务器默认是 `http://127.0.0.1:5173`。它把 `/api` 和 `/socket.io` 代理到 `http://127.0.0.1:8787`。

## 目录

```text
apps/collector     调度、公开轮询、终端事件
apps/api           本地 HTTP API 和 Socket.IO，不是 NestJS
apps/web           监控页面。可单独 npm install && npm run build
packages/contracts 订单、事件、交易员配置的 Zod 模型
packages/config    环境变量
packages/logger    Pino，日志里会抹掉密钥和 Cookie
packages/domain    订单键、分类、持仓推算和风控
packages/binance-copy  公开 order-history 请求、错误分类和字段映射
packages/database  SQLite 迁移、订单、事件和模拟跟单记录
```

## 边界

只处理公开页面数据。不保存 Cookie、Token 或带交易权限的 API Key。不绕过登录、验证码和访问控制。价格和数量用字符串，不用 JavaScript 浮点数。
