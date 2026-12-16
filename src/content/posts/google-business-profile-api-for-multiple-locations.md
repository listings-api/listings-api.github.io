---
title: "Google Business Profile API at scale: manage many locations from one API"
seoTitle: "Google Business Profile API: manage many locations"
description: "Use the Google Business Profile API for multiple locations: connect Google accounts, import profiles, update hours, publish posts and read GBP insights."
pubDate: 2026-12-16
tags: [google, gbp, locations, posts, insights, curl, python]
---

If you manage Google Business Profiles for more than a handful of locations, you end up looking at the Google Business Profile API. Google's Cloud console still lists one of its parts as the Google My Business API, which is why both names show up in searches. Below is what Google requires before that API answers your first request, followed by the usual multi-location jobs done through Listings API: connect an owner's account, import their profiles, update details and hours, publish posts, and read GBP insights.

## What Google's API asks for first

Google lists these steps on its developer pages:

| Requirement | What Google says |
| --- | --- |
| Google Cloud project and Organization account | Create a project in the Google Cloud Console and an Organization account before you request access. ([Prerequisites](https://developers.google.com/my-business/content/prereqs)) |
| Access application | Submit the GBP API contact form ("Application for Basic API Access") with your project number. You must manage a profile that has been verified and active for 60 or more days, and that business must have a website. ([Prerequisites](https://developers.google.com/my-business/content/prereqs)) |
| Approval check | Until you are approved, your quota is 0 queries per minute. An approved project shows 300. ([Prerequisites](https://developers.google.com/my-business/content/prereqs)) |
| Enable the APIs | Enable each Business Profile API in the Cloud console. The setup page lists seven, including the Account Management API and the Business Information API. ([Basic setup](https://developers.google.com/my-business/content/basic-setup)) |
| OAuth 2.0 | Create an OAuth 2.0 client ID and send an OAuth 2.0 token with every request that reads private data. ([Basic setup](https://developers.google.com/my-business/content/basic-setup)) |
| Testing | There is no sandbox. Google points you to the `validateOnly` parameter to check a request without changing data. ([Basic setup](https://developers.google.com/my-business/content/basic-setup)) |

The quota page adds the limits that matter at scale. The Business Information API allows 300 Create Location requests and 10,000 Update Location requests per day, and 10 edits per minute per profile. Google says that last limit cannot be increased. ([Quota limits](https://developers.google.com/my-business/content/limits))

None of these pages says how long the access review takes.

## The same jobs through Listings API

With Listings API you send every request to `https://listingsapi.com/api/v4` with your key in the `Authorization` header, using the `API` scheme: `Authorization: API $LISTINGSAPI_KEY`. Writes need a **Write** key; the insights call works with a **Read** key. The Google sign-in itself happens on a link the API creates for you.

| Job | Endpoint |
| --- | --- |
| Connect an owner's Google account | `POST /connected-accounts/connect-google` |
| Match the account's profiles to your locations | `POST /connected-accounts/trigger-matches`, then `POST /connected-accounts/confirm-matches` |
| List every profile the account can see | `POST /connected-accounts/connected-account-listings` |
| Create a location from a profile | `POST /connected-accounts/create-location-from-listing` |
| Update details and hours | `POST /locations/update` |
| Publish one post to many locations | `POST /bulk-posts` |
| Read GBP insights | `GET /locations/{locationId}/google-analytics` |

## 1. Connect the owner's Google account

Create a connect link with two absolute `https` redirect URLs from your own application, then send the owner to the returned `url`. The person who opens it has to be able to sign in to the Google account that owns or manages the profiles.

```bash
curl -X POST https://listingsapi.com/api/v4/connected-accounts/connect-google \
  -H "Authorization: API $LISTINGSAPI_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "input": {
      "successUrl": "https://app.example.com/connect/google/success",
      "errorUrl": "https://app.example.com/connect/google/error"
    }
  }'
```

The response is `data.bulkConnectLinkForGoogle` with `success`, `url` and `errors`. The link is valid for 24 hours. Check that `url` is not null as well as `success`.

When the owner lands on your `successUrl`, call `GET /connected-accounts?publisher=GoogleAccount` and keep the `connectedAccountId` (a UUID) of the record whose `email` matches the owner. Every call in the next step takes it.

## 2. Match or import the profiles

If the locations already exist in your account, let the API pair them with the Google profiles. `POST /connected-accounts/trigger-matches` queues a match job for the `connectedAccountIds` you send. Poll `GET /connected-accounts/{connectedAccountId}/details` until `requestMatchesStatus` is `MATCH_COMPLETED`, then read the suggestions and confirm the ones you accept with `POST /connected-accounts/confirm-matches`.

> **Read suggestions only after matching completes.** While the job runs, the suggestions endpoint returns `records: []`, which looks the same as "nothing matched".

For profiles with no location yet, list what the account can see, then create a location from each one you want.

> **`connectedAccountId` goes in the JSON body.** `connected-account-listings` is a `POST` even though it only reads. Sent as a query parameter, `connectedAccountId` is ignored and you get the listings of the first connected account on your account, with no error. `page` and `perPage` are flat body keys too, and `perPage` defaults to 500, the maximum.

```bash
curl -X POST https://listingsapi.com/api/v4/connected-accounts/connected-account-listings \
  -H "Authorization: API $LISTINGSAPI_KEY" \
  -H "Content-Type: application/json" \
  -d '{ "connectedAccountId": "4f712c17-4f95-42dd-90f4-97171a2e67b5", "perPage": 50 }'
```

Each record's `id` is the `connectedAccountListingId` for the create call:

```bash
curl -X POST https://listingsapi.com/api/v4/connected-accounts/create-location-from-listing \
  -H "Authorization: API $LISTINGSAPI_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "input": {
      "connectedAccountId": "4f712c17-4f95-42dd-90f4-97171a2e67b5",
      "connectedAccountListingId": "R21iQnVsa0RhdGFMYWtlOjA2MDQ4NmExLTA0NzQtNDc4NS1iMjNhLTBkOGM4MzhmNGQ5OA=="
    }
  }'
```

The location is created from the Google data (name, address, hours, categories, phone, attributes) and linked to the profile. The response returns `locationId` as the numeric `databaseId`. The field name is `connectedAccountListingId`; `listingId` is rejected. Neither SDK wraps this endpoint yet, so call it over REST from Python or Node too.

When you already know which location the owner is connecting, skip matching: `POST /locations/oauth_connect_url` with `site: "GOOGLE"` creates a single-use link tied to that one location.

## 3. Update details and hours across locations

`POST /locations/update` is a partial update. `input.id` is the only required field, and fields you leave out keep their current values. If you keep your own store codes in `storeId`, you can look locations up by code and update each one. This Python loop changes the phone number on three stores:

```python
import listingsapi

client = listingsapi.ListingsAPI()

new_phones = {"SF-001": "4155550101", "NYC-042": "2125550142", "AUS-007": "5125550107"}

for loc in client.locations.list_by_store_codes(list(new_phones)):
    result = client.locations.update({"id": loc.id, "phone": new_phones[loc.storeId]})
    print(loc.storeId, result.location.phone)
```

When you send `businessHours`, send all seven weekdays: a partial week is rejected. The [holiday hours post](/posts/set-holiday-hours-with-the-api/) walks through the format and the read-back check, and the [update guide](https://www.listingsapi.com/guides/update-a-location) covers temporary closures, service areas and Google categories.

## 4. Publish one post to every location

`POST /bulk-posts` takes the same `input` as `POST /posts` and sends one campaign to every id in `locationIds`. Add `postScheduledDates` to publish later and retire the post automatically.

```bash
curl -X POST https://listingsapi.com/api/v4/bulk-posts \
  -H "Authorization: API $LISTINGSAPI_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "input": {
      "postName": "July Reopening Announcement",
      "locationIds": ["TG9jYXRpb246MTgwMDI4OQ==", "TG9jYXRpb246MTgwMDI5MA=="],
      "postType": "ANNOUNCEMENT",
      "postSites": ["GOOGLE"],
      "postMessage": [
        { "site": "GOOGLE", "message": "We are back! Visit us this week for our summer menu." }
      ],
      "postScheduledDates": {
        "startDatetime": "2026-07-10T09:00:00Z",
        "endDatetime": "2026-07-24T23:59:00Z"
      }
    }
  }'
```

A location without a connected Google account is skipped for `GOOGLE`. A validation problem returns HTTP `200` with `success: false` and an `errors` array, so branch on `success`. `postType` also accepts `EVENT` and `OFFER`; both need `postContextInfo`, as shown in the [posts guide](https://www.listingsapi.com/guides/publish-posts).

## 5. Read GBP insights

`GET /locations/{locationId}/google-analytics` returns `data.googleInsights` with one daily series of `{ startTime, value }` points per metric.

```bash
curl "https://listingsapi.com/api/v4/locations/TG9jYXRpb246MTgwMDI4OQ==/google-analytics?fromDate=2026-08-01&toDate=2026-08-31" \
  -H "Authorization: API $LISTINGSAPI_KEY"
```

| Series | Meaning |
| --- | --- |
| `total` | Impressions, `search` plus `maps`. It does not include the action metrics. |
| `search`, `maps` | Impressions in Google Search and Google Maps. |
| `directionsAction`, `phoneAction`, `websiteAction` | Direction requests, call clicks, website clicks. |
| `businessBookings`, `businessFoodOrders`, `businessFoodMenuClicks` | For profiles that offer bookings, food orders or menus. |

A metric for a location without a connected Google account is `null`, not zero. Keep that distinction when you total a month, so a disconnected profile does not read as a month with no traffic. A malformed location id also returns `200` with `googleInsights: null`, plus an `errors` array, so check `errors` first. To confirm a profile is live before you report on it, `GET /locations/{locationId}/listings/premium` shows the Google Maps row moving from `REQUIRING_ACTION` to `SYNCED` with a `listingUrl`.

## Rate limits when you loop over locations

Requests are metered per account, and every request costs the same. The [rate limits page](https://www.listingsapi.com/docs/rate-limits) lists 10 requests a minute on Launch and 50 on Growth; Enterprise limits are set per contract. Every API key on the account shares that budget. Past the limit you get HTTP `429` with `retry_after_seconds` in the body, and the `Retry-After` header carries the same value when present. For a loop over hundreds of locations, wait for that value before the next request.

## Reference

- [Connect Google Business Profile and import your locations](https://www.listingsapi.com/guides/connect-google-and-import-locations): matching, confirming, and the single-location link.
- [Fetch listings of a connected account](https://www.listingsapi.com/docs/api/connected-accounts-listings-fetch) and [Create a location from a listing](https://www.listingsapi.com/docs/api/connected-accounts-create-from-listing).
- [Publish posts to Google and Facebook](https://www.listingsapi.com/guides/publish-posts): status polling and post webhooks.
- [Fetch profile analytics](https://www.listingsapi.com/guides/fetch-profile-analytics): totals and period comparison.
- [Check listing status and live links](https://www.listingsapi.com/guides/check-listing-status-and-live-links).
