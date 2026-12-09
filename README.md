# CopyPulse

Binance Futures 公域带单监控。当前阶段是 Phase 0：先把公开订单采集、延迟和事件去重跑通，再做页面，最后才考虑跟单。

产品需求在 [docs/PRD.md](docs/PRD.md)。可执行任务和验收清单在 [task.md](task.md)。

## 云端操作台

打开 https://copy-pulse.apps.grok.bot 查看任务，并在浏览器里维护公开交易员。清单保存在当前浏览器。采集器还不会向 Binance 发请求。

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
```

`check` 只校验配置。`dev` 目前也只校验配置并退出：持续轮询是任务 P0-3，这一步还没有向 Binance 发请求。

本地开发时启动同一套页面：

```bash
pnpm --filter @copypulse/web dev
```

开发服务器默认是 `http://127.0.0.1:5173`。它只浏览任务清单，并把公开 Portfolio ID 记在当前浏览器。它不读取 `traders.json`，也不向 Binance 发请求。Phase 1 的事件流、订单和采集健康页还没做。

## 目录

```text
apps/collector     Phase 0 CLI。check / dev / once 只校验配置
apps/api           Phase 1 API，占位
apps/web           本地任务操作台。Phase 1 监控页尚未开始
packages/contracts 订单、事件、交易员配置的 Zod 模型
packages/config    环境变量
packages/logger    Pino，日志里会抹掉密钥和 Cookie
packages/domain    订单键、版本摘要、事件去重键
packages/binance-copy  公开 order-history 请求、错误分类和字段映射
packages/database  Drizzle 表结构，并用 node:sqlite 做初始迁移
```

## 边界

只处理公开页面数据。不保存 Cookie、Token 或带交易权限的 API Key。不绕过登录、验证码和访问控制。价格和数量用字符串，不用 JavaScript 浮点数。
