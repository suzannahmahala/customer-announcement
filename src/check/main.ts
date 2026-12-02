// Dev-only render checks for every combination the prototype can export.
// Open /check.html on the dev server and call window.__runChecks().
import { ensureAssets } from '../lib/assets'
import { ANIMATION_IDS, type AnimationId } from '../lib/animations'
import { canvasUiLayout } from '../lib/animations/canvasUi'
import { CREDIT_TEXT, creditFont, measureCaption, type CaptionStyle } from '../lib/animations/caption'
import { noteBounds } from '../lib/animations/note'
import { buildEnv } from '../lib/animations/env'
import type { Rect } from '../lib/animations/kit'
import { prepareLogo, type PreparedLogo } from '../lib/logo'
import { renderFrame } from '../lib/render'
import { loadSampleLogo, SAMPLE_LOGOS } from '../lib/samples'
import { DEFAULT_SETTINGS, FORMATS, type Settings } from '../lib/types'

export interface CheckReport {
  combos: number
  seamFailures: string[]
  layoutFailures: string[]
  errors: string[]
  slowestFrameMs: number
}

interface TextCase {
  label: string
  text: string
  position: Settings['captionPosition']
  size: Settings['captionSize']
  style?: CaptionStyle
  credit?: boolean
}

const TEXT_CASES: TextCase[] = [
  { label: 'no text', text: '', position: 'below', size: 'medium' },
  { label: 'text below', text: 'Replit builds on tldraw', position: 'below', size: 'medium' },
  { label: 'text above', text: 'Replit builds on tldraw', position: 'above', size: 'medium' },
  { label: 'long text', text: 'A much longer line of text that has to shrink to fit the frame, '.repeat(2).slice(0, 120), position: 'below', size: 'medium' },
  { label: 'CJK and emoji', text: '百度 builds on tldraw 🎉', position: 'above', size: 'large' },
  { label: 'handwritten above', text: 'Welcome!', position: 'above', size: 'medium', style: 'handwritten' },
  { label: 'handwritten below + credit', text: 'Welcome to tldraw, Replit!', position: 'below', size: 'large', style: 'handwritten', credit: true },
  { label: 'text below + credit', text: 'Replit builds on tldraw', position: 'below', size: 'medium', credit: true },
  { label: 'long handwritten CJK above', text: '百度 builds on tldraw 🎉 and a much longer line to shrink', position: 'above', size: 'large', style: 'handwritten' },
]

interface Combo {
  label: string
  settings: Settings
  W: number
  H: number
}

function combosFor(logoName: string): Combo[] {
  const out: Combo[] = []
  const add = (animation: AnimationId, canvasUi: boolean, text: TextCase, W: number, H: number, extra: Partial<Settings> = {}, tag = '') => {
    out.push({
      label: `${logoName} ${animation} ${canvasUi ? 'toolbar' : 'no toolbar'} ${text.label} ${W}x${H}${tag}`,
      W,
      H,
      settings: {
        ...DEFAULT_SETTINGS,
        animation,
        canvasUi,
        captionText: text.text,
        captionPosition: text.position,
        captionSize: text.size,
        captionStyle: text.style ?? 'plain',
        tldrawCredit: text.credit ?? false,
        customerName: logoName,
        ...extra,
      },
    })
  }
  for (const animation of ANIMATION_IDS) {
    for (const canvasUi of [true, false]) {
      for (const text of TEXT_CASES) for (const f of FORMATS) add(animation, canvasUi, text, f.width, f.height)
    }
    // Biggest logo with large text, above and below, with the toolbar, in the widest and tallest formats.
    for (const [W, H] of [[1920, 1080], [1080, 1920]]) {
      for (const position of ['above', 'below'] as const) {
        add(animation, true, { label: `large text ${position}`, text: 'Replit builds on tldraw', position, size: 'large' }, W, H, { logoSize: 1.3 }, ' 130%')
      }
    }
    // Dark canvas with the toolbar.
    add(animation, true, TEXT_CASES[1], 1080, 1080, { theme: 'dark' }, ' dark')
  }
  return out
}

function inside(r: Rect, W: number, H: number) {
  return r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= W + 0.5 && r.y + r.h <= H + 0.5
}
function overlap(a: Rect, b: Rect) {
  return a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5
}

const small = document.createElement('canvas')
const smallCtx = small.getContext('2d', { willReadFrequently: true })!
const big = document.createElement('canvas')
const bigCtx = big.getContext('2d')!

/** Mean RGB difference per pixel between two frames of the same size. */
function diff(a: Uint8ClampedArray, b: Uint8ClampedArray, pixels: number) {
  let s = 0
  for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])
  return s / pixels
}

