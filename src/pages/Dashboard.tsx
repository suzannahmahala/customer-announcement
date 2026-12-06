import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Dots, Plus } from '../components/icons'
import { LivePreview } from '../components/LivePreview'
import { NEW_NAME } from '../components/editor/TopBar'
import { NO_HOVER, useMediaQuery } from '../components/useMediaQuery'
import { useWidth } from '../components/useWidth'
import { createProject, deleteProject, duplicateProject, getLogo, listProjects, restoreProject } from '../lib/db'
import { addExamplesOnFirstVisit } from '../lib/examples'
import { prepareLogo, type PreparedLogo } from '../lib/logo'
import { getFormat, type ProjectRecord } from '../lib/types'

/** Search only helps once the list is long. */
const SEARCH_FROM = 13
const UNDO_MS = 6000

export function Dashboard() {
  const navigate = useNavigate()
  const [projects, setProjects] = useState<ProjectRecord[] | null>(null)
  const [query, setQuery] = useState('')
  const [deleted, setDeleted] = useState<{ project: ProjectRecord; logo: Blob | undefined } | null>(null)

  const refresh = useCallback(() => {
    listProjects().then(setProjects)
  }, [])
  // On the very first visit, a few examples are added before the list is shown.
  useEffect(() => {
    addExamplesOnFirstVisit()
      .catch(() => 0)
      .then(refresh)
  }, [refresh])

  const create = async () => {
    const p = await createProject(NEW_NAME)
    navigate(`/p/${p.id}`)
  }

  const remove = async (project: ProjectRecord) => {
    const logo = await getLogo(project.id)
    await deleteProject(project.id)
    setDeleted({ project, logo })
    refresh()
  }

  const undo = async () => {
    if (!deleted) return
    await restoreProject(deleted.project, deleted.logo)
    setDeleted(null)
    refresh()
  }

  // The toast waits while the pointer or focus is on it, so there's always time to reach Undo.
  const [holdToast, setHoldToast] = useState(false)
  const undoRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!deleted) return
    undoRef.current?.focus()
  }, [deleted])
  useEffect(() => {
    if (!deleted || holdToast) return
    const t = setTimeout(() => setDeleted(null), UNDO_MS)
    return () => clearTimeout(t)
  }, [deleted, holdToast])

  const searching = Boolean(projects && projects.length >= SEARCH_FROM)
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!projects || !q || !searching) return projects
    return projects.filter((p) => p.name.toLowerCase().includes(q))
  }, [projects, query, searching])

  return (
    <div className="dashboard">
      <header className="dash-top">
        <div className="brand">
          <b>tldraw</b>
          <span>Announcements</span>
        </div>
        <button className="btn-dark" onClick={create}>
          New announcement
        </button>
      </header>

      <main className="dash">
        <div className="dash-heading">
          <h1>Announcements</h1>
          <p className="dash-phone-note">You can watch them here. To make or edit one, use a computer.</p>
          {searching && (
            <input className="input search" type="search" placeholder="Search" aria-label="Search announcements" value={query} onChange={(e) => setQuery(e.target.value)} />
          )}
        </div>

        {projects === null ? null : projects.length === 0 ? (
          <div className="dash-empty">
            <h2>No announcements yet</h2>
            <p>Drop in a customer's logo and get an 8-second looping video for X and LinkedIn.</p>
            <button className="btn-dark" onClick={create}>
              New announcement
            </button>
          </div>
        ) : (
          <div className="cards">
            <button className="card new-card" onClick={create}>
              <span className="im">
                <span className="new-inner">
                  <span className="new-plus" aria-hidden>
                    <Plus size={20} />
                  </span>
                  New announcement
                </span>
              </span>
            </button>
            {filtered!.map((p) => (
              <Card
                key={p.id}
                project={p}
                onDuplicate={async () => {
                  await duplicateProject(p.id)
                  refresh()
                }}
                onDelete={() => remove(p)}
              />
            ))}
            {filtered!.length === 0 && <p className="muted no-match">No announcements match “{query}”.</p>}
          </div>
        )}
      </main>

      {deleted && (
        <div
          className="toast"
          role="status"
          onPointerEnter={() => setHoldToast(true)}
          onPointerLeave={() => setHoldToast(false)}
          onFocus={() => setHoldToast(true)}
          onBlur={() => setHoldToast(false)}
        >
          Deleted {deleted.project.name}
          <button ref={undoRef} onClick={undo}>
            Undo
          </button>
        </div>
      )}
    </div>
  )
}

