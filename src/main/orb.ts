import { promises as fs } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { dirname, join } from 'node:path'
import orbPromptTemplate from './prompts/orb.md?raw'
import { listModels, loadProviders, sessionsDir, writePiConfig } from './providers'
import { settingsStore } from './store'
import { logLine } from './log'
import { lastAssistantText, readAgentSessionMessages } from './agent'
import { readInbox, workspaceIndex, workspaceTasks } from './workspace'

export interface OrbConfig {
  enabled: boolean
  paused: boolean
  /** Local 24h time `HH:MM`, e.g. `08:30`. */
  scheduleTime: string
  goal: string
  lastRunDate: string | null
  lastRunAt: string | null
  lastSummary: string | null
}

export interface OrbProposal {
  id: string
  createdAt: string
  kind: 'edit' | 'create' | 'quiz'
  title: string
  summary: string
  targetRelPath: string
  content: string
  status: 'pending' | 'approved' | 'dismissed'
}

export interface OrbState {
  running: boolean
  config: OrbConfig
  proposals: OrbProposal[]
  memory: string
  lastError: string | null
  sessionFile: string | null
}

const DEFAULT_CONFIG: OrbConfig = {
  enabled: true,
  paused: false,
  scheduleTime: '08:30',
  goal: 'Keep an Orb briefing for each day, surface pending tasks and Inbox items, and suggest targeted revision or practice quizzes.',
  lastRunDate: null,
  lastRunAt: null,
  lastSummary: null
}

interface PiOrbApi {
  createAgentSession: (opts: Record<string, unknown>) => Promise<{ session: unknown }>
  ModelRuntime: {
    create: (opts?: Record<string, unknown>) => Promise<{
      setRuntimeApiKey: (provider: string, key: string) => Promise<void>
      getModel: (provider: string, id: string) => unknown
    }>
  }
  DefaultResourceLoader: unknown
  SessionManager: {
    create: (cwd: string, sessionDir?: string, options?: unknown) => unknown
    open: (path: string, sessionDir?: string, cwdOverride?: string) => unknown
  }
}

let piPromise: Promise<PiOrbApi> | null = null
function loadPi(): Promise<PiOrbApi> {
  piPromise ??= import('@earendil-works/pi-coding-agent') as Promise<PiOrbApi>
  return piPromise
}

function orbDir(root: string): string {
  return join(root, '.yestion', 'orb')
}

function configPath(root: string): string {
  return join(orbDir(root), 'config.json')
}

function memoryPath(root: string): string {
  return join(orbDir(root), 'memory.md')
}

function proposalsPath(root: string): string {
  return join(orbDir(root), 'proposals.json')
}

function sessionPointerPath(root: string): string {
  return join(orbDir(root), 'session.txt')
}

export function localTodayKey(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function localWeekKey(d = new Date()): string {
  const utc = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  const dayNum = utc.getUTCDay() || 7
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1))
  const week = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
  return `${utc.getUTCFullYear()}-W${String(week).padStart(2, '0')}`
}

function localTimeHHMM(d = new Date()): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

async function readJsonFile<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(file, 'utf-8')) as T
  } catch {
    return fallback
  }
}

async function writeJsonFile(file: string, data: unknown): Promise<void> {
  await fs.mkdir(dirname(file), { recursive: true })
  await fs.writeFile(file, JSON.stringify(data, null, 2), 'utf-8')
}

export async function loadOrbConfig(root: string): Promise<OrbConfig> {
  const raw = await readJsonFile<Partial<OrbConfig>>(configPath(root), {})
  return { ...DEFAULT_CONFIG, ...raw }
}

export async function saveOrbConfig(root: string, patch: Partial<OrbConfig>): Promise<OrbConfig> {
  const cur = await loadOrbConfig(root)
  const next: OrbConfig = { ...cur, ...patch }
  await writeJsonFile(configPath(root), next)
  return next
}

export async function loadOrbMemory(root: string): Promise<string> {
  try {
    return await fs.readFile(memoryPath(root), 'utf-8')
  } catch {
    return ''
  }
}

export async function saveOrbMemory(root: string, content: string): Promise<void> {
  await fs.mkdir(orbDir(root), { recursive: true })
  await fs.writeFile(memoryPath(root), content, 'utf-8')
}

export async function loadOrbProposals(root: string): Promise<OrbProposal[]> {
  const list = await readJsonFile<OrbProposal[]>(proposalsPath(root), [])
  return Array.isArray(list) ? list : []
}

