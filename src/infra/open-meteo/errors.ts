/**
 * Typed errors for the Open-Meteo infra layer.
 *
 * Two distinct failure classes the application layer must tell apart:
 *  - OpenMeteoError → the upstream call itself failed (network down, or a
 *    non-2xx HTTP status). Maps to a "service unavailable / bad gateway".
 *  - NotFoundError → the call succeeded but the city could not be resolved
 *    (geocoding returned no `results`). Maps to a user-facing "not found".
 */

export type OpenMeteoErrorKind = 'network' | 'http';

export class OpenMeteoError extends Error {
  readonly kind: OpenMeteoErrorKind;
  /** HTTP status code, present only when kind === 'http'. */
  readonly status?: number;

  constructor(
    message: string,
    kind: OpenMeteoErrorKind,
    options?: { status?: number; cause?: unknown },
  ) {
    super(message, { cause: options?.cause });
    this.name = 'OpenMeteoError';
    this.kind = kind;
    this.status = options?.status;
  }
}

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}
