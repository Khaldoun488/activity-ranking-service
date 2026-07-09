import { getActivityRankings, type RankingDeps } from './rankings';
import { CityNotFoundError } from './errors';
import type {
  DailyForecastResult,
  ForecastClient,
  GeocodingClient,
  Logger,
  MarineClient,
  MarineForecastResult,
  ResolvedLocation,
} from './ports';
import type { DayWeather } from '../domain/types';
import { openDatabase, type AppDatabase } from '../infra/storage/database';
import { SqliteLocationRepository } from '../infra/storage/sqlite-location-repository';
import { SqliteForecastRepository } from '../infra/storage/sqlite-forecast-repository';

const NOW = 1_800_000_000_000; // fixed clock

const LONDON: ResolvedLocation = {
  id: 2643743,
  name: 'London',
  country: 'United Kingdom',
  latitude: 51.5,
  longitude: -0.12,
  timezone: 'Europe/London',
  matchCount: 1,
};

const BIARRITZ: ResolvedLocation = {
  id: 2661602,
  name: 'Biarritz',
  country: 'France',
  latitude: 43.48,
  longitude: -1.56,
  timezone: 'Europe/Paris',
  matchCount: 1,
};

const DATES = [
  '2026-07-07',
  '2026-07-08',
  '2026-07-09',
  '2026-07-10',
  '2026-07-11',
  '2026-07-12',
  '2026-07-13',
];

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

function sevenDays(over: (i: number) => Partial<DayWeather> = () => ({})) {
  return DATES.map((d, i) => day(d, over(i)));
}

// --- Stub clients ------------------------------------------------------------

function stubGeocoding(result: ResolvedLocation | null): GeocodingClient & {
  calls: number;
} {
  return {
    calls: 0,
    async geocode() {
      this.calls++;
      return result;
    },
  };
}

function stubForecast(
  days: DayWeather[],
  behaviour: 'ok' | 'throw' = 'ok',
): ForecastClient & { calls: number } {
  return {
    calls: 0,
    async fetchDailyForecast(): Promise<DailyForecastResult> {
      this.calls++;
      if (behaviour === 'throw') throw new Error('Open-Meteo down');
      return { timezone: 'Europe/London', days };
    },
  };
}

function stubMarine(
  result: MarineForecastResult,
  behaviour: 'ok' | 'throw' = 'ok',
): MarineClient & { calls: number } {
  return {
    calls: 0,
    async fetchMarineForecast(): Promise<MarineForecastResult> {
      this.calls++;
      if (behaviour === 'throw') throw new Error('Open-Meteo marine down');
      return result;
    },
  };
}

const NO_MARINE: MarineForecastResult = { marineData: null };

function coastalMarine(): MarineForecastResult {
  return {
    marineData: DATES.map((d) => ({
      date: d,
      waveHeightMaxM: 1.8,
      wavePeriodMaxS: 13,
    })),
  };
}

// --- Harness -----------------------------------------------------------------

function makeDeps(
  overrides: Partial<RankingDeps> & {
    geocoding: GeocodingClient;
    forecastClient: ForecastClient;
    marineClient: MarineClient;
  },
): { deps: RankingDeps; db: AppDatabase } {
  const db = openDatabase(':memory:');
  const deps: RankingDeps = {
    locations: new SqliteLocationRepository(db),
    forecasts: new SqliteForecastRepository(db),
    now: () => NOW,
    ...overrides,
  };
  return { deps, db };
}

