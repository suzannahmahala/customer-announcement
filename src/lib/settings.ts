import { getAnimation, isAnimationId, type AnimationId } from './animations'
import { defaults, type Params, type ParamValue } from './animations/kit'
import { CAPTION_MAX_LENGTH, DEFAULT_SETTINGS, type Settings } from './types'

const LOGO_SIZE = { min: 0.7, max: 1.3 }

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback
}

/**
 * Turns whatever a video has saved into the current settings shape: fills anything missing
 * from the defaults, drops fields that are no longer used (including the old "× tldraw" end
 * frame, `endOn`, removed on 1 Dec 2026; "× tldraw" is now its own setting, `tldrawCredit`),
 * and opens videos made with the earlier prototype's animations as Dragged in.
 */
export function migrateSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const logoSize = typeof r.logoSize === 'number' && Number.isFinite(r.logoSize) ? r.logoSize : DEFAULT_SETTINGS.logoSize
  const params = r.animationParams && typeof r.animationParams === 'object' ? (r.animationParams as Settings['animationParams']) : {}
  return {
    animation: isAnimationId(r.animation) ? r.animation : DEFAULT_SETTINGS.animation,
    animationParams: Object.fromEntries(Object.entries(params).filter(([id]) => isAnimationId(id))),
    canvasUi: typeof r.canvasUi === 'boolean' ? r.canvasUi : DEFAULT_SETTINGS.canvasUi,
    logoSize: Math.min(LOGO_SIZE.max, Math.max(LOGO_SIZE.min, logoSize)),
    theme: pick(r.theme, ['auto', 'light', 'dark'], DEFAULT_SETTINGS.theme),
    customerName: typeof r.customerName === 'string' ? r.customerName : DEFAULT_SETTINGS.customerName,
    captionText: typeof r.captionText === 'string' ? [...r.captionText].slice(0, CAPTION_MAX_LENGTH).join('') : DEFAULT_SETTINGS.captionText,
    captionSize: pick(r.captionSize, ['small', 'medium', 'large'], DEFAULT_SETTINGS.captionSize),
    captionPosition: pick(r.captionPosition, ['below', 'above'], DEFAULT_SETTINGS.captionPosition),
    captionStyle: pick(r.captionStyle, ['plain', 'handwritten'], DEFAULT_SETTINGS.captionStyle),
    captionColor: pick(r.captionColor, ['blue', 'logo', 'ink'], DEFAULT_SETTINGS.captionColor),
    tldrawCredit: typeof r.tldrawCredit === 'boolean' ? r.tldrawCredit : DEFAULT_SETTINGS.tldrawCredit,
    formats: Array.isArray(r.formats) ? r.formats.filter((f): f is string => typeof f === 'string') : [...DEFAULT_SETTINGS.formats],
    previewFormat: typeof r.previewFormat === 'string' ? r.previewFormat : DEFAULT_SETTINGS.previewFormat,
  }
}

/** An animation's settings for this video: its defaults with the video's own changes on top. */
export function paramsFor(settings: Settings, id: AnimationId): Params {
  const base = defaults(getAnimation(id))
  const changed = settings.animationParams[id] ?? {}
  for (const key of Object.keys(base)) if (key in changed) base[key] = changed[key]
  return base
}

export function setParam(settings: Settings, id: AnimationId, key: string, value: ParamValue): Settings {
  return { ...settings, animationParams: { ...settings.animationParams, [id]: { ...settings.animationParams[id], [key]: value } } }
}

export function resetParams(settings: Settings, id: AnimationId): Settings {
  const rest = { ...settings.animationParams }
  delete rest[id]
  return { ...settings, animationParams: rest }
}

/** The name shown for an animation in the editor and on the dashboard. */
export function animationLabel(id: string): string {
  return getAnimation(id).title
}
