// A small model of how Vercel resolves a request against a Build Output API v3 config.json with static files only:
// routes before `{ handle: 'filesystem' }` run first (headers collect, a `dest` rewrites, `continue: false` stops),
// then the filesystem is checked, and only on a miss do the routes after it run. Enough to check that the routes
// integrations/vercel-routes.mjs adds do what they should; production still needs the curl checks in the PR.
//
// `has` header values are regular expressions. Vercel does not document whether they are anchored, so `anchored`
// lets a test run both readings. `missing` is modelled as in Next.js (where has/missing come from): the route applies
// when no `missing` condition matches, and an absent header never matches. A route with a 3xx status and a Location
// header is a redirect: it ends routing there.

type Has = { type: string; key?: string; value?: string };
type Route = {
  src?: string;
  dest?: string;
  handle?: string;
  status?: number;
  continue?: boolean;
  headers?: Record<string, string>;
  has?: Has[];
  missing?: Has[];
};
export type VercelConfig = {
  version: number;
  routes: Route[];
  overrides?: Record<string, { path?: string; contentType?: string }>;
};

export type Resolved =
  | { kind: 'file'; file: string; status: number; headers: Record<string, string> }
  | { kind: 'proxy'; url: string; headers: Record<string, string> }
  | { kind: 'redirect'; status: number; location: string; headers: Record<string, string> };

const conditionMatches = (h: Has, headers: Record<string, string>, anchored: boolean) => {
  if (h.type !== 'header' || !h.key) return false;
  const value = headers[h.key.toLowerCase()];
  if (value === undefined) return false;
  if (h.value === undefined) return true;
  return new RegExp(anchored ? `^(?:${h.value})$` : h.value).test(value);
};

const conditionsMatch = (r: Route, headers: Record<string, string>, anchored: boolean) =>
  (r.has ?? []).every((h) => conditionMatches(h, headers, anchored)) &&
  !(r.missing ?? []).some((h) => conditionMatches(h, headers, anchored));

/** Static file for a path, as Vercel serves it: exact file, else the directory's index.html. */
const lookup = (files: Set<string>, path: string) => {
  const p = path.replace(/^\/+/, '');
  for (const candidate of [p, `${p.replace(/\/+$/, '')}/index.html`.replace(/^\//, ''), `${p}.html`]) {
    if (candidate && files.has(candidate)) return candidate;
  }
  return undefined;
};

export const resolve = (
  config: VercelConfig,
  files: Set<string>,
  path: string,
  requestHeaders: Record<string, string> = {},
  { anchored = true } = {},
): Resolved => {
  const req = Object.fromEntries(Object.entries(requestHeaders).map(([k, v]) => [k.toLowerCase(), v]));
  const fs = config.routes.findIndex((r) => r.handle === 'filesystem');
  const main = config.routes.slice(0, fs === -1 ? config.routes.length : fs);
  const miss = fs === -1 ? [] : config.routes.slice(fs + 1);
  const headers: Record<string, string> = {};
  let current = path;
  let status = 200;
  let location: string | undefined;

  const run = (routes: Route[]) => {
    for (const r of routes) {
      if (!r.src) continue;
      const m = new RegExp(r.src).exec(current);
      if (!m || !conditionsMatch(r, req, anchored)) continue;
      Object.assign(headers, r.headers);
      if (r.status) status = r.status;
      const fill = (s: string) => s.replace(/\$(\d+)/g, (_, i) => m[Number(i)] ?? '');
      const to = Object.entries(r.headers ?? {}).find(([k]) => k.toLowerCase() === 'location')?.[1];
      if (r.status && r.status >= 300 && r.status < 400 && to !== undefined) {
        location = fill(to);
        return true;
      }
      if (r.dest) current = fill(r.dest);
      if (!r.continue) return true;
    }
    return false;
  };

  const withType = (file: string) => {
    const contentType = config.overrides?.[file]?.contentType;
    // Route headers win over the file's own type (Vercel applies route headers to the response).
    const set = Object.keys(headers).some((k) => k.toLowerCase() === 'content-type');
    return contentType && !set ? { ...headers, 'Content-Type': contentType } : headers;
  };

  run(main);
  if (location !== undefined) return { kind: 'redirect', status, location, headers };
  if (/^https?:\/\//.test(current)) return { kind: 'proxy', url: current, headers };
  const hit = lookup(files, current);
  if (hit) return { kind: 'file', file: hit, status, headers: withType(hit) };
  run(miss);
  const file = lookup(files, current);
  if (!file) throw new Error(`No file for ${path} (resolved to ${current})`);
  return { kind: 'file', file, status, headers: withType(file) };
};

/** Response header lookup, case-insensitive. */
export const header = (r: Resolved, name: string) =>
  Object.entries(r.headers).find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1];
