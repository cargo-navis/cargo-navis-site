// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';
import react from '@astrojs/react';

import mdx from '@astrojs/mdx';

import vercel from '@astrojs/vercel';

import sitemap from '@astrojs/sitemap';

import { readFile, writeFile } from 'node:fs/promises';

// Sitemap URLs in the same form as each page's canonical (layouts/Layout.astro): no trailing slash, except the
// locale home pages `/` and `/en/`. Otherwise Google sees `/demo/` in the sitemap and `/demo` as canonical.
/** @param {string} url */
const toCanonical = (url) => {
  const u = new URL(url);
  if (!/^\/(en\/)?$/.test(u.pathname)) u.pathname = u.pathname.replace(/\/+$/, '');
  return u.href;
};

// PostHog reverse proxy (components/Analytics.astro sends to /cn-relay, so ad blockers don't drop it). The Vercel
// adapter writes its own routing (.vercel/output/config.json, Build Output API) and Vercel then ignores `rewrites` in
// vercel.json, so the proxy routes are added to that file after the build. The adapter's hook runs first (Astro puts
// the adapter at the front of the integrations), so config.json exists by then.
const POSTHOG_PROXY_ROUTES = [
  { src: '^/cn-relay/static/(.*)$', dest: 'https://eu-assets.i.posthog.com/static/$1' },
  { src: '^/cn-relay/(.*)$', dest: 'https://eu.i.posthog.com/$1' },
];

/** @type {import('astro').AstroIntegration} */
const posthogProxy = {
  name: 'posthog-proxy',
  hooks: {
    'astro:build:done': async ({ logger }) => {
      const file = new URL('./.vercel/output/config.json', import.meta.url);
      let config;
      try {
        config = JSON.parse(await readFile(file, 'utf8'));
      } catch {
        logger.warn('No .vercel/output/config.json; PostHog proxy routes not added.');
        return;
      }
      // Before the filesystem handler, so the 404 catch-all after it never sees /cn-relay.
      const at = config.routes.findIndex((/** @type {{ handle?: string }} */ r) => r.handle === 'filesystem');
      config.routes.splice(at === -1 ? 0 : at, 0, ...POSTHOG_PROXY_ROUTES);
      await writeFile(file, JSON.stringify(config, null, '\t'));
      logger.info('Added PostHog proxy routes (/cn-relay).');
    },
  },
};

// https://astro.build/config
export default defineConfig({
  site: 'https://www.cargo-navis.com',

  // hr = default locale served at `/` (SEO parity with current site),
  // en served at `/en/`. English content fills in later.
  i18n: {
    defaultLocale: 'hr',
    locales: ['hr', 'en'],
    routing: {
      prefixDefaultLocale: false,
      redirectToDefaultLocale: false,
    },
  },

  vite: {
    plugins: [tailwindcss()]
  },

  integrations: [
    posthogProxy,
    react(),
    mdx(),
    sitemap({
      // Same hreflang codes as the <link rel="alternate"> tags in layouts/Layout.astro (`hr`, `en`, `x-default`).
      i18n: {
        defaultLocale: 'hr',
        locales: { hr: 'hr', en: 'en' },
      },
      serialize: (item) => {
        const links = item.links?.map((link) => ({ ...link, url: toCanonical(link.url) }));
        const hr = links?.find((link) => link.lang === 'hr');
        return {
          ...item,
          url: toCanonical(item.url),
          links: links && hr ? [...links, { lang: 'x-default', url: hr.url }] : links,
        };
      },
    }),
  ],
  adapter: vercel()
});