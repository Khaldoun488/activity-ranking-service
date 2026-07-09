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

## Scoring decisions (would check with PM)
- **Skiing: snow supply is a GATE, not an additive weight.** NOTES originally
  framed skiing as additive 60/25/15 (snow/temp/wind). But pure addition let a
  warm, snowless, *calm* day score ~15 just for low wind — nonsense for
  skiing. Changed to `score = snowSupply × dayQuality × 100`: no snow → 0,
  whatever the temperature or wind. Given snow, dayQuality = base 60% + cold
  25% + calm 15%. **PM question:** acceptable, or should ancillary factors
  contribute a floor even with no snow? (I assumed a hard gate — matches how a
  skier actually thinks.)
- **Skiing: fresh snowfall weighted 2x standing depth** (2/3 vs 1/3 of snow
  supply). City-level weather, not a resort; a city rarely holds a deep base,
  so fresh snowfall is the stronger signal. A day with snowfall but zero
  recorded `snow_depth_max` still scores well.
- **Surfing: wave height is a GATE and a BAND, not additive.** Same sanity
  fix as skiing — a flat sea shouldn't score for clean period/wind alone.
  `score = waveHeightFit × dayQuality × 100`, so flat sea → 0. Wave height is
  scored as a *band* (not "bigger is better"): <0.5 m flat, 1.0–2.5 m ideal,
  >4 m too big/dangerous → 0. Given a surfable wave, dayQuality = base 50% +
  period 25% + wind 25%. **PM questions:** (1) are the surfable-band cutoffs
  right for the target audience (these suit intermediate surfers; big-wave
  chargers would want the >4 m penalty removed)? (2) wind here is the *land*
  forecast max — no onshore/offshore direction from the marine API, so we
  treat all strong wind as degrading. Good enough for v1?
- **Outdoor: rain GATES (graduated, not binary).** A downpour ruins
  sightseeing regardless of temperature or clear spells, so precipitation
  multiplies rather than adds — but light drizzle only dents the score
  (≤1 mm dry, ≥10 mm washout, linear between). `score = dryness × dayComfort
  × 100`. Given a dry day, dayComfort = base 45% + temp comfort 35% + low
  cloud 20%. **Temperature is a comfort BAND** (ideal 15–25 °C; 0 at ≤5 °C or
  ≥35 °C) so too hot degrades like too cold. **PM note:** a dry-but-freezing
  clear day still floors at ~45 (base + cloud) — crisp winter sightseeing is
  arguably fine, but if the PM wants cold to bite harder, lower BASE or widen
  the cold ramp.
- **Indoor: complement of outdoor, but NOT 100 − outdoor.** Museums don't get
  worse on a sunny day — an indoor day is never a bad idea, just more or less
  compelling. So `score = (FLOOR + (1 − FLOOR) × outdoorBadness) × 100` with
  **FLOOR = 0.45**: floors at ~45 on a perfect day, rises toward 100 as the
  weather worsens. `outdoorBadness = 1 − outdoorGoodness`, reusing the outdoor
  signals (rain/temp/cloud) — no weather constants duplicated. Guarantees
  outdoor and indoor are never both terrible for the same day. **PM question:**
  is 45 the right floor, or should a glorious day push indoor lower (say 30)
  to sharpen the ranking?

## Application decisions (would check with PM)
- **Upstream down + we hold stale data → serve stale, flagged.** If Open-Meteo
  is unreachable but the DB has a previously-cached forecast (even older than
  the 6h TTL), we return it with `stale: true` rather than failing the request.
  A slightly-old ranking is far more useful than an error, and the flag lets
  the client warn the user / decide. Only a **cold cache + upstream failure**
  surfaces the error. **PM question:** is there a max staleness beyond which we
  should hard-fail instead (e.g. > 48h)? Assumed no cap for v1.
- **Marine freshness is tied to daily freshness.** Daily + marine are fetched
  together, so a fresh daily cache implies fresh marine — avoids an inland city
  (no marine rows) being re-fetched on every request just because "no rows"
  looks like "never fetched".
- **Location cached by name** (case-insensitive) to skip geocoding on repeat
  queries. Geocoding results are effectively static, so no TTL on locations.
- **Forecast window = latest 7 stored dates** (`slice(-7)`) — guards ranking
  against row accumulation as the rolling window shifts day to day.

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

### 2026-07-07 — API probe before building the client
Probed the live Open-Meteo APIs with curl; responses saved as fixtures in
`tests/fixtures/`. What we learned:

- **Geocoding is a ranked list.** `/v1/search?name=…&count=5` returns a
  `results[]` array. Both London and Paris return the canonical big city as
  `results[0]` (London GB pop ~9M first; Paris FR first), with same-name US
  towns after. Confirms the "first result" disambiguation assumption is
  sound. Each result carries `country`, `admin1`, `latitude`, `longitude`,
  `timezone` — enough to log the assumption clearly.
  - **Edge to handle:** a no-match query returns `{}` with **no `results`
    key at all** (not an empty array). Client must treat missing `results`
    as "city not found".

