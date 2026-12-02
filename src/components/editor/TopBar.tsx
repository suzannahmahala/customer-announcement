import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Check } from '../icons'

export type SaveState = 'saved' | 'saving' | 'error'

export const NEW_NAME = 'New announcement'

/**
 * Back to the list, the announcement's name (edited in place: Enter or leaving the field keeps
 * it, Escape undoes it), a quiet save status, and whatever the export control is.
 */
export function TopBar({ name, onName, saveState, children }: { name: string; onName: (v: string) => void; saveState: SaveState; children: ReactNode }) {
  const [draft, setDraft] = useState(name)
  useEffect(() => setDraft(name), [name])
  const commit = () => {
    const v = draft.trim()
    if (v && v !== name) onName(v)
    else setDraft(name)
  }
  return (
    <header className="topbar">
      <Link to="/" className="back">
        <ArrowLeft />
        Announcements
      </Link>
      <input
        className={`name-edit${name === NEW_NAME ? ' placeholder' : ''}`}
        value={draft}
        maxLength={80}
        aria-label="Announcement name"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') {
            setDraft(name)
            requestAnimationFrame(() => (e.target as HTMLInputElement).blur())
          }
        }}
      />
      <div className="topbar-right">
        <span className={`save-state ${saveState}`} aria-live="polite">
          {saveState === 'saving' ? (
            'Saving…'
          ) : saveState === 'error' ? (
            'Not saved'
          ) : (
            <>
              <Check size={14} />
              Saved
            </>
          )}
        </span>
        {children}
      </div>
    </header>
  )
}
