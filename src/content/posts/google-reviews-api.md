---
title: "Google reviews API: read and reply to Google reviews for every location"
seoTitle: "Google reviews API: read and reply to reviews at scale"
description: "Google reviews API guide: list Google reviews for every location, filter unanswered ones, reply and edit replies, and get a webhook for each new review."
pubDate: 2026-12-16
tags: [reviews, google, webhooks, curl, python, node]
---

Search for a Google reviews API and the first result is Google's own Business Profile API. Before it accepts requests from your project, you create a Google Cloud project, request access through a contact form, and wait for approval. Google's [prerequisites page](https://developers.google.com/my-business/content/prereqs) says a project with a quota of 0 QPM has not been approved yet. Its [review methods](https://developers.google.com/my-business/content/review-data) are scoped to Google accounts: `batchGetReviews`, the method that reads several locations at once, takes one Google account id in its path. Most of the other results are scrapers and review widgets, which display reviews and do not post owner replies.

This post covers the same job in Listings API: list Google reviews for one location or every location in your account, filter to the ones that need an answer, post and edit owner replies, and receive a webhook when a review arrives or changes.

## What you need first

- A **Read** API key to list reviews and a **Write** API key to reply.
- The location's Google account connected. Until it is, Google reviews are not pulled in for that location.
- Any plan. Google Maps reviews are included on every plan.

To connect Google, create a connect link and send the business owner to the returned `url`. Google sends them back to your `successUrl` or `errorUrl` when they finish. The link is valid for 24 hours.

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

Check that `data.bulkConnectLinkForGoogle.url` is not `null` rather than relying on `success` alone. Matching the owner's Google listings to your locations is covered in [Connect Google and import locations](https://www.listingsapi.com/guides/connect-google-and-import-locations).

## Reviews are called interactions

The review endpoints use the word interaction, and the response keys follow it: `data.interactions`, `data.rollupInteractions`, `interactionId`. A review's `id` is a plain UUID, not a base64 id. These are the fields you will use most:

| Field | What it holds |
| --- | --- |
| `id` | Review UUID. Pass it as `interactionId` when you reply. |
| `source` | Publisher hostname. Google reviews are `maps.google.com`. |
| `rating`, `content`, `authorName`, `date` | The review itself. |
| `responded`, `responseCount` | Whether an owner reply exists, and how many. |
| `canRespond` | Whether this source accepts an owner reply through the API. |
| `permalink` | Link to the review on the source site. |

## List Google reviews for one location

`GET /locations/{locationId}/reviews` returns a cursor connection, newest first. `first` defaults to 20, so one call never returns the full history. The path takes the base64 location id or the plain number.

Filters are JSON strings on the query string. This call keeps Google reviews rated one or two stars that have no owner reply yet. `--data-urlencode` encodes the brackets and quotes:

```bash
curl -G "https://listingsapi.com/api/v4/locations/TG9jYXRpb246MTgwMDI4OQ==/reviews" \
  -H "Authorization: API $LISTINGSAPI_KEY" \
  --data-urlencode 'siteUrls=["maps.google.com"]' \
  --data-urlencode 'ratingFilters=[1,2]' \
  --data-urlencode 'responseStatus=["PENDING"]' \
  --data-urlencode 'first=50'
```

The Python SDK takes `rating_filters` but not `responseStatus` yet, so check `responded` and `canRespond` on each review:

```python
import listingsapi

client = listingsapi.ListingsAPI()

page = client.reviews.list(
    "TG9jYXRpb246MTgwMDI4OQ==",
    rating_filters=[1, 2],
    start_date="2026-08-01",
    first=50,
)
needs_reply = [r for r in page if r.source == "maps.google.com" and not r.responded and r.canRespond]
for r in needs_reply:
    print(r.id, r.rating, r.content)
```

The other filters you can combine:

| Parameter | Values |
| --- | --- |
| `sortOrder` | `["NEWEST_FIRST"]`, `["OLDEST_FIRST"]`, `["LAST_RESPONDED"]` |
| `startDate`, `endDate` | `YYYY-MM-DD`, plain strings |
| `searchString` | Free text, matched against the review body |

To read the next page, pass `pageInfo.endCursor` as `after`. Stop when `hasNextPage` is `false` or a page returns an empty `edges` array. In Python, `client.reviews.list(...).auto_paging_iter()` requests each page for you. Every page counts against your rate limit, so a scheduled sync should bound each run with `startDate` and `endDate`.

## Read every location at once

`GET /rollup_interactions` returns the same review objects for every location the key can see, at `data.rollupInteractions`. It accepts the same filters, and each review carries a numeric `locationId`. There is no location filter, so group by `locationId` in your own code. Neither SDK wraps this endpoint yet.

```bash
curl -G "https://listingsapi.com/api/v4/rollup_interactions" \
  -H "Authorization: API $LISTINGSAPI_KEY" \
  --data-urlencode 'siteUrls=["maps.google.com"]' \
  --data-urlencode 'responseStatus=["PENDING"]' \
  --data-urlencode 'first=50'
```

With these filters, `totalCount` is the number of unanswered Google reviews across the account, not the number on this page. The rollup's `pageInfo` may omit `endCursor`, so pass the `cursor` of the last edge as `after` instead.

## Reply to a Google review

`POST /locations/reviews/respond` takes the review's `id` as `interactionId` and the text as `responseContent`. The fields go directly in the body, not inside `input`.

```bash
curl -X POST https://listingsapi.com/api/v4/locations/reviews/respond \
  -H "Authorization: API $LISTINGSAPI_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "interactionId": "9e26d2a8-a6ed-42ea-8454-47d1c92ea841",
    "responseContent": "Thank you for visiting Jenny Home: we are glad you enjoyed your experience!"
  }'
```

With the SDKs:

```python
result = client.reviews.respond(
    interaction_id="9e26d2a8-a6ed-42ea-8454-47d1c92ea841",
    content="Thank you for visiting Jenny Home: we are glad you enjoyed your experience!",
)
reply = result.interaction
print(reply.id, reply.interactionStatus)
```

```js
import { ListingsAPI } from 'listingsapi-js';

const client = new ListingsAPI();

const result = await client.respondToReview(
  '9e26d2a8-a6ed-42ea-8454-47d1c92ea841',
  'Thank you for visiting Jenny Home: we are glad you enjoyed your experience!',
);
console.log(result);
```

Save `data.respondToInteraction.interaction.id` from the response. It is the `responseId` you need to edit the reply later. A rejected reply still returns HTTP `200`, with the reason in `data.respondToInteraction.errors`, so read the body. Both SDKs raise `ValidationError` in that case.

> **Google accepts one owner reply per review.** A second reply to the same Google review is rejected with `SY50121`. To change what you said, edit the existing reply.

## Confirm the reply, then edit it if needed

The reply is delivered to Google asynchronously. Its `interactionStatus` starts at `CREATED` and moves on without further calls:

| Status | Meaning |
| --- | --- |
| `CREATED` | Accepted and queued for the publisher. |
| `COMPLETED` | Posted to the publisher. Some platforms stop here. |
| `CONFIRMED` | Posted and confirmed by the publisher. |
| `FAILED` | The publisher rejected it. `remarks` on the response says why. |

Re-read the review after a short wait with `GET /reviewDetails`. Each review in `data.interactionDetails.interactions` includes its `responses` array:

```bash
curl -G "https://listingsapi.com/api/v4/reviewDetails" \
  -H "Authorization: API $LISTINGSAPI_KEY" \
  --data-urlencode 'interactionIds=["9e26d2a8-a6ed-42ea-8454-47d1c92ea841"]'
```

To change the wording, send both ids to `POST /locations/reviews/respond/edit`. The edit is submitted again, so the reply's status goes back to `CREATED`, and `editedResponse` becomes `true` once it lands.

```bash
curl -X POST https://listingsapi.com/api/v4/locations/reviews/respond/edit \
  -H "Authorization: API $LISTINGSAPI_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "reviewId": "9e26d2a8-a6ed-42ea-8454-47d1c92ea841",
    "responseId": "2090753a-ece6-4837-8336-8494ad308523",
    "responseContent": "Thank you again: we have updated our reply to include our new store hours."
  }'
```

The Python method is `client.reviews.edit_response(review_id=..., response_id=..., content=...)` and the Node method is `client.editReviewResponse(reviewId, responseId, content)`. There is also an archive endpoint, but archiving does not remove a reply that is already live on Google. Use edit for anything published.

## Get a webhook when a Google review arrives

Polling every location for new reviews uses up your rate limit. With a webhooks URL saved on your account, an `interaction.review` event is sent when a review is ingested or changes. The [pricing page](https://www.listingsapi.com/pricing) shows which plans include webhooks. The review fields are under `data.interaction` (sample trimmed to the fields used here):

```json
{
  "event": "interaction.review",
  "timestamp": "2026-08-25T09:12:44Z",
  "account_id": 11073,
  "location_id": "279381",
  "data": {
    "interaction": {
      "id": "6f8a1d20-3e11-4a55-9f7d-2b0c9e5a4471",
      "type": "Review",
      "content": "Friendly staff and no waiting.",
      "rating": 5,
      "author_name": "Dana R.",
      "date": "2026-08-25T08:58:02Z",
      "source": "google.com",
      "permalink": "https://maps.google.com/example-review"
    }
  }
}
```

A few rules to build your receiver around:

- `data.interaction.id` is the same UUID the list endpoints return. The same id arrives again whenever the review changes, so update your stored row instead of inserting a new one.
- `location_id` is not normalized. It can be a numeric string or `null`, so convert it yourself.
- The event fields are snake_case (`author_name`), while the REST fields are camelCase (`authorName`). The sample event shows `source` as `google.com`, while the list endpoints use `maps.google.com`, so do not compare the two strings directly.
- Each delivery is one `POST` with a 5-second timeout and no retry. Return `2xx` quickly, queue the work, and keep a periodic `GET /rollup_interactions` sweep to catch anything a failed delivery missed.

Replies have their own event, `interaction.response`. It fires when a reply is posted, edited or archived, and its `parent_id` is the review's UUID.

## Endpoints in this post

| Task | Endpoint |
| --- | --- |
| Connect a Google account | `POST /connected-accounts/connect-google` |
| List one location's reviews | `GET /locations/{locationId}/reviews` |
| List reviews across the account | `GET /rollup_interactions` |
| Read reviews by id | `GET /reviewDetails` |
| Reply to a review | `POST /locations/reviews/respond` |
| Edit a reply | `POST /locations/reviews/respond/edit` |

## Reference

- [Fetch reviews](https://www.listingsapi.com/guides/fetch-reviews): filters, cursors and the account rollup in full.
- [Respond to reviews](https://www.listingsapi.com/guides/respond-to-reviews): replying, editing and archiving, with every response shape.
- [Review analytics](https://www.listingsapi.com/guides/review-analytics): rating, review volume and response rate per location.
- [Webhook events](https://www.listingsapi.com/webhooks/events): every field on `interaction.review` and `interaction.response`.
- [Webhook delivery](https://www.listingsapi.com/webhooks/delivery): timeouts, the no-retry rule and how to reconcile.
- [List interactions for a location](https://www.listingsapi.com/docs/api/interactions-list) and [Respond to an interaction](https://www.listingsapi.com/docs/api/interactions-respond): the endpoint references.
