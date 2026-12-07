// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';
import react from '@astrojs/react';

import mdx from '@astrojs/mdx';

import vercel from '@astrojs/vercel';

import sitemap from '@astrojs/sitemap';

import { vercelRoutes } from './integrations/vercel-routes.mjs';

// Sitemap URLs in the same form as each page's canonical (layouts/Layout.astro): no trailing slash, except the
// locale home pages `/` and `/hr/`. Otherwise Google sees `/demo/` in the sitemap and `/demo` as canonical.
/** @param {string} url */
const toCanonical = (url) => {
  const u = new URL(url);
  if (!/^\/(hr\/)?$/.test(u.pathname)) u.pathname = u.pathname.replace(/\/+$/, '');
  return u.href;
};

// https://astro.build/config
export default defineConfig({
  site: 'https://www.cargo-navis.com',

  // en = default locale served at `/`, hr served at `/hr/`. Visitors from HR, BA, RS, ME and XK landing on `/` are sent
  // to `/hr/` by a routing rule (integrations/vercel-routes.mjs).
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'hr'],
    routing: {
      prefixDefaultLocale: false,
      redirectToDefaultLocale: false,
    },
  },

  vite: {
    plugins: [tailwindcss()]
  },

  integrations: [
    // PostHog proxy (/cn-relay) and Markdown content negotiation, added to the Vercel build output.
    vercelRoutes,
    react(),
    mdx(),
    sitemap({
      // Same hreflang codes as the <link rel="alternate"> tags in layouts/Layout.astro: `en`, `hr`, the Croatian page
      // again for Bosnian and Serbian searchers (HR_HREFLANG_ALIASES in src/i18n/ui.ts), and `x-default` = English.
      i18n: {
        defaultLocale: 'en',
        locales: { en: 'en', hr: 'hr' },
      },
      serialize: (item) => {
        const links = item.links?.map((link) => ({ ...link, url: toCanonical(link.url) }));
        const en = links?.find((link) => link.lang === 'en');
        const hr = links?.find((link) => link.lang === 'hr');
        return {
          ...item,
          url: toCanonical(item.url),
          links:
            links && en && hr
              ? [...links, ...['bs', 'sr'].map((lang) => ({ lang, url: hr.url })), { lang: 'x-default', url: en.url }]
              : links,
        };
      },
    }),
  ],
  adapter: vercel()
});