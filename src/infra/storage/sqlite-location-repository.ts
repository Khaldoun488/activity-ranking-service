import type {
  LocationInput,
  LocationRepository,
  StoredLocation,
} from '../../application/ports';
import type { AppDatabase } from './database';

interface LocationRow {
  id: number;
  name: string;
  country: string | null;
  latitude: number;
  longitude: number;
  timezone: string;
  created_at: number;
}

function toStored(row: LocationRow): StoredLocation {
  return {
    id: row.id,
    name: row.name,
    country: row.country,
    latitude: row.latitude,
    longitude: row.longitude,
    timezone: row.timezone,
    createdAt: row.created_at,
  };
}

export class SqliteLocationRepository implements LocationRepository {
  constructor(private readonly db: AppDatabase) {}

  upsert(location: LocationInput, createdAt: number): StoredLocation {
    // created_at is set on insert only — an upsert of an existing row keeps
    // the original creation time and refreshes the mutable fields.
    this.db
      .prepare(
        `INSERT INTO locations
           (id, name, country, latitude, longitude, timezone, created_at)
         VALUES
           (@id, @name, @country, @latitude, @longitude, @timezone, @createdAt)
         ON CONFLICT(id) DO UPDATE SET
           name      = excluded.name,
           country   = excluded.country,
           latitude  = excluded.latitude,
           longitude = excluded.longitude,
           timezone  = excluded.timezone`,
      )
      .run({ ...location, createdAt });

    // Return the persisted row so the caller sees the real created_at.
    return this.findById(location.id)!;
  }

  findById(id: number): StoredLocation | null {
    const row = this.db
      .prepare('SELECT * FROM locations WHERE id = ?')
      .get(id) as LocationRow | undefined;
    return row ? toStored(row) : null;
  }

  findByName(name: string): StoredLocation | null {
    const row = this.db
      .prepare('SELECT * FROM locations WHERE name = ? COLLATE NOCASE LIMIT 1')
      .get(name) as LocationRow | undefined;
    return row ? toStored(row) : null;
  }
}
