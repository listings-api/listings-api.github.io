---
title: White-label listing management and local SEO inside your own app
seoTitle: "White label local SEO and listing management API"
description: "White label local SEO and listing management through an API: sync listings to directories, reply to reviews and report to clients under your own brand."
pubDate: 2026-12-16
tags: [white-label, listings, reviews, agencies, curl, python, node]
---

Agencies and SaaS teams that sell local SEO usually want the work to carry their own name. The common route is a reseller portal: you log in to someone else's dashboard, or you give clients a login to it with your logo on top. The other route is to call an API from your own product and build the screens yourself. This post covers the second route with Listings API: the endpoints for each part of a white-label listing management service, and what your customers see along the way.

## What white label means here

Listings API has no end-user interface, so your customers have no second login and see no report with another company's name on it. Every screen your customer uses is a screen in your app, filled with data from API calls. The listing data that publishers show is the business's own name, address, phone and website, and a reply to a review is posted to the publisher as the owner's reply.

The service in this post has five parts:

| Part | Endpoint | Guide |
| --- | --- | --- |
| Locations | `POST /locations`, `POST /locations/update` | [Add a location](https://www.listingsapi.com/guides/add-a-location) |
| Citation building and listings sync | `GET /plan-sites`, `enabledSiteIds` on create | [List plan sites](https://www.listingsapi.com/docs/api/plan-sites-list) |
| Listing status and live links | `GET /locations/{locationId}/listings/premium` | [Check listing status](https://www.listingsapi.com/guides/check-listing-status-and-live-links) |
| Reviews: read and reply | `GET /locations/{locationId}/reviews`, `POST /locations/reviews/respond` | [Fetch reviews](https://www.listingsapi.com/guides/fetch-reviews) |
| Reporting | `GET /locations/{locationId}/review-analytics-overview`, `GET /locations/{locationId}/google-analytics` | [Review analytics](https://www.listingsapi.com/guides/review-analytics) |

"Reputation management" in this post means monitoring reviews and replying to them. It does not cover review requests or rank tracking.

Every request sends your API key in the `Authorization` header with the `API` scheme. Reads need a **Read** key, and writes need a **Write** key.

## Create a location for each client store

Each business location your client has becomes one location. `POST /locations` takes the fields in an `input` object and queues one listing per publisher in your plan:

```bash
curl -X POST https://listingsapi.com/api/v4/locations \
  -H "Authorization: API $LISTINGSAPI_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "input": {
      "name": "Acme Kitchen",
      "storeId": "ACME-NYC-001",
      "description": "Acme Kitchen is a family-owned neighborhood restaurant in downtown New York serving wood-fired pizza, hand-rolled pasta, and a short seasonal menu built around produce from nearby farms. Open for lunch and dinner seven days a week, with takeout and delivery available.",
      "street": "123 Jump Street",
      "city": "New York",
      "stateIso": "NY",
      "postalCode": "10013",
      "countryIso": "US",
      "phone": "6443859313",
      "bizUrl": "https://acmekitchen.example.com",
      "subCategoryId": 1432
    }
  }'
```

The response returns the location at `data.createLocation.location`. Store its base64 `id`, which every later write takes. `description` must be at least 200 characters, or the create fails with `SY10005`. A rejected field returns HTTP `200` with `success: false`, so check the body of every write, not only the status code.

Put your own client reference in `storeId`. It must be unique across the account, and `GET /locations-by-store-codes` finds the location again by that value, so your database does not need to depend on our ids.

To change details later, send only the changed fields to `POST /locations/update`. There is no `PUT`.

## Choose the directories for each package

`GET /plan-sites` returns every publisher in your plan, each with a numeric `id`, `name`, `url` and the `supportedCountries` it accepts. Pass a subset of those ids as `enabledSiteIds` when you create a location, and the location is published only to those sites. Leave it out, and the location goes to every site in the plan. The endpoint reference describes this as the way agencies sell tiered site coverage: a basic package with a short directory list, a larger package with more.

```bash
curl https://listingsapi.com/api/v4/plan-sites \
  -H "Authorization: API $LISTINGSAPI_KEY"
```

Filter the response by `supportedCountries` before you offer a site, so you only sell directories that accept the location's country.

How many directories you can sell depends on your plan. The [pricing page](https://www.listingsapi.com/pricing) lists 37 of 64 directories on Launch, 55 on Growth and all 64 on Enterprise, plus separate rows for search and maps, answer engines, social and apps. The [network page](https://www.listingsapi.com/network) lists every site by name with the plan that includes it.

## Show listing status and live links

Clients paying for citation building want to see where they are listed. `GET /locations/{locationId}/listings/premium` returns one row per premium publisher, with a `syncStatus` to branch on and a `listingUrl` once the listing is live:

```python
import listingsapi

client = listingsapi.ListingsAPI()

LIVE = {"SYNCED", "COMPLETED"}

for listing in client.listings.premium("TG9jYXRpb246MTgwMDI4OQ=="):
    if listing.syncStatus in LIVE and listing.listingUrl:
        print(listing.site.name, listing.listingUrl)
    else:
        print(listing.site.name, listing.syncStatus, listing.displayStatus)
```

`displayStatus` is text you can show a person, but you can also map `syncStatus` to your own wording:

| `syncStatus` | Meaning |
| --- | --- |
| `AVAILABLE`, `IN_PROGRESS`, `PENDING_APPROVAL` | Submitted or about to be. Publishers take from minutes to several weeks. |
| `SYNCED`, `COMPLETED` | Live. `listingUrl` is set when the directory has a public page. |
| `REQUIRING_ACTION` | Blocked until someone acts. `actionRequired` is `true`. |
| `FAILED` | The publisher rejected it. `syncIssue` has the reason. |
| `CANNOT_SUBMIT` | This publisher cannot take this location, usually because of its country or category. |

A `SYNCED` row can have a `null` `listingUrl`, because some directories have no public page. Show the status and treat the link as optional. The free directories come from the sibling route `/listings/additional` with the same shape. For duplicates of a listing on the same site, see [Find and suppress duplicate listings](https://www.listingsapi.com/guides/handle-duplicate-listings).

## Connect Google from your own onboarding flow

Google Maps and Facebook stay at `REQUIRING_ACTION` until the owner connects that account. Without the Google connection, Google reviews are not pulled in and Google analytics come back `null`.

`POST /connected-accounts/connect-google` takes two URLs in your app, `successUrl` and `errorUrl`, and returns a `url`. Send the owner to that `url`. They sign in to the Google account that manages their profiles, and Google returns them to your `successUrl` or `errorUrl`. The link is valid for 24 hours. The steps that match their Google listings to your locations are in [Connect Google and import locations](https://www.listingsapi.com/guides/connect-google-and-import-locations).

## Read reviews and reply as the owner

Reviews are called interactions in the API. `GET /locations/{locationId}/reviews` returns a cursor-paginated list at `data.interactions`, newest first. Filter it to reviews without an owner reply with `responseStatus=["PENDING"]`, URL-encoded:

```bash
curl -G "https://listingsapi.com/api/v4/locations/TG9jYXRpb246MTgwMDI4OQ==/reviews" \
  -H "Authorization: API $LISTINGSAPI_KEY" \
  --data-urlencode 'responseStatus=["PENDING"]' \
  --data-urlencode 'first=25'
```

Each node has a UUID `id`, `rating`, `content`, `responded` and `canRespond`. Reply only where `canRespond` is `true`. `POST /locations/reviews/respond` takes `interactionId` and `responseContent` directly in the body, without an `input` wrapper. In Node:

```js
import { ListingsAPI } from 'listingsapi-js';

const client = new ListingsAPI();

const result = await client.respondToReview(
  '9e26d2a8-a6ed-42ea-8454-47d1c92ea841',
  'Thank you for visiting Jenny Home: we are glad you enjoyed your experience!',
);
console.log(result);
```

The reply is posted to the publisher on the owner's behalf, so the customer sees a reply from the business. The API accepts it at once and delivers it asynchronously: its `interactionStatus` starts at `CREATED` and moves to `COMPLETED` or `CONFIRMED`, or to `FAILED` with the reason in `remarks`.

> **Google accepts one owner reply per review.** A second reply to a Google review is rejected with `SY50121`. To change the wording, edit the existing reply with `POST /locations/reviews/respond/edit`.

For a queue across all of a client's locations, `GET /rollup_interactions` returns the same reviews for every location the key can see, with a `locationId` on each. Google Maps and Facebook reviews are available on every plan once the account is connected. Yelp has extra requirements, listed in the [Fetch reviews](https://www.listingsapi.com/guides/fetch-reviews) guide.

## Build your own reports

`GET /locations/{locationId}/review-analytics-overview` returns four stats at `data.interactionsAnalyticsStats.stats`: `total-reviews`, `new-reviews`, `overall-rating` and `review-response-rate`, each with a `value` and a `delta` against the previous period. `startDate` and `endDate` set the window.

`GET /locations/{locationId}/google-analytics` takes `fromDate` and `toDate` and returns daily series for profile impressions (`search`, `maps`, `total`) and actions (`directionsAction`, `phoneAction`, `websiteAction`). The API returns the numbers; the charts and the report layout are yours to build. See [Fetch profile analytics](https://www.listingsapi.com/guides/fetch-profile-analytics) for Facebook metrics and period comparisons.

## Receive changes by webhook

Polling every client's locations does not scale well against a per-minute rate limit. With webhooks, Listings API sends a `POST` to one URL per account for every event. The ones a white-label service usually handles:

| Event | Use it to |
| --- | --- |
| `listing.submission` | Update a client's citation list when a publisher submission finishes. Carries `live_link` on success. |
| `interaction.review` | Add a new or changed review to your reply queue. |
| `interaction.response` | Mark a reply as posted, edited or archived. |
| `connection.reauth_required` | Ask the owner to reconnect Google or Facebook. Nothing syncs for that connection until they do. |

`listing.submission` has an older payload shape than the other events, and delivery is a single attempt with no retry, so keep a scheduled sweep as a backstop. The [pricing page](https://www.listingsapi.com/pricing) lists webhooks on Growth and Enterprise. All payloads are in the [event reference](https://www.listingsapi.com/webhooks/events).

## What your customers see

- Your app, for onboarding, listing status, the review queue and reports.
- Google's sign-in, once per Google account, when they connect it through the link your app sends them to.
- Their own listings on each directory, and their own replies on Google and Facebook.

## Reference

- [Add a location](https://www.listingsapi.com/guides/add-a-location): every required field and validation error.
- [Create a location](https://www.listingsapi.com/docs/api/locations-create): the full field list, including `enabledSiteIds`.
- [Check listing status and get live links](https://www.listingsapi.com/guides/check-listing-status-and-live-links): status values, coverage counts and voice assistants.
- [Respond to reviews](https://www.listingsapi.com/guides/respond-to-reviews): reply, confirm, edit and archive.
- [Measure review performance](https://www.listingsapi.com/guides/review-analytics): timeline and per-source breakdowns.
