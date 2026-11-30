// Markdown 404 (/404.md): served with status 404 for `Accept: text/markdown` on any unknown path (site/markdown.ts,
// integrations/vercel-routes.mjs). The HTML 404 is pages/404.astro.
import type { APIRoute } from 'astro';
import { markdownResponse, notFoundMarkdown } from '../site/markdown';

export const GET: APIRoute = () => markdownResponse(notFoundMarkdown());
