// Markdown twins of pages, for AI agents (acceptmarkdown.com). Served at /index.md, /en/index.md, /about.md,
// /en/about.md and /404.md by the .md.ts routes in src/pages, and in place of the HTML when a request sends
// `Accept: text/markdown` (integrations/vercel-routes.mjs). Built from the same copy the HTML renders, so the two never
// drift; only the few labels below are Markdown-only.
import { ABOUT_PATH, DEMO_PATH, PRIVACY_PATH, SITE } from '../consts';
import { localizePath } from '../i18n/utils';
import type { Locale } from '../i18n/ui';
import * as hrCopy from './copy';
import * as enCopy from './copy.en';

export const MARKDOWN_CONTENT_TYPE = 'text/markdown; charset=utf-8';

const copyFor = (locale: Locale): typeof hrCopy => (locale === 'en' ? enCopy : hrCopy);
const abs = (path: string) => new URL(path, SITE.url).href;
const link = (label: string, path: string) => `[${label}](${abs(path)})`;
/** Like localizePath, but the English home is `/en/` (its canonical URL), not `/en`. */
const pagePath = (path: string, locale: Locale) => (path === '/' && locale === 'en' ? '/en/' : localizePath(path, locale));

const LABELS = {
  hr: {
    stats: 'Dosad na platformi',
    customers: 'Prijevoznici koji koriste Cargo Navis',
    contact: 'Kontakt',
    more: 'Više',
    about: 'O nama',
    privacy: 'Politika privatnosti',
    home: 'Početna',
    login: 'Prijava u aplikaciju (za korisnike)',
    other: 'English version',
    llms: 'sažetak Cargo Navisa na engleskom, za AI asistente i agente',
    sitemap: 'sve stranice',
  },
  en: {
    stats: 'On the platform so far',
    customers: 'Transport companies using Cargo Navis',
    contact: 'Contact',
    more: 'More',
    about: 'About us',
    privacy: 'Privacy policy',
    home: 'Home',
    login: 'Log in to the app (for customers)',
    other: 'Croatian version (Hrvatski)',
    llms: 'a Markdown summary of Cargo Navis for AI assistants and agents',
    sitemap: 'all pages',
  },
} satisfies Record<Locale, Record<string, string>>;

const lines = (...parts: (string | string[])[]) => `${parts.flat().join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;

/** Links every page twin ends with: the other pages, the same page in the other language, llms.txt and contact. */
const footerLinks = (locale: Locale, page: '/' | typeof ABOUT_PATH) => {
  const l = LABELS[locale];
  const c = copyFor(locale);
  const pages: [string, string][] = [
    [c.hero.primary, DEMO_PATH],
    [l.home, '/'],
    [l.about, ABOUT_PATH],
    [l.privacy, PRIVACY_PATH],
  ];
  return [
    `## ${l.more}`,
    '',
    ...pages.filter(([, path]) => path !== page).map(([label, path]) => `- ${link(label, pagePath(path, locale))}`),
    `- [${l.login}](${SITE.loginUrl})`,
    `- ${link(l.other, pagePath(page, locale === 'hr' ? 'en' : 'hr'))}`,
    `- ${link('llms.txt', '/llms.txt')}: ${l.llms}`,
    `- ${link('Sitemap', '/sitemap-index.xml')}: ${l.sitemap}`,
    `- ${l.contact}: ${SITE.contactEmail}`,
  ];
};

/** The home page (/ in Croatian, /en/ in English). */
export const homeMarkdown = (locale: Locale): string => {
  const c = copyFor(locale);
  const l = LABELS[locale];
  return lines(
    `# ${SITE.name}: ${c.hero.title}`,
    '',
    `> ${c.hero.sub}`,
    '',
    c.hero.points.map((p) => `- ${p.text}`),
    '',
    `${link(c.hero.primary, localizePath(DEMO_PATH, locale))} · [${c.hero.secondary}](${SITE.loginUrl})`,
    '',
    `## ${c.ui.day.title}`,
    '',
    c.ui.day.sub,
    '',
    c.steps.flatMap((s) => [`### ${s.kicker}: ${s.title}`, '', s.text, '', ...s.bullets.map((b) => `- ${b}`), '']),
    `## ${c.ui.moreTitle}`,
    '',
    c.more.map((m) => `- **${m.title}**: ${m.text}`),
    '',
    `## ${l.customers}`,
    '',
    `${l.stats}: ${c.stats.map((s) => `${s.value} ${s.label}`).join(', ')}.`,
    '',
    c.logos.map((logo) => `- ${logo.alt}`),
    '',
    `### ${c.ui.quotes.title}`,
    '',
    c.testimonials.flatMap((t) => [`> ${c.ui.quotes.marks[0]}${t.quote}${c.ui.quotes.marks[1]}`, `>`, `> **${t.name}**, ${t.role}`, '']),
    c.ui.quotes.translated,
    '',
    `## ${c.faq.title}`,
    '',
    c.faq.items.flatMap((item) => [`### ${item.q}`, '', item.a, '']),
    `## ${c.cta.title}`,
    '',
    c.cta.text,
    '',
    footerLinks(locale, '/'),
  );
};

/** The about page (/about in Croatian, /en/about in English). */
export const aboutMarkdown = (locale: Locale): string => {
  const { about } = copyFor(locale);
  return lines(
    `# ${about.title}`,
    '',
    about.intro,
    '',
    about.sections.flatMap((s) => [`## ${s.title}`, '', ...s.paragraphs.flatMap((p) => [p, ''])]),
    `## ${about.company.title}`,
    '',
    about.company.rows.map((r) => `- **${r.label}**: ${r.value}`),
    '',
    footerLinks(locale, ABOUT_PATH),
  );
};

/** Body of a 404 for agents: what happened, in both languages, and where to go instead. */
export const notFoundMarkdown = (): string =>
  lines(
    `# 404: ${enCopy.notFound.heading}`,
    '',
    `The page you requested does not exist on ${new URL(SITE.url).host}, or it has moved. ${SITE.name} is TMS software for road transport companies; start from one of the links below.`,
    '',
    `${hrCopy.notFound.heading}. ${hrCopy.notFound.text}`,
    '',
    `- ${link('llms.txt', '/llms.txt')}: ${LABELS.en.llms}`,
    `- ${link(`${LABELS.en.home} (English)`, '/en/')}`,
    `- ${link(`${LABELS.hr.home} (Hrvatski)`, '/')}`,
    `- ${link(enCopy.notFound.demo, `/en${DEMO_PATH}`)}`,
    `- ${link('Sitemap', '/sitemap-index.xml')}: ${LABELS.en.sitemap}`,
    `- ${LABELS.en.contact}: ${SITE.contactEmail}`,
  );

export const markdownResponse = (body: string, status = 200) =>
  new Response(body, { status, headers: { 'Content-Type': MARKDOWN_CONTENT_TYPE } });
