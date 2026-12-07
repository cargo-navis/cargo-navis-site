// Markdown twins, llms.txt and structured data: the machine-readable side of the site.
import { describe, expect, it } from 'vitest';
import { GET as llmsTxt } from '../src/pages/llms.txt';
import { GET as homeEn } from '../src/pages/index.md';
import { GET as homeHr } from '../src/pages/hr/index.md';
import { GET as aboutEn } from '../src/pages/about.md';
import { GET as aboutHr } from '../src/pages/hr/about.md';
import { GET as notFound } from '../src/pages/404.md';
import { aboutMarkdown, homeMarkdown, MARKDOWN_CONTENT_TYPE, notFoundMarkdown } from '../src/site/markdown';
import { aboutJsonLd, organizationJsonLd } from '../src/site/jsonld';
import * as hr from '../src/site/copy';
import * as en from '../src/site/copy.en';
import { LEGAL, ORG_ID, SITE } from '../src/consts';

// The endpoints take an APIContext; none of them reads it.
const call = (get: unknown) => (get as () => Response)();
const links = (md: string) => [...md.matchAll(/\]\((https?:\/\/[^)]+)\)/g)].map((m) => m[1]);

describe('Markdown endpoints', () => {
  for (const [name, get, body] of [
    ['/index.md', homeEn, homeMarkdown('en')],
    ['/hr/index.md', homeHr, homeMarkdown('hr')],
    ['/about.md', aboutEn, aboutMarkdown('en')],
    ['/hr/about.md', aboutHr, aboutMarkdown('hr')],
    ['/404.md', notFound, notFoundMarkdown()],
  ] as const) {
    it(`${name} answers text/markdown with its Markdown`, async () => {
      const res = call(get);
      expect(res.headers.get('content-type')).toBe(MARKDOWN_CONTENT_TYPE);
      expect(await res.text()).toBe(body);
    });
  }
});

