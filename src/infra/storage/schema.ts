import type Database from 'better-sqlite3';

/**
 * Single idempotent schema — no migration framework. `CREATE TABLE IF NOT
 * EXISTS` makes init-schema safe to run on every startup. In production this
 * would be a versioned migration; for a take-home a single init is enough.
 *
 * Forecast tables are keyed on (location_id, date) so upserts replace a day
 * in place. fetched_at is unix-ms; the application owns the refresh policy.
 */
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS locations (
  id         INTEGER PRIMARY KEY,
  name       TEXT    NOT NULL,
  country    TEXT,
  latitude   REAL    NOT NULL,
  longitude  REAL    NOT NULL,
  timezone   TEXT    NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS forecasts (
  location_id   INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  date          TEXT    NOT NULL,
  temp_max      REAL    NOT NULL,
  temp_min      REAL    NOT NULL,
  precipitation REAL    NOT NULL,
  snowfall      REAL    NOT NULL,
  snow_depth    REAL    NOT NULL,
  wind_speed    REAL    NOT NULL,
  cloud_cover   REAL    NOT NULL,
  fetched_at    INTEGER NOT NULL,
  PRIMARY KEY (location_id, date)
);

CREATE TABLE IF NOT EXISTS marine_forecasts (
  location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  date        TEXT    NOT NULL,
  wave_height REAL,
  wave_period REAL,
  fetched_at  INTEGER NOT NULL,
  PRIMARY KEY (location_id, date)
);
`;

export function initSchema(db: Database.Database): void {
  db.exec(SCHEMA_SQL);
}
