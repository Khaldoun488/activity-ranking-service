import { fetchDailyForecast } from './forecast';
import { fetchReturning, loadFixture } from '../../../tests/helpers/fetch-mock';

describe('fetchDailyForecast', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('maps the London fixture into unit-suffixed daily records', async () => {
    global.fetch = fetchReturning(loadFixture('forecast-london.json'));
    const forecast = await fetchDailyForecast(51.50853, -0.12574);

    expect(forecast.timezone).toBe('Europe/London');
    expect(forecast.days).toHaveLength(7);

    // First day, values straight from the fixture, with units in the names.
    expect(forecast.days[0]).toEqual({
      date: '2026-07-07',
      tempMaxC: 31.1,
      tempMinC: 20.2,
      precipitationSumMm: 0,
      snowfallSumCm: 0,
      snowDepthMaxM: 0,
      windSpeedMaxKmh: 15.1,
      cloudCoverMeanPct: 43,
    });
    // Spot-check a later day to confirm array alignment.
    expect(forecast.days[6]!.tempMaxC).toBe(26.7);
    expect(forecast.days[6]!.cloudCoverMeanPct).toBe(27);
  });

  it('requests the required daily variables and timezone=auto', async () => {
    const spy = fetchReturning(loadFixture('forecast-london.json'));
    global.fetch = spy;
    await fetchDailyForecast(51.5, -0.12);
    const url = (spy as jest.Mock).mock.calls[0][0] as string;
    for (const v of [
      'temperature_2m_max',
      'temperature_2m_min',
      'precipitation_sum',
      'snowfall_sum',
      'snow_depth_max',
      'wind_speed_10m_max',
      'cloud_cover_mean',
    ]) {
      expect(url).toContain(v);
    }
    expect(url).toContain('timezone=auto');
  });
});
