import { readFileSync } from 'node:fs';

const DATA_URL = new URL('../data/crawlers.json', import.meta.url);

/** tier → which tiers a group includes. */
export const GROUPS = Object.freeze({
  claude: ['claude'],
  ai: ['claude', 'ai'],
  seo: ['seo'],
  all: ['claude', 'ai', 'seo', 'junk'],
});

export function loadCatalog() {
  return JSON.parse(readFileSync(DATA_URL, 'utf8'));
}

export function describeGroup(group) {
  const tiers = GROUPS[group];
  if (!tiers) throw new Error(`Unknown group "${group}". Valid: ${Object.keys(GROUPS).join(', ')}`);
  return tiers;
}

export function selectCrawlers(group = 'claude') {
  const tiers = describeGroup(group);
  return loadCatalog().crawlers.filter((c) => tiers.includes(c.tier));
}
