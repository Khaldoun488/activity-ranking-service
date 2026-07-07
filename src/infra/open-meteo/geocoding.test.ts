import { geocodeCity } from './geocoding';
import { NotFoundError } from './errors';
import { fetchReturning, loadFixture } from '../../../tests/helpers/fetch-mock';

describe('geocodeCity', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('returns the first (canonical) result for London and the total match count', async () => {
    global.fetch = fetchReturning(loadFixture('geocoding-london.json'));
    const { location, matchCount } = await geocodeCity('London');

    expect(location).toEqual({
      id: 2643743,
      name: 'London',
      country: 'United Kingdom',
      admin1: 'England',
      latitude: 51.50853,
      longitude: -0.12574,
      timezone: 'Europe/London',
    });
    // Fixture has 5 candidates — the app layer uses this to log the assumption.
    expect(matchCount).toBe(5);
  });

  it('picks the major city first for an ambiguous name (Paris → France)', async () => {
    global.fetch = fetchReturning(
      loadFixture('geocoding-paris-ambiguous.json'),
    );
    const { location } = await geocodeCity('Paris');
    expect(location.country).toBe('France');
    expect(location.latitude).toBeCloseTo(48.85341);
  });

  it('throws NotFoundError when the response has no results key', async () => {
    global.fetch = fetchReturning(loadFixture('geocoding-notfound.json'));
    await expect(geocodeCity('zzzznotacity')).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('sends the city name url-encoded in the query', async () => {
    const spy = fetchReturning(loadFixture('geocoding-london.json'));
    global.fetch = spy;
    await geocodeCity('New York');
    const calledUrl = (spy as jest.Mock).mock.calls[0][0] as string;
    expect(calledUrl).toContain('name=New+York');
  });
});
