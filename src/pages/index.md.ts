// Markdown twin of the English home page (/index.md), served for `Accept: text/markdown` on / (site/markdown.ts).
import type { APIRoute } from 'astro';
import { homeMarkdown, markdownResponse } from '../site/markdown';

export const GET: APIRoute = () => markdownResponse(homeMarkdown('en'));