/**
 * One announcement: its still, named by the customer. Hovering or focusing it plays the loop
 * (the logo is loaded the first time) and shows a menu.
 */
function Card({ project, onDuplicate, onDelete }: { project: ProjectRecord; onDuplicate: () => void; onDelete: () => void }) {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null)
  const [active, setActive] = useState(false)
  const [logo, setLogo] = useState<PreparedLogo | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const imRef = useRef<HTMLSpanElement>(null)
  const width = useWidth(imRef)
  const loading = useRef(false)
  const hovered = useRef(false)
  // Touch screens have no hover, so every card plays while it's on screen.
  const noHover = useMediaQuery(NO_HOVER)

  useEffect(() => {
    if (!project.thumbnail) return
    const url = URL.createObjectURL(project.thumbnail)
    setThumbUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [project.thumbnail])

  const wake = () => {
    setActive(true)
    if (logo || loading.current) return
    loading.current = true
    getLogo(project.id)
      .then((blob) => (blob ? prepareLogo(blob) : null))
      .then((l) => l && setLogo(l))
      .catch(() => {})
  }

  useEffect(() => {
    if (noHover) wake()
    // `wake` only loads the logo once; run again only if hover becomes unavailable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noHover])

  useEffect(() => {
    if (!menuOpen) {
      if (!noHover && !hovered.current && !document.activeElement?.closest('.card.active')) setActive(false)
      return
    }
    const close = () => setMenuOpen(false)
    window.addEventListener('click', close)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('click', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [menuOpen, noHover])

  // The dashboard plays the landscape loop, as the stills are landscape.
  const settings = useMemo(() => ({ ...project.settings, customerName: project.settings.customerName.trim() || project.name }), [project])
  const frame = getFormat('landscape')

  return (
    <div
      className={`card${active ? ' active' : ''}`}
      onPointerEnter={() => {
        hovered.current = true
        wake()
      }}
      onPointerLeave={() => {
        hovered.current = false
        if (!menuOpen && !noHover) setActive(false)
      }}
      onFocus={wake}
      onBlur={(e) => !noHover && !e.currentTarget.contains(e.relatedTarget as Node) && setActive(false)}
    >
      <Link to={`/p/${project.id}`} className="card-link">
        <span className="im" ref={imRef}>
          {thumbUrl ? <img src={thumbUrl} alt="" /> : <span className="thumb-empty">No logo yet</span>}
          {active && logo && width > 0 && (
            <span className="im-live">
              <LivePreview settings={settings} logo={logo} frame={frame} width={width} />
            </span>
          )}
        </span>
        <span className="card-meta">
          <b title={project.name}>{project.name}</b>
          <span>{formatDate(project.updatedAt)}</span>
        </span>
      </Link>
      <div className="card-menu">
        <button
          className="menu-button"
          aria-label={`More actions for ${project.name}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={(e) => {
            e.stopPropagation()
            setMenuOpen((v) => !v)
          }}
        >
          <Dots size={14} />
        </button>
        {menuOpen && (
          <div className="menu" role="menu" onClick={(e) => e.stopPropagation()}>
            <button
              role="menuitem"
              onClick={() => {
                setMenuOpen(false)
                onDuplicate()
              }}
            >
              Duplicate
            </button>
            <button
              role="menuitem"
              className="danger"
              onClick={() => {
                setMenuOpen(false)
                onDelete()
              }}
            >
              Delete
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function formatDate(ts: number): string {
  const diff = Date.now() - ts
  const minute = 60_000
  if (diff < minute) return 'Just now'
  if (diff < 60 * minute) return `${Math.floor(diff / minute)} min ago`
  if (diff < 24 * 60 * minute) return `${Math.floor(diff / (60 * minute))} h ago`
  if (diff < 48 * 60 * minute) return 'Yesterday'
  return new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}
