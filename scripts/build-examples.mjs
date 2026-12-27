import { mkdirSync, writeFileSync } from 'node:fs';
import { selectCrawlers } from '../src/data.mjs';
import { cloudflareExpression, nginxMap, nginxServerRule, robotsTxt, userAgentRegex } from '../src/generators.mjs';

const out = new URL('../examples/', import.meta.url);
mkdirSync(out, { recursive: true });
const write = (name, text) => writeFileSync(new URL(name, out), text, 'utf8');

for (const group of ['claude', 'ai', 'seo', 'all']) {
  const crawlers = selectCrawlers(group);
  write(`cloudflare-waf-${group}.txt`, cloudflareExpression(crawlers) + '\n');
  write(`robots-${group}.txt`, robotsTxt(crawlers));
  write(`regex-${group}.txt`, userAgentRegex(crawlers) + '\n');
}

write('nginx-map-claude.conf', nginxMap(selectCrawlers('claude')));
write('nginx-map-all.conf', nginxMap(selectCrawlers('all')));
write('nginx-server-snippet.conf', nginxServerRule());
console.log('examples written');
