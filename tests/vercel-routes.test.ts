import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CRAWLER_UA,
  CROATIAN_COUNTRIES,
  MARKDOWN_ACCEPT,
  MARKDOWN_CONTENT_TYPE,
  MARKDOWN_PAGES,
  NOT_FOUND_MARKDOWN,
  OWN_REFERER,
  POSTHOG_PROXY_ROUTES,
  markdownCanonicalRoutes,
  pageSrc,
  patchVercelConfig,
} from '../integrations/vercel-routes.mjs';
import { header, resolve, type VercelConfig } from './helpers/vercel-router';

// What @astrojs/vercel writes for this (fully static) site before our integration runs.
const adapterConfig = (): VercelConfig => ({
  version: 3,
  routes: [
    { handle: 'filesystem' },
    { src: '^/_astro/(.*)$', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, continue: true },
    { src: '^/.*$', dest: '/404.html', status: 404 },
  ],
});

const files = new Set([
  'index.html',
  'index.md',
  'hr/index.html',
  'hr/index.md',
  'about/index.html',
  'about.md',
  'hr/about/index.html',
  'hr/about.md',
  'demo/index.html',
  'hr/demo/index.html',
  'llms.txt',
  '404.html',
  '404.md',
]);

const SITE = 'https://www.cargo-navis.com';
const MD = { Accept: 'text/markdown' };
const CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const SAFARI_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const GOOGLEBOT =
  'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