describe('home page Markdown', () => {
  for (const [locale, copy] of [
    ['hr', hr],
    ['en', en],
  ] as const) {
    const md = homeMarkdown(locale);

    it(`${locale}: has the page's content, in its language`, () => {
      expect(md.startsWith(`# Cargo Navis: ${copy.hero.title}\n`)).toBe(true);
      for (const s of copy.steps) expect(md).toContain(s.title);
      for (const item of copy.faq.items) expect(md).toContain(`### ${item.q}`);
      for (const t of copy.testimonials) expect(md).toContain(t.quote);
      expect(md).toContain(copy.cta.text);
    });

    it(`${locale}: links to the demo, the other language and llms.txt, all absolute`, () => {
      const l = links(md);
      expect(l).toContain(`${SITE.url}${locale === 'hr' ? '/hr' : ''}/demo`);
      expect(l).toContain(`${SITE.url}${locale === 'hr' ? '/' : '/hr/'}`);
      expect(l).toContain(`${SITE.url}/llms.txt`);
      expect(l).toContain(`${SITE.url}${locale === 'hr' ? '/hr' : ''}/about`);
      expect(md).not.toMatch(/\]\(\//);
    });

    it(`${locale}: has no HTML and no empty runs of lines`, () => {
      expect(md).not.toMatch(/<\/?[a-z][^>]*>/i);
      expect(md).not.toMatch(/\n{3,}/);
      expect(md.endsWith('\n')).toBe(true);
    });
  }
});

describe('about page', () => {
  for (const [locale, copy] of [
    ['hr', hr],
    ['en', en],
  ] as const) {
    it(`${locale}: has well over 500 characters of real content`, () => {
      const text = [copy.about.intro, ...copy.about.sections.flatMap((s) => s.paragraphs)].join(' ');
      expect(text.length).toBeGreaterThan(1000);
    });

    it(`${locale}: Markdown carries the company details and does not link to itself`, () => {
      const md = aboutMarkdown(locale);
      expect(md).toContain(LEGAL.companyName);
      expect(md).toContain(LEGAL.oib);
      expect(md).toContain('Županjska ulica 21, 10000 Zagreb');
      expect(md).toContain(SITE.contactEmail);
      expect(links(md)).not.toContain(`${SITE.url}${locale === 'hr' ? '/hr' : ''}/about`);
      expect(links(md)).toContain(`${SITE.url}${locale === 'hr' ? '' : '/hr'}/about`);
    });
  }

  it('lists every customer logo and the current stats', () => {
    for (const logo of hr.logos) expect(hr.about.sections[1].paragraphs[0]).toContain(logo.alt);
    for (const s of en.stats) expect(en.about.sections[1].paragraphs[1]).toContain(`${s.value} ${s.label}`);
  });
});

describe('404 Markdown', () => {
  const md = notFoundMarkdown();
  it('explains the error in both languages and links to llms.txt, the sitemap and home', () => {
    expect(md.length).toBeGreaterThan(20);
    expect(md).toContain('# 404: Page not found');
    expect(md).toContain(hr.notFound.text);
    expect(links(md)).toEqual(
      expect.arrayContaining([`${SITE.url}/llms.txt`, `${SITE.url}/sitemap-index.xml`, `${SITE.url}/hr/`, `${SITE.url}/`]),
    );
  });
});

describe('llms.txt', () => {
  const body = () => call(llmsTxt).text();

  it('follows llmstxt.org: H1, blockquote summary, then sections', async () => {
    const lines = (await body()).split('\n');
    expect(lines[0]).toBe('# Cargo Navis');
    expect(lines[2].startsWith('> ')).toBe(true);
  });

  it('tells agents when to use Cargo Navis and how to act for a user', async () => {
    const text = await body();
    const when = text.indexOf('## When to use Cargo Navis');
    const how = text.indexOf('## How an agent can act for a user');
    expect(when).toBeGreaterThan(0);
    expect(how).toBeGreaterThan(when);
    // Before the long product sections, so a truncated read still sees it.
    expect(when).toBeLessThan(text.indexOf('## Key facts'));
    const section = text.slice(when, text.indexOf('\n## ', how + 1));
    expect(section).toContain('not the right fit');
    expect(section).toContain(`${SITE.url}/demo`);
    expect(section).not.toContain(`${SITE.url}/en/`);
    expect(section).toContain(SITE.contactEmail);
    expect(section).toContain('Accept: text/markdown');
    expect(section).toContain(`${SITE.url}/about`);
  });

  it('lists the about pages', async () => {
    const text = await body();
    expect(text).toContain(`(${SITE.url}/about)`);
    expect(text).toContain(`(${SITE.url}/hr/about)`);
    expect(text).not.toContain(`${SITE.url}/en/`);
  });
});

describe('Organization JSON-LD', () => {
  const org = organizationJsonLd() as Record<string, any>;

  it('has a PostalAddress', () => {
    expect(org.address).toMatchObject({ '@type': 'PostalAddress', addressLocality: 'Zagreb', addressCountry: 'HR' });
  });

  it('has contact points with email and contact type', () => {
    expect(org.contactPoint.length).toBeGreaterThan(0);
    for (const cp of org.contactPoint) {
      expect(cp['@type']).toBe('ContactPoint');
      expect(cp.email).toBe(SITE.contactEmail);
      expect(typeof cp.contactType).toBe('string');
    }
    expect(org.contactPoint.map((cp: { contactType: string }) => cp.contactType)).toEqual(['sales', 'customer support']);
  });

  it('AboutPage points at the organization', () => {
    const [page] = aboutJsonLd(new URL(`${SITE.url}/hr/about`)) as Record<string, any>[];
    expect(page['@type']).toBe('AboutPage');
    expect(page.url).toBe(`${SITE.url}/hr/about`);
    expect(page.inLanguage).toBe('hr-HR');
    expect(page.mainEntity).toEqual({ '@id': ORG_ID });
    expect(aboutJsonLd(new URL(`${SITE.url}/about`))[0]).toMatchObject({ url: `${SITE.url}/about`, inLanguage: 'en' });
  });
});
