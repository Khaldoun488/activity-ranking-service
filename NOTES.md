# Plan — Activity Ranking Service

## Goal
GraphQL API: given a city, rank the next 7 days (score + reasons)
for skiing, surfing, outdoor sightseeing, indoor sightseeing.

## Architecture
Single Node.js/TypeScript service, layered:
- domain/      → scoring logic (pure functions, no I/O)
- application/ → use case: resolve city → get forecast → score days
- infra/       → Open-Meteo clients (geocoding, forecast, marine),
                 SQLite storage, GraphQL server

## Data model
- locations: id, name, country, lat, lon, created_at
- forecasts: location_id, date, temp_max, temp_min, precipitation,
  snowfall, snow_depth, wind_speed, cloud_cover, fetched_at
- marine_forecasts: location_id, date, wave_height, wave_period, fetched_at
  (only fetched when marine data exists for the location)

## Storage
SQLite — zero-setup for the reviewer. In production this would be
Postgres/Aurora; the storage layer sits behind an interface so the
swap is contained.

## Refresh policy
Serve from DB if fetched_at < 6h old (Open-Meteo update cadence);
otherwise re-fetch and upsert. Lazy refresh on request — no background
jobs. In production: scheduled refresh (cron/EventBridge).

## Scoring (0–100 per day per activity, with human-readable reasons)
- Skiing: snowfall + snow_depth (60%), temp below ~5°C (25%), low wind (15%)
- Surfing: wave_height in usable range (50%), wave_period (25%), wind (25%)
- Outdoor: no precipitation (45%), temp 15–25°C (35%), low cloud cover (20%)
- Indoor: deliberately the complement of outdoor — a rainy day is a museum day
Weights are opinionated constants in one config file, easy to tune.

## Assumptions (would check with PM)
- Ambiguous city → take first geocoding result. PM question: should we
  ask the user to disambiguate?
- Surfing: if no marine data for the location → "not applicable" with a
  reason, never a fake score. PM question: search nearest surf spot? v2.
- Skiing scored on the city's own weather — no nearest-resort search (v2).
- Ranking = per-day scores; no cross-city comparison.

## Out of scope (v1)
Auth, rate limiting, deployment (in production: AWS — Lambda/AppSync or
container on EKS; domain layer is framework-agnostic), i18n,
nearest-spot search, historical data.

## Testing
- Unit (Jest): scoring functions — pure logic, fully covered.
- Integration: resolver test with recorded Open-Meteo fixtures
  (verified against the live API at capture time). No live calls in tests.

## Process log
(Running notes as I go — decisions, cuts, and why.)
