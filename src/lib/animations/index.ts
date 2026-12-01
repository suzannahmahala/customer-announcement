import { dragged } from './dragged'
import { highlighter } from './highlighter'
import type { LabVariant } from './kit'
import { pixels } from './pixels'
import { plotter } from './plotter'
import { zoom } from './zoom'

export type AnimationId = 'dragged' | 'highlighter' | 'pixels' | 'zoom' | 'plotter'

/**
 * The animations the prototype offers, in the order the editor lists them.
 * Shapes (shapes.ts) was set aside on 1 Dec 2026 and is kept out of this list.
 */
export const ANIMATIONS: LabVariant[] = [dragged, highlighter, pixels, zoom, plotter]

export const ANIMATION_IDS: AnimationId[] = ['dragged', 'highlighter', 'pixels', 'zoom', 'plotter']

export function isAnimationId(id: unknown): id is AnimationId {
  return typeof id === 'string' && (ANIMATION_IDS as string[]).includes(id)
}

export function getAnimation(id: string): LabVariant {
  return ANIMATIONS.find((a) => a.id === id) ?? dragged
}
