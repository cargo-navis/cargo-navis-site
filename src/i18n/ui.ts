// Site locales. en = default (served at /), hr at /hr/. Page copy lives in src/site/copy.ts and copy.en.ts.

export const locales = ['en', 'hr'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'en';

// Extra hreflang codes that point at the Croatian pages, so Google shows them to people searching in Bosnian or
// Serbian. Keep in step with the sitemap's serialize() in astro.config.mjs.
export const HR_HREFLANG_ALIASES = ['bs', 'sr'] as const;