async function saveOrbProposals(root: string, list: OrbProposal[]): Promise<void> {
  await writeJsonFile(proposalsPath(root), list.slice(-40))
}

async function readSessionPointer(root: string): Promise<string | null> {
  try {
    const p = (await fs.readFile(sessionPointerPath(root), 'utf-8')).trim()
    if (!p) return null
    await fs.access(p)
    return p
  } catch {
    return null
  }
}

async function writeSessionPointer(root: string, sessionFile: string): Promise<void> {
  await fs.mkdir(orbDir(root), { recursive: true })
  await fs.writeFile(sessionPointerPath(root), sessionFile, 'utf-8')
}

let orbRunning = false
let orbLastError: string | null = null
let orbAbortFn: (() => Promise<void>) | null = null

export async function getOrbState(root: string | null): Promise<OrbState> {
  if (!root) {
    return {
      running: false,
      config: { ...DEFAULT_CONFIG },
      proposals: [],
      memory: '',
      lastError: null,
      sessionFile: null
    }
  }
  const [config, proposals, memory, sessionFile] = await Promise.all([
    loadOrbConfig(root),
    loadOrbProposals(root),
    loadOrbMemory(root),
    readSessionPointer(root)
  ])
  return {
    running: orbRunning,
    config,
    proposals,
    memory,
    lastError: orbLastError,
    sessionFile
  }
}

export async function getOrbMessages(root: string): Promise<unknown[]> {
  const sessionFile = await readSessionPointer(root)
  if (!sessionFile) return []
  return readAgentSessionMessages(sessionFile)
}

function buildOrbSystemPrompt(root: string, goal: string): string {
  return orbPromptTemplate
    .replaceAll('{{WORKSPACE_ROOT}}', root)
    .replaceAll('{{TODAY}}', localTodayKey())
    .replaceAll('{{WEEK}}', localWeekKey())
    .replaceAll('{{ORB_GOAL}}', goal || DEFAULT_CONFIG.goal)
}

async function buildSnapshotContext(root: string): Promise<string> {
  const today = localTodayKey()
  const [tasks, inbox, index] = await Promise.all([
    workspaceTasks(root).catch(() => []),
    readInbox(root).catch(() => []),
    workspaceIndex(root).catch(() => [])
  ])
  const pendingTasks = tasks.filter((t) => !t.checked).slice(0, 20)
  const pendingInbox = inbox.filter((i) => !i.checked).slice(0, 15)
  const recentPages = index.slice(0, 10)

  const lines: string[] = [
    `Workspace snapshot for ${today}:`,
    `- Pending tasks (${tasks.filter((t) => !t.checked).length} total):`
  ]
  for (const t of pendingTasks) {
    lines.push(`  - [ ] ${t.text} (${t.relPath}:${t.line})`)
  }
  lines.push(`- Open Inbox items (${inbox.filter((i) => !i.checked).length} total):`)
  for (const item of pendingInbox) {
    lines.push(`  - [ ] ${item.text}`)
  }
  lines.push(`- Recently modified pages:`)
  for (const p of recentPages) {
    lines.push(`  - ${p.title} (${p.relPath})`)
  }
  return lines.join('\n')
}

function extractProposalsFromReply(reply: string): { cleanText: string; proposals: Omit<OrbProposal, 'id' | 'createdAt' | 'status'>[] } {
  const match = /```orb-proposals\s*([\s\S]*?)```/i.exec(reply)
  if (!match) return { cleanText: reply.trim(), proposals: [] }
  const cleanText = reply.replace(match[0], '').trim()
  try {
    const parsed = JSON.parse(match[1].trim())
    if (!Array.isArray(parsed)) return { cleanText, proposals: [] }
    const out: Omit<OrbProposal, 'id' | 'createdAt' | 'status'>[] = []
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue
      const rec = item as Record<string, unknown>
      const kind = rec.kind === 'quiz' || rec.kind === 'edit' || rec.kind === 'create' ? rec.kind : null
      const title = typeof rec.title === 'string' ? rec.title.trim() : ''
      const summary = typeof rec.summary === 'string' ? rec.summary.trim() : ''
      const targetRelPath = typeof rec.targetRelPath === 'string' ? rec.targetRelPath.trim().replace(/^\/+/, '') : ''
      const content = typeof rec.content === 'string' ? rec.content : ''
      if (!kind || !title || !targetRelPath || !content) continue
      out.push({ kind, title, summary, targetRelPath, content })
    }
    return { cleanText, proposals: out }
  } catch {
    return { cleanText, proposals: [] }
  }
}

