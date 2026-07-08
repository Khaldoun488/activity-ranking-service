import { openDatabase, type AppDatabase } from './database';
import { SqliteLocationRepository } from './sqlite-location-repository';
import { SqliteForecastRepository } from './sqlite-forecast-repository';
import type { LocationInput } from '../../application/ports';
import type { DayWeather } from '../../domain/types';

const LONDON: LocationInput = {
  id: 2643743,
  name: 'London',
  country: 'United Kingdom',
  latitude: 51.5,
  longitude: -0.12,
  timezone: 'Europe/London',
};

const BIARRITZ: LocationInput = {
  id: 2661602,
  name: 'Biarritz',
  country: 'France',
  latitude: 43.48,
  longitude: -1.56,
  timezone: 'Europe/Paris',
};

function makeDay(date: string, over: Partial<DayWeather> = {}): DayWeather {
  return {
    date,
    tempMaxC: 20,
    tempMinC: 10,
    precipitationSumMm: 0,
    snowfallSumCm: 0,
    snowDepthMaxM: 0,
    windSpeedMaxKmh: 10,
    cloudCoverMeanPct: 30,
    ...over,
  };
}

describe('SqliteLocationRepository (in-memory)', () => {
  let db: AppDatabase;
  let repo: SqliteLocationRepository;
  beforeEach(() => {
    db = openDatabase(':memory:');
    repo = new SqliteLocationRepository(db);
  });
  afterEach(() => db.close());

  it('upserts and reads back a location, keeping createdAt', () => {
    const stored = repo.upsert(LONDON, 1000);
    expect(stored).toEqual({ ...LONDON, createdAt: 1000 });
    expect(repo.findById(LONDON.id)).toEqual(stored);
  });

  it('findByName is case-insensitive; findById returns null for unknown', () => {
    repo.upsert(LONDON, 1000);
    expect(repo.findByName('london')?.id).toBe(LONDON.id);
    expect(repo.findByName('LONDON')?.id).toBe(LONDON.id);
    expect(repo.findByName('Paris')).toBeNull();
    expect(repo.findById(999)).toBeNull();
  });

  it('re-upsert preserves createdAt but refreshes mutable fields', () => {
    repo.upsert(LONDON, 1000);
    const updated = repo.upsert(
      { ...LONDON, name: 'London (updated)', latitude: 51.51 },
      5000,
    );
    expect(updated.createdAt).toBe(1000); // unchanged
    expect(updated.name).toBe('London (updated)');
    expect(updated.latitude).toBe(51.51);
  });
});

describe('SqliteForecastRepository (in-memory)', () => {
  let db: AppDatabase;
  let locations: SqliteLocationRepository;
  let forecasts: SqliteForecastRepository;
  beforeEach(() => {
    db = openDatabase(':memory:');
    locations = new SqliteLocationRepository(db);
    forecasts = new SqliteForecastRepository(db);
    locations.upsert(LONDON, 1000);
  });
  afterEach(() => db.close());

  it('stores and returns daily forecasts ordered by date, with fetchedAt', () => {
    const days = [
      makeDay('2026-07-09', { tempMaxC: 25 }),
      makeDay('2026-07-07', { tempMaxC: 31 }),
      makeDay('2026-07-08', { tempMaxC: 28 }),
    ];
    forecasts.upsertDailyForecasts(LONDON.id, days, 4000);
    const rows = forecasts.getDailyForecasts(LONDON.id);

    expect(rows.map((r) => r.date)).toEqual([
      '2026-07-07',
      '2026-07-08',
      '2026-07-09',
    ]);
    expect(rows[0]).toEqual({
      ...makeDay('2026-07-07', { tempMaxC: 31 }),
      fetchedAt: 4000,
    });
  });

  it('upsert on (location_id, date) replaces the day in place, not duplicates', () => {
    forecasts.upsertDailyForecasts(
      LONDON.id,
      [makeDay('2026-07-07', { tempMaxC: 20 })],
      4000,
    );
    forecasts.upsertDailyForecasts(
      LONDON.id,
      [makeDay('2026-07-07', { tempMaxC: 33 })],
      9000,
    );
    const rows = forecasts.getDailyForecasts(LONDON.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.tempMaxC).toBe(33);
    expect(rows[0]!.fetchedAt).toBe(9000);
  });

  it('isolates forecasts by location', () => {
    locations.upsert(BIARRITZ, 1000);
    forecasts.upsertDailyForecasts(LONDON.id, [makeDay('2026-07-07')], 4000);
    forecasts.upsertDailyForecasts(
      BIARRITZ.id,
      [makeDay('2026-07-07'), makeDay('2026-07-08')],
      4000,
    );
    expect(forecasts.getDailyForecasts(LONDON.id)).toHaveLength(1);
    expect(forecasts.getDailyForecasts(BIARRITZ.id)).toHaveLength(2);
  });

  it('stores marine days, preserving nulls (never coerced to zero)', () => {
    locations.upsert(BIARRITZ, 1000);
    forecasts.upsertMarineForecasts(
      BIARRITZ.id,
      [
        { date: '2026-07-07', waveHeightMaxM: 0.64, wavePeriodMaxS: 7.55 },
        { date: '2026-07-08', waveHeightMaxM: null, wavePeriodMaxS: null },
      ],
      4000,
    );
    const rows = forecasts.getMarineForecasts(BIARRITZ.id);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({
      date: '2026-07-07',
      waveHeightMaxM: 0.64,
      wavePeriodMaxS: 7.55,
      fetchedAt: 4000,
    });
    expect(rows[1]!.waveHeightMaxM).toBeNull();
    expect(rows[1]!.wavePeriodMaxS).toBeNull();
  });

  it('returns [] marine rows for a location with no coverage', () => {
    expect(forecasts.getMarineForecasts(LONDON.id)).toEqual([]);
  });

  it('rejects forecasts for an unknown location (foreign key)', () => {
    expect(() =>
      forecasts.upsertDailyForecasts(424242, [makeDay('2026-07-07')], 4000),
    ).toThrow(/FOREIGN KEY/i);
  });
});
