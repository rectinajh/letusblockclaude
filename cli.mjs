#!/usr/bin/env node

import process from 'node:process';

import { GROUPS, loadCatalog, selectCrawlers } from './src/data.mjs';
import {
  cloudflareExpression,
  nginxMap,
  nginxServerRule,
  robotsTxt,
  userAgentRegex,
} from './src/generators.mjs';
import { applyCloudflareRule, buildCloudflareRulePayload } from './src/cloudflare.mjs';

const HELP = `
letusblockclaude — block ClaudeBot and other AI crawlers.

USAGE
  letusblockclaude list       [--group claude|ai|seo|all] [--json]
  letusblockclaude expression [--group claude|ai|seo|all]
  letusblockclaude nginx      [--group claude|ai|seo|all] [--part map|server]
  letusblockclaude robots     [--group claude|ai|seo|all]
  letusblockclaude regex      [--group claude|ai|seo|all]
  letusblockclaude check <url> [--group claude|ai|seo|all]
  letusblockclaude apply --zone <zone-id> --token <api-token> [--group claude] [--dry-run]

GROUPS
  claude   Anthropic crawlers only: ClaudeBot, Claude-User, Claude-SearchBot, ... (default, 5 UAs)
  ai       claude + other major AI crawlers (GPTBot, PerplexityBot, CCBot, ...)
  seo      SEO audit crawlers (SemrushBot, AhrefsBot, ...)
  all      everything in data/crawlers.json (AI + SEO + low-value MCP/indexer bots)

EXAMPLES
  letusblockclaude expression                         # paste into Cloudflare WAF — Edit expression
  letusblockclaude expression > cloudflare-rule.txt
  letusblockclaude nginx --part map > /etc/nginx/conf.d/letusblockclaude.conf
  letusblockclaude nginx --part server > /etc/nginx/snippets/letusblockclaude.conf
  letusblockclaude check https://example.com          # verify all Claude UAs get blocked
  CLOUDFLARE_API_TOKEN=... letusblockclaude apply --zone $ZONE_ID --group claude

apply needs a Cloudflare API token with: Zone → Zone WAF → Edit.
`;

function parse(argv) {
  const opts = {};
  const pos = [];
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--') { pos.push(...argv.slice(i + 1)); break; }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 0) opts[a.slice(2, eq)] = a.slice(eq + 1);
      else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) opts[a.slice(2)] = argv[++i];
      else opts[a.slice(2)] = true;
    } else pos.push(a);
  }
  return { opts, pos };
}

function groupOf(opts) {
  return typeof opts.group === 'string' ? opts.group : 'claude';
}

async function checkUrl(url, group) {
  const crawlers = selectCrawlers(group);
  let allowed = 0;
  for (const c of crawlers) {
    try {
      const res = await fetch(url, {
        headers: { 'user-agent': c.token, accept: 'text/html,*/*' },
        redirect: 'follow',
        signal: AbortSignal.timeout(15000),
      });
      const text = await res.text().catch(() => '');
      const blocked =
        [403, 429, 503].includes(res.status) ||
        /sorry, you have been blocked|attention required/i.test(text.slice(0, 5000));
      if (!blocked) allowed += 1;
      console.log(`${blocked ? 'BLOCKED' : 'ALLOWED'}  ${String(res.status).padEnd(4)} ${c.token}`);
    } catch (err) {
      allowed += 1;
      console.log(`ERROR    ---- ${c.token}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  console.log(`\n${crawlers.length - allowed}/${crawlers.length} blocked`);
  return allowed === 0 ? 0 : 1;
}

async function main() {
  const { opts, pos } = parse(process.argv.slice(2));
  const cmd = pos[0];
  if (!cmd || cmd === 'help' || opts.help) {
    console.log(HELP);
    return 0;
  }
  if (cmd === 'list') {
    const crawlers = selectCrawlers(groupOf(opts));
    if (opts.json) console.log(JSON.stringify(crawlers, null, 2));
    else for (const c of crawlers) console.log(`${c.token}\t${c.tier}\t${c.vendor}`);
    return 0;
  }
  if (cmd === 'expression') {
    console.log(cloudflareExpression(selectCrawlers(groupOf(opts))));
    return 0;
  }
  if (cmd === 'nginx') {
    const crawlers = selectCrawlers(groupOf(opts));
    const part = typeof opts.part === 'string' ? opts.part : 'both';
    if (part === 'map') console.log(nginxMap(crawlers));
    else if (part === 'server') console.log(nginxServerRule());
    else {
      console.log(nginxMap(crawlers));
      console.log(nginxServerRule());
    }
    return 0;
  }
  if (cmd === 'robots') {
    console.log(robotsTxt(selectCrawlers(groupOf(opts))));
    return 0;
  }
  if (cmd === 'regex') {
    console.log(userAgentRegex(selectCrawlers(groupOf(opts))));
    return 0;
  }
  if (cmd === 'check') {
    const url = pos[1];
    if (!url) { console.error('check needs a URL: letusblockclaude check https://example.com'); return 2; }
    return checkUrl(url, groupOf(opts));
  }
  if (cmd === 'apply') {
    const zoneId = typeof opts.zone === 'string' ? opts.zone : process.env.CLOUDFLARE_ZONE_ID;
    const token = typeof opts.token === 'string' ? opts.token : process.env.CLOUDFLARE_API_TOKEN;
    const group = groupOf(opts);
    if (opts['dry-run'] || !token) {
      const payload = buildCloudflareRulePayload(selectCrawlers(group), group);
      console.log(JSON.stringify(payload, null, 2));
      if (!token) console.error('\n(no token; dry run only — pass --token or CLOUDFLARE_API_TOKEN to apply)');
      return 0;
    }
    const result = await applyCloudflareRule({ zoneId, token, group });
    console.log(JSON.stringify(result, null, 2));
    return 0;
  }
  console.error(`Unknown command: ${cmd}\n`);
  console.log(HELP);
  return 2;
}

main()
  .then((code) => { process.exitCode = code; })
  .catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  });
