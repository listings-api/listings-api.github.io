---
title: "Yelp API: what Yelp Fusion returns, getting a key, and tracking Yelp reviews"
seoTitle: "Yelp API and Yelp Fusion API: key, reviews and limits"
description: "Yelp API and Yelp Fusion API explained: how to get a Yelp API key, plan and review excerpt limits, and how to track Yelp reviews for many locations."
pubDate: 2026-12-16
tags: [reviews, yelp, curl, python, node]
---

Search for "Yelp API" and you will find two names, Yelp Fusion and the Yelp Places API. Both refer to Yelp's own data API, which returns a few review excerpts per business (the first part of a review, about 160 characters, not the full text) and posts no replies unless you are a contracted Yelp partner. Below is what that API returns today, how to get a key, and what it costs. The second half shows how to track Yelp reviews for many locations through the Listings API reviews endpoints.

## Yelp Fusion and the Yelp Places API

Yelp's documentation now calls its data API the [Yelp Places API](https://docs.developer.yelp.com/docs/fusion-intro). Fusion is the older name, and the reference pages still say an endpoint "is part of Yelp Fusion". Both names point at the same REST API under `https://api.yelp.com/v3`, with endpoints for business search, phone search, business match, business details, events, categories and reviews.

## Get a Yelp API key

Per Yelp's [authentication guide](https://docs.developer.yelp.com/docs/fusion-authentication):

