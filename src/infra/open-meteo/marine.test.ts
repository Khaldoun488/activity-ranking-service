import { fetchMarineForecast } from './marine';
import { fetchReturning, loadFixture } from '../../../tests/helpers/fetch-mock';

describe('fetchMarineForecast', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('maps real wave data for a coastal location (Biarritz)', async () => {
    global.fetch = fetchReturning(loadFixture('marine-biarritz-coastal.json'));
    const marine = await fetchMarineForecast(43.4832, -1.5586);

    expect(marine.marineData).not.toBeNull();
    expect(marine.marineData).toHaveLength(7);
    expect(marine.marineData![0]).toEqual({
      date: '2026-07-07',
      waveHeightMaxM: 0.64,
      wavePeriodMaxS: 7.55,
    });
  });

  it('returns marineData: null for an inland location (all-null waves), never zeros', async () => {
    global.fetch = fetchReturning(
      loadFixture('marine-birmingham-inland-nulls.json'),
    );
    const marine = await fetchMarineForecast(52.4862, -1.8904);
    expect(marine.marineData).toBeNull();
  });
});
