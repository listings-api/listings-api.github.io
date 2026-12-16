import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const posts = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/posts' }),
  schema: z.object({
    /** the H1 */
    title: z.string(),
    /** the <title> tag: main keyword first, 60 characters at most */
    seoTitle: z.string().max(60),
    /** meta description: 140 to 160 characters */
    description: z.string().min(140).max(160),
    pubDate: z.coerce.date(),
    tags: z.array(z.string()).default([]),
    /** set when the post first ran on www.listingsapi.com, so search engines credit that copy */
    canonical: z.string().url().optional(),
    draft: z.boolean().default(false),
  }),
});

export const collections = { posts };
