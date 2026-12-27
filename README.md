# letusblockclaude

[![CI](https://github.com/rectinajh/letusblockclaude/actions/workflows/ci.yml/badge.svg)](https://github.com/rectinajh/letusblockclaude/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE) [![Declauder](https://img.shields.io/badge/Declauder-blocking%20ClaudeBot-d97706)](https://github.com/rectinajh/letusblockclaude#become-a-declauder) · [中文](README.zh-CN.md)

**Block ClaudeBot — and the rest of the AI crawler spam — before it eats your bandwidth.**

```bash
git clone https://github.com/rectinajh/letusblockclaude
cd letusblockclaude
node cli.mjs expression            # paste into Cloudflare WAF → Custom rules → Edit expression
node cli.mjs nginx --part map > /etc/nginx/conf.d/letusblockclaude.conf
node cli.mjs check https://example.com   # prove the block works (exit 0 = all blocked)
```

Zero dependencies. Node 18+. MIT. Not affiliated with Anthropic.

> **Become a Declauder.** *declaude* (v.) — take your site back from Claude's crawler. One command, no ceremony. [Start here →](#become-a-declauder)

---

## Why

AI crawlers don't bring you customers — they just bring requests.
On one live site in Dec 2026, the `all` list matched **55,360 requests in 30 days — 12.3% of all traffic** — while all four human-behaviour counters were zero.
letusblockclaude makes it trivial to say no: a curated UA list, copy-paste rules for the stacks people actually run, and a command that checks your own site is returning 403 to the bots.

## What it blocks

One source of truth: [`data/crawlers.json`](data/crawlers.json) (55 entries, each with vendor + tier + use).

| Group | UAs | What it covers |
|---|---:|---|
| `claude` *(default)* | 5 | Anthropic only — `ClaudeBot` (training), `Claude-User`, `Claude-SearchBot`, `anthropic-ai`, `Claude-Web` |
| `ai` | 23 | `claude` + `GPTBot`, `OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `Perplexity-User`, `CCBot`, `Bytespider`, `Amazonbot`, `meta-externalagent`, … |
| `seo` | 8 | `SemrushBot`, `AhrefsBot`, `MJ12bot`, `DotBot`, `DataForSeoBot`, … |
| `all` | 55 | everything: `ai` + `seo` + the MCP-directory / indexer junk we saw in the wild (`mcptry.com indexer`, `mcpbeat`, `LivelapBot`, …) |

Anthropic's three current bots are documented in ["Does Anthropic crawl data from the web?"](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-website-owners-prevent-anthropic-from-crawling-their-website): `ClaudeBot` (training), `Claude-User` (user-initiated fetches), `Claude-SearchBot` (search).

> Blocking `Claude-User` / `Claude-SearchBot` also removes your content from user-directed Claude answers. If you only want out of training, block `ClaudeBot` alone.

## Commands

```bash
node cli.mjs list       [--group claude|ai|seo|all] [--json]
node cli.mjs expression [--group ...]   # Cloudflare WAF expression
node cli.mjs nginx      [--group ...] [--part map|server|both]
node cli.mjs robots     [--group ...]   # robots.txt block
node cli.mjs regex      [--group ...]   # generic (?i)(...) regex
node cli.mjs check <url> [--group ...]  # send each UA to your URL; exit 0 if all blocked
node cli.mjs apply --zone <zone-id> --token <api-token> [--group claude] [--dry-run]
```

`--group` defaults to `claude`. Generated files for every group live in [`examples/`](examples/).

## 1. Cloudflare WAF (recommended — blocked before it reaches your origin)

```bash
node cli.mjs expression                # 5 Claude UAs
node cli.mjs expression --group all    # all 55
```

Cloudflare dashboard → your zone → **Security → WAF → Custom rules → Create rule**:

1. **Rule name**: `letusblockclaude`
2. **When incoming requests match…** → **Edit expression** → paste the output of `node cli.mjs expression`
3. **Action**: **Block** → **Deploy**

Or apply it from the CLI (API token needs **Zone → Zone WAF → Edit**):

```bash
CLOUDFLARE_API_TOKEN=... node cli.mjs apply --zone <ZONE_ID> --group claude
```

The CLI creates a rule named `letusblockclaude (claude)`; re-running updates it instead of duplicating. If the zone has no custom ruleset yet, create any custom rule once in the dashboard first.

## 2. nginx (origin-level, works without Cloudflare)

```bash
# http context — on Debian/Ubuntu /etc/nginx/conf.d/*.conf is included automatically
node cli.mjs nginx --part map > /etc/nginx/conf.d/letusblockclaude.conf

# server context — save the snippet and include it inside your server { } block
node cli.mjs nginx --part server > /etc/nginx/snippets/letusblockclaude.conf
#   include /etc/nginx/snippets/letusblockclaude.conf;

nginx -t && systemctl reload nginx
```

The generated map is case-insensitive (`~*`), escapes dots/spaces, keeps `default 0`, and the include only adds `if ($letusblockclaude_bad_bot) { return 403; }`.

## 3. robots.txt

```bash
node cli.mjs robots >> public/robots.txt
```

robots.txt is advisory — it only stops crawlers that choose to respect it. Use it alongside a WAF/nginx rule, not instead of one.

## 4. Verify

```bash
node cli.mjs check https://example.com --group claude
```

```text
BLOCKED  403  ClaudeBot
BLOCKED  403  Claude-User
BLOCKED  403  Claude-SearchBot
BLOCKED  403  anthropic-ai
BLOCKED  403  Claude-Web

5/5 blocked
```

It sends one request per selected UA (5 for `claude`, 55 for `all`) and exits 1 if anything got through.

## Limitations — read this first

- **User-Agent is self-reported and spoofable.** This stops the well-behaved standard crawlers (which is where the volume is) — it is not a security boundary against a determined attacker.
- **UA blocking does nothing to real browsers / humans.** Googlebot, Bingbot, Applebot, Twitterbot and curl are deliberately *not* in the list.
- **robots.txt is a request, not enforcement.**
- `Claude-User` and `Claude-SearchBot` affect what Claude can see when answering users. Block only `ClaudeBot` if you just want out of training.
- For IP-range blocks see the related project [`xaronnn/anthropic-ip-blocklist`](https://github.com/xaronnn/anthropic-ip-blocklist).
- This is not a DDoS tool. Use it on sites you operate.

## Add a crawler

1. Add an entry to [`data/crawlers.json`](data/crawlers.json): `{ "token", "vendor", "tier", "use" }` (`tier`: `claude` | `ai` | `seo` | `junk`).
2. Run `npm test` (node built-in test runner — no install).
3. Run `npm run examples` to refresh the generated files.

Please include where the UA string was observed (a log line or a vendor doc).

## Become a Declauder

**Declauder** *(noun)* — a site owner who looked at what ClaudeBot was doing to their bandwidth, said *not mine*, and flipped the switch.

It is not a membership, a certificate, or a product. It is a decision: your site, your rules.

Three steps:

1. **Block it.** Run `node cli.mjs expression` in Cloudflare WAF, or `node cli.mjs nginx --part map` at your origin.
2. **Prove it.** Run `node cli.mjs check https://your.site --group claude` until it reports `5/5 blocked`.
3. **Say it.** Put the Declauder badge in your README:

[![Declauder](https://img.shields.io/badge/Declauder-blocking%20ClaudeBot-d97706)](https://github.com/rectinajh/letusblockclaude#become-a-declauder)

```markdown
[![Declauder](https://img.shields.io/badge/Declauder-blocking%20ClaudeBot-d97706)](https://github.com/rectinajh/letusblockclaude#become-a-declauder)
```

Then tell one other site owner. That is how a crawl becomes a wall.

## License

[MIT](LICENSE)
