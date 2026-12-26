# Groovectl

[English](README.md) | **简体中文**

面向脚本与自动化场景的 Discogs
CLI 与纯 Web 标准 TypeScript 核心库（`groovectl/core`），用于探索发行版本、鉴别具体压版、管理个人收藏与心愿单，以及查询与管理 Marketplace 数据。

> 本项目使用 Discogs
> API，但与 Discogs 无关联，亦未获得其赞助或背书。"Discogs" 是 Zink Media,
> LLC 的商标。

## 安装

需要 Node.js
24 或更高版本以及 npm。终端用户无需安装 pnpm、TypeScript 或拉取源码仓库。

```sh
npm install --global groovectl
groovectl --help
groovectl version --json
groovectl release get 249504 --json
```

如需在不进行全局安装的情况下一次性运行：

```sh
npm exec --package=groovectl -- groovectl --help
```

升级或卸载：

```sh
npm install --global groovectl@latest
npm uninstall --global groovectl
```

全局命令必须位于 `PATH`
中。如果 npm 报权限错误，请使用当前用户拥有的 Node.js 安装环境，而不要修改系统目录权限。Discogs 身份认证与 npm 安装相互独立；需要保存 Discogs
User Token 时，请使用 `groovectl --token auth login`。

## 本地开发

环境要求：Node.js 24 LTS 与 pnpm 10。

```sh
pnpm install
pnpm build
npm install --global .

groovectl --help
groovectl release get 249504 --json
```

请在项目目录中执行安装命令。安装完成后，只要 npm 的全局可执行文件目录位于 `PATH`
中，即可在任意目录运行
`groovectl`。此类本地安装会链接至当前源码目录，因此修改源码后需重新运行
`pnpm build`，并保持源码目录位置不变。

构建生成的压缩包也可以通过 `npm install -g /path/to/groovectl-0.3.0.tgz`
安装；接收方只需 Node.js 24+，无需安装 pnpm 或 TypeScript 编译器。

如需在不安装的情况下本地开发调试，构建完成后可运行 `pnpm start -- --help` 或
`node dist/bin/groovectl.js --help`。

## 编程核心库（`groovectl/core`）

`groovectl/core` 导出了纯 Web 标准的 Discogs 客户端、领域服务、Zod
Schema、品相标准化工具以及 Marketplace
HTML 解析器，不引入 CLI、文件系统或系统凭据库模块，可安全运行于 Cloudflare
Workers、Deno、Bun、浏览器与 Node.js 环境：

```ts
import { DiscogsClient, DatabaseService } from "groovectl/core";

const client = new DiscogsClient({
  token: process.env.DISCOGS_TOKEN,
  userAgent: "MyApp/1.0 (+https://example.com)",
});
const release = await new DatabaseService(client).getRelease(249504, "USD");
```

## 从 Crateflow 更名说明

软件包与可执行命令现已更名为 `groovectl`（Groovectl for
Discogs）。本地源码检出目录无需重命名。只需在源码目录中重新安装即可注册新命令。如果此前全局安装了旧版
`crateflow` 软件包，可在验证 `groovectl` 正常工作后通过
`npm uninstall -g crateflow` 卸载。

现有配置与已保存的 Token 仍保留在原有的 `crateflow`
配置目录和系统凭据库命名空间中；更名不会对其进行迁移或删除。`DISCOGS_TOKEN`
环境变量及 Token 相关选项保持不变。错误码前缀现统一为 `GROOVECTL_`，匹配旧版
`CRATEFLOW_` 错误码的脚本需要相应更新。构建与测试环境变量已改为
`GROOVECTL_`，同时仍接受旧版 `CRATEFLOW_` 别名以保持兼容。

## 已实现命令

- `groovectl --help`
- `groovectl version [--json]`
- `groovectl schema [command...] [--compact]`
- `groovectl auth login|status|logout`
- `groovectl config get|set`
- `groovectl search [query] [filters] [--all] [--limit <n>]`
- `groovectl release get <id> [--currency <code>]`
- `groovectl release rating get|set|remove <id>`
- `groovectl master get <id>` /
  `groovectl master versions <id> [--country ...] [--media-format ...] [--label ...] [--released ...] [--sort ...]`
