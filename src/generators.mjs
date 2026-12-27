/** Pure rule generators — every function is deterministic and side-effect free. */

/** Escape a literal substring for use inside an nginx / PCRE regex. */
export function escapeRegex(token) {
  return token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s');
}

/** Cloudflare WAF custom-rule expression (http.user_agent contains ...). */
export function cloudflareExpression(crawlers) {
  return crawlers.map((c) => `(http.user_agent contains "${c.token}")`).join(' or ');
}

export const NGINX_VAR = 'letusblockclaude_bad_bot';

/** An nginx `map` block. Put it in the http context (e.g. /etc/nginx/conf.d/). */
export function nginxMap(crawlers, variable = NGINX_VAR) {
  const lines = crawlers.map((c) => `    ~*${escapeRegex(c.token)} 1;`);
  return [
    '# letusblockclaude — generated. Put this file in /etc/nginx/conf.d/ (http context).',
    `map $http_user_agent $${variable} {`,
    '    default 0;',
    ...lines,
    '}',
    '',
  ].join('\n');
}

/** One line to put inside the `server { }` block you want to protect. */
export function nginxServerRule(variable = NGINX_VAR) {
  return [`# Add inside the server { } block:`, `if ($${variable}) { return 403; }`, ''].join('\n');
}

/** robots.txt block. Advisory only: it only works on crawlers that respect it. */
export function robotsTxt(crawlers) {
  return crawlers.map((c) => `User-agent: ${c.token}\nDisallow: /`).join('\n\n') + '\n';
}

/** Generic case-insensitive regex for Apache / custom WAFs. */
export function userAgentRegex(crawlers) {
  return `(?i)(${crawlers.map((c) => escapeRegex(c.token)).join('|')})`;
}
