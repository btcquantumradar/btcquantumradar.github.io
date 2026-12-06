# 部署「求抗量子方案」计数器

**主站不搬家。** `btcquantumradar.com` 继续由 GitHub Pages 提供。只有 `api.btcquantumradar.com` 交给 Cloudflare。不要修改主站 DNS、仓库的 `CNAME` 或 GitHub Pages 设置。

## 上线顺序

如果由 Claude Code 协助部署，你只需要登录 Cloudflare 并确认创建线上资源；不必自己逐条执行下面的命令。请先确认该账号管理 `btcquantumradar.com`，且 `api` 子域名没有用于其他服务。

手动部署时，在仓库根目录打开终端：

1. 输入 `cd worker`，再输入 `wrangler whoami`。未登录时运行 `wrangler login`。
2. 首次部署运行 `cp -n wrangler.example.toml wrangler.toml` 创建本地配置。运行 `wrangler d1 create quantum-pleas` 创建数据库；如果同名数据库已存在，先确认归属，不要删除或重建。
3. 打开 `worker/wrangler.toml`，把全零的 `database_id` 换成上一步输出的数据库 ID，保存；绑定名 `DB` 不变。
4. 运行 `wrangler d1 migrations apply DB --remote` 初始化计数，然后 `wrangler deploy` 发布 Worker 和 **api 子域名**。如提示替换现有 DNS 记录，停止并核实，不要覆盖。
5. 打开 https://api.btcquantumradar.com/api/quantum-pleas 。新库应显示 `{"count":0}`。这是只读检查，不会增加计数。确认接口可用后，再把前端推送到 GitHub Pages。

## 工作原理与验证

所有语言共用一个数字：GET 读总数，空 POST 原子加一。生产 Worker 只允许来自 `https://btcquantumradar.com` 的浏览器页面跨域读写，按钮不发送 Cookie 或钱包地址。来源校验不等于防机器人，数字代表点击次数，不是人数。

本地测试：仓库根目录执行 `npm test`。要手动测试 Worker，在 `worker/` 创建上述配置后运行 `wrangler d1 migrations apply DB --local` 和 `wrangler dev --local`，访问 http://127.0.0.1:8787/api/quantum-pleas 。本地数据库与线上相互独立。
