/**
 * Small pure helpers shared by the scorers. Each factor is expressed as a
 * 0–1 sub-score, combined by weight into the final 0–100 activity score.
 */

export function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

/**
 * Ascending ramp: 0 at/below `atZero`, 1 at/above `atOne`, linear between.
 * `atOne` must be greater than `atZero`. Use when "more is better"
 * (e.g. snowfall, wave height).
 */
export function ascending(
  value: number,
  atZero: number,
  atOne: number,
): number {
  if (atOne === atZero) return value >= atOne ? 1 : 0;
  return clamp01((value - atZero) / (atOne - atZero));
}

/**
 * Descending ramp: 1 at/below `atOne`, 0 at/above `atZero`, linear between.
 * `atZero` must be greater than `atOne`. Use when "less is better"
 * (e.g. temperature for skiing, wind, cloud cover).
 */
export function descending(
  value: number,
  atOne: number,
  atZero: number,
): number {
  if (atZero === atOne) return value <= atOne ? 1 : 0;
  return clamp01((atZero - value) / (atZero - atOne));
}

/** Combine weighted 0–1 sub-scores into a 0–100 integer score. */
export function toScore(parts: { weight: number; subScore: number }[]): number {
  const total = parts.reduce((sum, p) => sum + p.weight * p.subScore, 0);
  return Math.round(clamp01(total) * 100);
}
