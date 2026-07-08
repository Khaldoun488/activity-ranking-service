/**
 * Composition root. The only place that knows about every concrete adapter:
 * open SQLite (path from env), init the schema, wire the real Open-Meteo
 * clients + system clock + console logger, and start the GraphQL server.
 */
import { createServer } from 'node:http';
import {
  openDatabase,
  SqliteLocationRepository,
  SqliteForecastRepository,
} from './infra/storage';
import {
  geocodingClient,
  forecastClient,
  marineClient,
} from './infra/open-meteo/adapters';
import { createGraphQLServer } from './infra/graphql/server';
import type { RankingDeps } from './application';

const DATABASE_PATH = process.env.DATABASE_PATH ?? './data.db';
const PORT = Number(process.env.PORT ?? 4000);

const db = openDatabase(DATABASE_PATH); // runs the idempotent init-schema

const deps: RankingDeps = {
  locations: new SqliteLocationRepository(db),
  forecasts: new SqliteForecastRepository(db),
  geocoding: geocodingClient,
  forecastClient,
  marineClient,
  now: () => Date.now(),
  logger: console,
};

const yoga = createGraphQLServer(deps);
const server = createServer(yoga);

server.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(
    `Activity Ranking Service ready at http://localhost:${PORT}${yoga.graphqlEndpoint} (db: ${DATABASE_PATH})`,
  );
});