- `groovectl artist get <id>` / `groovectl artist releases <id> [--sort ...]`
- `groovectl label get <id>` / `groovectl label releases <id>`
- `groovectl collection folders|folder|fields|note|list|contains|add|update|remove|value`
- `groovectl wantlist list|add|update|remove`
- `groovectl user profile [username]`
- `groovectl list ls [username]` / `groovectl list get <list-id>`
- `groovectl marketplace stats <release-id> [--currency <code>]`
- `groovectl marketplace price-suggestions <release-id>`
- `groovectl marketplace listings <release-id> [filters] [--sort <order>] [--limit <n>] [--html <file>]`
- `groovectl marketplace inventory [username] [--status ...] [--sort ...]`
- `groovectl marketplace listing get|create|update|delete`
- `groovectl marketplace orders list|get|update|messages|message`
- `groovectl marketplace fee <price> [--currency <code>]`

资源类命令支持 `--format table|json|jsonl|tsv`，并提供 `--json`
作为快捷选项。`search` 命令使用 `--output` 指定输出格式，因为其 `--format`
选项用于筛选发行媒介（例如 `Vinyl`）；`master versions` 则使用 `--media-format`
筛选发行媒介，同时保留 `--format` 指定输出格式。列表类命令支持
`--page`、`--per-page`、`--all` 与
`--limit`（达到所需记录数后立即停止翻页）。使用全局选项 `--fields id,title,...`
可选择并排列输出字段，`--quiet`（`-q`）可抑制 stderr 上的提示信息，`--error-format json`（或
`GROOVECTL_ERROR_FORMAT=json`）可在 stderr 上输出结构化 JSON 错误。JSONL 按每行一条记录流式输出；JSON 数组最多缓存 10,000 条记录，以防止内存无限增长。

## 鉴别具体压版

`release get <id>`
无需打开 Discogs 网站即可返回完整的压版鉴别信息：`masterId`、`released`、`formats`（包含数量以及
`180g`、`Gatefold` 等装帧/媒介说明）、带有 `catalogNumber` 的
`labels`、`companies`（压制/母带处理方）、`identifiers`（条形码、片芯刻码）、`tracklist`、`notes`、`community`（`have`、`want`、评分）、`lowestPrice`
与 `numForSale`。

```sh
# 1. 按唱片编号、条形码或标题/艺人检索
groovectl search --catno "25AP 755" --type release --json

# 2. 从主版本进一步筛选到特定压版
groovectl master versions 5460 --country Japan --media-format Vinyl \
  --released 1978 --sort released --sort-order asc --limit 10 --json

# 3. 查看片芯刻码、条形码、曲目表、备注与社区供需数据
groovectl release get 249504 --currency USD --json
groovectl release rating get 249504 --json
groovectl release rating set 249504 5 --dry-run --json
```

## 收藏、心愿单、用户资料与列表

收藏（Collection）与心愿单（Wantlist）命令始终作用于当前生效 Token 所对应的账号身份，不接受任意用户名参数。`user profile`
与 `list ls` 在省略 `[username]`
时默认查询已认证用户，传入用户名时则可读取公开的用户资料与列表。

```sh
groovectl collection folders --json
groovectl collection folder create "Japanese Pressings" --dry-run --json
groovectl collection folder rename 2 "Japan OBI Vinyl" --json
groovectl collection folder delete 3 --yes --json

# 查看自定义字段 ID（例如 Media Condition、Sleeve Condition、Notes）
groovectl collection fields --json
groovectl collection note set 1 249504 123456 1 "Very Good Plus (VG+)" --dry-run --json

# 对已读取分页在本地按标题、艺人、厂牌、唱片编号或备注筛选
groovectl collection list --folder 0 --all --query "OBI" --limit 20 --json
groovectl collection contains 249504 --json
groovectl collection add 249504 --folder 1 --dry-run --json
groovectl collection update 1 249504 123456 --rating 5 --dry-run
groovectl collection remove 1 249504 123456 --yes
groovectl collection value --json

groovectl wantlist list --all --query "Blue Note" --limit 20 --json
groovectl wantlist add 249504 --rating 5 --notes "Find a clean copy" --dry-run
groovectl wantlist update 249504 --notes "Prefer first pressing"
groovectl wantlist remove 249504 --yes

groovectl user profile --json
groovectl list ls --json
groovectl list get 123456 --json
```

`--dry-run` 仍会执行身份认证并解析当前用户名，但不会发送写请求。破坏性的
`remove` 与 `delete` 命令会以交互方式请求确认；自动化脚本必须显式传入
`--yes`。在非交互环境下省略 `--yes` 执行删除将以退出码 `10`
退出。读取与写入命令在发送请求前都会校验输出格式与所选字段。

## Marketplace

官方 API 命令涵盖发行版本市场统计（`stats`）、品相参考价（`price-suggestions`）、卖家库存（`inventory`）、单个挂单（`listing get|create|update|delete`）、订单（`orders list|get|update|messages|message`）以及销售手续费（`fee`）。

