/** The requested city could not be resolved by geocoding (no match). */
export class CityNotFoundError extends Error {
  constructor(public readonly city: string) {
    super(`City not found: "${city}"`);
    this.name = 'CityNotFoundError';
  }
}