async function runChecks(opts: { logos?: string[] } = {}): Promise<CheckReport> {
  await ensureAssets()
  await document.fonts.ready
  const report: CheckReport = { combos: 0, seamFailures: [], layoutFailures: [], errors: [], slowestFrameMs: 0 }

  // A video with no logo yet must still draw (just the canvas).
  try {
    renderFrame(bigCtx, 1920, 1080, 0, DEFAULT_SETTINGS, null)
  } catch (e) {
    report.errors.push(`no logo: ${(e as Error).message}`)
  }

  const samples = SAMPLE_LOGOS.filter((s) => !opts.logos || opts.logos.includes(s.fileName))
  for (const sample of samples) {
    let logo: PreparedLogo
    try {
      logo = await prepareLogo(await loadSampleLogo(sample))
    } catch (e) {
      report.errors.push(`${sample.fileName}: ${(e as Error).message}`)
      continue
    }
    for (const c of combosFor(sample.fileName)) {
      report.combos++
      try {
        // Layout: everything inside the frame, the text clear of the logo, and both clear of the toolbar.
        const env = buildEnv(c.W, c.H, c.settings, logo)
        if (!env) throw new Error('no env')
        if (!inside(env.rect, c.W, c.H)) report.layoutFailures.push(`${c.label}: artwork outside the frame`)
        const boxes: [string, Rect][] = [['logo', env.rect]]
        if (env.caption) {
          const w = measureCaption(env.caption.text, env.caption.size)
          const box = { x: env.caption.x - w / 2, y: env.caption.y, w, h: env.caption.size }
          if (!inside(box, c.W, c.H)) report.layoutFailures.push(`${c.label}: text outside the frame`)
          if (overlap(box, env.rect)) report.layoutFailures.push(`${c.label}: text overlaps the logo`)
          boxes.push(['text', box])
        }
        // "× tldraw" and the handwritten note: in the frame, off the logo, and (below) off the toolbar.
        if (c.settings.tldrawCredit && !env.credit) report.layoutFailures.push(`${c.label}: "× tldraw" missing`)
        if (env.credit) {
          smallCtx.font = creditFont(env.credit.size)
          const w = smallCtx.measureText(CREDIT_TEXT).width
          const box = { x: env.credit.x - w / 2, y: env.credit.y, w, h: env.credit.size }
          if (!inside(box, c.W, c.H)) report.layoutFailures.push(`${c.label}: "× tldraw" outside the frame`)
          if (overlap(box, env.rect)) report.layoutFailures.push(`${c.label}: "× tldraw" overlaps the logo`)
          boxes.push(['× tldraw', box])
        }
        if (c.settings.captionStyle === 'handwritten' && c.settings.captionText.trim() && !env.note) report.layoutFailures.push(`${c.label}: handwritten note missing`)
        if (env.note) {
          const box = noteBounds(env.note)
          if (!inside(box, c.W, c.H)) report.layoutFailures.push(`${c.label}: note outside the frame`)
          if (overlap(box, env.rect)) report.layoutFailures.push(`${c.label}: note overlaps the logo`)
          const points = [...env.note.arrow, ...env.note.heads[0], ...env.note.heads[1]]
          if (points.some((p) => p.x < 0 || p.y < 0 || p.x > c.W || p.y > c.H)) report.layoutFailures.push(`${c.label}: arrow outside the frame`)
          if (c.settings.canvasUi) {
            const ui = canvasUiLayout(c.W, c.H)
            if (points.some((p) => [ui.toolbar, ui.actions].some((r) => p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h))) report.layoutFailures.push(`${c.label}: arrow over the toolbar`)
          }
          boxes.push(['note', box])
        }
        if (c.settings.canvasUi) {
          // The logo and text keep clear of the toolbar and its action bar, which stay in the frame.
          const ui = canvasUiLayout(c.W, c.H)
          for (const bar of [ui.toolbar, ui.actions]) if (!inside(bar, c.W, c.H)) report.layoutFailures.push(`${c.label}: toolbar outside the frame`)
          for (const [name, box] of boxes) {
            if (overlap(box, ui.toolbar) || overlap(box, ui.actions)) report.layoutFailures.push(`${c.label}: ${name} overlaps the toolbar`)
          }
        }
        // Seam: the frame before the loop point must match frame 0.
        const w = 240
        const h = Math.round((w * c.H) / c.W)
        small.width = w
        small.height = h
        const grab = (phase: number) => {
          smallCtx.setTransform(w / c.W, 0, 0, h / c.H, 0, 0)
          renderFrame(smallCtx, c.W, c.H, phase, c.settings, logo)
          return smallCtx.getImageData(0, 0, w, h).data
        }
        const d = diff(grab(0), grab(239 / 240), w * h)
        if (d > 0.005) report.seamFailures.push(`${c.label}: ${d.toFixed(3)}`)
        // Timing: one mid-animation frame at preview size.
        big.width = 960
        big.height = Math.round((960 * c.H) / c.W)
        bigCtx.setTransform(960 / c.W, 0, 0, big.height / c.H, 0, 0)
        const t0 = performance.now()
        renderFrame(bigCtx, c.W, c.H, 3 / 8, c.settings, logo)
        report.slowestFrameMs = Math.max(report.slowestFrameMs, performance.now() - t0)
      } catch (e) {
        report.errors.push(`${c.label}: ${(e as Error).message}`)
      }
      if (report.combos % 25 === 0) await new Promise((r) => setTimeout(r, 0))
    }
  }
  report.slowestFrameMs = Math.round(report.slowestFrameMs * 10) / 10
  return report
}

declare global {
  interface Window {
    __runChecks: typeof runChecks
  }
}
window.__runChecks = runChecks
document.getElementById('out')!.textContent = `Ready. ${SAMPLE_LOGOS.length} sample logos. Call window.__runChecks().`
