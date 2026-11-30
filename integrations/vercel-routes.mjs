// Extra routing for the Vercel build output (.vercel/output/config.json, Build Output API v3). The Vercel adapter writes
// its own config.json and Vercel then ignores `rewrites`/`headers` in vercel.json, so these routes are added to that file
// after the build. The adapter's hook runs first (Astro puts the adapter at the front of the integrations), so
// config.json exists by then.
//
// 1. PostHog reverse proxy (components/Analytics.astro sends to /cn-relay, so ad blockers don't drop it).
// 2. Markdown content negotiation (acceptmarkdown.com): a request with `Accept: text/markdown` for a page in
//    MARKDOWN_PAGES gets that page's Markdown twin (built by src/pages/**/*.md.ts) instead of the HTML, and an unknown
//    path gets 404.md with status 404. Those URLs answer with `Vary: Accept` either way, so caches keep the two apart.
//    Browsers never send text/markdown, so they keep getting HTML.

import { readFile, writeFile } from 'node:fs/promises';

/** @typedef {{ src?: string, dest?: string, handle?: string, status?: number, continue?: boolean, headers?: Record<string, string>, has?: { type: string, key?: string, value?: string }[] }} Route */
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
  { path: '/en/', file: 'en/index.md' },
  { path: '/about', file: 'about.md' },
  { path: '/en/about', file: 'en/about.md' },
];
export const NOT_FOUND_MARKDOWN = '404.md';

const acceptsMarkdown = [{ type: 'header', key: 'accept', value: MARKDOWN_ACCEPT }];
const escapeRegex = (/** @type {string} */ s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** `/` → `^/?$`, `/en/` and `/en` → `^/en/?$`: the page with or without its trailing slash. */
export const pageSrc = (/** @type {string} */ path) => `^${escapeRegex(path.replace(/\/+$/, ''))}/?$`;

/** @returns {Route[]} Routes for the main phase (before the filesystem): Vary on the HTML, Markdown on request. */
export const markdownPageRoutes = () =>
  MARKDOWN_PAGES.flatMap(({ path, file }) => [
    { src: pageSrc(path), headers: { Vary: 'Accept' }, continue: true },
    { src: pageSrc(path), has: acceptsMarkdown, dest: `/${file}`, headers: { 'Content-Type': MARKDOWN_CONTENT_TYPE } },
  ]);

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
 */
export const patchVercelConfig = (config) => {
  // Main phase, before the filesystem handler, so the 404 catch-all after it never sees /cn-relay and a Markdown request
  // for `/` is rewritten before index.html would be served.
  const fs = config.routes.findIndex((r) => r.handle === 'filesystem');
  config.routes.splice(fs === -1 ? 0 : fs, 0, ...POSTHOG_PROXY_ROUTES, ...markdownPageRoutes());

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

/** @type {import('astro').AstroIntegration} */
export const vercelRoutes = {
  name: 'vercel-routes',
  hooks: {
    'astro:build:done': async ({ logger }) => {
      const file = new URL('../.vercel/output/config.json', import.meta.url);
      let config;
      try {
        config = JSON.parse(await readFile(file, 'utf8'));
      } catch {
        logger.warn('No .vercel/output/config.json; PostHog proxy and Markdown routes not added.');
        return;
      }
      await writeFile(file, JSON.stringify(patchVercelConfig(config), null, '\t'));
      logger.info('Added PostHog proxy (/cn-relay) and Markdown negotiation routes.');
    },
  },
};
