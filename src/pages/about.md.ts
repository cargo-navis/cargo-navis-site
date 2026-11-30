// Markdown twin of the Croatian about page (/about.md), served for `Accept: text/markdown` on /about (site/markdown.ts).
import type { APIRoute } from 'astro';
import { aboutMarkdown, markdownResponse } from '../site/markdown';

export const GET: APIRoute = () => markdownResponse(aboutMarkdown('hr'));
