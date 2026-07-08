import Database from 'better-sqlite3';
import { initSchema } from './schema';

export type AppDatabase = Database.Database;

/**
 * Open (or create) the SQLite database and run the idempotent schema init.
 * Defaults to an in-memory database — used directly by the integration tests.
 * Foreign keys are enabled so orphan forecast rows are rejected.
 */
export function openDatabase(path = ':memory:'): AppDatabase {
  const db = new Database(path);
  db.pragma('foreign_keys = ON');
  initSchema(db);
  return db;
}