async function resolveOrbModel(): Promise<{ provider: string; model: string; apiKey: string; thinkingLevel: string }> {
  let provider = (settingsStore.get('agentProvider') as string) || ''
  let model = (settingsStore.get('agentModel') as string) || ''
  const apiKey = (settingsStore.get('agentApiKey') as string) || ''
  const thinkingLevel = (settingsStore.get('agentThinking') as string) || 'medium'
  if (!provider || !model) {
    const available = await listModels().catch(() => [])
    if (available.length > 0) {
      provider = available[0].provider
      model = available[0].id
    }
  }
  return { provider: provider || 'anthropic', model, apiKey, thinkingLevel }
}

export async function runOrbCheckIn(
  root: string,
  opts: {
    trigger: 'scheduled' | 'manual' | 'message'
    userPrompt?: string
    onStateChange?: (state: OrbState) => void
    onFileChanged?: (relPath: string) => void
  }
): Promise<OrbState> {
  if (orbRunning) {
    return getOrbState(root)
  }
  orbRunning = true
  orbLastError = null
  opts.onStateChange?.(await getOrbState(root))

  interface OrbSession {
    sessionFile?: string
    messages?: unknown[]
    prompt: (text: string) => Promise<void>
    abort: () => Promise<void>
    dispose: () => void
  }
  let session: OrbSession | null = null
  let timer: ReturnType<typeof setTimeout> | null = null

  try {
    const config = await loadOrbConfig(root)
    const pi = await loadPi()
    const piConfig = await writePiConfig()
    process.env.YESTION_AGENT_DIR = piConfig.agentDir

    const modelRuntime = await pi.ModelRuntime.create({
      authPath: piConfig.authPath,
      modelsPath: piConfig.modelsPath,
      allowModelNetwork: false,
      refreshOnCreate: false
    })
    const { provider, model: modelId, apiKey, thinkingLevel } = await resolveOrbModel()
    if (!modelId) {
      throw new Error('No AI model configured yet. Add a provider and model in Settings → Agent.')
    }
    if (apiKey) {
      await modelRuntime.setRuntimeApiKey(provider, apiKey)
    }
    const model = modelRuntime.getModel(provider, modelId)

    let effectiveLevel = thinkingLevel || 'medium'
    try {
      const providers = await loadProviders()
      const modelCfg = providers.find((p) => p.id === provider)?.models.find((m) => m.id === modelId)
      const map = modelCfg?.thinkingLevelMap
      if (map && !(effectiveLevel in map && map[effectiveLevel])) {
        effectiveLevel = 'low' in map && map.low ? 'low' : 'off'
      }
    } catch {
      /* keep level */
    }

    const LoaderCtor = pi.DefaultResourceLoader as unknown as new (opts: {
      cwd: string
      agentDir: string
      appendSystemPromptOverride?: (base: string[]) => string[]
    }) => { reload: () => Promise<void> }
    const loader = new LoaderCtor({
      cwd: root,
      agentDir: piConfig.agentDir,
      appendSystemPromptOverride: (base) => [...base, buildOrbSystemPrompt(root, config.goal)]
    })
    await loader.reload()

    const existingSession = await readSessionPointer(root)
    const sessionOpts: Record<string, unknown> = {
      cwd: root,
      thinkingLevel: effectiveLevel,
      modelRuntime,
      resourceLoader: loader,
      sessionManager: existingSession
        ? pi.SessionManager.open(existingSession, sessionsDir(root))
        : pi.SessionManager.create(root, sessionsDir(root))
    }
    if (model) sessionOpts.model = model

    const created = await pi.createAgentSession(sessionOpts)
    session = created.session as OrbSession | null
    if (!session) throw new Error('Failed to create Orb session')

    orbAbortFn = async () => {
      await session?.abort().catch(() => undefined)
    }

    const snapshot = await buildSnapshotContext(root)
    const today = localTodayKey()
    const promptText =
      opts.trigger === 'message' && opts.userPrompt?.trim()
        ? `${snapshot}\n\nUser message to Orb:\n${opts.userPrompt.trim()}`
        : `${snapshot}\n\nRun your ${opts.trigger} daily check-in for ${today}. Update .yestion/orb/memory.md if needed, write or refresh today's briefing at Orb Briefings/${today}.md (never in Daily/), and propose any helpful follow-up actions (like a practice quiz or note update) in an orb-proposals block.`

    const timeoutMs = 180_000
    const timedOut = new Promise<'timeout'>((resolve) => {
      timer = setTimeout(() => resolve('timeout'), timeoutMs)
    })
    const outcome = await Promise.race([
      session.prompt(promptText).then(() => 'done' as const),
      timedOut
    ])
    if (outcome === 'timeout') {
      await session.abort().catch(() => undefined)
      throw new Error('Orb check-in timed out after 3 minutes.')
    }

    if (session.sessionFile) {
      await writeSessionPointer(root, session.sessionFile)
    }

    const rawReply = lastAssistantText(session.messages ?? [])
    const { cleanText, proposals: newProposals } = extractProposalsFromReply(rawReply)

    if (newProposals.length > 0) {
      const existing = await loadOrbProposals(root)
      const now = new Date().toISOString()
      for (const p of newProposals) {
        existing.push({
          ...p,
          id: randomUUID(),
          createdAt: now,
          status: 'pending'
        })
      }
      await saveOrbProposals(root, existing)
    }

    await saveOrbConfig(root, {
      ...(opts.trigger !== 'message' ? { lastRunDate: today } : {}),
      lastRunAt: new Date().toISOString(),
      lastSummary: cleanText ? cleanText.slice(0, 600) : config.lastSummary
    })

    opts.onFileChanged?.(`Orb Briefings/${today}.md`)
    void logLine(`orb: ${opts.trigger} check-in completed (${newProposals.length} proposal(s))`)
  } catch (err) {
    orbLastError = String((err as Error)?.message ?? err)
    void logLine(`orb: ${opts.trigger} check-in failed: ${orbLastError}`, 'error')
  } finally {
    if (timer !== null) clearTimeout(timer)
    orbAbortFn = null
    try {
      session?.dispose()
    } catch {
      /* ignore */
    }
    orbRunning = false
    const nextState = await getOrbState(root)
    opts.onStateChange?.(nextState)
  }
  return getOrbState(root)
}