describe('getActivityRankings', () => {
  it('cache-miss (cold): geocodes, fetches, persists, and ranks 7 days', async () => {
    const geocoding = stubGeocoding(LONDON);
    const forecastClient = stubForecast(sevenDays());
    const marineClient = stubMarine(NO_MARINE);
    const { deps, db } = makeDeps({ geocoding, forecastClient, marineClient });

    const result = await getActivityRankings('London', deps);

    expect(geocoding.calls).toBe(1);
    expect(forecastClient.calls).toBe(1);
    expect(result.stale).toBe(false);
    expect(result.location.name).toBe('London');
    expect(result.days).toHaveLength(7);
    expect(result.days.map((d) => d.date)).toEqual(DATES); // chronological
    for (const d of result.days) {
      expect(d.activities.map((a) => a.activity)).toEqual([
        'skiing',
        'surfing',
        'outdoor',
        'indoor',
      ]);
      for (const a of d.activities) {
        expect(a.rank).toBeGreaterThanOrEqual(1);
        expect(a.rank).toBeLessThanOrEqual(7);
        expect(Array.isArray(a.reasons)).toBe(true);
      }
    }
    // Persisted for next time.
    expect(deps.locations.findByName('London')?.id).toBe(LONDON.id);
    expect(deps.forecasts.getDailyForecasts(LONDON.id)).toHaveLength(7);
    db.close();
  });

  it('cache-hit: serves fresh cache without calling geocoding or clients', async () => {
    const geocoding = stubGeocoding(LONDON);
    const forecastClient = stubForecast(sevenDays());
    const marineClient = stubMarine(NO_MARINE);
    const { deps, db } = makeDeps({ geocoding, forecastClient, marineClient });

    // Pre-seed a fresh location + forecast (fetched exactly now).
    deps.locations.upsert(LONDON, NOW);
    deps.forecasts.upsertDailyForecasts(LONDON.id, sevenDays(), NOW);

    const result = await getActivityRankings('London', deps);

    expect(geocoding.calls).toBe(0);
    expect(forecastClient.calls).toBe(0);
    expect(marineClient.calls).toBe(0);
    expect(result.stale).toBe(false);
    expect(result.days).toHaveLength(7);
    db.close();
  });

  it('stale-refresh: re-fetches when cache is older than 6h', async () => {
    const geocoding = stubGeocoding(LONDON);
    // New fetch reports a hot day so we can detect the refresh took effect.
    const forecastClient = stubForecast(sevenDays(() => ({ tempMaxC: 33 })));
    const marineClient = stubMarine(NO_MARINE);
    const { deps, db } = makeDeps({ geocoding, forecastClient, marineClient });

    deps.locations.upsert(LONDON, NOW - 7 * 60 * 60 * 1000);
    deps.forecasts.upsertDailyForecasts(
      LONDON.id,
      sevenDays(() => ({ tempMaxC: 5 })),
      NOW - 7 * 60 * 60 * 1000, // 7h old → stale
    );

    const result = await getActivityRankings('London', deps);

    expect(forecastClient.calls).toBe(1); // refreshed
    expect(result.stale).toBe(false);
    const stored = deps.forecasts.getDailyForecasts(LONDON.id);
    expect(stored[0]!.tempMaxC).toBe(33); // updated in place
    expect(stored[0]!.fetchedAt).toBe(NOW);
    db.close();
  });

  it('inland city: marine null → surfing not applicable, summary reflects it', async () => {
    const geocoding = stubGeocoding(BIARRITZ); // stub returns inland marine
    const forecastClient = stubForecast(sevenDays());
    const marineClient = stubMarine(NO_MARINE);
    const { deps, db } = makeDeps({ geocoding, forecastClient, marineClient });

    const result = await getActivityRankings('Birmingham', deps);

    for (const d of result.days) {
      const surfing = d.activities.find((a) => a.activity === 'surfing')!;
      expect(surfing.applicable).toBe(false);
      expect(surfing.score).toBe(0);
    }
    const surfSummary = result.summaries.find((s) => s.activity === 'surfing')!;
    expect(surfSummary.applicable).toBe(false);
    expect(surfSummary.bestDay).toBeNull();
    expect(surfSummary.bestScore).toBe(0);
    // No marine rows persisted.
    expect(deps.forecasts.getMarineForecasts(BIARRITZ.id)).toEqual([]);
    db.close();
  });

  it('summary bestDay is null when every day scores 0, though applicable', async () => {
    // Mild summer week → skiing scores 0 all week (applicable, nothing worth doing).
    const geocoding = stubGeocoding(LONDON);
    const forecastClient = stubForecast(sevenDays());
    const marineClient = stubMarine(NO_MARINE);
    const { deps, db } = makeDeps({ geocoding, forecastClient, marineClient });

    const result = await getActivityRankings('London', deps);

    // Every skiing day is applicable but scores 0.
    for (const d of result.days) {
      const skiing = d.activities.find((a) => a.activity === 'skiing')!;
      expect(skiing.applicable).toBe(true);
      expect(skiing.score).toBe(0);
    }
    const skiSummary = result.summaries.find((s) => s.activity === 'skiing')!;
    expect(skiSummary.applicable).toBe(true); // distinct from surfing-inland
    expect(skiSummary.bestDay).toBeNull(); // nothing worth doing → null
    expect(skiSummary.bestScore).toBe(0);
    db.close();
  });

  it('coastal city: marine data drives surfable summaries', async () => {
    const geocoding = stubGeocoding(BIARRITZ);
    const forecastClient = stubForecast(sevenDays());
    const marineClient = stubMarine(coastalMarine());
    const { deps, db } = makeDeps({ geocoding, forecastClient, marineClient });

    const result = await getActivityRankings('Biarritz', deps);

    const surfSummary = result.summaries.find((s) => s.activity === 'surfing')!;
    expect(surfSummary.applicable).toBe(true);
    expect(surfSummary.bestScore).toBeGreaterThan(0);
    db.close();
  });

  it('city-not-found: geocode returns null → CityNotFoundError', async () => {
    const geocoding = stubGeocoding(null);
    const forecastClient = stubForecast(sevenDays());
    const marineClient = stubMarine(NO_MARINE);
    const { deps, db } = makeDeps({ geocoding, forecastClient, marineClient });

    await expect(
      getActivityRankings('Zzznowhere', deps),
    ).rejects.toBeInstanceOf(CityNotFoundError);
    expect(forecastClient.calls).toBe(0);
    db.close();
  });

  it('upstream down WITH stale cache: serves stale data flagged, does not fail', async () => {
    const geocoding = stubGeocoding(LONDON);
    const forecastClient = stubForecast([], 'throw');
    const marineClient = stubMarine(NO_MARINE, 'throw');
    const { deps, db } = makeDeps({ geocoding, forecastClient, marineClient });

    deps.locations.upsert(LONDON, NOW - 10 * 60 * 60 * 1000);
    deps.forecasts.upsertDailyForecasts(
      LONDON.id,
      sevenDays(),
      NOW - 10 * 60 * 60 * 1000, // stale
    );

    const result = await getActivityRankings('London', deps);

    expect(forecastClient.calls).toBe(1); // attempted
    expect(result.stale).toBe(true); // served stale, flagged
    expect(result.days).toHaveLength(7);
    db.close();
  });

  it('upstream down with COLD cache: surfaces the error', async () => {
    const geocoding = stubGeocoding(LONDON);
    const forecastClient = stubForecast([], 'throw');
    const marineClient = stubMarine(NO_MARINE, 'throw');
    const { deps, db } = makeDeps({ geocoding, forecastClient, marineClient });

    await expect(getActivityRankings('London', deps)).rejects.toThrow(/down/i);
    db.close();
  });

  it('logs the ambiguity assumption when matchCount > 1', async () => {
    const messages: string[] = [];
    const logger: Logger = { info: (m) => messages.push(m) };
    const geocoding = stubGeocoding({ ...LONDON, matchCount: 5 });
    const forecastClient = stubForecast(sevenDays());
    const marineClient = stubMarine(NO_MARINE);
    const { deps, db } = makeDeps({ geocoding, forecastClient, marineClient });
    deps.logger = logger;

    await getActivityRankings('London', deps);

    expect(messages.some((m) => /ambiguous/i.test(m))).toBe(true);
    expect(messages.some((m) => /first result/i.test(m))).toBe(true);
    db.close();
  });

  it('ranks per activity with competition ranking (ties share the lower rank)', async () => {
    const geocoding = stubGeocoding(LONDON);
    // Craft outdoor scores: two perfect days (tie), one hot, one washout.
    const days: DayWeather[] = [
      day('2026-07-07', {
        precipitationSumMm: 0,
        tempMaxC: 21,
        cloudCoverMeanPct: 10,
      }), // ~top
      day('2026-07-08', {
        precipitationSumMm: 0,
        tempMaxC: 21,
        cloudCoverMeanPct: 10,
      }), // tie top
      day('2026-07-09', {
        precipitationSumMm: 0,
        tempMaxC: 34,
        cloudCoverMeanPct: 10,
      }), // hot → lower
      day('2026-07-10', {
        precipitationSumMm: 20,
        tempMaxC: 22,
        cloudCoverMeanPct: 20,
      }), // washout → lowest
    ];
    const forecastClient = stubForecast(days);
    const marineClient = stubMarine(NO_MARINE);
    const { deps, db } = makeDeps({ geocoding, forecastClient, marineClient });

    const result = await getActivityRankings('London', deps);
    const outdoorRank = (i: number) =>
      result.days[i]!.activities.find((a) => a.activity === 'outdoor')!.rank;

    expect(outdoorRank(0)).toBe(1);
    expect(outdoorRank(1)).toBe(1); // tie shares rank 1
    expect(outdoorRank(2)).toBe(3); // next after the tie is 3, not 2
    expect(outdoorRank(3)).toBe(4);
    db.close();
  });
});
