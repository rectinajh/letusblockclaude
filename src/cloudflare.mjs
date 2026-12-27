import { selectCrawlers } from './data.mjs';
import { cloudflareExpression } from './generators.mjs';

export const CF_API_BASE = 'https://api.cloudflare.com/client/v4';

export function cloudflareRuleDescription(group) {
  return `letusblockclaude (${group})`;
}

export function buildCloudflareRulePayload(crawlers, group) {
  return {
    action: 'block',
    enabled: true,
    description: cloudflareRuleDescription(group),
    expression: cloudflareExpression(crawlers),
  };
}

/**
 * Create (or update) a WAF Custom Rule for the given group.
 * Requires an API token with: Zone → Zone WAF → Edit (a.k.a. Firewall Services → Edit).
 */
export async function applyCloudflareRule({ zoneId, token, group = 'claude', fetchImpl = globalThis.fetch, dryRun = false }) {
  if (!zoneId) throw new Error('Missing --zone (Cloudflare Zone ID)');
  if (!token) throw new Error('Missing --token or CLOUDFLARE_API_TOKEN');
  const crawlers = selectCrawlers(group);
  const payload = buildCloudflareRulePayload(crawlers, group);
  if (dryRun) return { dryRun: true, payload };
  const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
  const api = async (path, init = {}) => {
    const res = await fetchImpl(`${CF_API_BASE}${path}`, { ...init, headers: { ...headers, ...(init.headers ?? {}) } });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) {
      const detail = JSON.stringify(json?.errors ?? json ?? {}).slice(0, 400);
      throw new Error(`Cloudflare API ${res.status} ${path}: ${detail}`);
    }
    return json.result;
  };
  const rulesets = await api(`/zones/${zoneId}/rulesets`);
  const custom = (rulesets ?? []).find((r) => r.kind === 'zone' && r.phase === 'http_request_firewall_custom');
  if (!custom) {
    throw new Error('No zone custom ruleset (http_request_firewall_custom) found. Create one Custom Rule in the dashboard once, then re-run.');
  }
  const detail = await api(`/zones/${zoneId}/rulesets/${custom.id}`);
  const existing = (detail.rules ?? []).find(
    (r) => typeof r.description === 'string' && r.description.startsWith('letusblockclaude'),
  );
  if (existing) {
    await api(`/zones/${zoneId}/rulesets/${custom.id}/rules/${existing.id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return { action: 'updated', ruleId: existing.id, description: payload.description, expressionLength: payload.expression.length };
  }
  const created = await api(`/zones/${zoneId}/rulesets/${custom.id}/rules`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const rule = (created?.rules ?? []).find((r) => r.description === payload.description) ?? (created?.rules ?? [])[(created?.rules ?? []).length - 1];
  return { action: 'created', ruleId: rule?.id, description: payload.description, expressionLength: payload.expression.length };
}
