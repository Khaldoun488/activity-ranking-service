import { fetchJson } from './http';
import { OpenMeteoError } from './errors';
import {
  fetchReturning,
  fetchRejecting,
} from '../../../tests/helpers/fetch-mock';

describe('fetchJson', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('returns the parsed JSON body on a 200 response', async () => {
    global.fetch = fetchReturning({ hello: 'world' });
    await expect(fetchJson('https://example.test/ok')).resolves.toEqual({
      hello: 'world',
    });
  });

  it('throws a typed OpenMeteoError on a non-200 response, carrying the status', async () => {
    global.fetch = fetchReturning({ error: true }, 500);
    const err = (await fetchJson('https://example.test/boom').catch(
      (e) => e,
    )) as OpenMeteoError;
    expect(err).toBeInstanceOf(OpenMeteoError);
    expect(err.status).toBe(500);
    expect(err.kind).toBe('http');
  });

  it('throws a typed OpenMeteoError when the network request fails', async () => {
    global.fetch = fetchRejecting(new Error('ECONNREFUSED'));
    const err = (await fetchJson('https://example.test/down').catch(
      (e) => e,
    )) as OpenMeteoError;
    expect(err).toBeInstanceOf(OpenMeteoError);
    expect(err.kind).toBe('network');
    expect(err.status).toBeUndefined();
    expect(err.cause).toBeInstanceOf(Error);
  });
});
