import { useState, type ReactNode } from 'react'
import { ChevronDown } from '../icons'

/**
 * The chosen motion's own options, folded away under its tiles and named after it ("Settings
 * for Zoom") so the connection is plain. Settings for the whole video
 * are elsewhere: the frame's look above the preview, logo size with the logo, caption
 * position with the caption.
 */
export function MoreSettings({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="more">
      <button className="more-toggle" aria-expanded={open} aria-controls="more-body" onClick={() => setOpen((o) => !o)}>
        {label}
        <ChevronDown />
      </button>
      {open && (
        <div className="more-body" id="more-body">
          {children}
        </div>
      )}
    </div>
  )
}
