# 部署到你自己的 Cloudflare 账号

只用免费功能（Workers + D1 + Access）。旧的 ChatGPT 站点不会被改动。
带 ★ 的步骤必须你本人在浏览器里完成（登录、授权）。

## 1. ★ 登录 Wrangler
```powershell
npx wrangler login
```
浏览器会打开 Cloudflare 授权页，点 Allow。

## 2. 构建
```powershell
npm run build
```

## 3. 创建数据库，并把 id 填进 `deploy/wrangler.jsonc`
```powershell
npx wrangler d1 create tripshare
```
把输出里的 `database_id` 填到 `deploy/wrangler.jsonc` 的 `PASTE-DATABASE-ID-HERE`。

## 4. 建表（只新增，不会删除任何东西）
```powershell
npx wrangler d1 migrations apply tripshare --remote --config deploy/wrangler.jsonc
```

## 5. 第一次发布
```powershell
npx wrangler deploy --config deploy/wrangler.jsonc
```
记下输出的网址（`https://tripshare.<你的子域>.workers.dev`）。此时 `ACCESS_*` 还是空的，
`REQUIRE_ACCESS=1` 会让所有人都无法登录（安全的默认）。

## 6. ★ 打开 Cloudflare Access（邮箱验证码登录，≤50 人免费）
1. 打开 Zero Trust（首次会要求创建团队名，选 Free 计划）。记下 **Team domain**，形如 `名字.cloudflareaccess.com`。
2. Workers & Pages → tripshare → Settings → Domains & Routes → 在 workers.dev 一行点 **Enable Cloudflare Access**。
3. Zero Trust → Access → Applications → 找到刚生成的应用 → Policies：Allow，Include → Emails，填你和朋友的邮箱。
   登录方式保留 **One-time PIN**。
4. 在这个应用页面复制 **Application Audience (AUD) Tag**。

## 7. 把两个值填回去并重新发布
编辑 `deploy/wrangler.jsonc`：`ACCESS_TEAM_DOMAIN`、`ACCESS_AUD`，然后再运行第 5 步的命令。

## 8. 验证
- 用无痕窗口打开网址 → 应先看到 Cloudflare 的邮箱验证码页面。
- 用不在名单里的邮箱 → 应被拒绝。
- 登录后第一个创建空间的人自动成为所有者（所以请你先登录并创建/导入）。

## 9. 导入你的旧数据（先预览，再确认）
```powershell
node scripts/import-pocket-ledger.mjs data-export/pocket-ledger.json data-export/pocket-life-bills.json 你的邮箱@example.com
```
预览数字没问题后，加上输出文件名生成 SQL，检查后再执行：
```powershell
node scripts/import-pocket-ledger.mjs data-export/pocket-ledger.json data-export/pocket-life-bills.json 你的邮箱@example.com data-export/import.sql
npx wrangler d1 execute tripshare --remote --config deploy/wrangler.jsonc --file data-export/import.sql
```
TripShare 的旅行/账本数据（`data-export/tripshare-*.json`）还需要单独的导入脚本，尚未编写，见 `docs/engineering-review.md`。

## 安全说明
- 代码只信任 Access 签发并通过签名校验的登录凭证；请求里自带的“用户邮箱”头一律丢弃。
- `REQUIRE_ACCESS=1` 在 Access 没配置完整时会让所有人无法登录，而不是放行。
- 不要把 `data-export/` 和生成的 SQL 提交到 git（已在 `.gitignore`）。

## 每日备份

每天 19:00 UTC（马来西亚凌晨 3 点）把整个数据库写进 Workers KV（绑定名 `BACKUPS`），键名 `daily/年-月-日.json`，保留 30 天。不含登录令牌。备份含账单和收款资料，只能放在私有位置。

查看和下载（下载的文件放在 git 忽略的 `data-export/` 里）：

```powershell
npx.cmd wrangler kv key list --namespace-id 6fa7f0cb7c2040e1bfa1b4bbf210fd1e --remote
```

```powershell
npx.cmd wrangler kv key get "daily/2026-12-26.json" --namespace-id 6fa7f0cb7c2040e1bfa1b4bbf210fd1e --remote --text > data-export/backup.json
```

还原脚本还没有写；文件里有每张表的建表语句和全部行。近期的误操作也可以先用 D1 Time Travel 还原。
