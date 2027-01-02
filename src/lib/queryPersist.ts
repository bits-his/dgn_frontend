import type { Query } from '@tanstack/react-query'
import { queryClient } from '@/lib/queryClient'

const DB_NAME = 'dgn-query-cache'
const STORE = 'kv'
const KEY = 'queries'
const MAX_AGE_MS = 12 * 60 * 60 * 1000
const MAX_QUERY_CHARS = 400_000

type PersistedQuery = {
  queryKey: unknown[]
  data: unknown
  dataUpdatedAt: number
}

type PersistedCache = {
  savedAt: number
  orgId: string
  queries: PersistedQuery[]
}

function activeOrgId() {
  return localStorage.getItem('dgn_active_org_id') || ''
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) {
        req.result.createObjectStore(STORE)
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function idbGet(): Promise<PersistedCache | null> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const req = tx.objectStore(STORE).get(KEY)
    req.onsuccess = () => resolve((req.result as PersistedCache) || null)
    req.onerror = () => reject(req.error)
  })
}

async function idbSet(value: PersistedCache | null) {
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    if (value) tx.objectStore(STORE).put(value, KEY)
    else tx.objectStore(STORE).delete(KEY)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

function shouldPersist(query: Query) {
  if (query.state.status !== 'success' || query.state.data === undefined) return false
  try {
    return JSON.stringify(query.state.data).length <= MAX_QUERY_CHARS
  } catch {
    return false
  }
}

async function saveNow() {
  const queries: PersistedQuery[] = []
  for (const query of queryClient.getQueryCache().getAll()) {
    if (!shouldPersist(query)) continue
    queries.push({
      queryKey: query.queryKey as unknown[],
      data: query.state.data,
      dataUpdatedAt: query.state.dataUpdatedAt,
    })
  }
  if (!queries.length) {
    return
  }
  await idbSet({
    savedAt: Date.now(),
    orgId: activeOrgId(),
    queries,
  })
}

export async function restoreQueryCache() {
  if (typeof indexedDB === 'undefined') return
  try {
    const saved = await idbGet()
    if (!saved?.queries?.length) return
    if (Date.now() - saved.savedAt > MAX_AGE_MS) {
      await idbSet(null)
      return
    }
    if (saved.orgId && activeOrgId() && saved.orgId !== activeOrgId()) {
      await idbSet(null)
      return
    }
    for (const row of saved.queries) {
      queryClient.setQueryData(row.queryKey, row.data, { updatedAt: row.dataUpdatedAt })
    }
  } catch {
    // Persistence is best-effort; the app still works from the network.
  }
}

export function startQueryCachePersistence() {
  if (typeof indexedDB === 'undefined') return
  let timer: number | null = null
  const schedule = () => {
    if (timer != null) window.clearTimeout(timer)
    timer = window.setTimeout(() => {
      timer = null
      void saveNow().catch(() => undefined)
    }, 400)
  }
  queryClient.getQueryCache().subscribe(schedule)
  window.addEventListener('pagehide', () => {
    void saveNow().catch(() => undefined)
  })
  // Phones routinely kill a backgrounded PWA without ever firing pagehide,
  // so snapshot the cache the moment the app goes to the background too.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      void saveNow().catch(() => undefined)
    }
  })
}

export async function clearPersistedQueryCache() {
  try {
    await idbSet(null)
  } catch {
    // ignore
  }
}