- **SURPRISE — Marine API returns HTTP 200 with `null` values for inland
  locations, not an error.** Biarritz (coastal) returns real
  `wave_height_max` / `wave_period_max` numbers; Birmingham (inland) returns
  the same 200 shape but every daily value is `null`. So "no marine data"
  detection = **all wave values are null**, NOT a non-200 status or an error
  body. This directly drives the surfing `applicable: false` rule — check for
  nulls, never coerce null→0 (that would fake a flat-sea score).

- **SURPRISE — `snow_depth` naming/unit.** NOTES data model says
  `snow_depth`; the actual daily variable is **`snow_depth_max`** and its
  unit is **metres**, not cm (whereas `snowfall_sum` is in **cm**). Scoring
  config must not mix the two units. All daily snow variables confirmed
  available in a single `daily=` request alongside temp/precip/wind/cloud.

- **`cloud_cover_mean` exists as a daily variable** (unit %), so the outdoor
  cloud-cover factor needs no hourly aggregation on our side.

- **Grid snapping / echoed coords.** The API echoes back grid-snapped
  `latitude`/`longitude` (e.g. London 51.50853 → 51.5, -0.12574 → -0.25) and
  includes `utc_offset_seconds` + resolved `timezone`. We pass
  `timezone=auto` so day boundaries are local to the queried point.

Fixtures saved:
- `geocoding-london.json`, `geocoding-paris-ambiguous.json`
- `forecast-london.json` (full daily var set incl. `snow_depth_max`)
- `marine-biarritz-coastal.json` (real waves),
  `marine-birmingham-inland-nulls.json` (all-null → not-applicable case)

### 2026-07-07 — Skiing model changed from plan: additive → gate
AI proposed switching snow from an addend to a multiplicative gate after a
sanity-test failure (a warm, snowless, calm day scored 15 purely for low
wind). Validated: snow is an existence condition for skiing, not a factor.
Kept the 0.60 quality floor — with snow you can ski; temp/wind modulate
above that. Saturation constants documented in scoring-config.ts.

### 2026-07-07 — Domain layer complete: the four scorers

| Scorer  | Gate               | Shape                                        |
|---------|--------------------|----------------------------------------------|
| Skiing  | snow supply        | fresh snow 2x depth, then quality            |
| Surfing | wave height (band) | marine null -> not applicable                |
| Outdoor | rain (graduated)   | temp comfort band                            |
| Indoor  | none (floor 0.45)  | complement of outdoor badness                 |

Common pattern that emerged: necessary conditions multiply (gates),
qualitative factors add on top. Every departure from the plain NOTES
weights came from a sanity test failing first (summer day scoring for
low wind; flat sea scoring for clean period; downpour scoring for warm
temps) — each is logged with its open PM question under "Scoring
decisions".

Systemic property, asserted in tests: outdoor and indoor are never both
terrible for the same day (max >= 45, never both < 30) — indoor floors
at 0.45 because a museum day is never a bad idea, just more or less
compelling. Indoor reuses outdoor's exported signals — no duplicated
constants.

### 2026-07-07 — SQLite storage
Ports live in application/ (the app owns its interfaces; SQLite is an
adapter). Clock injected — upserts take fetchedAt as a param, keeping
storage mechanical and giving the TTL policy a clean, testable seam in
the application layer. Marine nulls preserved through the DB (inland =
no rows). Added timezone to locations (needed for local day boundaries).
Repos integration-tested against :memory: — no DB mocks.

### 2026-07-08 — Application layer
getActivityRankings wired: resolve (cached by name) -> lazy refresh
(6h, injected clock) -> score -> shape. Days stay chronological with a
per-activity competition rank (ties share the lower number) plus a
bestDay summary — API consumers want a stable time axis; rank is data,
not implicit order. All decisions recorded under "Application decisions"
above. Ten paths tested with :memory: repos, stubbed clients and a
controllable clock, including both upstream-down branches.

### 2026-07-08 — Note on reading this file
The sections above the process log are the original plan, kept as
written. Where the build diverged, the divergence is recorded here in
the log and in the decision sections (e.g. data model as-built:
snow_depth_max in METRES, cloud_cover_mean %, timezone column on
locations; scoring as-built: gate models per "Scoring decisions", not
the original additive weights). The README carries the final as-built
view; this file carries the story.

### 2026-07-08 — Live output review: bestDay semantics fixed
Reviewing the real Biarritz run surfaced a product quirk: skiing showed
bestDay = first-day-at-score-0 in July ("best day to ski: Wednesday,
score 0"). Fixed: bestDay is null when the week's best score is 0 —
and applicable is now tracked separately (everApplicable), so the API
distinguishes "never scoreable" (inland surfing) from "scoreable but
no worthwhile day" (summer skiing). applicable exposed on the summary
so clients don't have to scan days to tell the two nulls apart.
Cosmetic reason-wording thresholds (e.g. "too hot" firing at +0.4°C
over the band) logged as out of time-box.
