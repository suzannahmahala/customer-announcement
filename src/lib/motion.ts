/**
 * Timing helpers. Everything is a pure function of time so any frame can be
 * drawn on its own, which is what the exporter needs.
 */

export type Vec = { x: number; y: number }

export const clamp = (v: number, min = 0, max = 1) => Math.max(min, Math.min(max, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const lerpVec = (a: Vec, b: Vec, t: number): Vec => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) })

/** 0 before `start`, 1 after `end`, linear in between. */
export function progress(t: number, start: number, end: number): number {
  if (end <= start) return t >= end ? 1 : 0
  return clamp((t - start) / (end - start))
}

export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3)
export const easeInCubic = (t: number) => t * t * t
/** Exponential ease-out: covers half the distance in the first tenth of the time, then settles. */
export const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t))
export const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2

/**
 * A damped spring settling from 0 to 1, in closed form so it can be sampled at
 * any time. Overshoots a little, like a dragged shape being let go.
 */
export function springOut(t: number, damping = 7, frequency = 2.4): number {
  if (t <= 0) return 0
  if (t >= 1.6) return 1
  return 1 - Math.exp(-damping * t) * Math.cos(2 * Math.PI * frequency * t)
}

/** Catmull-Rom point at `t` (0 – 1) along a path through `points`. */
export function spline(points: Vec[], t: number): Vec {
  if (points.length === 1) return points[0]
  const n = points.length - 1
  const f = clamp(t) * n
  const i = Math.min(n - 1, Math.floor(f))
  const u = f - i
  const p0 = points[Math.max(0, i - 1)]
  const p1 = points[i]
  const p2 = points[i + 1]
  const p3 = points[Math.min(n, i + 2)]
  const u2 = u * u
  const u3 = u2 * u
  const c = (a: number, b: number, cc: number, d: number) =>
    0.5 * (2 * b + (-a + cc) * u + (2 * a - 5 * b + 4 * cc - d) * u2 + (-a + 3 * b - 3 * cc + d) * u3)
  return { x: c(p0.x, p1.x, p2.x, p3.x), y: c(p0.y, p1.y, p2.y, p3.y) }
}

/** Seeded pseudo-random numbers, so the same logo always gives the same wobble. */
export function seededRandom(seed: number): () => number {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13
    s >>>= 0
    s ^= s >>> 17
    s ^= s << 5
    s >>>= 0
    return s / 4294967296
  }
}

export function hashString(str: string): number {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}
