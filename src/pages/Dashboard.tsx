import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { NewProjectDialog } from '../components/NewProjectDialog'
import { deleteProject, duplicateProject, listProjects } from '../lib/db'
import { animationLabel } from '../lib/settings'
import { getFormat, type ProjectRecord } from '../lib/types'

export function Dashboard() {
  const [projects, setProjects] = useState<ProjectRecord[] | null>(null)
  const [creating, setCreating] = useState(false)
  const [query, setQuery] = useState('')

  const refresh = useCallback(() => {
    listProjects().then(setProjects)
  }, [])

  useEffect(refresh, [refresh])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!projects || !q) return projects
    return projects.filter((p) => p.name.toLowerCase().includes(q))
  }, [projects, query])

  return (
    <div className="dashboard">
      <header className="topbar">
        <div className="brand">Logo Loops</div>
        <button className="button primary" onClick={() => setCreating(true)}>
          New video
        </button>
      </header>

      <main className="dashboard-main">
        <div className="dashboard-heading">
          <h1>Videos</h1>
          {projects && projects.length > 0 && (
            <input
              className="input search"
              type="search"
              placeholder="Search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          )}
        </div>

        {projects === null ? null : projects.length === 0 ? (
          <div className="empty">
            <h2>No videos yet</h2>
            <p>Upload a customer's logo and turn it into an 8-second looping video for social.</p>
            <button className="button primary" onClick={() => setCreating(true)}>
              Create your first video
            </button>
          </div>
        ) : (
          <div className="grid">
            <button className="card new-card" onClick={() => setCreating(true)}>
              <span className="new-card-plus">+</span>
              <span>New video</span>
            </button>
            {filtered!.map((p) => (
              <ProjectCard key={p.id} project={p} onChange={refresh} />
            ))}
          </div>
        )}
      </main>

      {creating && <NewProjectDialog onClose={() => setCreating(false)} />}
    </div>
  )
}

function ProjectCard({ project, onChange }: { project: ProjectRecord; onChange: () => void }) {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    if (!project.thumbnail) return
    const url = URL.createObjectURL(project.thumbnail)
    setThumbUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [project.thumbnail])

  useEffect(() => {
    if (!menuOpen) return
    const close = () => setMenuOpen(false)
    window.addEventListener('click', close)
    return () => window.removeEventListener('click', close)
  }, [menuOpen])

  const formats = project.settings.formats.map((id) => getFormat(id).ratio)
  const uniqueRatios = [...new Set(formats)]

  return (
    <div className="card project-card">
      <Link to={`/p/${project.id}`} className="card-link">
        <div className="thumb">
          {thumbUrl ? <img src={thumbUrl} alt="" /> : <span className="thumb-empty">No logo yet</span>}
        </div>
        <div className="card-meta">
          <div className="card-title" title={project.name}>
            {project.name}
          </div>
          <div className="card-sub">
            {animationLabel(project.settings.animation)} · Edited {formatDate(project.updatedAt)}
            {uniqueRatios.length > 0 && <> · {uniqueRatios.join(', ')}</>}
          </div>
        </div>
      </Link>
      <div className="card-menu">
        <button
          className="icon-button"
          aria-label="More actions"
          onClick={(e) => {
            e.stopPropagation()
            setMenuOpen((v) => !v)
          }}
        >
          ⋯
        </button>
        {menuOpen && (
          <div className="menu" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={async () => {
                setMenuOpen(false)
                await duplicateProject(project.id)
                onChange()
              }}
            >
              Duplicate
            </button>
            <button
              className="danger"
              onClick={async () => {
                setMenuOpen(false)
                if (!window.confirm(`Delete “${project.name}”? This can't be undone.`)) return
                await deleteProject(project.id)
                onChange()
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
  if (diff < minute) return 'just now'
  if (diff < 60 * minute) return `${Math.floor(diff / minute)}m ago`
  if (diff < 24 * 60 * minute) return `${Math.floor(diff / (60 * minute))}h ago`
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}
