import { dragged } from './dragged'
import { highlighter } from './highlighter'
import type { LabVariant } from './kit'
import { plotter } from './plotter'
import { zoom } from './zoom'

export type AnimationId = 'dragged' | 'highlighter' | 'zoom' | 'plotter'

/**
 * The animations the prototype offers, in the order the editor lists them.
 * Shapes (shapes.ts) and Pixel resolve (pixels.ts) were set aside on 1 Dec 2026 and are kept
 * out of this list; their code stays so they can come back.
 */
export const ANIMATIONS: LabVariant[] = [dragged, highlighter, zoom, plotter]

export const ANIMATION_IDS: AnimationId[] = ['dragged', 'highlighter', 'zoom', 'plotter']

export function isAnimationId(id: unknown): id is AnimationId {
  return typeof id === 'string' && (ANIMATION_IDS as string[]).includes(id)
}

export function getAnimation(id: string): LabVariant {
  return ANIMATIONS.find((a) => a.id === id) ?? dragged
}