```sh
# 发行版本市场估值
groovectl marketplace stats 249504 --currency USD --json
groovectl marketplace price-suggestions 249504 --json

# 浏览任意卖家的店铺（公开）或你自己的库存（省略用户名）
groovectl marketplace inventory some-record-shop --status "For Sale" --sort price --sort-order asc --limit 25 --json
groovectl marketplace inventory --all --format jsonl

# 查看或管理单个挂单（create 默认创建为 Draft；update 会合并现有字段）
groovectl marketplace listing get 123456789 --currency EUR --json
groovectl marketplace listing create 249504 --condition VG+ --sleeve-condition VG+ --price 45.00 --dry-run --json
groovectl marketplace listing update 123456789 --price 39.99 --dry-run --json
groovectl marketplace listing delete 123456789 --yes --json

# 查看与管理卖家订单及手续费
groovectl marketplace orders list --status "Payment Received" --json
groovectl marketplace orders get 12345-1 --json
groovectl marketplace orders messages 12345-1 --json
groovectl marketplace orders update 12345-1 --status Shipped --dry-run --json
groovectl marketplace orders message 12345-1 --message "Shipped today" --dry-run --json
groovectl marketplace fee 45.00 --currency USD --json
```

对于 `stats`、`listing get` 与
`fee`，Token 仍为可选项，并沿用常规的 Token 解析顺序，不会额外执行身份查询。当 API 要求身份认证时，匿名请求会以
`GROOVECTL_AUTH_REQUIRED`
退出，并提示提供 Token 的方式。若传入的 Token 收到 HTTP 401，则会返回
`GROOVECTL_AUTH_INVALID`；CLI 不会静默丢弃无效凭据。空的 `shipping_price: {}`
会被视为未知运费报价（`shippingPrice: null`），而非零运费。`price-suggestions`
需要已配置 Discogs 卖家设置的账号的认证 Token。

所有命令均支持 table、JSON、JSONL、TSV 以及使用顶层输出字段名的 `--fields`（例如
`price` 或 `seller`，而非 `price.value`）。金额统一以 `{ value, currency }`
对象表示。缺失的价格或计数在 JSON/JSONL 中保持为
`null`，在 table 与 TSV 中显示为空值。无在售库存或被屏蔽的发行版本均视为正常成功结果；不存在的挂单则返回未找到错误。

支持的币种包括：`USD`、`GBP`、`EUR`、`CAD`、`AUD`、`JPY`、`CHF`、`MXN`、`BRL`、`NZD`、`SEK`、`ZAR`。省略
`--currency` 时由 Discogs 决定默认币种：`stats` 在匿名模式下使用
`USD`，在已认证模式下使用买家币种；`fee` 默认使用
`USD`。Groovectl 不会在本地进行汇率换算或手续费计算。手续费金额参数接受非负十进制小数格式，不接受科学计数法或货币符号。

`stats`
中的最低价指的是**商品价格**，不包含运费和税费。官方 API 未提供列出某一发行版本全部报价的接口；`listing get`
需要已知的挂单 ID。公开的 `listing get` 输出使用
`release.description`，并移除仅卖家可见的私有字段及购物车状态。`listing update`
会在内部先读取现有挂单，因此部分更新（例如仅修改 `--price`）会保留其他挂单字段。

