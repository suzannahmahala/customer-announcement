import type { Theme } from '../theme'
import type { Rect } from './kit'

/**
 * tldraw's toolbar and the small action bar above it, drawn over the canvas as in tldraw's
 * own customer posts on X. Sizes are fractions of the frame's short side, measured from
 * a 16:9 frame of those posts, so the bars look the same in every format.
 */
const TOOLBAR = { h: 0.0747, button: 0.062, step: 0.069, margin: 0.0083, radius: 0.011, icon: 0.031 }
const ACTIONS = { h: 0.058, button: 0.05, step: 0.057, inset: 0.015, gap: 0.004, icon: 0.026 }
const CLEARANCE = 0.02

export interface CanvasUiLayout {
  toolbar: Rect
  actions: Rect
  /** One rect per tool button, left to right. */
  tools: Rect[]
  /** One rect per action button, left to right. */
  actionButtons: Rect[]
  /** Height to keep clear at the bottom (and, for balance, the top) of the frame. */
  reserve: number
}

export function canvasUiLayout(W: number, H: number): CanvasUiLayout {
  const S = Math.min(W, H)
  const tb = TOOLBAR.button * S
  const pad = ((TOOLBAR.h - TOOLBAR.button) / 2) * S
  const tw = 2 * pad + (TOOL_ICONS.length - 1) * TOOLBAR.step * S + tb
  const th = TOOLBAR.h * S
  const toolbar = { x: (W - tw) / 2, y: H - TOOLBAR.margin * S - th, w: tw, h: th }
  const tools = TOOL_ICONS.map((_, i) => ({ x: toolbar.x + pad + i * TOOLBAR.step * S, y: toolbar.y + pad, w: tb, h: tb }))

  const ab = ACTIONS.button * S
  const apad = ((ACTIONS.h - ACTIONS.button) / 2) * S
  const aw = 2 * apad + (ACTION_ICONS.length - 1) * ACTIONS.step * S + ab
  const ah = ACTIONS.h * S
  const actions = { x: toolbar.x + ACTIONS.inset * S, y: toolbar.y - ACTIONS.gap * S - ah, w: aw, h: ah }
  const actionButtons = ACTION_ICONS.map((_, i) => ({ x: actions.x + apad + i * ACTIONS.step * S, y: actions.y + apad, w: ab, h: ab }))

  return { toolbar, actions, tools, actionButtons, reserve: H - actions.y + CLEARANCE * S }
}

// Icon outlines in a 24-unit box, after Tabler Icons (MIT licence), which tldraw's icons resemble.
const ICONS = {
  select: 'M6.5 3.5v15.2l4 -3.8l2.7 5.8l2.2 -1l-2.6 -5.7h5.4z',
  hand: 'M8 13v-7.5a1.5 1.5 0 0 1 3 0v6.5 M11 5.5v-2a1.5 1.5 0 1 1 3 0v8.5 M14 5.5a1.5 1.5 0 0 1 3 0v6.5 M17 7.5a1.5 1.5 0 0 1 3 0v8.5a6 6 0 0 1 -6 6h-2h.208a6 6 0 0 1 -5.012 -2.7l-.196 -.3c-.312 -.479 -1.407 -2.388 -3.286 -5.728a1.5 1.5 0 0 1 .536 -2.022a1.867 1.867 0 0 1 2.28 .28l1.47 1.47',
  draw: 'M4 20h4l10.5 -10.5a2.828 2.828 0 1 0 -4 -4l-10.5 10.5v4 M13.5 6.5l4 4',
  eraser: 'M19 20h-10.5l-4.21 -4.3a1 1 0 0 1 0 -1.41l10 -10a1 1 0 0 1 1.41 0l5 5a1 1 0 0 1 0 1.41l-9.2 9.3 M18 13.3l-6.3 -6.3',
  arrow: 'M17 7l-10 10 M8 7l9 0l0 9',
  text: 'M5 6v-1.5h14v1.5 M12 4.5v15 M9.5 19.5h5',
  note: 'M13 20l7 -7 M13 20v-6a1 1 0 0 1 1 -1h6v-7a2 2 0 0 0 -2 -2h-12a2 2 0 0 0 -2 2v12a2 2 0 0 0 2 2h7',
  image: 'M15 8h.01 M3 6a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3v12a3 3 0 0 1 -3 3h-12a3 3 0 0 1 -3 -3v-12z M3 16l5 -5c.928 -.893 2.072 -.893 3 0l5 5 M14 14l1 -1c.928 -.893 2.072 -.893 3 0l3 3',
  rectangle: 'M4 6a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z',
  highlighter: 'M3 19h4l10.5 -10.5a2.828 2.828 0 1 0 -4 -4l-10.5 10.5v4 M12.5 5.5l4 4 M4.5 13.5l4 4 M21 15v4h-8l4 -4z',
  more: 'M6 15l6 -6l6 6',
  undo: 'M9 14l-4 -4l4 -4 M5 10h11a4 4 0 1 1 0 8h-1',
  redo: 'M15 14l4 -4l-4 -4 M19 10h-11a4 4 0 1 0 0 8h1',
  trash: 'M4 7l16 0 M10 11l0 6 M14 11l0 6 M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12 M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3',
  duplicate: 'M8 10a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2z M16 8v-2a2 2 0 0 0 -2 -2h-8a2 2 0 0 0 -2 2v8a2 2 0 0 0 2 2h2',
  dots: 'M11.1 5a.9 .9 0 1 0 1.8 0a.9 .9 0 1 0 -1.8 0 M11.1 12a.9 .9 0 1 0 1.8 0a.9 .9 0 1 0 -1.8 0 M11.1 19a.9 .9 0 1 0 1.8 0a.9 .9 0 1 0 -1.8 0',
} as const
type IconName = keyof typeof ICONS

