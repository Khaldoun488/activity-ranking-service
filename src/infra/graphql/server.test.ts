import { createGraphQLServer } from './server';
import { openDatabase, type AppDatabase } from '../storage/database';
import { SqliteLocationRepository } from '../storage/sqlite-location-repository';
import { SqliteForecastRepository } from '../storage/sqlite-forecast-repository';
import type {
  ForecastClient,
  GeocodingClient,
  MarineClient,
  RankingDeps,
  ResolvedLocation,
} from '../../application';
import type { DayWeather } from '../../domain/types';

const NOW = 1_800_000_000_000;
const DATES = [
  '2026-07-07',
  '2026-07-08',
  '2026-07-09',
  '2026-07-10',
  '2026-07-11',
  '2026-07-12',
  '2026-07-13',
];

const LONDON: ResolvedLocation = {
  id: 2643743,
  name: 'London',
  country: 'United Kingdom',
  latitude: 51.5,
  longitude: -0.12,
  timezone: 'Europe/London',
  matchCount: 1,
};

function day(date: string, over: Partial<DayWeather> = {}): DayWeather {
  return {
    date,
    tempMaxC: 21,
    tempMinC: 13,
    precipitationSumMm: 0,
    snowfallSumCm: 0,
    snowDepthMaxM: 0,
    windSpeedMaxKmh: 10,
    cloudCoverMeanPct: 20,
    ...over,
  };
}

function makeDeps(
  clients: {
    geocoding: GeocodingClient;
    forecastClient: ForecastClient;
    marineClient: MarineClient;
  },
  db: AppDatabase,
): RankingDeps {
  return {
    locations: new SqliteLocationRepository(db),
    forecasts: new SqliteForecastRepository(db),
    now: () => NOW,
    ...clients,
  };
}

async function runQuery(
  yoga: ReturnType<typeof createGraphQLServer>,
  query: string,
  variables?: Record<string, unknown>,
) {
  const response = await yoga.fetch('http://yoga.test/graphql', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  return response.json();
}

const RANKINGS_QUERY = /* GraphQL */ `
  query ($city: String!) {
    rankings(city: $city) {
      location {
        name
        country
        latitude
        longitude
        timezone
      }
      stale
      days {
        date
        activities {
          activity
          score
          applicable
          rank
          reasons
        }
      }
      summary {
        activity
        applicable
        bestDay
        bestScore
      }
    }
  }
`;

describe('GraphQL server (end-to-end, in-memory)', () => {
  let db: AppDatabase;
  afterEach(() => db.close());

  it('returns the full rankings shape for a valid city', async () => {
    db = openDatabase(':memory:');
    const yoga = createGraphQLServer(
      makeDeps(
        {
          geocoding: {
            async geocode() {
              return LONDON;
            },
          },
          forecastClient: {
            async fetchDailyForecast() {
              return {
                timezone: 'Europe/London',
                days: DATES.map((d) => day(d)),
              };
            },
          },
          marineClient: {
            async fetchMarineForecast() {
              return { marineData: null };
            },
          },
        },
        db,
      ),
    );

    const body = await runQuery(yoga, RANKINGS_QUERY, { city: 'London' });

    expect(body.errors).toBeUndefined();
    const r = body.data.rankings;

    expect(r.location).toEqual({
      name: 'London',
      country: 'United Kingdom',
      latitude: 51.5,
      longitude: -0.12,
      timezone: 'Europe/London',
    });
    expect(r.stale).toBe(false);

    expect(r.days).toHaveLength(7);
    expect(r.days.map((d: { date: string }) => d.date)).toEqual(DATES);
    const activities = r.days[0].activities;
    expect(activities.map((a: { activity: string }) => a.activity)).toEqual([
      'skiing',
      'surfing',
      'outdoor',
      'indoor',
    ]);
    for (const a of activities) {
      expect(typeof a.score).toBe('number');
      expect(typeof a.applicable).toBe('boolean');
      expect(typeof a.rank).toBe('number');
      expect(Array.isArray(a.reasons)).toBe(true);
    }
    // Inland → surfing not applicable.
    const surfing = activities.find(
      (a: { activity: string }) => a.activity === 'surfing',
    );
    expect(surfing.applicable).toBe(false);

    expect(r.summary).toHaveLength(4);
    const outdoorSummary = r.summary.find(
      (s: { activity: string }) => s.activity === 'outdoor',
    );
    expect(outdoorSummary.applicable).toBe(true);
    expect(outdoorSummary.bestDay).not.toBeNull();
    expect(typeof outdoorSummary.bestScore).toBe('number');
    // Inland → surfing never applicable.
    const surfSummary = r.summary.find(
      (s: { activity: string }) => s.activity === 'surfing',
    );
    expect(surfSummary.applicable).toBe(false);
    expect(surfSummary.bestDay).toBeNull();
    // Mild summer week → skiing applicable but no worthwhile day.
    const skiSummary = r.summary.find(
      (s: { activity: string }) => s.activity === 'skiing',
    );
    expect(skiSummary.applicable).toBe(true);
    expect(skiSummary.bestDay).toBeNull();
    expect(skiSummary.bestScore).toBe(0);
  });

  it('maps an unknown city to a CITY_NOT_FOUND GraphQL error', async () => {
    db = openDatabase(':memory:');
    const yoga = createGraphQLServer(
      makeDeps(
        {
          geocoding: {
            async geocode() {
              return null;
            },
          },
          forecastClient: {
            async fetchDailyForecast() {
              throw new Error('should not be called');
            },
          },
          marineClient: {
            async fetchMarineForecast() {
              throw new Error('should not be called');
            },
          },
        },
        db,
      ),
    );

    const body = await runQuery(yoga, RANKINGS_QUERY, { city: 'Zzznowhere' });

    expect(body.data?.rankings ?? null).toBeNull();
    expect(body.errors).toHaveLength(1);
    expect(body.errors[0].extensions.code).toBe('CITY_NOT_FOUND');
    expect(body.errors[0].message).toMatch(/not found/i);
  });

  it('maps a cold-cache upstream outage to UPSTREAM_UNAVAILABLE', async () => {
    db = openDatabase(':memory:');
    const yoga = createGraphQLServer(
      makeDeps(
        {
          geocoding: {
            async geocode() {
              return LONDON;
            },
          },
          forecastClient: {
            async fetchDailyForecast() {
              throw new Error('Open-Meteo down');
            },
          },
          marineClient: {
            async fetchMarineForecast() {
              throw new Error('Open-Meteo down');
            },
          },
        },
        db,
      ),
    );

    const body = await runQuery(yoga, RANKINGS_QUERY, { city: 'London' });

    expect(body.errors).toHaveLength(1);
    expect(body.errors[0].extensions.code).toBe('UPSTREAM_UNAVAILABLE');
    expect(body.errors[0].message).toMatch(/unavailable/i);
  });
});