export async function abortOrbRun(): Promise<void> {
  if (orbAbortFn) await orbAbortFn()
}

export async function approveOrbProposal(
  root: string,
  id: string,
  onFileChanged?: (relPath: string) => void
): Promise<OrbState> {
  const list = await loadOrbProposals(root)
  const item = list.find((p) => p.id === id)
  if (!item || item.status !== 'pending') return getOrbState(root)
  const abs = join(root, item.targetRelPath)
  if (!abs.startsWith(root + '/')) {
    throw new Error('Invalid proposal target path')
  }
  await fs.mkdir(dirname(abs), { recursive: true })
  await fs.writeFile(abs, item.content, 'utf-8')
  item.status = 'approved'
  await saveOrbProposals(root, list)
  onFileChanged?.(item.targetRelPath)
  return getOrbState(root)
}

export async function dismissOrbProposal(root: string, id: string): Promise<OrbState> {
  const list = await loadOrbProposals(root)
  const item = list.find((p) => p.id === id)
  if (item && item.status === 'pending') {
    item.status = 'dismissed'
    await saveOrbProposals(root, list)
  }
  return getOrbState(root)
}

// ---------------------------------------------------------------------------
// Scheduler
// ---------------------------------------------------------------------------

let schedulerTimer: ReturnType<typeof setInterval> | null = null
let bootCheckTimer: ReturnType<typeof setTimeout> | null = null

export function startOrbScheduler(opts: {
  getWorkspace: () => string | null
  isVaultOpen: () => boolean
  onStateChange: (state: OrbState) => void
  onFileChanged: (relPath: string) => void
}): void {
  stopOrbScheduler()
  const tick = async (): Promise<void> => {
    if (orbRunning || opts.isVaultOpen()) return
    const root = opts.getWorkspace()
    if (!root) return
    const cfg = await loadOrbConfig(root)
    if (!cfg.enabled || cfg.paused) return
    const today = localTodayKey()
    if (cfg.lastRunDate === today) return
    const nowHHMM = localTimeHHMM()
    if (nowHHMM < (cfg.scheduleTime || '08:30')) return
    await runOrbCheckIn(root, {
      trigger: 'scheduled',
      onStateChange: opts.onStateChange,
      onFileChanged: opts.onFileChanged
    })
  }

  bootCheckTimer = setTimeout(() => {
    void tick()
  }, 6_000)
  schedulerTimer = setInterval(() => {
    void tick()
  }, 60_000)
}

export function stopOrbScheduler(): void {
  if (bootCheckTimer) {
    clearTimeout(bootCheckTimer)
    bootCheckTimer = null
  }
  if (schedulerTimer) {
    clearInterval(schedulerTimer)
    schedulerTimer = null
  }
}
