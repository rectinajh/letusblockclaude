import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';

import { loadCatalog, selectCrawlers, GROUPS } from '../src/data.mjs';
import {
  cloudflareExpression,
  escapeRegex,
  nginxMap,
  nginxServerRule,
  robotsTxt,
  userAgentRegex,
} from '../src/generators.mjs';
import { buildCloudflareRulePayload, cloudflareRuleDescription } from '../src/cloudflare.mjs';

test('catalog is valid: unique tokens, non-empty tiers', () => {
  const { crawlers } = loadCatalog();
  const seen = new Set();
  for (const c of crawlers) {
    assert.ok(c.token && c.vendor && c.tier, JSON.stringify(c));
    assert.ok(!seen.has(c.token.toLowerCase()), `duplicate token ${c.token}`);
    seen.add(c.token.toLowerCase());
  }
  assert.ok(crawlers.some((c) => c.token === 'ClaudeBot'));
});

test('groups: claude is the 5 Anthropic UAs; ai includes them; all is everything', () => {
  const claude = selectCrawlers('claude');
  assert.deepEqual(claude.map((c) => c.token), ['ClaudeBot', 'Claude-User', 'Claude-SearchBot', 'anthropic-ai', 'Claude-Web']);
  assert.ok(selectCrawlers('ai').length > claude.length);
  assert.ok(selectCrawlers('ai').some((c) => c.token === 'GPTBot'));
  assert.equal(selectCrawlers('all').length, loadCatalog().crawlers.length);
  assert.throws(() => selectCrawlers('nope'), /Unknown group/);
  assert.deepEqual(Object.keys(GROUPS), ['claude', 'ai', 'seo', 'all']);
});

test('Cloudflare expression: one parenthesised contains per UA', () => {
  const expr = cloudflareExpression(selectCrawlers('claude'));
  assert.equal((expr.match(/http\.user_agent contains/g) ?? []).length, 5);
  assert.match(expr, /\(http\.user_agent contains "ClaudeBot"\)/);
  assert.ok(expr.includes(' or '));
  assert.ok(!expr.includes('Googlebot'));
});

test('nginx map: default 0, escaped dots/spaces, and server rule', () => {
  const map = nginxMap(selectCrawlers('all'));
  assert.match(map, /map \$http_user_agent \$letusblockclaude_bad_bot \{/);
  assert.match(map, /default 0;/);
  assert.ok(map.includes('~*visionheight\\.com 1;'));
  assert.ok(map.includes('~*mcptry\\.com\\sindexer 1;'));
  assert.ok(map.includes('~*Glama/ 1;'));
  assert.equal(escapeRegex('a b.c'), 'a\\sb\\.c');
  assert.match(nginxServerRule(), /if \(\$letusblockclaude_bad_bot\) \{ return 403; \}/);
});

test('robots.txt lists every selected UA with Disallow: /', () => {
  const robots = robotsTxt(selectCrawlers('claude'));
  for (const c of selectCrawlers('claude')) {
    assert.ok(robots.includes(`User-agent: ${c.token}`));
  }
  assert.equal((robots.match(/Disallow: \//g) ?? []).length, 5);
});

test('generic regex and Cloudflare rule payload', () => {
  const rx = userAgentRegex(selectCrawlers('claude'));
  assert.ok(rx.startsWith('(?i)('));
  assert.ok(rx.includes('ClaudeBot|Claude-User|Claude-SearchBot'));
  const payload = buildCloudflareRulePayload(selectCrawlers('claude'), 'claude');
  assert.equal(payload.action, 'block');
  assert.equal(payload.enabled, true);
  assert.equal(payload.description, cloudflareRuleDescription('claude'));
  assert.ok(payload.expression.includes('ClaudeBot'));
});

test('CLI: list --group claude --json and expression', () => {
  const out = execFileSync(process.execPath, ['cli.mjs', 'list', '--group', 'claude', '--json'], {
    encoding: 'utf8',
  });
  const rows = JSON.parse(out);
  assert.equal(rows.length, 5);
  assert.equal(rows[0].token, 'ClaudeBot');
  const expr = execFileSync(process.execPath, ['cli.mjs', 'expression'], { encoding: 'utf8' });
  assert.match(expr, /ClaudeBot/);
});