const TOOL_ICONS: IconName[] = ['select', 'hand', 'draw', 'eraser', 'arrow', 'text', 'note', 'image', 'rectangle', 'more']
const ACTION_ICONS: IconName[] = ['undo', 'redo', 'trash', 'duplicate', 'dots']

/** A tool an animation can show as active. */
export type ToolName = 'select' | 'hand' | 'draw' | 'eraser' | 'arrow' | 'text' | 'note' | 'image' | 'rectangle' | 'highlighter'
/** A button in the action bar, left to right. */
export type ActionName = 'undo' | 'redo' | 'trash' | 'duplicate' | 'more'
const ACTION_NAMES: ActionName[] = ['undo', 'redo', 'trash', 'duplicate', 'more']

/** What the toolbar shows: the active tool, and an action button being pressed. */
export interface CanvasUiState {
  tool?: ToolName
  pressed?: ActionName | null
}

/**
 * The toolbar's icons and which one is active. A tool that isn't in the toolbar's usual set
 * (the highlighter) takes the last tool slot while it is chosen, as tldraw does.
 */
export function toolbarSlots(tool: ToolName): { icons: IconName[]; active: number } {
  const icons = [...TOOL_ICONS]
  let active = icons.indexOf(tool)
  if (active < 0) {
    active = icons.length - 2
    icons[active] = tool
  }
  return { icons, active }
}

/** Where an action button sits, in frame coordinates. */
export function actionButton(W: number, H: number, name: ActionName): Rect {
  return canvasUiLayout(W, H).actionButtons[ACTION_NAMES.indexOf(name)]
}

const COLORS = {
  light: { panel: '#ffffff', shadow: 'rgba(0, 0, 0, 0.14)', edge: 'rgba(0, 0, 0, 0.06)', icon: '#2d2d2d', actions: '#f0f0f2', disabled: '#c2c2c8' },
  dark: { panel: '#212124', shadow: 'rgba(0, 0, 0, 0.55)', edge: 'rgba(255, 255, 255, 0.06)', icon: '#e2e2e4', actions: '#19191b', disabled: '#56565b' },
}
const SELECTED = '#4a87ee'

// Path2D is made on first use, so this module can be imported where it doesn't exist (unit tests).
const paths = new Map<IconName, Path2D>()
function iconPath(name: IconName): Path2D {
  let p = paths.get(name)
  if (!p) {
    p = new Path2D(ICONS[name])
    paths.set(name, p)
  }
  return p
}

function drawIcon(ctx: CanvasRenderingContext2D, name: IconName, box: Rect, size: number, color: string) {
  ctx.save()
  ctx.translate(box.x + (box.w - size) / 2, box.y + (box.h - size) / 2)
  ctx.scale(size / 24, size / 24)
  ctx.strokeStyle = color
  ctx.lineWidth = 2
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.stroke(iconPath(name))
  ctx.restore()
}

export function drawCanvasUi(ctx: CanvasRenderingContext2D, W: number, H: number, theme: Theme, state: CanvasUiState = {}) {
  const S = Math.min(W, H)
  const L = canvasUiLayout(W, H)
  const c = COLORS[theme.name]
  const r = TOOLBAR.radius * S
  ctx.save()

  // The action bar sits on top of the toolbar like a tab: rounded at the top only.
  ctx.fillStyle = c.actions
  ctx.beginPath()
  ctx.roundRect(L.actions.x, L.actions.y, L.actions.w, L.actions.h + r, [r, r, 0, 0])
  ctx.fill()
  if (state.pressed) {
    const b = L.actionButtons[ACTION_NAMES.indexOf(state.pressed)]
    ctx.fillStyle = theme.name === 'dark' ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.09)'
    ctx.beginPath()
    ctx.roundRect(b.x, b.y, b.w, b.h, 0.0075 * S)
    ctx.fill()
  }
  ACTION_ICONS.forEach((name, i) => drawIcon(ctx, name, L.actionButtons[i], ACTIONS.icon * S, name === 'redo' ? c.disabled : c.icon))

  // Toolbar panel with a soft shadow, as tldraw draws its menus.
  ctx.save()
  ctx.shadowColor = c.shadow
  ctx.shadowBlur = 0.014 * S
  ctx.shadowOffsetY = 0.002 * S
  ctx.fillStyle = c.panel
  ctx.beginPath()
  ctx.roundRect(L.toolbar.x, L.toolbar.y, L.toolbar.w, L.toolbar.h, r)
  ctx.fill()
  ctx.restore()
  ctx.strokeStyle = c.edge
  ctx.lineWidth = Math.max(1, 0.0008 * S)
  ctx.stroke()

  // The active tool, select unless an animation says otherwise.
  const { icons, active } = toolbarSlots(state.tool ?? 'select')
  const sel = L.tools[active]
  ctx.fillStyle = SELECTED
  ctx.beginPath()
  ctx.roundRect(sel.x, sel.y, sel.w, sel.h, 0.0075 * S)
  ctx.fill()
  icons.forEach((name, i) => drawIcon(ctx, name, L.tools[i], TOOLBAR.icon * S, i === active ? '#ffffff' : c.icon))

  ctx.restore()
}
