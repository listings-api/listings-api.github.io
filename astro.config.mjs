import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// Org Pages site: served from the root of https://listings-api.github.io
export default defineConfig({
  site: 'https://listings-api.github.io',
  integrations: [sitemap()],
  markdown: { shikiConfig: { theme: 'github-dark-dimmed', wrap: true } },
});
