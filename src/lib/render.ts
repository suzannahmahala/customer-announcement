import { getAnimation, type AnimationId } from './animations'
import { drawCanvasUi } from './animations/canvasUi'
import { buildEnv } from './animations/env'
import { drawAnimationFrame } from './animations/frame'
import type { PreparedLogo } from './logo'
import { paramsFor } from './settings'
import { resolveTheme } from './theme'
import { LOOP_SECONDS, type Settings } from './types'

/**
 * Draws one frame of the loop.
 *
 * Every animation holds the finished logo across the loop point and moves in between, so
 * frame 0 and the frame after the last always match. Optional text fades in once the
 * animation has finished arriving and out as it starts to leave. The tldraw toolbar, if on,
 * sits in front of everything, as tldraw's own interface does.
 *
 * @param phase 0 – 1, position within the loop
 */
export function renderFrame(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  phase: number,
  settings: Settings,
  logo: PreparedLogo | null,
) {
  const t = (((phase % 1) + 1) % 1) * LOOP_SECONDS
  const env = buildEnv(W, H, settings, logo)
  const theme = env?.theme ?? resolveTheme(settings.theme, logo)
  ctx.save()
  ctx.fillStyle = theme.background
  ctx.fillRect(0, 0, W, H)
  if (env) {
    const animation = getAnimation(settings.animation)
    // The toolbar shows the tool each animation is using (the pen while it draws, the hand while
    // the camera moves) and the buttons its cursor presses, as tldraw itself would.
    drawAnimationFrame(ctx, env, animation, t, paramsFor(settings, animation.id as AnimationId), { canvasUi: settings.canvasUi, toolFollowsAnimation: true })
  } else if (settings.canvasUi) {
    drawCanvasUi(ctx, W, H, theme)
  }
  ctx.restore()
}
