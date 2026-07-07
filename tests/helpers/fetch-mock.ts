// Test helpers to stub global fetch with fixture data — no live API calls.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const FIXTURES_DIR = join(__dirname, '..', 'fixtures');

export function loadFixture<T = unknown>(fileName: string): T {
  return JSON.parse(readFileSync(join(FIXTURES_DIR, fileName), 'utf8')) as T;
}

/** A fetch that resolves to a JSON body with the given HTTP status. */
export function fetchReturning(data: unknown, status = 200): typeof fetch {
  return jest.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
  })) as unknown as typeof fetch;
}

/** A fetch that rejects, simulating a network-level failure. */
export function fetchRejecting(error: Error): typeof fetch {
  return jest.fn(async () => {
    throw error;
  }) as unknown as typeof fetch;
}
