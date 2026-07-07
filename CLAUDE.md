# Activity Ranking Service — take-home for Collinson

GraphQL API: given a city, rank the next 7 days for skiing, surfing,
outdoor sightseeing, indoor sightseeing. Node.js + TypeScript.

## Commands
- `npm run dev` — start locally
- `npm test` — Jest (run before every commit)
- `npm run lint` — ESLint + Prettier

## Architecture — respect these boundaries
- `src/domain/` — scoring logic. Pure functions ONLY. No I/O, no imports
  from infra. Takes weather values, returns { score, reasons[] }.
- `src/application/` — use cases. Orchestrates: resolve city → get
  forecast (cache or fetch) → score days.
- `src/infra/` — Open-Meteo clients (geocoding, forecast, marine),
  SQLite storage, GraphQL server. Nothing here contains business rules.
- Dependencies point inward: infra → application → domain, never the reverse.

## Rules
- TDD: write the failing test first, then implement. Domain logic must
  be fully unit-tested.
- Tests use recorded fixtures in `tests/fixtures/` — never call the live
  Open-Meteo API in tests.
- Conventional commits (`feat:`, `test:`, `docs:`), small and frequent —
  the commit trail is part of the deliverable.
- Every "would ask the PM" question goes in NOTES.md with the assumption
  taken. Do not silently decide product questions.
- Scoring weights live in one config file (`src/domain/scoring-config.ts`),
  documented as opinionated assumptions.
- Keep it simple: no queues, no background jobs, no extra services.
  Lazy refresh only (re-fetch if fetched_at > 6h).

## Out of scope — do not build
Auth, rate limiting, deployment, frontend, nearest-spot search, i18n.

## Domain constraints
- Surfing needs marine data: if none available for the location, return
  `applicable: false` with a reason — never a fake score.
- Ambiguous city → first geocoding result, logged as assumption.
- Scores are 0–100 with human-readable reasons for every activity.
