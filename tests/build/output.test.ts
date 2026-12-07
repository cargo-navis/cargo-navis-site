// Checks the real build output (.vercel/output). Run with `npm run test:build`, which builds first.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MARKDOWN_CONTENT_TYPE, MARKDOWN_PAGES } from '../../integrations/vercel-routes.mjs';
import { header, resolve, type VercelConfig } from '../helpers/vercel-router';

const out = fileURLToPath(new URL('../../.vercel/output/', import.meta.url));
const staticDir = join(out, 'static');
const config: VercelConfig = JSON.parse(readFileSync(join(out, 'config.json'), 'utf8'));

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [relative(staticDir, p)];
  });
const files = new Set(walk(staticDir));
const read = (file: string) => readFileSync(join(staticDir, file), 'utf8');
/** Visible text of an HTML page's <main>, roughly. */
const mainText = (html: string) =>
  (html.match(/<main[\s\S]*<\/main>/)?.[0] ?? '')
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const jsonLd = (html: string) =>
  [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

const MD = { Accept: 'text/markdown' };
const BROWSER = { Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' };

describe('built routing', () => {
  it('serves each Markdown twin for Accept: text/markdown and HTML otherwise', () => {
    for (const { path, file } of MARKDOWN_PAGES) {
      const md = resolve(config, files, path, MD);
      expect(md).toMatchObject({ kind: 'file', file, status: 200 });
      expect(header(md, 'content-type')).toBe(MARKDOWN_CONTENT_TYPE);
      expect(header(md, 'vary')).toBe('Accept');
      expect(read(file).length).toBeGreaterThan(200);

      const html = resolve(config, files, path, BROWSER);
      expect(html.kind === 'file' && html.file.endsWith('index.html')).toBe(true);
      expect(header(html, 'vary')).toBe('Accept');
    }
  });

  it('answers an unknown path with a 404 in Markdown or HTML', () => {
    const md = resolve(config, files, '/__ora-404-probe-jjy2kbsz', MD);
    expect(md).toMatchObject({ file: '404.md', status: 404 });
    expect(header(md, 'content-type')).toBe(MARKDOWN_CONTENT_TYPE);
    expect(read('404.md')).toContain('/llms.txt');
    expect(resolve(config, files, '/__ora-404-probe-jjy2kbsz', BROWSER)).toMatchObject({ file: '404.html', status: 404 });
  });

  it('keeps the PostHog proxy', () => {
    expect(resolve(config, files, '/cn-relay/flags/', BROWSER)).toMatchObject({
      kind: 'proxy',
      url: 'https://eu.i.posthog.com/flags/',
    });
  });
});

describe('built pages', () => {
  it('has /about and /hr/about with over 500 characters of content', () => {
    for (const file of ['about/index.html', 'hr/about/index.html']) {
      expect(files.has(file), file).toBe(true);
      expect(mainText(read(file)).length, file).toBeGreaterThan(500);
    }
  });

  it('links the about page from the footer of every page', () => {
    for (const [file, href] of [
      ['index.html', '/about'],
      ['hr/index.html', '/hr/about'],
      ['demo/index.html', '/about'],
      ['hr/privacy-policy/index.html', '/hr/about'],
    ]) {
      expect(read(file), file).toContain(`href="${href}"`);
    }
  });

  it('advertises the Markdown twins with <link rel="alternate" type="text/markdown">', () => {
    for (const { path, file } of MARKDOWN_PAGES) {
      const html = read(path === '/' ? 'index.html' : `${path.replace(/^\/|\/$/g, '')}/index.html`);
      expect(html).toContain(`<link rel="alternate" type="text/markdown" href="https://www.cargo-navis.com/${file}">`);
    }
  });

  it('emits Organization JSON-LD with contactPoint and address on every page', () => {
    for (const file of ['index.html', 'hr/about/index.html', 'privacy-policy/index.html', '404.html']) {
      const org = jsonLd(read(file)).find((o) => o['@type'] === 'Organization');
      expect(org?.contactPoint?.[0]).toMatchObject({ '@type': 'ContactPoint', email: 'info@cargo-navis.com' });
      expect(org?.address?.['@type']).toBe('PostalAddress');
    }
  });

  it('lists the about pages in the sitemap but not the Markdown files', () => {
    const sitemap = read('sitemap-0.xml');
    expect(sitemap).toContain('<loc>https://www.cargo-navis.com/about</loc>');
    expect(sitemap).toContain('<loc>https://www.cargo-navis.com/hr/about</loc>');
    expect(sitemap).not.toContain('/en/');
    expect(sitemap).not.toContain('.md<');
  });

  it('serves English at / and Croatian at /hr/, with matching lang, canonical and hreflang', () => {
    const SITE = 'https://www.cargo-navis.com';
    for (const [file, lang, canonical, en, hr] of [
      ['index.html', 'en', `${SITE}/`, `${SITE}/`, `${SITE}/hr/`],
      ['hr/index.html', 'hr-HR', `${SITE}/hr/`, `${SITE}/`, `${SITE}/hr/`],
      ['demo/index.html', 'en', `${SITE}/demo`, `${SITE}/demo`, `${SITE}/hr/demo`],
      ['hr/demo/index.html', 'hr-HR', `${SITE}/hr/demo`, `${SITE}/demo`, `${SITE}/hr/demo`],
    ]) {
      const html = read(file);
      expect(html, file).toContain(`<html lang="${lang}">`);
      expect(html, file).toContain(`<link rel="canonical" href="${canonical}">`);
      expect(html, file).toContain(`<link rel="alternate" hreflang="en" href="${en}">`);
      for (const code of ['hr', 'bs', 'sr']) {
        expect(html, file).toContain(`<link rel="alternate" hreflang="${code}" href="${hr}">`);
      }
      expect(html, file).toContain(`<link rel="alternate" hreflang="x-default" href="${en}">`);
    }
    expect(files.has('en/index.html')).toBe(false);
  });

  it('gives every sitemap URL the en, hr, bs, sr and x-default alternates', () => {
    const sitemap = read('sitemap-0.xml');
    for (const lang of ['en', 'hr', 'bs', 'sr', 'x-default']) {
      expect(sitemap).toContain(`hreflang="${lang}"`);
    }
    expect(sitemap).toContain('<xhtml:link rel="alternate" hreflang="x-default" href="https://www.cargo-navis.com/"/>');
    expect(sitemap).toContain('<xhtml:link rel="alternate" hreflang="bs" href="https://www.cargo-navis.com/hr/"/>');
  });
});

describe('built redirects', () => {
  const HR_VISITOR = { ...BROWSER, 'x-vercel-ip-country': 'HR', 'User-Agent': 'Mozilla/5.0 Chrome/131.0 Safari/537.36' };

  it('redirects HR visitors from / to /hr/, and nothing else', () => {
    expect(resolve(config, files, '/en/demo', BROWSER)).toMatchObject({ file: '404.html', status: 404 });
    expect(resolve(config, files, '/', HR_VISITOR)).toMatchObject({ kind: 'redirect', status: 302, location: '/hr/' });
    expect(resolve(config, files, '/', { ...HR_VISITOR, Referer: 'https://www.cargo-navis.com/hr/' })).toMatchObject({
      kind: 'file',
      file: 'index.html',
    });
    expect(resolve(config, files, '/hr/', HR_VISITOR)).toMatchObject({ kind: 'file', file: 'hr/index.html' });
  });
});