本项目不提供监控模式、定时任务、通知服务、历史价格或 Marketplace 缓存/状态文件。数据仅在当次调用中读取，不持久化也不上报遥测。测试全部使用合成响应。数据由 Discogs 提供。请参阅[官方 API 文档](https://www.discogs.com/developers#page:marketplace)与
[API 使用条款](https://support.discogs.com/hc/en-us/articles/360009334593-API-Terms-of-Use)。

### 按发行版本查找在售报价（网页读取器）

`marketplace listings` 通过发行版本英文 Marketplace
HTML 页面的 PJAX 请求（`_pjax=#pjax_container`、`X-PJAX: true`、`X-PJAX-Container: #pjax_container`）提取实际商品链接，同时支持完整保存的 HTML 页面与 PJAX 片段。它读取的是网站页面，**而非发行版本挂单 API**。网页访问属于尽力而为：即使 API 访问正常，Discogs 仍可能返回 HTTP
403 或人机验证挑战。遇到此类情况时，命令会直接报错而非返回空列表；它不会重试、绕过验证、携带 API
Token 或 Cookie，也不会启动浏览器。网页请求使用 Node.js 内置 HTTPS 客户端；API 请求继续使用原有传输层。2026-10-25 对发行版本
`2980551`
的一次 PJAX 读取返回了 22 条报价，与 API 返回的在售数量一致。该未公开的网页路由可能独立于公开 API 发生变化。

```sh
groovectl --quiet marketplace listings 2980551 --ships-from "United Kingdom" \
  --currency GBP --min-media "VG+" --min-sleeve "VG+" \
  --max-price 150 --min-seller-rating 99 --sort price-asc --all --limit 10 --json

# 或者先在浏览器中将英文发行版本 Marketplace 页面保存为 HTML，再本地解析。
groovectl marketplace listings 2117312 --html "/path/to/saved-page.html" \
  --ships-from "United Kingdom" --min-media "VG+" --json
```

默认读取 1 页（50 条报价）；在线读取支持
`--page`、`--per-page`（上限 100）、`--all`、`--limit` 与
`--sort`（`price-asc`、`price-desc`、`listed-desc`、`listed-asc`、`condition-desc`、`condition-asc`）。`--all`
按顺序逐页抓取，最多抓取 100 页；`--limit`
在输出足够多匹配报价后立即停止后续抓取；若后续页面请求失败，命令将以非零状态码退出。JSON 模式会缓冲至全部完成后统一输出；JSONL 模式在出错前可能已输出部分记录。`--html`
仅读取提供的单个页面，且不能与 `--page`、`--all` 或 `--sort`
同时使用。本地 HTML 读取不访问网络，文件大小上限为 10
MiB，且数据时效未知。遇到无法识别的页面结构、发行版本不匹配、分页不一致或验证/登录页面时，命令会报错而非返回零条结果。

筛选条件仅作用于已读取的页面。`--ships-from`
筛选的是**卖家所在国家/地区**，而非发行版本的发行国家或收货目的地。`--currency`
筛选的是商品原始标价币种，不会请求汇率换算。`--max-price` 必须配合 `--currency`
使用，且不包含运费与税费。品相等级从低到高依次为：`P`、`F`、`G`、`G+`、`VG`、`VG+`、`NM`、`M`。未知/通用封套等级以及未知卖家评分均无法通过设定的最低门槛。页面上标记为不可购买的报价默认会被排除，除非显式传入
`--include-unavailable`。

每条结果包含 `marketplaceUrl`、商品
`price`、`condition`、`sleeveCondition`、`comments`、`shipsFrom`、`seller`（用户名、好评率、评价数）、`shippingText`、`availability`、`source`、`sourceUrl`
与 `readAt`。其中 `readAt`
是 CLI 解析该页面的时间，而非保存本地 HTML 快照的时间。`shippingText`
是页面上针对其目的地显示的未经核验运费文案（目的地可能未知），不会计入价格中。品相等级与播放描述均来自卖家自述，且这些报价未经
`listing get` 核验；在访问条件允许时，可使用 `listing get`
传入候选挂单 ID 进行独立的 API 校验。输出中不包含购物车状态、账号私有字段或任何凭据。

## AI Agent 与自动化使用

Groovectl 专为 AI Agent 与脚本设计，作为纯粹的 Discogs
CLI 可稳定调用，无需自行抓取网页：

- **离线发现命令结构**：运行 `groovectl schema --compact`（或
  `groovectl schema marketplace`）即可获取实时的机器可读 JSON 元数据，涵盖命令、参数、选项、枚举值、安全标志与退出码。
- **结构化错误输出**：传入 `--error-format json` 或设置
  `GROOVECTL_ERROR_FORMAT=json`，所有用法、认证、限流或上游错误都会以单个 JSON 对象输出到 stderr（`{ error: { code, kind, message, remediation, httpStatus, exitCode } }`）。
- **干净输出与 Token 预算控制**：组合使用 `--quiet`、`--json`（或
  `--format jsonl`）、`--fields` 与 `--limit`，确保 stdout 干净且输出体积可控。
- **安全的非交互式写操作**：非 TTY 环境下绝不会卡在交互提示上；每次写操作均可先通过
  `--dry-run` 预览，并在获得明确确认后再为删除操作传入 `--yes`。

```sh
# 推荐为 AI 工具调用设置的环境变量
export GROOVECTL_ERROR_FORMAT=json

groovectl schema --compact
groovectl --quiet search "Kind of Blue" --type master --limit 5 --json
groovectl --quiet master versions 5460 --country Japan --media-format Vinyl --limit 10 --json
groovectl --quiet release get 249504 --fields id,title,labels,identifiers,notes,community,lowestPrice,numForSale --json
groovectl --quiet marketplace price-suggestions 249504 --json
groovectl --quiet marketplace listings 249504 --min-media VG+ --limit 10 --json
```

## 身份认证

公开数据库读取支持匿名访问；数据库搜索则需要 Discogs User
Token。Token 解析按以下优先级顺序进行：

1. `--token-stdin`
2. `DISCOGS_TOKEN`
3. 通过 `--token` 触发的显式隐藏输入提示
4. 通过 `auth login` 写入的系统凭据库

```sh
# 隐藏交互式输入提示；验证通过后再保存到 Keychain/系统凭据库。
groovectl --token auth login

# 供自动化使用的临时 Token，不会被持久化保存。
printf '%s\n' "$DISCOGS_TOKEN" \
  | groovectl --token-stdin search "Kind of Blue" --type release --json

groovectl auth status --json
groovectl auth logout
```

`auth logout`
仅删除本地存储的凭据；如需使该 Token 彻底失效，请在 Discogs 账号设置中将其吊销。

## 配置

Groovectl 将非敏感配置保存在符合各平台规范的用户配置目录中。Token 绝不会写入该配置文件。

```sh
groovectl config get --json
groovectl config set format jsonl
groovectl config set timeoutMs 45000
groovectl config set maxRateLimitWaitMs 60000
```

支持的配置键包括 `format`、`color`、`locale`、`timeoutMs` 与
`maxRateLimitWaitMs`。其中 `format`、请求超时时间与最大可接受的 `Retry-After`
等待时长在 P0 中已生效。`--timeout`
可在单次调用中覆盖已保存的超时配置，作用于每次 HTTP 请求尝试；由于存在重试与限流等待，命令总耗时可能会更长。`--verbose`
会将脱敏后的方法、路径、状态码与耗时诊断信息输出到 stderr，绝不包含 Token、查询参数值或请求体。

## 可靠性

GET 请求在遇到瞬时网络故障或 Discogs
502/503/504 错误时，会执行带上限的指数退避重试。收到 429 响应时，仅当 Discogs 返回的
`Retry-After`
位于配置的安全上限内才会重试。跨域分页 URL 会被拒绝。写请求绝不会自动重试。限流响应头用于控制后续请求节流，管道中断（broken
pipe）时会在 Shell 管道中干净退出。系统凭据库仅在实际访问时才会初始化；即使系统缺少凭据库服务，也不会影响帮助信息、版本号、配置或显式传入 Token 的正常使用。取消交互提示将以退出码
`10` 退出。

稳定的退出码分类包括：用法/校验错误 `2`、身份认证错误 `3`、权限不足
`4`、资源未找到 `5`、限流 `6`、上游错误 `7`、网络错误 `8`，以及用户取消/需要确认
`10`。

## 安全性

请勿在公开 Issue 中报告安全漏洞。详情请参阅 [SECURITY.md](SECURITY.md)。

## 发布

维护者需要 Node.js 24+、pnpm 10 以及 `groovectl` 的 npm 发布权限。`package.json`
中的包名和版本号必须与发布标签一致。

1. 更新版本号与变更日志，提交发布变更，并等待该精确提交上的三个平台 CI 任务全部通过。
2. 在干净的工作区中运行 `pnpm release:check` 与 `pnpm verify:package`。
3. 如有需要，通过 `npm login --registry=https://registry.npmjs.org` 完成登录。
4. 运行 `npm publish --dry-run` 检查发布内容，确认无误后执行
   `npm publish`。发布流程会自动运行发布校验并构建分发产物。
5. 使用 `npm view groovectl version`
   验证已发布版本，在隔离目录中安装该版本，并测试 `groovectl version --json`
   与帮助命令。
6. 仅在 npm 仓库发布成功后，再创建对应的 `vX.Y.Z` 标签。

现有 GitHub 工作流仅用于校验变更，不会自动发布软件包。首次 npm 发布使用交互式 npm 认证；后续自动化发布可采用受特定 GitHub 工作流授权的 npm
Trusted Publishing，无需存储长期有效的 npm 发布 Token。

## Groovectl 生态项目

| 仓库                                                                  | 定位                                                                                 |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| [`groovectl`](https://github.com/ShiTuoCheng/groovectl)               | Discogs CLI 与纯 Web 标准 TypeScript 核心库（`groovectl/core`）（本仓库）            |
| [`groovectl-mcp`](https://github.com/ShiTuoCheng/groovectl-mcp)       | 基于 Cloudflare Workers 的通用远程 Discogs MCP Server（Streamable HTTP + OAuth 2.1） |
| [`groovectl-skills`](https://github.com/ShiTuoCheng/groovectl-skills) | 让 AI 助手通过自然语言操作 `groovectl` 的 Agent Skill                                |

## 许可证

基于 [Apache License 2.0](LICENSE) 开源许可发布。版权与署名声明请参见
[NOTICE](NOTICE)。
