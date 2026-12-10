// Extra routing for the Vercel build output (.vercel/output/config.json, Build Output API v3). The Vercel adapter writes
// its own config.json and Vercel then ignores `rewrites`/`headers` in vercel.json, so these routes are added to that file
// after the build. The adapter's hook runs first (Astro puts the adapter at the front of the integrations), so
// config.json exists by then.
//
// 1. PostHog reverse proxy (components/Analytics.astro sends to /cn-relay, so ad blockers don't drop it).
// 2. Markdown content negotiation (acceptmarkdown.com): a request with `Accept: text/markdown` for a page in
//    MARKDOWN_PAGES gets that page's Markdown twin (built by src/pages/**/*.md.ts) instead of the HTML, and an unknown
//    path gets 404.md with status 404. Those URLs answer with `Vary: Accept` either way, so caches keep the two apart.
//    Browsers never send text/markdown, so they keep getting HTML. Fetched directly (/about.md, linked from llms.txt
//    and each page's <link rel="alternate" type="text/markdown">), a Markdown file answers with a
//    `Link: <https://www.cargo-navis.com/about>; rel="canonical"` header: Markdown has no <head> for a canonical tag,
//    so the header tells Google the HTML page is the one to index. Agents read the body and ignore it.
// 3. Language by country: a visitor from HR, BA, RS, ME or XK who lands on the English home `/` from outside the site
//    is sent to the Croatian home `/hr/` (302). Arriving from outside = no Referer, or one from another site. A click
//    inside the site (the EN switch, the logo on an English page) sends this site as the Referer, so a visitor who chose
//    English stays on it. Crawlers are never redirected, so Google indexes `/` as English and finds `/hr/` via hreflang.

import { readFile, writeFile } from 'node:fs/promises';

/** @typedef {{ type: string, key?: string, value?: string }} Condition */
/** @typedef {{ src?: string, dest?: string, handle?: string, status?: number, continue?: boolean, headers?: Record<string, string>, has?: Condition[], missing?: Condition[] }} Route */
/** @typedef {{ version: number, routes: Route[], overrides?: Record<string, { path?: string, contentType?: string }> }} VercelConfig */

export const POSTHOG_PROXY_ROUTES = [
  { src: '^/cn-relay/static/(.*)$', dest: 'https://eu-assets.i.posthog.com/static/$1' },
  { src: '^/cn-relay/(.*)$', dest: 'https://eu.i.posthog.com/$1' },
];

export const MARKDOWN_CONTENT_TYPE = 'text/markdown; charset=utf-8';

// Header values in `has` are regular expressions. Written to match the same way whether the router anchors them
// (`^…$`) or not, so any Accept list naming text/markdown (alone or next to text/html, as some agents send) matches.
export const MARKDOWN_ACCEPT = '.*text/markdown.*';

/** Pages with a Markdown twin: page path → file in the static output. Keep in step with the .md.ts routes in src/pages. */
export const MARKDOWN_PAGES = [
  { path: '/', file: 'index.md' },
  { path: '/hr/', file: 'hr/index.md' },
  { path: '/about', file: 'about.md' },
  { path: '/hr/about', file: 'hr/about.md' },
];
export const NOT_FOUND_MARKDOWN = '404.md';

