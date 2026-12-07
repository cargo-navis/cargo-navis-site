// Markdown twin of the Croatian home page (/hr/index.md), served for `Accept: text/markdown` on /hr/ (site/markdown.ts).
import type { APIRoute } from 'astro';
import { homeMarkdown, markdownResponse } from '../../site/markdown';

export const GET: APIRoute = () => markdownResponse(homeMarkdown('hr'));
