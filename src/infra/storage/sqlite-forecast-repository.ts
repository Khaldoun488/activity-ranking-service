import type { DayWeather } from '../../domain/types';
import type {
  ForecastRepository,
  MarineDayInput,
  StoredDailyForecast,
  StoredMarineForecast,
} from '../../application/ports';
import type { AppDatabase } from './database';

interface ForecastRow {
  date: string;
  temp_max: number;
  temp_min: number;
  precipitation: number;
  snowfall: number;
  snow_depth: number;
  wind_speed: number;
  cloud_cover: number;
  fetched_at: number;
}

interface MarineRow {
  date: string;
  wave_height: number | null;
  wave_period: number | null;
  fetched_at: number;
}

export class SqliteForecastRepository implements ForecastRepository {
  constructor(private readonly db: AppDatabase) {}

  upsertDailyForecasts(
    locationId: number,
    days: DayWeather[],
    fetchedAt: number,
  ): void {
    const stmt = this.db.prepare(
      `INSERT INTO forecasts
         (location_id, date, temp_max, temp_min, precipitation, snowfall,
          snow_depth, wind_speed, cloud_cover, fetched_at)
       VALUES
         (@locationId, @date, @tempMaxC, @tempMinC, @precipitationSumMm,
          @snowfallSumCm, @snowDepthMaxM, @windSpeedMaxKmh, @cloudCoverMeanPct,
          @fetchedAt)
       ON CONFLICT(location_id, date) DO UPDATE SET
         temp_max      = excluded.temp_max,
         temp_min      = excluded.temp_min,
         precipitation = excluded.precipitation,
         snowfall      = excluded.snowfall,
         snow_depth    = excluded.snow_depth,
         wind_speed    = excluded.wind_speed,
         cloud_cover   = excluded.cloud_cover,
         fetched_at    = excluded.fetched_at`,
    );
    const insertAll = this.db.transaction((rows: DayWeather[]) => {
      for (const d of rows) stmt.run({ ...d, locationId, fetchedAt });
    });
    insertAll(days);
  }

  getDailyForecasts(locationId: number): StoredDailyForecast[] {
    const rows = this.db
      .prepare(
        'SELECT * FROM forecasts WHERE location_id = ? ORDER BY date ASC',
      )
      .all(locationId) as ForecastRow[];
    return rows.map((r) => ({
      date: r.date,
      tempMaxC: r.temp_max,
      tempMinC: r.temp_min,
      precipitationSumMm: r.precipitation,
      snowfallSumCm: r.snowfall,
      snowDepthMaxM: r.snow_depth,
      windSpeedMaxKmh: r.wind_speed,
      cloudCoverMeanPct: r.cloud_cover,
      fetchedAt: r.fetched_at,
    }));
  }

  upsertMarineForecasts(
    locationId: number,
    days: MarineDayInput[],
    fetchedAt: number,
  ): void {
    const stmt = this.db.prepare(
      `INSERT INTO marine_forecasts
         (location_id, date, wave_height, wave_period, fetched_at)
       VALUES
         (@locationId, @date, @waveHeightMaxM, @wavePeriodMaxS, @fetchedAt)
       ON CONFLICT(location_id, date) DO UPDATE SET
         wave_height = excluded.wave_height,
         wave_period = excluded.wave_period,
         fetched_at  = excluded.fetched_at`,
    );
    const insertAll = this.db.transaction((rows: MarineDayInput[]) => {
      for (const d of rows) stmt.run({ ...d, locationId, fetchedAt });
    });
    insertAll(days);
  }

  getMarineForecasts(locationId: number): StoredMarineForecast[] {
    const rows = this.db
      .prepare(
        'SELECT * FROM marine_forecasts WHERE location_id = ? ORDER BY date ASC',
      )
      .all(locationId) as MarineRow[];
    return rows.map((r) => ({
      date: r.date,
      waveHeightMaxM: r.wave_height,
      wavePeriodMaxS: r.wave_period,
      fetchedAt: r.fetched_at,
    }));
  }
}
