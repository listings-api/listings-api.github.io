import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

// llms.txt: a plain-text map of the blog for AI agents (llmstxt.org format).
export const GET: APIRoute = async ({ site }) => {
  const posts = (await getCollection('posts', ({ data }) => !data.draft)).sort(
    (a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf()
  );
  const lines = [
    '# Listings API blog',
    '',
    '> Code guides for the Listings API: manage business listings, reviews, analytics and posts for many locations from your own app, with cURL, Python and Node examples.',
    '',
    '## Posts',
    '',
    ...posts.map((p) => `- [${p.data.title}](${new URL(`/posts/${p.id}/`, site).href}): ${p.data.description}`),
    '',
    '## Listings API',
    '',
    '- [Website](https://www.listingsapi.com): product overview and pricing',
    '- [Documentation](https://www.listingsapi.com/docs): guides and endpoint reference',
    '- [Docs for AI agents](https://www.listingsapi.com/llms.txt): the full docs index in llms.txt format',
    '- [MCP server](https://www.listingsapi.com/mcp): connect an AI assistant to Listings API',
    '',
  ];
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