const acceptsMarkdown = [{ type: 'header', key: 'accept', value: MARKDOWN_ACCEPT }];
const escapeRegex = (/** @type {string} */ s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** `/` → `^/?$`, `/hr/` and `/hr` → `^/hr/?$`: the page with or without its trailing slash. */
export const pageSrc = (/** @type {string} */ path) => `^${escapeRegex(path.replace(/\/+$/, ''))}/?$`;

/** Countries whose visitors get the Croatian home (ISO 3166-1, as in Vercel's `x-vercel-ip-country`). */
export const CROATIAN_COUNTRIES = ['HR', 'BA', 'RS', 'ME', 'XK'];

// Like MARKDOWN_ACCEPT, these match the same way anchored or not. A Referer from this site (or a Vercel preview of it):
export const OWN_REFERER = 'https://((www\\.)?cargo-navis\\.com|[^/]+\\.vercel\\.app)(/.*)?';
// Crawlers and link-preview fetchers (Googlebot, bingbot, LinkedInBot, Applebot, facebookexternalhit, ...). Character
// classes rather than a case-insensitive flag, which Vercel does not document.
export const CRAWLER_UA = '.*([Bb]ot|[Cc]rawl|[Ss]pider|[Ss]lurp|facebookexternalhit).*';

/** @returns {Route[]} The country redirect on `/` (see 3. above). Not for Markdown requests: those are rewritten first. */
export const countryRoutes = () => [
  {
    src: pageSrc('/'),
    has: [{ type: 'header', key: 'x-vercel-ip-country', value: `(${CROATIAN_COUNTRIES.join('|')})` }],
    missing: [
      { type: 'header', key: 'referer', value: OWN_REFERER },
      { type: 'header', key: 'user-agent', value: CRAWLER_UA },
    ],
    status: 302,
    headers: { Location: '/hr/', 'Cache-Control': 'private, no-store' },
  },
];

/** @returns {Route[]} Routes for the main phase (before the filesystem): Vary on the HTML, Markdown on request. */
export const markdownPageRoutes = () =>
  MARKDOWN_PAGES.flatMap(({ path, file }) => [
    { src: pageSrc(path), headers: { Vary: 'Accept' }, continue: true },
    { src: pageSrc(path), has: acceptsMarkdown, dest: `/${file}`, headers: { 'Content-Type': MARKDOWN_CONTENT_TYPE } },
  ]);

/**
 * @param {string} site Origin of the canonical URLs (astro.config.mjs `site`), e.g. https://www.cargo-navis.com
 * @returns {Route[]} A `Link: rel="canonical"` header on each Markdown file, pointing to its HTML page.
 */
export const markdownCanonicalRoutes = (site) =>
  MARKDOWN_PAGES.map(({ path, file }) => ({
    src: `^/${escapeRegex(file)}$`,
    headers: { Link: `<${new URL(path, site).href}>; rel="canonical"` },
    continue: true,
  }));

/** @returns {Route[]} Routes for misses (after the filesystem, before the HTML 404 catch-all). */
export const markdownNotFoundRoutes = () => [
  { src: '^/.*$', headers: { Vary: 'Accept' }, continue: true },
  {
    src: '^/.*$',
    has: acceptsMarkdown,
    dest: `/${NOT_FOUND_MARKDOWN}`,
    status: 404,
    headers: { 'Content-Type': MARKDOWN_CONTENT_TYPE },
  },
];

/**
 * Adds the routes above to the adapter's config and returns it (mutated in place).
 * @param {VercelConfig} config
 * @param {{ site?: string }} [options] Without `site`, the Markdown files get no canonical header.
 */
export const patchVercelConfig = (config, { site } = {}) => {
  // Main phase, before the filesystem handler, so the 404 catch-all after it never sees /cn-relay, a Markdown
  // request for `/` is rewritten before index.html would be served, and the country redirect runs before it too.
  const fs = config.routes.findIndex((r) => r.handle === 'filesystem');
  config.routes.splice(
    fs === -1 ? 0 : fs,
    0,
    ...POSTHOG_PROXY_ROUTES,
    ...markdownPageRoutes(),
    ...(site ? markdownCanonicalRoutes(site) : []),
    ...countryRoutes(),
  );

  // Routes after the filesystem handler only run on a miss. The adapter ends them with `^/.*$` → /404.html (status
  // 404); the Markdown 404 goes right before it.
  const after = config.routes.findIndex((r) => r.handle === 'filesystem');
  const notFound = config.routes.findIndex((r, i) => i > after && r.status === 404 && r.src === '^/.*$');
  config.routes.splice(notFound === -1 ? config.routes.length : notFound, 0, ...markdownNotFoundRoutes());

  // Content type of the Markdown files themselves (also when fetched directly, e.g. /index.md).
  config.overrides ??= {};
  for (const file of [...MARKDOWN_PAGES.map((p) => p.file), NOT_FOUND_MARKDOWN]) {
    config.overrides[file] = { ...config.overrides[file], contentType: MARKDOWN_CONTENT_TYPE };
  }
  return config;
};

/** `site` from astro.config.mjs, read when the config is resolved, used when the build is done. */
/** @type {string | undefined} */
let site;

/** @type {import('astro').AstroIntegration} */
export const vercelRoutes = {
  name: 'vercel-routes',
  hooks: {
    'astro:config:done': ({ config }) => {
      site = config.site;
    },
    'astro:build:done': async ({ logger }) => {
      const file = new URL('../.vercel/output/config.json', import.meta.url);
      let config;
      try {
        config = JSON.parse(await readFile(file, 'utf8'));
      } catch {
        logger.warn('No .vercel/output/config.json; PostHog proxy, Markdown and redirect routes not added.');
        return;
      }
      if (!site) logger.warn('No `site` in astro.config.mjs; Markdown files get no canonical header.');
      await writeFile(file, JSON.stringify(patchVercelConfig(config, { site }), null, '\t'));
      logger.info('Added PostHog proxy (/cn-relay), Markdown negotiation, Markdown canonicals and country redirect routes.');
    },
  },
};
