# letusblockclaude

**在 ClaudeBot 吃掉你带宽之前，把它拦在门外。**

零依赖的 Node 18+ 小工具：一份人工维护的爬虫 UA 名单 + 一套直接能用的规则 —— Cloudflare WAF、nginx、robots.txt —— 外加一个真的会去请求你站点做验证的 `check` 命令。

```bash
git clone https://github.com/rectinajh/letusblockclaude
cd letusblockclaude
node cli.mjs expression                      # 粘进 Cloudflare WAF → Custom rules → Edit expression
node cli.mjs nginx --part map > /etc/nginx/conf.d/letusblockclaude.conf
node cli.mjs check https://example.com       # 验证：全部被拦 = 退出码 0
```

MIT。和 Anthropic 无关。

## 为什么做这个

AI 爬虫不给你带来客户，只带来请求。
2026-12 某个真实站点：这份 `all` 名单在 30 天里命中 **55,360 次请求 —— 占全部流量的 12.3%**，而同一时期四项人类行为计数全是 0。

## 拦什么

唯一数据源：[`data/crawlers.json`](data/crawlers.json)（55 条，每条有 vendor / tier / use）。

| 分组 | UA 数 | 覆盖 |
|---|---:|---|
| `claude`（默认） | 5 | 只拦 Anthropic：`ClaudeBot`（训练）、`Claude-User`、`Claude-SearchBot`、`anthropic-ai`、`Claude-Web` |
| `ai` | 23 | `claude` + `GPTBot`、`OAI-SearchBot`、`ChatGPT-User`、`PerplexityBot`、`Perplexity-User`、`CCBot`、`Bytespider`、`Amazonbot`、`meta-externalagent` … |
| `seo` | 8 | `SemrushBot`、`AhrefsBot`、`MJ12bot`、`DotBot`、`DataForSeoBot` … |
| `all` | 55 | 全部：`ai` + `seo` + 生产日志里真实见过的 MCP 目录 / 索引小爬虫（`mcptry.com indexer`、`mcpbeat`、`LivelapBot` …） |

Anthropic 官方文档：[Does Anthropic crawl data from the web?](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-website-owners-prevent-anthropic-from-crawling-their-website) —— `ClaudeBot` 是训练爬虫，`Claude-User` 是用户发起，`Claude-SearchBot` 是搜索索引。

> 拦 `Claude-User` / `Claude-SearchBot` 的副作用：Claude 回答用户问题时也可能看不到你的内容。只想「退出训练」的话，只拦 `ClaudeBot`。

## 命令

```bash
node cli.mjs list       [--group claude|ai|seo|all] [--json]
node cli.mjs expression [--group ...]   # Cloudflare WAF 表达式
node cli.mjs nginx      [--group ...] [--part map|server|both]
node cli.mjs robots     [--group ...]   # robots.txt 屏蔽段
node cli.mjs regex      [--group ...]   # 通用 (?i)(...) 正则
node cli.mjs check <url> [--group ...]  # 用每个 UA 请求你的 URL；全被拦 = 退出码 0
node cli.mjs apply --zone <zone-id> --token <api-token> [--group claude] [--dry-run]
```

`--group` 默认 `claude`。每个分组的生成结果在 [`examples/`](examples/)。

## 1. Cloudflare WAF（推荐，边缘直接拦）

`node cli.mjs expression` → 控制台 **Security → WAF → Custom rules → Create rule** → **Edit expression** → 粘贴 → **Action: Block** → **Deploy**。

或者 CLI 直接建规则（token 需要 **Zone → Zone WAF → Edit**）：

```bash
CLOUDFLARE_API_TOKEN=... node cli.mjs apply --zone <ZONE_ID> --group claude
```

会建一条叫 `letusblockclaude (claude)` 的规则，重跑是更新不是重复建。如果该 zone 没有 custom ruleset，先在面板里任意建一条 Custom Rule。

## 2. nginx（源站层，没 Cloudflare 也能用）

```bash
node cli.mjs nginx --part map > /etc/nginx/conf.d/letusblockclaude.conf
node cli.mjs nginx --part server > /etc/nginx/snippets/letusblockclaude.conf
# 在要保护的 server { } 里加： include /etc/nginx/snippets/letusblockclaude.conf;
nginx -t && systemctl reload nginx
```

## 3. robots.txt

```bash
node cli.mjs robots >> public/robots.txt
```

robots.txt 只是「请求」，只对愿意遵守的爬虫有效 —— 要和 WAF/nginx 一起用，不能替代。

## 4. 验证

```bash
node cli.mjs check https://example.com --group claude
```

会按每个 UA 发一次请求（claude 5 次 / all 55 次），有任何没被拦就退出码 1。

## 局限（先读）

- **UA 是自己报的，可以伪造**。它拦住的是老实爬虫（也是流量大头），不是对抗黑客的安全边界。
- **Googlebot / Bingbot / Applebot / Twitterbot / curl 故意不在名单里**，不误伤搜索和健康检查。
- robots.txt 只是建议，不是强制。
- 只想退出训练、保留 Claude 搜索可见性：只拦 `ClaudeBot`。
- 想按 IP 段拦，看 [`xaronnn/anthropic-ip-blocklist`](https://github.com/xaronnn/anthropic-ip-blocklist)。
- 不是 DDoS 工具，只用于你自己运营的站点。

## 加新爬虫

在 [`data/crawlers.json`](data/crawlers.json) 加 `{ "token", "vendor", "tier", "use" }`（tier: `claude` | `ai` | `seo` | `junk`）→ `npm test` → `npm run examples`。请附上 UA 来源（日志行或官方文档）。

## License

[MIT](LICENSE)