1. Sign in with a Yelp user account, not a Yelp business owner account ([FAQ](https://docs.developer.yelp.com/docs/places-faq)).
2. Choose a plan, then fill in the create-app form and accept the API Terms of Use and [Display Requirements](https://www.yelp.com/developers/display_requirements).
3. Submit the form. Your private API key is shown on the [Manage App](https://www.yelp.com/developers/v3/manage_app) page, where you can also refresh it if it leaks.

Send the key in the `Authorization` header with the `Bearer` scheme. This call requests reviews for one business:

```bash
curl "https://api.yelp.com/v3/businesses/$YELP_BUSINESS_ID/reviews" \
  -H "Authorization: Bearer $YELP_API_KEY" \
  -H "accept: application/json"
```

`Bearer` is Yelp's scheme. The Listings API calls later in this post use a different header, `Authorization: API $LISTINGSAPI_KEY`, with a Listings API key.

## Is the Yelp API free?

Only for evaluation. Yelp's [FAQ](https://docs.developer.yelp.com/docs/places-faq) and [API Terms of Use](https://terms.yelp.com/developers/api_terms/) set these rules:

| Item | What Yelp states |
| --- | --- |
| Trial | Up to 5,000 free API calls during a 30-day trial, for evaluation only and not for commercial deployment (FAQ). |
| Paid plans | 30,000 calls per month by default, with a daily limit of up to 5,000 calls. Usage beyond 30,000 is billed in blocks of 1,000 calls (FAQ). |
| Over the daily limit | Further calls that day return `429`. Limits reset at midnight UTC (FAQ). |
| Caching | Yelp content may not be stored for longer than 24 hours from receipt. Yelp business IDs may be kept for back-end matching only (Terms 5(a)). |
| Ratings next to other content | Yelp review ratings may not be displayed or used alongside or in conjunction with other user-generated content (Terms 5(c)). |
| Analysis | Analysis is not permitted for Places API integrations (FAQ). |

Yelp prices the Places API per call, with three monthly plans: Base, Enhanced and Premium. Current prices are on its [Places API page](https://business.yelp.com/data/products/places-api/). Each response also carries `RateLimit-DailyLimit`, `RateLimit-Remaining` and `RateLimit-ResetTime` headers, described on the [rate limiting page](https://docs.developer.yelp.com/docs/fusion-rate-limiting).

## What the Yelp reviews endpoint returns

`GET /v3/businesses/{business_id_or_alias}/reviews` returns review excerpts, not full reviews. The [endpoint reference](https://docs.developer.yelp.com/reference/v3_business_reviews) says it needs the Enhanced or Premium plan, and the [plan details](https://docs.developer.yelp.com/docs/plans) set the caps:

| Yelp plan | Review data |
| --- | --- |
| Base | No review excerpts. |
| Enhanced | Up to 3 review excerpts per business. |
| Premium | Up to 7 review excerpts per business, plus the Review Highlights endpoint. |

The FAQ adds that excerpts are about 160 characters each, that the API does not return full review text, and that you cannot choose which reviews come back. Yelp picks them by its default sort, based on recency, user votes and other quality signals.

The endpoint does not return every new review for each of your locations, and the 24-hour storage rule limits how long you can keep what it returns.

## Replying to Yelp reviews

Yelp has a [Respond to Reviews API](https://docs.developer.yelp.com/docs/respond-to-reviews-api-v2) (`POST https://partner-api.yelp.com/reviews/v1/{review_id}`), but it is a partner API. Yelp's [Partner APIs page](https://docs.developer.yelp.com/docs/yelp-partner-apis) states that these APIs are disabled by default and reserved for contracted Yelp partners. A call also needs an OAuth access token for a business owner who has claimed the location. A standard Places API key cannot post replies.

## Track Yelp reviews for many locations with Listings API

Listings API returns Yelp reviews in the same per-location list as Google and Facebook reviews, and in one account-wide rollup. The REST paths say `reviews`; the response keys say `interactions`.

Before you start:

- Yelp reviews are not on every plan. The [Fetch reviews](https://www.listingsapi.com/guides/fetch-reviews) guide and the [pricing page](https://www.listingsapi.com/pricing) list which plans include them. Google Maps and Facebook reviews are on every plan.
- Reads need a **Read** API key. Editing review settings and replying need a **Write** key.
- You need each location's Yelp page URL, such as `https://www.yelp.com/biz/blue-bottle-coffee-oakland`.

### 1. Confirm Yelp is in your plan

`GET /reviews/site-config` takes no parameters and returns the review sources your plan allows at `data.interactionSiteConfig`. Look for an entry with `siteUrl` set to `yelp.com`:

```bash
curl https://listingsapi.com/api/v4/reviews/site-config \
  -H "Authorization: API $LISTINGSAPI_KEY"
```

### 2. Add each location's Yelp page

Google and Facebook sources are filled in when those accounts are connected. Yelp has to be named per location with `POST /locations/reviews/settings/edit`.

> **`siteUrls` replaces the whole selection.** A single-element array drops every other source. Read the current `siteSettings` with `GET /locations/{locationId}/reviews/settings` first, then send every existing entry back with the Yelp entry added.

This Python loop does that for each location. `locationId` in the request body must be the base64 id; a numeric id in the body fails with `SY90002`.

```python
import listingsapi

client = listingsapi.ListingsAPI()

# Base64 location id -> that location's Yelp page
yelp_pages = {
    "TG9jYXRpb246MTgwMDI4OQ==": "https://www.yelp.com/biz/blue-bottle-coffee-oakland",
}

for location_id, yelp_url in yelp_pages.items():
    settings = client.reviews.settings(location_id)
    sources = [
        {"name": s.name, "url": s.url}
        for s in settings.siteSettings
        if s.name != "yelp.com"
    ]
    sources.append({"name": "yelp.com", "url": yelp_url})
    client.reviews.edit_settings(location_id, site_urls=sources)
    print("Yelp page set for", location_id)
```

A source rejected by validation, such as an unreachable URL or a site outside your plan, comes back in `errors` with HTTP `200` and the setting unchanged. The Python SDK raises `ValidationError` in that case. Adding the source queues a scrape, so the first Yelp reviews arrive later, not in the response. Each location costs two requests, so on a `429` wait for `Retry-After` before the next one.

### 3. Read Yelp reviews across every location

`GET /rollup_interactions` returns reviews for every location the key can see, at `data.rollupInteractions`, with a numeric `locationId` on each node. Filter it to Yelp with `siteUrls=["yelp.com"]` and to reviews without an owner reply with `responseStatus=["PENDING"]`. The JSON values must be URL-encoded:

```bash
curl -G "https://listingsapi.com/api/v4/rollup_interactions" \
  -H "Authorization: API $LISTINGSAPI_KEY" \
  --data-urlencode 'siteUrls=["yelp.com"]' \
  --data-urlencode 'responseStatus=["PENDING"]' \
  --data-urlencode 'sortOrder=["NEWEST_FIRST"]' \
  --data-urlencode 'first=50'
```

Neither SDK wraps the rollup yet, so this Node sample calls it with `fetch` and groups the reviews by location. The rollup's `pageInfo` may omit `endCursor`, so it passes the last edge's `cursor` as `after`:

```js
const byLocation = new Map();
let after;

do {
  const params = new URLSearchParams({
    siteUrls: '["yelp.com"]',
    responseStatus: '["PENDING"]',
    first: '50',
  });
  if (after) params.set('after', after);

  const resp = await fetch('https://listingsapi.com/api/v4/rollup_interactions?' + params, {
    headers: { Authorization: 'API ' + process.env.LISTINGSAPI_KEY },
  });
  const { edges, pageInfo } = (await resp.json()).data.rollupInteractions;

  for (const { node } of edges) {
    if (!byLocation.has(node.locationId)) byLocation.set(node.locationId, []);
    byLocation.get(node.locationId).push(node);
  }
  after = pageInfo.hasNextPage && edges.length ? edges[edges.length - 1].cursor : undefined;
} while (after);

console.log('locations with unanswered Yelp reviews:', byLocation.size);
```

For one location, `GET /locations/{locationId}/reviews` takes the same `siteUrls` filter. Each node has `id` (a UUID), `source`, `content`, `authorName`, `rating`, `date`, `responded`, `canRespond` and `permalink`.

### 4. Reply where `canRespond` is true

`canRespond` on each review says whether that source accepts owner replies through the API. The settings-edit response also returns `canRespond` per source; in the documented example, the `yelp.com` entry comes back with `canRespond: false`. When it is `false`, skip the review: a reply sent through the API will not reach Yelp.

When `canRespond` is `true`, post the reply with `POST /locations/reviews/respond`. The fields go directly in the body:

```bash
curl -X POST https://listingsapi.com/api/v4/locations/reviews/respond \
  -H "Authorization: API $LISTINGSAPI_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "interactionId": "9e26d2a8-a6ed-42ea-8454-47d1c92ea841",
    "responseContent": "Thank you for visiting Jenny Home: we are glad you enjoyed your experience!"
  }'
```

The reply starts at `interactionStatus: "CREATED"` and is delivered asynchronously. A rejected reply returns `200` with `errors` inside `data.respondToInteraction`, so read the body.

### 5. Get new reviews by webhook

With a webhook URL configured, an [`interaction.review`](https://www.listingsapi.com/webhooks/events#interactionreview) event fires when a review is ingested or changes. The review is under `data.interaction`. Delivery is a single attempt with no retry, so keep the rollup sweep from step 3 on a schedule as a backstop.

## Reference

- [Fetch reviews](https://www.listingsapi.com/guides/fetch-reviews): filters, cursors, the rollup and webhooks.
- [Respond to reviews](https://www.listingsapi.com/guides/respond-to-reviews): reply, confirm delivery, edit or archive.
- [Edit review settings](https://www.listingsapi.com/docs/api/interactions-settings-edit): every field on the Yelp onboarding call.
- [Get rollup reviews](https://www.listingsapi.com/docs/api/interactions-rollup): the account-wide list.
- [Plans and add-ons](https://www.listingsapi.com/docs/plans-and-add-ons): tiers and location limits.
