import { createProject, listProjects, putLogo, updateProject } from './db'
import { renderThumbnail } from './export'
import { prepareLogo } from './logo'
import { loadSampleLogo, SAMPLE_LOGOS } from './samples'
import { migrateSettings } from './settings'
import { DEFAULT_SETTINGS, type Settings } from './types'

/**
 * Example announcements made the first time someone opens the app (2 Dec 2026), one for each
 * motion, so there's something to watch and open straight away instead of an empty page. Between
 * them they show a handwritten note, a plain caption, no caption and a dark canvas (Aries' logo
 * is white). Listed in this order on the dashboard.
 */
export const EXAMPLES: { fileName: string; settings: Partial<Settings> }[] = [
  { fileName: 'replit.svg', settings: { animation: 'dragged', captionText: 'Welcome, Replit', captionStyle: 'handwritten' } },
  { fileName: 'runway.svg', settings: { animation: 'highlighter', captionText: 'Welcome to tldraw, Runway' } },
  { fileName: 'aries.svg', settings: { animation: 'zoom', captionText: 'Aries builds on tldraw' } },
  { fileName: 'luma-ai.svg', settings: { animation: 'plotter' } },
]

/** Set once the examples have been offered, so deleting them doesn't bring them back. */
const OFFERED = 'logo-loops:examples-offered'

function offeredBefore(): boolean {
  try {
    return localStorage.getItem(OFFERED) === '1'
  } catch {
    return false
  }
}

function markOffered() {
  try {
    localStorage.setItem(OFFERED, '1')
  } catch {
    // Without storage, the examples are only added while there are no announcements.
  }
}

async function addExamples(): Promise<number> {
  if (offeredBefore()) return 0
  const existing = await listProjects()
  markOffered()
  if (existing.length) return 0
  let added = 0
  // Made last to first, so the first is the most recent and leads the list.
  for (const example of [...EXAMPLES].reverse()) {
    const sample = SAMPLE_LOGOS.find((s) => s.fileName === example.fileName)
    if (!sample) continue
    try {
      const file = await loadSampleLogo(sample)
      const logo = await prepareLogo(file)
      const project = await createProject(sample.name)
      const settings = migrateSettings({ ...DEFAULT_SETTINGS, ...example.settings })
      await putLogo(project.id, file)
      // The thumbnail's cursor tag falls back to the name, as in the editor.
      const thumbnail = await renderThumbnail({ ...settings, customerName: sample.name }, logo)
      await updateProject(project.id, { settings, logoName: file.name, thumbnail })
      added++
    } catch {
      // A missing example is no loss; carry on with the rest.
    }
  }
  return added
}

let adding: Promise<number> | null = null

/**
 * Adds the examples on the very first visit, when there are no announcements yet. Safe to call
 * more than once (React runs effects twice in development): it only ever runs once per page.
 * Resolves to how many were added.
 */
export function addExamplesOnFirstVisit(): Promise<number> {
  adding ??= addExamples()
  return adding
}
