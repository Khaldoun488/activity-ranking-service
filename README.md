# Activity Ranking Service

Ranks the next 7 days in a city for **skiing, surfing, outdoor and indoor sightseeing** —
each day scored 0–100 with human-readable reasons, from the free [Open-Meteo](https://open-meteo.com) APIs.

## Quick start

```bash
npm install
npm run dev          # starts graphql-yoga at http://localhost:4000/graphql
```

Then send a query (GraphiQL is served at the same URL, or use curl):

```graphql
query {
  rankings(city: "Biarritz") {
    location { name country timezone }
    stale
    summary { activity applicable bestDay bestScore }
    days { date activities { activity score applicable rank reasons } }
  }
}
```

Genuine **live Open-Meteo data** (trimmed to summary + first day; live runs return all 7), so
scores and dates differ day to day — here a July week gives skiing `bestDay: null` (applicable, no day worth it):

```json
{
  "data": {
    "rankings": {
      "location": { "name": "Biarritz", "country": "France", "timezone": "Europe/Paris" },
      "stale": false,
      "summary": [
        { "activity": "skiing",  "applicable": true, "bestDay": null,         "bestScore": 0 },
        { "activity": "surfing", "applicable": true, "bestDay": "2026-07-12", "bestScore": 75 },
        { "activity": "outdoor", "applicable": true, "bestDay": "2026-07-09", "bestScore": 90 },
        { "activity": "indoor",  "applicable": true, "bestDay": "2026-07-11", "bestScore": 67 }
      ],
      "days": [
        {
          "date": "2026-07-09",
          "activities": [
            { "activity": "skiing",  "score": 0,  "applicable": true, "rank": 1,
              "reasons": ["No fresh snowfall", "No base snow on the ground", "25.8°C — too warm, snow won't last", "Wind 27.3km/h"] },
            { "activity": "surfing", "score": 9,  "applicable": true, "rank": 6,
              "reasons": ["0.56m swell", "7.9s period", "Wind 27.3km/h"] },
            { "activity": "outdoor", "score": 90, "applicable": true, "rank": 1,
              "reasons": ["Dry", "25.8°C — too hot", "46% cloud"] },
            { "activity": "indoor",  "score": 51, "applicable": true, "rank": 7,
              "reasons": ["Fine weather outside — indoor sights still worthwhile"] }
          ]
        }
      ]
    }
  }
}
```

## How it works

Four layers, dependencies pointing inward (`infra → application → domain`):

- **domain/** — pure scoring functions, no I/O. Take weather values, return `{ score, applicable, reasons }`.
- **application/** — the `getActivityRankings` use case + the ports (interfaces) it depends on.
- **infra/** — adapters: Open-Meteo HTTP clients, SQLite repositories, the graphql-yoga server.
- **main.ts** — composition root: opens SQLite, wires real adapters + clock + logger, starts the server.

**The scoring gate pattern:** each activity has one *necessary condition* modelled as a
multiplicative gate, not just an additive weight — no snow ⇒ skiing 0, flat sea ⇒ surfing 0,
downpour ⇒ outdoor ~0 — so ancillary factors (wind, cloud) can't fake a good day. Indoor is
the deliberate complement of outdoor, floored so a museum day is never a bad idea.

## Key design decisions

Each is documented with its rationale and open "PM question" in [NOTES.md](./NOTES.md):

- **Scoring gates over pure additive weights** — the sanity fix applied to all four scorers.
- **Surfing needs marine data** — inland ⇒ `applicable: false`, never a fabricated score.
- **Lazy 6h refresh** — serve from DB if `< 6h` old (injected clock), else fetch + upsert.
- **Upstream down + we hold stale data ⇒ serve stale with `stale: true`**, not an error.
- **Ports owned by the application** — SQLite is an adapter; swapping storage is contained.
- **Opinionated weights in one file** (`src/domain/scoring-config.ts`), easy to tune.

## Data model (as built)

SQLite, three tables. Notable specifics found during the [API probe](./NOTES.md):

- `locations(id, name, country, latitude, longitude, timezone, created_at)` — `timezone` added
  for local day boundaries; `id` is the Open-Meteo geocoding id.
- `forecasts(location_id, date, temp_max, temp_min, precipitation, snowfall, snow_depth,
  wind_speed, cloud_cover, fetched_at)` — `snow_depth` is `snow_depth_max` in **metres**
  (while `snowfall` is in **cm**); the units must not be mixed.
- `marine_forecasts(location_id, date, wave_height, wave_period, fetched_at)` — rows exist only
  for locations with coverage; no rows ⇒ marine `null`. Both forecast tables keyed `(location_id, date)`.

## Testing

```bash
npm test     # 58 tests, no live API calls
npm run lint # eslint + prettier
```

The 58 tests cover: every domain scorer (unit, incl. edge/gate behaviour); the Open-Meteo clients
against recorded fixtures in `tests/fixtures/`; the SQLite repositories against an in-memory DB; the
use case across cache-hit / miss / stale-refresh / inland / not-found / upstream-down paths; and the GraphQL server end-to-end.

## In production I'd…

- Swap SQLite for **Postgres/Aurora** behind the existing repository ports — no domain/app changes.
- Replace lazy refresh with a **scheduled refresh** (EventBridge → worker) so requests never block on Open-Meteo.
- Add a **max-staleness cap** (e.g. hard-fail beyond 48h) rather than serving unbounded stale data.
- Containerise on **EKS**, or run as **Lambda + AppSync** — the domain layer is framework-agnostic.

## Out of scope (v1)

Auth, rate limiting, deployment, frontend, i18n, nearest-spot search (surf breaks / ski resorts),
cross-city comparison, historical data.
