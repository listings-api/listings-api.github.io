---
title: Manage Apple Business Connect and Apple Maps listings for many locations with one API
seoTitle: "Apple Business Connect API: manage Apple Maps listings"
description: "Apple Business Connect API guide: publish many locations to Apple Maps from your own app, connect owners' Apple Business accounts and check each listing."
pubDate: 2026-12-16
tags: [apple-maps, connected-accounts, listings, curl, python, node]
---

Apple Business Connect is where a business claims its place on Apple Maps and controls its logo, hours, images, and other details. Apple now calls it [Apple Business](https://support.apple.com/guide/apple-business-connect/overview-of-apple-business-connect-abcb205640e7/web). If you own one shop, you sign in at [business.apple.com](https://business.apple.com/) and edit the place card yourself.

Agencies and software teams that manage dozens or hundreds of locations for other businesses need the same result from their own app, without signing in to Apple for each client. Listings API publishes a location's name, category, address, phone, website, and hours to Apple Maps and Siri. You store those fields on the location once, and Listings API submits them to Apple for that location.

You need a **Write** API key and locations on a plan that includes Apple Maps, which is the Enterprise plan. Every request below goes to `https://listingsapi.com/api/v4` with the header `Authorization: API $LISTINGSAPI_KEY`.

## Two ways a location reaches Apple Maps

Each location takes one of two paths, and the path depends on what the business owner has:

| The owner has | What happens |
| --- | --- |
| A verified Apple Business organization account | The owner connects it to the location through an OAuth link. Listings API publishes through the owner's account. |
| No verified Apple Business organization account | No connection is needed. Listings API submits the location through its own Apple Business Connect account, and Apple verifies the submission before it publishes the data. |

Each location is connected separately, so one account can hold both kinds of location. A franchise brand with its own Apple Business account can connect it, while a single-site client with no account skips the OAuth steps entirely.

## Connect a location to the owner's Apple Business account

Skip this section for owners without a verified Apple Business organization account.

`POST /locations/oauth_connect_url` returns an OAuth URL for one location. Send `site: "APPLE"`, the location ID, and two absolute `https` URLs in your own application: `successUrl` and `errorUrl`.

```bash
curl -X POST https://listingsapi.com/api/v4/locations/oauth_connect_url \
  -H "Authorization: API $LISTINGSAPI_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "input": {
      "locationId": "TG9jYXRpb246MTgwMDI4OQ==",
      "site": "APPLE",
      "successUrl": "https://app.example.com/locations/1800289/apple/connected",
      "errorUrl": "https://app.example.com/locations/1800289/apple/connect-failed"
    }
  }'
```

The response is `data.createConnectUrl` with `success`, `url`, and `errors`. Redirect the owner to `url`. They sign in to their Apple Business organization account, grant access, and return to your `successUrl`. If they cancel or the grant fails, they return to `errorUrl` and nothing is connected.

Before you redirect, note how the link behaves:

- It connects one location. For several locations, create one link per location.
- It is single-use. Create a new link for each attempt instead of caching one.
- A relative or unparseable redirect URL returns `success: true` with a `null` `url`. Check `url` before you redirect, not only `success`.

A key that is not permitted to touch the location gets a `403` with `SY90003`.

### Create links for many locations

The Python SDK method `client.connected_accounts.oauth_url` takes the location ID, the site, and the two redirect URLs. It accepts numeric or base64 location IDs. This loop creates one link per location and puts the location ID in each redirect URL, so your app knows which location the owner came back from:

```python
import listingsapi

client = listingsapi.ListingsAPI()

location_ids = [1800289, 1800290, 1800291]

for location_id in location_ids:
    link = client.connected_accounts.oauth_url(
        location_id,
        "APPLE",
        f"https://app.example.com/locations/{location_id}/apple/connected",
        f"https://app.example.com/locations/{location_id}/apple/connect-failed",
    )
    if link.url:
        print(location_id, link.url)  # send this owner to link.url
    else:
        print(location_id, "no url returned, check the redirect URLs")
```

The Node SDK method is `getOauthConnectUrl`, with the same four arguments:

```js
import { ListingsAPI } from 'listingsapi-js';

const client = new ListingsAPI();

const link = await client.getOauthConnectUrl(
  'TG9jYXRpb246MTgwMDI4OQ==',
  'APPLE',
  'https://app.example.com/locations/1800289/apple/connected',
  'https://app.example.com/locations/1800289/apple/connect-failed',
);
console.log(link.url); // redirect the owner here
```

## Confirm the connection

There is no `connection.*` webhook event for Apple, so confirm the connection yourself. After the owner returns to your `successUrl`, call `GET /connected-accounts` with `publisher=AppleAccount`. The response is an offset page: `records[]` plus `pageInfo`, paged with `page` and `perPage`.

```bash
curl "https://listingsapi.com/api/v4/connected-accounts?publisher=AppleAccount&page=1&perPage=20" \
  -H "Authorization: API $LISTINGSAPI_KEY"
```

Keep the `connectedAccountId` from each record and read its `status`:

| `status` | Meaning |
| --- | --- |
| `CONNECTED` | Updates go through the owner's Apple Business account. |
| `MATCH_IN_PROGRESS` | The owner has to open a new connect link. |
| `CONNECTIVITY_ISSUE` | The owner has to open a new connect link. |

> **The filter and the field use different values.** The `status` query parameter takes `Connected`, `NotConnected`, or `ConnectionIssue`. The `status` field on each record is `CONNECTED`, `MATCH_IN_PROGRESS`, or `CONNECTIVITY_ISSUE`. Sending a record's own value back as the filter returns a `400`.

If a connection later reports `CONNECTIVITY_ISSUE`, create a new link and ask the owner to sign in again.

## Check the Apple Maps listing

This step is the same on both paths. `GET /locations/{locationId}/listings/premium` returns one record per premium publisher on the plan. The Apple Maps record has `site.url` set to `business.apple.com`.

```python
listings = client.listings.premium("TG9jYXRpb246MTgwMDI4OQ==")
for listing in listings:
    if listing.site.url == "business.apple.com":
        print(listing.syncStatus, listing.displayStatus, listing.listingUrl)
```

The record is not `SYNCED`, and `listingUrl` is `null`, until Apple publishes the place card. For a location submitted through the Listings API account, Apple verifies the submission first. Once Apple publishes, the record is `SYNCED` and `listingUrl` holds the live Apple Maps URL.

To avoid polling every location, subscribe to the [`listing.submission`](https://www.listingsapi.com/webhooks/events) webhook. It fires when a submission for one location on one directory site reaches a terminal state, with a top-level `status` of `success`, `incomplete`, or `canceled`. On `success`, `live_link` carries the listing URL when one is known. This event uses an older payload shape than the other events: it has no `timestamp` or `account_id`, and `status` sits next to `event` and `data`. Handle it as a special case in your webhook router.

Siri results come from the location's Apple Maps listing. `GET /locations/{locationId}/voice-assistants` returns their status under `voiceIdentifier: "SIRI"`.

## Disconnect a location when a client leaves

When a client leaves and takes their Apple Business account with them, call `POST /locations/oauth-disconnect` with `site: "APPLE"`:

```bash
curl -X POST https://listingsapi.com/api/v4/locations/oauth-disconnect \
  -H "Authorization: API $LISTINGSAPI_KEY" \
  -H "Content-Type: application/json" \
  -d '{ "input": { "locationId": "TG9jYXRpb246MTgwMDI4OQ==", "site": "APPLE" } }'
```

The response is `data.disconnectConnectedAccountsLocations` with `success` and `errors`. The location stays in your account and stays on Apple Maps. Later updates are published through the Listings API Apple Business Connect account, and Apple verifies the submission before it publishes. Other publisher connections on the location are not affected.

The call handles one location, so loop to disconnect several. A location with no active Apple connection returns `SY10057`, so `success: true` means a connection was removed. In Python the same call is `client.connected_accounts.oauth_disconnect(location_id, site="APPLE")`, and in Node it is `client.oauthDisconnect(locationId, 'APPLE')`.

## Compared with calling Apple's API yourself

Apple's own partner API is for approved partners. An administrator of your organization requests access in Apple Business, Apple reviews the request, and your integration and data quality are reviewed before you publish to production. The steps are in Apple's [partner API access guide](https://support.apple.com/guide/business/apple-business-partner-api-access-abcb4226f877/web).

Apple has also moved that API to a new version. Its [migration guide](https://business.apple.com/docs/onboarding-guide/best-practices/migrate-business-v1) required partners to move to Apple Business API v1 by the end of October 2026, and Business Connect API v3 is no longer supported after that date. The host moved from `businessconnect.apple.com` to `api-business.apple.com`, and paths use `orgs` and `orgId` in place of `companies` and `companyId`.

None of the requests in this post call Apple's hosts. They go to `listingsapi.com/api/v4`, and you send the same location fields you already send for every other publisher.

## Reference

- [Connect Apple Business Connect](https://www.listingsapi.com/guides/connect-apple-business-connect): the full guide, including confirming suggested matches.
- [Connect a location to Apple Business Connect](https://www.listingsapi.com/docs/api/connected-accounts-apple-connect) and [Disconnect a location from Apple Business Connect](https://www.listingsapi.com/docs/api/connected-accounts-apple-disconnect).
- [List connected accounts](https://www.listingsapi.com/docs/api/connected-accounts-list) and [Get premium listings](https://www.listingsapi.com/docs/api/listings-premium-list).
- [Check listing status and live links](https://www.listingsapi.com/guides/check-listing-status-and-live-links): the full status table.
