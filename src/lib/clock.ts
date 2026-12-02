import { FPS, LOOP_SECONDS } from './types'

type Listener = (t: number) => void

const listeners = new Set<Listener>()
let raf = 0
let last = 0
let time = 0

/**
 * One animation clock for every small live preview (motion tiles, export sizes, dashboard
 * hover), so they stay in step and share one requestAnimationFrame loop. It steps at the
 * video's own 30 frames a second, which keeps several previews at once light, and only
 * runs while something is listening. `t` is seconds into the loop.
 */
export function subscribe(fn: Listener): () => void {
  listeners.add(fn)
  fn(time)
  if (!raf) {
    last = performance.now()
    raf = requestAnimationFrame(tick)
  }
  return () => {
    listeners.delete(fn)
    if (listeners.size === 0 && raf) {
      cancelAnimationFrame(raf)
      raf = 0
    }
  }
}

function tick(now: number) {
  // Ask for the next frame first, so one preview failing can't stop all the others.
  raf = requestAnimationFrame(tick)
  const dt = (now - last) / 1000
  if (dt < 1 / FPS - 0.002) return
  last = now
  // A long gap (a background tab) shouldn't jump the loop forward.
  time = (time + Math.min(dt, 0.1)) % LOOP_SECONDS
  for (const fn of listeners) {
    try {
      fn(time)
    } catch (e) {
      console.error(e)
    }
  }
}
