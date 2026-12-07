import { defaultLocale, locales, type Locale } from './ui';

// Read the active locale from a URL. en lives at `/`, hr at `/hr/`.
export function getLocale(url: URL): Locale {
  const [, seg] = url.pathname.split('/');
  return (locales as readonly string[]).includes(seg) ? (seg as Locale) : defaultLocale;
}

// Build a locale-aware href. en keeps bare paths, hr is prefixed with /hr. The Croatian home is `/hr/`, its canonical
// URL (layouts/Layout.astro), so links to it skip the trailing-slash redirect.
export function localizePath(path: string, locale: Locale): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  return locale === defaultLocale ? clean : `/${locale}${clean}`;
}

// Drop any locale prefix from a pathname, yielding the locale-agnostic path.
// `/hr/demo` -> `/demo`, `/hr` -> `/`, `/demo` -> `/demo`.
export function stripLocale(pathname: string): string {
  const stripped = pathname.replace(new RegExp(`^/(${locales.join('|')})(?=/|$)`), '');
  return stripped === '' ? '/' : stripped;
}

// The current page in another locale — what the language switcher links to.
export function alternatePath(url: URL, locale: Locale): string {
  return localizePath(stripLocale(url.pathname), locale);
}
