import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  MARKDOWN_ACCEPT,
  MARKDOWN_CONTENT_TYPE,
  MARKDOWN_PAGES,
  NOT_FOUND_MARKDOWN,
  POSTHOG_PROXY_ROUTES,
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
  'en/index.html',
  'en/index.md',
  'about/index.html',
  'about.md',
  'en/about/index.html',
  'en/about.md',
  'demo/index.html',
  'llms.txt',
  '404.html',
  '404.md',
]);

const MD = { Accept: 'text/markdown' };
const HTML = { Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' };

describe('patchVercelConfig', () => {
  const config = patchVercelConfig(adapterConfig());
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

  it('adds the routes only once per call and does not need a filesystem handler', () => {
    const bare = patchVercelConfig({ version: 3, routes: [] });
    expect(bare.routes.filter((r) => r.dest === '/index.md')).toHaveLength(1);
  });
});

describe('pageSrc', () => {
  it('matches the page with and without the trailing slash, nothing else', () => {
    const home = new RegExp(pageSrc('/'));
    expect(['/', ''].every((p) => home.test(p))).toBe(true);
    expect(home.test('/en/')).toBe(false);
    const en = new RegExp(pageSrc('/en/'));
    expect(['/en', '/en/'].every((p) => en.test(p))).toBe(true);
    expect(en.test('/en/demo')).toBe(false);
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
  const config = patchVercelConfig(adapterConfig());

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
        expect(get('/en/', HTML)).toMatchObject({ file: 'en/index.html' });
        expect(get('/about', {})).toMatchObject({ file: 'about/index.html' });
      });

      it('answers unknown paths with a Markdown 404 for agents and the HTML 404 otherwise', () => {
        const md = get('/__ora-404-probe', MD);
        expect(md).toMatchObject({ kind: 'file', file: '404.md', status: 404 });
        expect(header(md, 'content-type')).toBe(MARKDOWN_CONTENT_TYPE);
        expect(header(md, 'vary')).toBe('Accept');
        expect(get('/en/nope', MD)).toMatchObject({ file: '404.md', status: 404 });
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
    });
  }
});
