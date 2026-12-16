---
title: Set holiday hours for every location with one API call
seoTitle: "Google Business Profile holiday hours via API"
description: "Set Google Business Profile holiday hours and special hours for every location with one API call, then read each location back to confirm the change."
pubDate: 2026-12-16
tags: [hours, locations, curl, python, node]
---

A map that shows a store as open on December 25 sends customers to a locked door. This post sets one-off holiday hours for a location with Listings API, keeps its weekly schedule as it is, and checks that the change was saved.

You need a **Write** API key and the location's base64 `id`, such as `TG9jYXRpb246MTgwMDI4OQ==`. Read endpoints return it as `id`. The Python and Node SDKs also accept the numeric `databaseId` and encode it for you.

## How hours are stored

Hours live in `businessHours`, an array with one entry per weekday. Each entry has a `day`, a `type`, and a list of `slots`:

| Field | Values | Notes |
| --- | --- | --- |
| `day` | `MONDAY` to `SUNDAY`, or `SPECIAL` | `SPECIAL` is a one-off override for the date in `specialDate`. |
| `type` | `OPEN` or `CLOSED` | Use `CLOSED` with `slots: []` for a day off. |
| `slots[].start`, `slots[].end` | `09:00am`, `05:00pm` | Twelve-hour times with `am` or `pm`. A day can have several slots for split shifts. Slots in one day must not overlap. |
| `specialDate` | `YYYY-MM-DD` | Only on a `SPECIAL` entry. |

A holiday is an extra `SPECIAL` entry. It overrides that one date and leaves the weekly pattern alone.

## Send the full week plus the holiday

`POST /locations/update` is a partial update: all fields go under `input`, `input.id` is the only required field, and fields you leave out keep their current values. `businessHours` is the one field where you cannot send only what changed. When you send it, include all seven weekdays, because a partial week is rejected. The `SPECIAL` entries go alongside the seven weekdays, never instead of them.

This call keeps a Monday to Saturday schedule, closes the location on December 25, and opens it for a short day on December 31:

```bash
curl -X POST https://listingsapi.com/api/v4/locations/update \
  -H "Authorization: API $LISTINGSAPI_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "input": {
      "id": "TG9jYXRpb246MTgwMDI4OQ==",
      "businessHours": [
        { "day": "MONDAY",    "type": "OPEN",   "slots": [{ "start": "09:00am", "end": "05:00pm" }] },
        { "day": "TUESDAY",   "type": "OPEN",   "slots": [{ "start": "09:00am", "end": "05:00pm" }] },
        { "day": "WEDNESDAY", "type": "OPEN",   "slots": [{ "start": "09:00am", "end": "05:00pm" }] },
        { "day": "THURSDAY",  "type": "OPEN",   "slots": [{ "start": "09:00am", "end": "05:00pm" }] },
        { "day": "FRIDAY",    "type": "OPEN",   "slots": [{ "start": "09:00am", "end": "05:00pm" }] },
        { "day": "SATURDAY",  "type": "OPEN",   "slots": [{ "start": "10:00am", "end": "02:00pm" }] },
        { "day": "SUNDAY",    "type": "CLOSED", "slots": [] },
        { "day": "SPECIAL",   "type": "CLOSED", "specialDate": "2026-12-25", "slots": [] },
        { "day": "SPECIAL",   "type": "OPEN",   "specialDate": "2026-12-31", "slots": [{ "start": "09:00am", "end": "01:00pm" }] }
      ]
    }
  }'
```

The same update with the Python SDK, where `locations.update()` takes a dict with camelCase keys:

```python
import listingsapi

client = listingsapi.ListingsAPI()

weekday = {"type": "OPEN", "slots": [{"start": "09:00am", "end": "05:00pm"}]}

hours = [
    {"day": "MONDAY",    **weekday},
    {"day": "TUESDAY",   **weekday},
    {"day": "WEDNESDAY", **weekday},
    {"day": "THURSDAY",  **weekday},
    {"day": "FRIDAY",    **weekday},
    {"day": "SATURDAY",  "type": "OPEN",   "slots": [{"start": "10:00am", "end": "02:00pm"}]},
    {"day": "SUNDAY",    "type": "CLOSED", "slots": []},
    {"day": "SPECIAL",   "type": "CLOSED", "specialDate": "2026-12-25", "slots": []},
    {"day": "SPECIAL",   "type": "OPEN",   "specialDate": "2026-12-31",
     "slots": [{"start": "09:00am", "end": "01:00pm"}]},
]

result = client.locations.update({"id": "TG9jYXRpb246MTgwMDI4OQ==", "businessHours": hours})
print(result.success)
```

And with the Node SDK, where `updateLocation()` takes the same object:

```js
import { ListingsAPI } from 'listingsapi-js';

const client = new ListingsAPI();
const weekday = { type: 'OPEN', slots: [{ start: '09:00am', end: '05:00pm' }] };

const result = await client.updateLocation({
  id: 'TG9jYXRpb246MTgwMDI4OQ==',
  businessHours: [
    { day: 'MONDAY',    ...weekday },
    { day: 'TUESDAY',   ...weekday },
    { day: 'WEDNESDAY', ...weekday },
    { day: 'THURSDAY',  ...weekday },
    { day: 'FRIDAY',    ...weekday },
    { day: 'SATURDAY',  type: 'OPEN',   slots: [{ start: '10:00am', end: '02:00pm' }] },
    { day: 'SUNDAY',    type: 'CLOSED', slots: [] },
    { day: 'SPECIAL',   type: 'CLOSED', specialDate: '2026-12-25', slots: [] },
    { day: 'SPECIAL',   type: 'OPEN',   specialDate: '2026-12-31', slots: [{ start: '09:00am', end: '01:00pm' }] },
  ],
});
console.log(result.success);
```

## Check `success`, not the status code

A validation failure still returns HTTP `200`. The response has `success: false` and the reason in `data.updateLocation.errors`. Both SDKs raise `ValidationError` in that case. If you call the REST endpoint yourself, branch on `success`.

## Read the location back

`GET /locations-by-ids` returns the full record for one or more locations. Pass a JSON array of base64 ids in the `locationIds` query parameter and URL-encode it. `ids` is accepted as an alias.

```bash
curl -G https://listingsapi.com/api/v4/locations-by-ids \
  --data-urlencode 'locationIds=["TG9jYXRpb246MTgwMDI4OQ=="]' \
  -H "Authorization: API $LISTINGSAPI_KEY"
```

Compare `businessHours` in the response with what you sent. Ids that do not exist in your account are dropped from the array without an error, so also compare the number of locations returned with the number you asked for.

If you have webhooks set up, a `profile.updated` event fires after the update. It is sent at most once per location every 60 seconds: the first edit in that window triggers it, and `changed_fields` describes only that edit. Read the location back when the event arrives, and again after the 60 seconds have passed.

## Doing this for many locations

Send one update per location, so each one keeps its own weekly schedule and gets the same holiday dates:

1. Read its current hours with `GET /locations-by-ids`. You can pass several ids in one call.
2. Keep its seven weekday entries and add the same `SPECIAL` entries.
3. Send the result with `POST /locations/update` and check `success`.

## Reference

- [Update a location's details and hours](https://www.listingsapi.com/guides/update-a-location): the full guide, including temporary closures, service areas and Google categories.
- [Update a location](https://www.listingsapi.com/docs/api/locations-update): every writable field.
- [Get locations by IDs](https://www.listingsapi.com/docs/api/locations-get-by-ids): the read-back endpoint.
- [Webhook events](https://www.listingsapi.com/webhooks/events): the `profile.updated` payload.
