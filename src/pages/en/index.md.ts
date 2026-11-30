// Markdown twin of the English home page (/en/index.md), served for `Accept: text/markdown` on /en/ (site/markdown.ts).
import type { APIRoute } from 'astro';
import { homeMarkdown, markdownResponse } from '../../site/markdown';

export const GET: APIRoute = () => markdownResponse(homeMarkdown('en'));
