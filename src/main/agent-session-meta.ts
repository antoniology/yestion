// ---------------------------------------------------------------------------
// Agent session housekeeping.
//
// Conversations started while a private (encrypted) workspace is unlocked are
// written as plain pi session files under userData/agent/sessions — outside the
// vault. To keep that from lingering, private-workspace sessions are removed
// 24 hours after their last use unless the user marks the session permanent.
// Public-workspace sessions are untouched.
// ---------------------------------------------------------------------------
import { app } from 'electron'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { sessionsDir } from './providers'
import { settingsStore, type WorkspaceEntry } from './store'
import { currentVault, vaultWorkDir } from './vault'

export const PRIVATE_SESSION_TTL_MS = 24 * 60 * 60 * 1000

export interface AgentSessionMeta {
  /** Never auto-delete this session. */
  permanent?: boolean
  /** Owner is a private (encrypted) workspace. */
  private?: boolean
  /** Epoch ms of the last time the session was opened, attached or prompted. */
  lastUsed?: number
}

type MetaMap = Record<string, AgentSessionMeta>

function metaPath(): string {
  return join(app.getPath('userData'), 'agent', 'session-meta.json')
}

function keyOf(sessionPath: string): string {
  return sessionPath.replace(/\\/g, '/')
}

let metaQueue: Promise<unknown> = Promise.resolve()

async function readMeta(): Promise<MetaMap> {
  try {
    const raw = await fs.readFile(metaPath(), 'utf-8')
    const parsed = JSON.parse(raw) as unknown
    return parsed && typeof parsed === 'object' ? (parsed as MetaMap) : {}
  } catch {
    return {}
  }
}

async function writeMeta(map: MetaMap): Promise<void> {
  const file = metaPath()
  await fs.mkdir(join(file, '..'), { recursive: true })
  const tmp = `${file}.tmp`
  await fs.writeFile(tmp, JSON.stringify(map, null, 2), { encoding: 'utf-8', mode: 0o600 })
  await fs.rename(tmp, file)
}

/** Serialise read-modify-write so concurrent touches can't clobber each other. */
function withMeta<T>(fn: (map: MetaMap) => T | Promise<T>): Promise<T> {
  const run = metaQueue.then(async () => {
    const map = await readMeta()
    const result = await fn(map)
    await writeMeta(map)
    return result
  })
  metaQueue = run.catch(() => undefined)
  return run
}

/** Session directories that belong to private workspaces. Derived from the
 *  vault root the same way the live session directory is, so it still works
 *  when the vault is locked. */
async function privateSessionDirs(): Promise<string[]> {
  await settingsStore.ready()
  const roots = new Set<string>()
  const list = (settingsStore.get('workspaces') as WorkspaceEntry[] | undefined) ?? []
  for (const w of list) if (w.kind === 'private') roots.add(w.path)
  const active = currentVault()
  if (active) roots.add(active.root)
  const dirs: string[] = []
  for (const root of roots) {
    try {
      dirs.push(keyOf(sessionsDir(vaultWorkDir(root))).replace(/\/+$/, ''))
    } catch {
      /* ignore */
    }
  }
  return dirs
}

export async function isPrivateSessionPath(sessionPath: string): Promise<boolean> {
  const p = keyOf(sessionPath)
  for (const dir of await privateSessionDirs()) {
    if (p === dir || p.startsWith(dir + '/')) return true
  }
  return false
}

/** Record that a session was just used (opened, resumed, prompted). */
export async function touchAgentSession(
  sessionPath: string | null | undefined,
  opts: { isPrivate?: boolean } = {}
): Promise<AgentSessionMeta> {
  if (!sessionPath) return {}
  const key = keyOf(sessionPath)
  const privateByPath = opts.isPrivate ?? (await isPrivateSessionPath(sessionPath))
  return withMeta((map) => {
    const entry: AgentSessionMeta = { ...(map[key] ?? {}) }
    entry.lastUsed = Date.now()
    if (privateByPath) entry.private = true
    map[key] = entry
    return { ...entry }
  })
}

export async function getAgentSessionMeta(sessionPath: string): Promise<AgentSessionMeta> {
  await metaQueue.catch(() => undefined)
  const map = await readMeta()
  return { permanent: false, ...(map[keyOf(sessionPath)] ?? {}) }
}

export async function setAgentSessionPermanent(
  sessionPath: string,
  permanent: boolean
): Promise<AgentSessionMeta> {
  const key = keyOf(sessionPath)
  const privateByPath = await isPrivateSessionPath(sessionPath)
  return withMeta((map) => {
    const entry: AgentSessionMeta = { ...(map[key] ?? {}) }
    entry.permanent = permanent
    entry.lastUsed = Date.now()
    if (privateByPath) entry.private = true
    map[key] = entry
    return { ...entry }
  })
}

/**
 * Delete private-workspace sessions whose last use is older than 24 hours,
 * unless marked permanent. Returns the deleted paths (for logging/tests).
 */
export async function cleanupExpiredAgentSessions(
  protectedPaths: (string | null | undefined)[] = [],
  now = Date.now()
): Promise<string[]> {
  await settingsStore.ready()
  await metaQueue.catch(() => undefined)
  const map = await readMeta()
  const protectedSet = new Set(protectedPaths.filter((p): p is string => Boolean(p)).map(keyOf))
  const dirs = await privateSessionDirs()
  const candidates = new Set<string>()

  for (const dir of dirs) {
    try {
      const realDir = dir // keyOf form; filesystem accepts forward slashes on macOS
      for (const name of await fs.readdir(realDir)) {
        if (name.endsWith('.jsonl')) candidates.add(keyOf(join(realDir, name)))
      }
    } catch {
      /* vault has no sessions yet */
    }
  }
  for (const [key, meta] of Object.entries(map)) {
    if (meta?.private) candidates.add(key)
  }

  const deleted: string[] = []
  for (const key of candidates) {
    if (protectedSet.has(key)) continue
    const meta = map[key]
    if (meta?.permanent) continue
    let mtime = 0
    try {
      const st = await fs.stat(key)
      if (!st.isFile()) continue
      mtime = st.mtimeMs
    } catch {
      continue
    }
    const lastUsed = Math.max(mtime, typeof meta?.lastUsed === 'number' ? meta.lastUsed : 0)
    if (now - lastUsed <= PRIVATE_SESSION_TTL_MS) continue
    const privateByPath = await isPrivateSessionPath(key)
    if (!meta?.private && !privateByPath) continue
    try {
      await fs.unlink(key)
      deleted.push(key)
    } catch {
      /* already gone */
    }
  }

  if (deleted.length > 0) {
    await withMeta((m) => {
      for (const key of deleted) delete m[key]
    })
  }
  return deleted
}
