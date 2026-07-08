import {
  createSchema,
  createYoga,
  type YogaServerInstance,
} from 'graphql-yoga';
import { GraphQLError } from 'graphql';
import {
  getActivityRankings,
  CityNotFoundError,
  type RankingDeps,
} from '../../application';
import { typeDefs } from './schema';

/**
 * Build the Yoga GraphQL server around an injected set of dependencies, so it
 * can be spun up with real adapters (main.ts) or in-memory repos + stubs
 * (integration test). Resolvers close over `deps` — no request context needed.
 *
 * Error mapping: a city that can't be resolved surfaces as CITY_NOT_FOUND; any
 * other failure from the use case (a cold cache + upstream outage) surfaces as
 * UPSTREAM_UNAVAILABLE. Both carry a clear message and a code in `extensions`.
 */
export function createGraphQLServer(
  deps: RankingDeps,
): YogaServerInstance<object, object> {
  const resolvers = {
    Query: {
      rankings: async (_parent: unknown, args: { city: string }) => {
        try {
          return await getActivityRankings(args.city, deps);
        } catch (err) {
          if (err instanceof CityNotFoundError) {
            throw new GraphQLError(err.message, {
              extensions: { code: 'CITY_NOT_FOUND' },
            });
          }
          throw new GraphQLError(
            'The weather service is currently unavailable and no cached ' +
              'forecast is held for this city. Please try again later.',
            { extensions: { code: 'UPSTREAM_UNAVAILABLE' } },
          );
        }
      },
    },
    Rankings: {
      // Application calls it `summaries`; the schema exposes it as `summary`.
      summary: (parent: Awaited<ReturnType<typeof getActivityRankings>>) =>
        parent.summaries,
    },
  };

  // Default error masking is kept: our thrown GraphQLErrors (with code +
  // message) pass through to the client, while any unexpected internal error
  // is masked rather than leaked.
  return createYoga({
    schema: createSchema({ typeDefs, resolvers }),
  });
}
