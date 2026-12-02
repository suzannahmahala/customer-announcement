import type { AnimationId } from './animations'
import type { CaptionPosition, CaptionStyle, NoteColor } from './animations/caption'
import type { Params } from './animations/kit'

export const LOOP_SECONDS = 8
export const FPS = 30
export const FRAME_COUNT = LOOP_SECONDS * FPS

/** `auto` picks whichever canvas the logo reads best on. */
export type CanvasTheme = 'auto' | 'light' | 'dark'

export interface Settings {
  animation: AnimationId
  /** Settings someone changed, per animation. Anything missing uses the animation's default. */
  animationParams: Partial<Record<AnimationId, Params>>
  /** Show tldraw's toolbar over the canvas, as in tldraw's own customer posts. */
  canvasUi: boolean
  /** Multiplier on the automatic logo size, 0.7 – 1.3. */
  logoSize: number
  theme: CanvasTheme
  /** Shown on the customer’s cursor name tag. Empty means use the video name. */
  customerName: string
  /** Optional line of text under or over the logo. Empty means none. Its size follows its length. */
  captionText: string
  captionPosition: CaptionPosition
  /** Plain text, or a handwritten note with an arrow to the logo. */
  captionStyle: CaptionStyle
  /** Colour of a handwritten note. */
  captionColor: NoteColor
  formats: string[]
  /** What Export makes: MP4 videos, or GIFs (half size) for places a video won't play. */
  fileType: FileType
  previewFormat: string
}

export type FileType = 'mp4' | 'gif'

export const CAPTION_MAX_LENGTH = 60
export const NAME_MAX_LENGTH = 24

export interface Format {
  id: string
  label: string
  ratio: string
  width: number
  height: number
  use: string
}

export const FORMATS: Format[] = [
  { id: 'landscape', label: 'Landscape', ratio: '16:9', width: 1920, height: 1080, use: 'X, LinkedIn, YouTube' },
  { id: 'square', label: 'Square', ratio: '1:1', width: 1080, height: 1080, use: 'X, LinkedIn, Instagram feed' },
  { id: 'classic', label: 'Classic', ratio: '4:3', width: 1440, height: 1080, use: 'Slides, web embeds' },
  { id: 'portrait', label: 'Portrait', ratio: '4:5', width: 1080, height: 1350, use: 'Instagram & LinkedIn feed' },
  { id: 'vertical', label: 'Vertical', ratio: '9:16', width: 1080, height: 1920, use: 'Stories, Reels, Shorts' },
]

export function getFormat(id: string): Format {
  return FORMATS.find((f) => f.id === id) ?? FORMATS[0]
}

export const DEFAULT_SETTINGS: Settings = {
  animation: 'dragged',
  animationParams: {},
  canvasUi: true,
  logoSize: 1,
  theme: 'auto',
  customerName: '',
  captionText: '',
  captionPosition: 'below',
  captionStyle: 'plain',
  captionColor: 'blue',
  formats: ['landscape', 'square', 'classic'],
  fileType: 'mp4',
  previewFormat: 'landscape',
}

export interface ProjectRecord {
  id: string
  name: string
  createdAt: number
  updatedAt: number
  settings: Settings
  logoName: string | null
  thumbnail: Blob | null
}
