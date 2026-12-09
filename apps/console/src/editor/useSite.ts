import { useCallback, useEffect, useRef, useState } from 'react'
import { changedFields, type TreeConfig } from '@tree/config'
import { api, ApiError } from '../api'

// The draft lives here (ARCHITECTURE §16.3): edits apply locally at once, then a debounced PUT saves them
// with the revision we last saw. A 409 means another tab saved first: we load its version instead of overwriting it.

export interface Site {
  subdomain: string
  url: string
  status: 'live' | 'taken_down'
  draft: TreeConfig
  published: TreeConfig | null
  publishedAt: string | null
  revision: number
  hasPassword: boolean
  storage: { used: number; limit: number; photos: number; audio: number }
}

export type SaveState = 'saved' | 'pending' | 'saving' | 'error'

const SAVE_DELAY = 700

export function useSite(onConflict: () => void, onUnauthorized: () => void) {
  const [site, setSite] = useState<Site | null>(null)
  const [draft, setDraft] = useState<TreeConfig | null>(null)
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const revision = useRef(0)
  const latest = useRef<TreeConfig | null>(null)
  const dirty = useRef(false)
  const inflight = useRef<Promise<void> | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const afterSave = useRef<(() => void)[]>([])
  const saveStateRef = useRef(saveState)
  saveStateRef.current = saveState

  const load = useCallback(async () => {
    try {
      const next = await api<Site>('/api/site')
      revision.current = next.revision
      latest.current = next.draft
      dirty.current = false
      setSite(next)
      setDraft(next.draft)
      setSaveState('saved')
      return next
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) onUnauthorized()
      throw err
    }
  }, [])

  useEffect(() => {
    load().catch(() => {})
  }, [])

  const save = useCallback(async (): Promise<void> => {
    if (inflight.current) {
      await inflight.current
      return dirty.current ? save() : undefined
    }
    if (!dirty.current || !latest.current) return
    const config = latest.current
    dirty.current = false
    setSaveState('saving')
    const run = (async () => {
      try {
        const res = await api<{ revision: number }>('/api/site/draft', { method: 'PUT', json: { config, revision: revision.current } })
        revision.current = res.revision
        setSite(s => (s ? { ...s, draft: config, revision: res.revision } : s))
        if (!dirty.current) setSaveState('saved')
        for (const fn of afterSave.current.splice(0)) fn()
      } catch (err) {
        if (err instanceof ApiError && err.code === 'draft_conflict') {
          await load()
          onConflict()
          return
        }
        if (err instanceof ApiError && err.status === 401) return onUnauthorized()
        dirty.current = true
        setSaveState('error')
        throw err
      }
    })()
    inflight.current = run
    try {
      await run
    } finally {
      inflight.current = null
    }
    if (dirty.current && saveStateRef.current !== 'error') return save()
  }, [load])

  /** Apply an edit locally and schedule a save. */
  const edit = useCallback((update: (config: TreeConfig) => TreeConfig) => {
    if (!latest.current) return
    const next = update(latest.current)
    latest.current = next
    dirty.current = true
    setDraft(next)
    setSaveState('pending')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => save().catch(() => {}), SAVE_DELAY)
  }, [save])

  /** Save now (before publishing, or on retry). */
  const flush = useCallback(async () => {
    clearTimeout(timer.current)
    await save()
  }, [save])

  /** Run fn once the current edits are on the server (e.g. deleting a file the draft no longer uses). */
  const whenSaved = useCallback((fn: () => void) => {
    if (!dirty.current && !inflight.current) fn()
    else afterSave.current.push(fn)
  }, [])

  // Don't lose an edit made in the last moment before closing the tab.
  useEffect(() => {
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (!dirty.current && !inflight.current) return
      save().catch(() => {})
      e.preventDefault()
    }
    window.addEventListener('beforeunload', beforeUnload)
    return () => window.removeEventListener('beforeunload', beforeUnload)
  }, [save])

  const unpublished = draft && site?.published ? changedFields(draft, site.published).length : null

  return { site, setSite, draft, edit, flush, whenSaved, saveState, load, revision, unpublished }
}
