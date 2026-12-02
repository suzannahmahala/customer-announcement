import { openDB, type DBSchema } from 'idb'
import { migrateSettings } from './settings'
import { DEFAULT_SETTINGS, type ProjectRecord, type Settings } from './types'

interface Schema extends DBSchema {
  projects: { key: string; value: ProjectRecord }
  logos: { key: string; value: Blob }
}

const dbPromise = openDB<Schema>('logo-loops', 1, {
  upgrade(db) {
    db.createObjectStore('projects', { keyPath: 'id' })
    db.createObjectStore('logos')
  },
})

export async function listProjects(): Promise<ProjectRecord[]> {
  const db = await dbPromise
  const all = await db.getAll('projects')
  // Bring settings saved by earlier versions up to date, so the dashboard shows current names.
  return all.map((p) => ({ ...p, settings: migrateSettings(p.settings) })).sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function getProject(id: string): Promise<ProjectRecord | undefined> {
  const db = await dbPromise
  const p = await db.get('projects', id)
  if (!p) return undefined
  // Bring settings saved by earlier versions up to date.
  return { ...p, settings: migrateSettings(p.settings) }
}

export async function createProject(name: string): Promise<ProjectRecord> {
  const now = Date.now()
  const project: ProjectRecord = {
    id: crypto.randomUUID(),
    name: name.trim() || 'Untitled',
    createdAt: now,
    updatedAt: now,
    settings: { ...DEFAULT_SETTINGS },
    logoName: null,
    thumbnail: null,
  }
  const db = await dbPromise
  await db.put('projects', project)
  return project
}

export async function updateProject(
  id: string,
  patch: Partial<Omit<ProjectRecord, 'id' | 'settings'>> & { settings?: Settings },
): Promise<void> {
  const db = await dbPromise
  const tx = db.transaction('projects', 'readwrite')
  const existing = await tx.store.get(id)
  if (!existing) return
  await tx.store.put({ ...existing, ...patch, updatedAt: Date.now() })
  await tx.done
}

export async function deleteProject(id: string): Promise<void> {
  const db = await dbPromise
  const tx = db.transaction(['projects', 'logos'], 'readwrite')
  await tx.objectStore('projects').delete(id)
  await tx.objectStore('logos').delete(id)
  await tx.done
}

/** Puts back a deleted announcement exactly as it was, with its logo (for Undo). */
export async function restoreProject(project: ProjectRecord, logo: Blob | undefined): Promise<void> {
  const db = await dbPromise
  const tx = db.transaction(['projects', 'logos'], 'readwrite')
  await tx.objectStore('projects').put(project)
  if (logo) await tx.objectStore('logos').put(logo, project.id)
  await tx.done
}

export async function duplicateProject(id: string): Promise<ProjectRecord | undefined> {
  const db = await dbPromise
  const source = await db.get('projects', id)
  if (!source) return undefined
  const logo = await db.get('logos', id)
  const now = Date.now()
  const copy: ProjectRecord = {
    ...source,
    id: crypto.randomUUID(),
    name: `${source.name} copy`,
    createdAt: now,
    updatedAt: now,
  }
  const tx = db.transaction(['projects', 'logos'], 'readwrite')
  await tx.objectStore('projects').put(copy)
  if (logo) await tx.objectStore('logos').put(logo, copy.id)
  await tx.done
  return copy
}

export async function getLogo(id: string): Promise<Blob | undefined> {
  const db = await dbPromise
  return db.get('logos', id)
}

export async function putLogo(id: string, blob: Blob): Promise<void> {
  const db = await dbPromise
  await db.put('logos', blob, id)
}
