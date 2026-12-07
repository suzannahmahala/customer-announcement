/** A row counts towards a logo's body if it has at least this share of the fullest row's ink. */
const BODY_SHARE = 0.1

/**
 * The rows that carry a logo's weight, as fractions of its height (7 Dec 2026). Thin tails at the
 * top or bottom, such as the descender of a "p" in a wordmark, are left out, so the layout can
 * centre what the eye sees as the logo rather than its outline. `coverage` is how much ink each
 * row of the trimmed logo has, top to bottom.
 */
export function bodyRows(coverage: number[]): { top: number; bottom: number } {
  const n = coverage.length
  if (!n) return { top: 0, bottom: 1 }
  const enough = Math.max(...coverage) * BODY_SHARE
  let first = 0
  while (first < n - 1 && coverage[first] < enough) first++
  let last = n - 1
  while (last > first && coverage[last] < enough) last--
  return { top: first / n, bottom: (last + 1) / n }
}
