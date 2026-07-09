/**
 * GraphQL schema (SDL). Mirrors the application's ActivityRankingsResult;
 * `activity` is a plain String (the four values live in the domain, not the
 * transport layer). Scores are integers 0–100.
 */
export const typeDefs = /* GraphQL */ `
  type Query {
    """
    Rank the next 7 days for skiing, surfing, outdoor and indoor sightseeing
    in the given city.
    """
    rankings(city: String!): Rankings!
  }

  type Rankings {
    location: Location!
    "True when upstream was unavailable and cached-but-stale data was served."
    stale: Boolean!
    days: [Day!]!
    summary: [ActivitySummary!]!
  }

  type Location {
    name: String!
    country: String
    latitude: Float!
    longitude: Float!
    timezone: String!
  }

  type Day {
    date: String!
    activities: [ActivityRanking!]!
  }

  type ActivityRanking {
    activity: String!
    score: Int!
    applicable: Boolean!
    "1–7 within the week for this activity; competition ranking (ties share)."
    rank: Int!
    reasons: [String!]!
  }

  type ActivitySummary {
    activity: String!
    "Whether the activity was applicable on any day (distinct from bestDay)."
    applicable: Boolean!
    "Date of the best worthwhile day; null if never applicable or every day scores 0."
    bestDay: String
    bestScore: Int!
  }
`;
