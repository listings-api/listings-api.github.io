<p align="center">
  <a href="https://listings-api.github.io">
    <img src="public/og-image.png" alt="Listings API: APIs, SDKs and an MCP for local search citations, reviews, analytics and posts" width="760">
  </a>
</p>

<h1 align="center">Listings API blog</h1>

<p align="center">
  API guides for managing business listings, reviews, analytics and posts for many locations from your own app.
</p>

<p align="center">
  <a href="https://listings-api.github.io"><img alt="Read the blog" src="https://img.shields.io/badge/blog-listings--api.github.io-5bb0ff?style=flat-square"></a>
  <a href="https://www.listingsapi.com"><img alt="Website" src="https://img.shields.io/badge/website-listingsapi.com-2c6be0?style=flat-square"></a>
  <a href="https://www.listingsapi.com/docs"><img alt="Docs" src="https://img.shields.io/badge/docs-API%20reference-272727?style=flat-square"></a>
  <a href="https://www.listingsapi.com/mcp"><img alt="MCP server" src="https://img.shields.io/badge/MCP-server-272727?style=flat-square"></a>
</p>

---

## Guides

| Guide | What it covers |
| --- | --- |
| [Google Business Profile API at scale](https://listings-api.github.io/posts/google-business-profile-api-for-multiple-locations/) | Connect Google accounts, import profiles, update hours, publish posts and read insights for many locations. |
| [Google reviews API](https://listings-api.github.io/posts/google-reviews-api/) | List Google reviews for every location, filter unanswered ones, reply, and get a webhook for each new review. |
| [Apple Business Connect and Apple Maps](https://listings-api.github.io/posts/manage-apple-business-connect-listings-with-an-api/) | Publish many locations to Apple Maps from your own app and check each listing. |
| [Yelp API and Yelp Fusion](https://listings-api.github.io/posts/yelp-api-reviews-for-many-locations/) | What Yelp's own API returns, how to get a key, its review limits, and how to track Yelp reviews for many locations. |
| [White-label listing management](https://listings-api.github.io/posts/white-label-listing-management-api/) | Build listings, citations, review replies and reporting into your product under your own brand. |
| [Holiday hours for every location](https://listings-api.github.io/posts/set-holiday-hours-with-the-api/) | Add holiday and special hours with one API call, then read each location back to confirm. |

Every example uses real endpoints from the [Listings API docs](https://www.listingsapi.com/docs), with cURL, Python and Node.

## Official plugins

Use Listings API from your AI assistant:

- [Claude](https://www.listingsapi.com/claude)
- [ChatGPT](https://www.listingsapi.com/chatgpt)
- [Grok](https://grok-build.directory/plugins/listings-api)
- [MCP server](https://www.listingsapi.com/mcp)

## Run it locally

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # writes the static site to dist/
```

## Write a post

Add a Markdown file to `src/content/posts/`. The file name becomes the URL: `my-post.md` is served at `/posts/my-post/`.

```yaml
---
title: "The H1 readers see on the page"
seoTitle: "The <title> tag, main keyword first"   # 60 characters at most
description: "The meta description shown in search results and link previews."   # 140 to 160 characters
pubDate: 2026-12-16
tags: [reviews, google, curl]
draft: false
---
```

The build fails if `seoTitle` is longer than 60 characters or `description` is outside 140 to 160 characters, so every page ships with usable search tags.

## How publishing works

A push to `main` runs [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml):

1. **build**: Astro builds the static site.
2. **deploy**: GitHub Pages publishes it to [listings-api.github.io](https://listings-api.github.io).
3. **indexnow**: [`scripts/indexnow.mjs`](scripts/indexnow.mjs) reads the live sitemap and submits every page to IndexNow (Bing, Yandex, Seznam and Naver).

Each build also generates `sitemap-index.xml`, `rss.xml`, `robots.txt` (open to every crawler and AI agent) and `llms.txt` (a plain-text map of the blog for AI agents).

## Follow Listings API

[LinkedIn](https://www.linkedin.com/company/144155369/) · [X](https://x.com/ListingsAPI) · [Facebook](https://www.facebook.com/listingsapi/) · [Instagram](https://www.instagram.com/listingsapi/) · [YouTube](https://www.youtube.com/channel/UCHYgYfW3JJfl6BdfPR8nS0Q)

<p align="center">
  <a href="https://www.listingsapi.com/pricing"><b>Get an API key</b></a>
</p>