const HTML = { Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' };

describe('patchVercelConfig', () => {
  const config = patchVercelConfig(adapterConfig(), { site: SITE });
  const fs = config.routes.findIndex((r) => r.handle === 'filesystem');

  it('keeps the PostHog proxy before the filesystem handler', () => {
    expect(config.routes.slice(0, POSTHOG_PROXY_ROUTES.length)).toEqual(POSTHOG_PROXY_ROUTES);
    expect(fs).toBeGreaterThan(POSTHOG_PROXY_ROUTES.length);
  });

  it('puts the Markdown 404 right before the HTML 404 catch-all, which stays last', () => {
    const last = config.routes.at(-1);
    expect(last).toEqual({ src: '^/.*$', dest: '/404.html', status: 404 });
    expect(config.routes.at(-2)).toMatchObject({ dest: `/${NOT_FOUND_MARKDOWN}`, status: 404 });
  });

  it('sets the Markdown content type on every Markdown file', () => {
    for (const file of [...MARKDOWN_PAGES.map((p) => p.file), NOT_FOUND_MARKDOWN]) {
      expect(config.overrides?.[file]?.contentType).toBe(MARKDOWN_CONTENT_TYPE);
    }
  });

  it('every Markdown twin has a route that builds it', () => {
    for (const file of [...MARKDOWN_PAGES.map((p) => p.file), NOT_FOUND_MARKDOWN]) {
      expect(existsSync(new URL(`../src/pages/${file}.ts`, import.meta.url)), file).toBe(true);
    }
  });

  it('adds no canonical header without a site', () => {
    const bare = patchVercelConfig(adapterConfig());
    expect(bare.routes.some((r) => r.headers?.Link)).toBe(false);
    expect(markdownCanonicalRoutes(SITE)).toHaveLength(MARKDOWN_PAGES.length);
  });

  it('adds the routes only once per call and does not need a filesystem handler', () => {
    const bare = patchVercelConfig({ version: 3, routes: [] });
    expect(bare.routes.filter((r) => r.dest === '/index.md')).toHaveLength(1);
  });
});

describe('pageSrc', () => {
  it('matches the page with and without the trailing slash, nothing else', () => {
    const home = new RegExp(pageSrc('/'));
    expect(['/', ''].every((p) => home.test(p))).toBe(true);
    expect(home.test('/hr/')).toBe(false);
    const hr = new RegExp(pageSrc('/hr/'));
    expect(['/hr', '/hr/'].every((p) => hr.test(p))).toBe(true);
    expect(hr.test('/hr/demo')).toBe(false);
    const about = new RegExp(pageSrc('/about'));
    expect(['/about', '/about/'].every((p) => about.test(p))).toBe(true);
    expect(about.test('/about.md')).toBe(false);
  });
});

describe('Accept matching', () => {
  const matches = (accept: string, anchored: boolean) =>
    new RegExp(anchored ? `^(?:${MARKDOWN_ACCEPT})$` : MARKDOWN_ACCEPT).test(accept);

  for (const anchored of [true, false]) {
    it(`matches agent Accept headers (${anchored ? 'anchored' : 'unanchored'} regex)`, () => {
      for (const accept of ['text/markdown', 'text/markdown, text/html;q=0.9, */*;q=0.8', 'text/plain, text/markdown']) {
        expect(matches(accept, anchored), accept).toBe(true);
      }
      for (const accept of [HTML.Accept, '*/*', 'text/html', 'application/json']) {
        expect(matches(accept, anchored), accept).toBe(false);
      }
    });
  }
});

describe('routing with the patched config', () => {
  const config = patchVercelConfig(adapterConfig(), { site: SITE });

  for (const anchored of [true, false]) {
    describe(anchored ? 'anchored has-values' : 'unanchored has-values', () => {
      const get = (path: string, h: Record<string, string>) => resolve(config, files, path, h, { anchored });

      it('serves Markdown for Accept: text/markdown on the home pages and about pages', () => {
        for (const { path, file } of MARKDOWN_PAGES) {
          for (const p of new Set([path, path.replace(/\/$/, '') || '/', path.endsWith('/') ? path : `${path}/`])) {
            const r = get(p, MD);
            expect(r, p).toMatchObject({ kind: 'file', file, status: 200 });
            expect(header(r, 'content-type'), p).toBe(MARKDOWN_CONTENT_TYPE);
            expect(header(r, 'vary'), p).toBe('Accept');
          }
        }
      });

      it('keeps serving HTML to browsers, with Vary: Accept', () => {
        const r = get('/', HTML);
        expect(r).toMatchObject({ kind: 'file', file: 'index.html', status: 200 });
        expect(header(r, 'content-type')).toBeUndefined();
        expect(header(r, 'vary')).toBe('Accept');
        expect(get('/hr/', HTML)).toMatchObject({ file: 'hr/index.html' });
        expect(get('/about', {})).toMatchObject({ file: 'about/index.html' });
      });

      it('answers unknown paths with a Markdown 404 for agents and the HTML 404 otherwise', () => {
        const md = get('/__ora-404-probe', MD);
        expect(md).toMatchObject({ kind: 'file', file: '404.md', status: 404 });
        expect(header(md, 'content-type')).toBe(MARKDOWN_CONTENT_TYPE);
        expect(header(md, 'vary')).toBe('Accept');
        expect(get('/hr/nope', MD)).toMatchObject({ file: '404.md', status: 404 });
        expect(get('/__ora-404-probe', HTML)).toMatchObject({ file: '404.html', status: 404 });
      });

      it('leaves other pages, files and the PostHog proxy alone', () => {
        expect(get('/demo', MD)).toMatchObject({ file: 'demo/index.html', status: 200 });
        expect(get('/llms.txt', MD)).toMatchObject({ file: 'llms.txt', status: 200 });
        expect(get('/cn-relay/static/array.js', MD)).toEqual({
          kind: 'proxy',
          url: 'https://eu-assets.i.posthog.com/static/array.js',
          headers: {},
        });
        expect(get('/cn-relay/e/', HTML)).toMatchObject({ kind: 'proxy', url: 'https://eu.i.posthog.com/e/' });
      });

      it('serves the Markdown files directly as text/markdown', () => {
        const r = get('/index.md', HTML);
        expect(r).toMatchObject({ file: 'index.md', status: 200 });
        expect(header(r, 'content-type')).toBe(MARKDOWN_CONTENT_TYPE);
      });

      it('points each Markdown file to its HTML page as the canonical', () => {
        const expected = {
          '/index.md': 'https://www.cargo-navis.com/',
          '/hr/index.md': 'https://www.cargo-navis.com/hr/',
          '/about.md': 'https://www.cargo-navis.com/about',
          '/hr/about.md': 'https://www.cargo-navis.com/hr/about',
        };
        expect(Object.keys(expected).sort()).toEqual(MARKDOWN_PAGES.map((p) => `/${p.file}`).sort());
        for (const [path, canonical] of Object.entries(expected)) {
          const r = get(path, HTML);
          expect(r, path).toMatchObject({ kind: 'file', file: path.slice(1), status: 200 });
          expect(header(r, 'link'), path).toBe(`<${canonical}>; rel="canonical"`);
        }
      });

      it('adds no canonical header to HTML pages, negotiated Markdown or the 404', () => {
        for (const [path, h] of [
          ['/', HTML],
          ['/about', HTML],
          ['/', MD],
          ['/about', MD],
          ['/__ora-404-probe', MD],
          ['/llms.txt', HTML],
        ] as const) {
          expect(header(get(path, h), 'link'), `${path} ${h.Accept}`).toBeUndefined();
        }
      });
    });
  }
});

describe('header regexes for the country redirect', () => {
  const matches = (re: string, value: string, anchored: boolean) =>
    new RegExp(anchored ? `^(?:${re})$` : re).test(value);

  for (const anchored of [true, false]) {
    it(`recognise this site as the Referer, nothing else (${anchored ? 'anchored' : 'unanchored'})`, () => {
      for (const ref of [
        'https://www.cargo-navis.com/',
        'https://www.cargo-navis.com/hr/demo',
        'https://cargo-navis.com/',
        'https://cargo-navis-site-git-x-team.vercel.app/hr/',
      ]) {
        expect(matches(OWN_REFERER, ref, anchored), ref).toBe(true);
      }
      for (const ref of ['https://www.google.com/', 'https://www.linkedin.com/', 'https://l.facebook.com/l.php?u=x']) {
        expect(matches(OWN_REFERER, ref, anchored), ref).toBe(false);
      }
    });

    it(`recognise crawlers, not browsers (${anchored ? 'anchored' : 'unanchored'})`, () => {
      for (const ua of [GOOGLEBOT, 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)', 'LinkedInBot/1.0', 'facebookexternalhit/1.1']) {
        expect(matches(CRAWLER_UA, ua, anchored), ua).toBe(true);
      }
      for (const ua of [CHROME, SAFARI_IPHONE]) {
        expect(matches(CRAWLER_UA, ua, anchored), ua).toBe(false);
      }
    });
  }
});

describe('redirects with the patched config', () => {
  const config = patchVercelConfig(adapterConfig(), { site: SITE });

  for (const anchored of [true, false]) {
    describe(anchored ? 'anchored has-values' : 'unanchored has-values', () => {
      const get = (path: string, h: Record<string, string>) => resolve(config, files, path, h, { anchored });
      const visitor = (country: string, extra: Record<string, string> = {}) => ({
        ...HTML,
        'User-Agent': CHROME,
        'x-vercel-ip-country': country,
        ...extra,
      });

      it('sends visitors from HR, BA, RS, ME and XK who arrive from outside to the Croatian home', () => {
        for (const country of CROATIAN_COUNTRIES) {
          for (const path of ['/', '']) {
            const r = get(path, visitor(country));
            expect(r, `${country} ${path}`).toMatchObject({ kind: 'redirect', status: 302, location: '/hr/' });
            expect(header(r, 'cache-control')).toBe('private, no-store');
          }
          expect(get('/', visitor(country, { Referer: 'https://www.google.com/' })), country).toMatchObject({
            kind: 'redirect',
            location: '/hr/',
          });
        }
      });

      it('keeps everyone else, and Slovenia and North Macedonia, on English', () => {
        for (const country of ['SI', 'MK', 'AT', 'DE', 'US', 'GB']) {
          expect(get('/', visitor(country)), country).toMatchObject({ kind: 'file', file: 'index.html', status: 200 });
        }
        expect(get('/', { ...HTML, 'User-Agent': CHROME })).toMatchObject({ kind: 'file', file: 'index.html' });
      });

      it('lets a visitor who clicked through to English stay there', () => {
        for (const ref of ['https://www.cargo-navis.com/hr/', 'https://www.cargo-navis.com/about']) {
          expect(get('/', visitor('HR', { Referer: ref })), ref).toMatchObject({ kind: 'file', file: 'index.html' });
        }
      });

      it('never redirects crawlers, Markdown requests or any page other than the home', () => {
        expect(get('/', { ...visitor('HR'), 'User-Agent': GOOGLEBOT })).toMatchObject({ kind: 'file', file: 'index.html' });
        expect(get('/', { ...visitor('HR'), ...MD })).toMatchObject({ kind: 'file', file: 'index.md', status: 200 });
        for (const path of ['/demo', '/about', '/hr/', '/llms.txt']) {
          expect(get(path, visitor('HR')).kind, path).toBe('file');
        }
        expect(get('/cn-relay/e/', visitor('HR'))).toMatchObject({ kind: 'proxy' });
      });
    });
  }
});
