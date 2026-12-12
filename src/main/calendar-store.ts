/**
 * Reminders, dated tasks and deadlines.
 *
 * Reminders are deliberately a plain markdown file at the workspace root
 * (`Reminders.md`) so the user — or the agent — can add one by typing a line:
 *
 *     - 2026-12-12 09:00 — Take your medicine
 *
 * Tasks and deadlines are calendar-shaped (a range, a single date, a done
 * state) and live in `.yestion/calendar.json`, which the expanded calendar
 * edits. Nothing here touches pages: a daily note is still a note.
 *
 * A small scheduler in the main process raises a daily digest notification
 * (08:00 local, once per day) and one notification per reminder at its time —
 * including on the first launch after a reminder's time passed that day.
 */
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { Notification } from 'electron'
import { logLine } from './log'

export interface CalendarTask {
  id: string
  /** `YYYY-MM-DD`, inclusive. */
  start: string
  end: string
  text: string
  done: boolean
}

export interface CalendarDeadline {
  id: string
  date: string
  text: string
  done: boolean
}

export interface CalendarReminder {
  /** `YYYY-MM-DD HH:MM`, local time. */
  at: string
  text: string
}

export interface CalendarSnapshot {
  tasks: CalendarTask[]
  deadlines: CalendarDeadline[]
  reminders: CalendarReminder[]
}

interface StoredCalendar {
  tasks: CalendarTask[]
  deadlines: CalendarDeadline[]
}

interface NotificationState {
  lastDigest: string | null
  notified: string[]
}

const DATA_REL = '.yestion/calendar.json'
const STATE_REL = '.yestion/notifications.json'
const REMINDERS_FILE = 'Reminders.md'

const REMINDER_LINE =
  /^\s*[-*]\s*(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})\s*(?:—|–|-|:)?\s*(.+?)\s*$/

function dataPath(root: string): string {
  return join(root, DATA_REL)
}
function statePath(root: string): string {
  return join(root, STATE_REL)
}

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(file, 'utf-8')) as T
  } catch {
    return fallback
  }
}

async function writeJson(file: string, data: unknown): Promise<void> {
  await fs.mkdir(join(file, '..'), { recursive: true })
  await fs.writeFile(file, JSON.stringify(data, null, 2), 'utf-8')
}

function cleanDate(value: unknown): string | null {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null
}
function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

export async function readCalendar(root: string): Promise<CalendarSnapshot> {
  const stored = await readJson<StoredCalendar>(dataPath(root), { tasks: [], deadlines: [] })
  return {
    tasks: Array.isArray(stored.tasks) ? stored.tasks : [],
    deadlines: Array.isArray(stored.deadlines) ? stored.deadlines : [],
    reminders: await readReminders(root)
  }
}

async function writeCalendar(root: string, stored: StoredCalendar): Promise<void> {
  await writeJson(dataPath(root), stored)
}

export async function addTask(
  root: string,
  payload: { start: string; end?: string; text: string }
): Promise<CalendarSnapshot> {
  const stored = await readJson<StoredCalendar>(dataPath(root), { tasks: [], deadlines: [] })
  const start = cleanDate(payload.start)
  const end = cleanDate(payload.end) ?? start
  const text = cleanText(payload.text)
  if (!start || !end || !text) return readCalendar(root)
  stored.tasks.push({ id: randomUUID(), start, end: end < start ? start : end, text, done: false })
  await writeCalendar(root, stored)
  return readCalendar(root)
}

export async function addDeadline(
  root: string,
  payload: { date: string; text: string }
): Promise<CalendarSnapshot> {
  const stored = await readJson<StoredCalendar>(dataPath(root), { tasks: [], deadlines: [] })
  const date = cleanDate(payload.date)
  const text = cleanText(payload.text)
  if (!date || !text) return readCalendar(root)
  stored.deadlines.push({ id: randomUUID(), date, text, done: false })
  await writeCalendar(root, stored)
  return readCalendar(root)
}

export async function toggleCalendarItem(
  root: string,
  payload: { kind: 'task' | 'deadline'; id: string; done: boolean }
): Promise<CalendarSnapshot> {
  const stored = await readJson<StoredCalendar>(dataPath(root), { tasks: [], deadlines: [] })
  if (payload.kind === 'task') {
    const hit = stored.tasks.find((t) => t.id === payload.id)
    if (hit) hit.done = Boolean(payload.done)
  } else {
    const hit = stored.deadlines.find((d) => d.id === payload.id)
    if (hit) hit.done = Boolean(payload.done)
  }
  await writeCalendar(root, stored)
  return readCalendar(root)
}

export async function deleteCalendarItem(
  root: string,
  payload: { kind: 'task' | 'deadline'; id: string }
): Promise<CalendarSnapshot> {
  const stored = await readJson<StoredCalendar>(dataPath(root), { tasks: [], deadlines: [] })
  if (payload.kind === 'task') stored.tasks = stored.tasks.filter((t) => t.id !== payload.id)
  else stored.deadlines = stored.deadlines.filter((d) => d.id !== payload.id)
  await writeCalendar(root, stored)
  return readCalendar(root)
}

// ---- reminders: the plaintext file ---------------------------------------

export async function readReminders(root: string): Promise<CalendarReminder[]> {
  let raw = ''
  try {
    raw = await fs.readFile(join(root, REMINDERS_FILE), 'utf-8')
  } catch {
    return []
  }
  const out: CalendarReminder[] = []
  for (const line of raw.split(/\r?\n/)) {
    const m = REMINDER_LINE.exec(line)
    if (m) out.push({ at: `${m[1]} ${m[2]}`, text: m[3] })
  }
  return out.sort((a, b) => a.at.localeCompare(b.at))
}

export async function addReminder(
  root: string,
  payload: { at: string; text: string }
): Promise<CalendarSnapshot> {
  const at = typeof payload.at === 'string' ? payload.at.trim() : ''
  const text = cleanText(payload.text)
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(at) || !text) return readCalendar(root)
  const file = join(root, REMINDERS_FILE)
  let existing = ''
  try {
    existing = await fs.readFile(file, 'utf-8')
  } catch {
    existing = '---\ntitle: Reminders\nicon: ⏰\n---\n\n'
  }
  if (!existing.endsWith('\n')) existing += '\n'
  await fs.writeFile(file, `${existing}- ${at} — ${text}\n`, 'utf-8')
  return readCalendar(root)
}

/** Remove a reminder line by its exact time + text. */
export async function deleteReminder(
  root: string,
  payload: { at: string; text: string }
): Promise<CalendarSnapshot> {
  const file = join(root, REMINDERS_FILE)
  let raw = ''
  try {
    raw = await fs.readFile(file, 'utf-8')
  } catch {
    return readCalendar(root)
  }
  const lines = raw.split(/\r?\n/)
  const index = lines.findIndex((line) => {
    const m = REMINDER_LINE.exec(line)
    return m && `${m[1]} ${m[2]}` === payload.at && m[3] === payload.text.trim()
  })
  if (index >= 0) {
    lines.splice(index, 1)
    await fs.writeFile(file, lines.join('\n'), 'utf-8')
  }
  return readCalendar(root)
}

// ---- notifications -------------------------------------------------------

function localDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function parseLocal(at: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(at)
  if (!m) return null
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]))
}

function spans(date: string, task: CalendarTask): boolean {
  return date >= task.start && date <= task.end
}

/** One line per kind, only the kinds with something due. */
function digestLines(snapshot: CalendarSnapshot, today: string): string[] {
  const tasks = snapshot.tasks.filter((t) => !t.done && spans(today, t))
  const deadlines = snapshot.deadlines.filter((d) => !d.done && d.date === today)
  const reminders = snapshot.reminders.filter((r) => r.at.startsWith(today))
  const lines: string[] = []
  if (tasks.length) lines.push(`${tasks.length} task${tasks.length === 1 ? '' : 's'}: ${tasks.slice(0, 3).map((t) => t.text).join(' · ')}`)
  if (deadlines.length) lines.push(`${deadlines.length} deadline${deadlines.length === 1 ? '' : 's'}: ${deadlines.slice(0, 3).map((d) => d.text).join(' · ')}`)
  if (reminders.length) lines.push(`${reminders.length} reminder${reminders.length === 1 ? '' : 's'}: ${reminders.slice(0, 3).map((r) => `${r.at.slice(11)} ${r.text}`).join(' · ')}`)
  return lines
}

let scheduler: NodeJS.Timeout | null = null

export function startCalendarNotifications(
  getWorkspace: () => string | null,
  isVault: () => boolean
): void {
  if (scheduler) return
  if (!Notification.isSupported()) {
    void logLine('notifications: not supported on this system', 'warn')
    return
  }
  const tick = async (): Promise<void> => {
    const root = getWorkspace()
    if (!root || isVault()) return
    try {
      const now = new Date()
      const today = localDateKey(now)
      const state = await readJson<NotificationState>(statePath(root), { lastDigest: null, notified: [] })
      const snapshot = await readCalendar(root)
      let dirty = false

      // Reminders: fire their own notification at the selected time, or the
      // first time the app sees them after that time today.
      for (const reminder of snapshot.reminders) {
        if (!reminder.at.startsWith(today)) continue
        const when = parseLocal(reminder.at)
        if (!when || now < when) continue
        const key = `${reminder.at}|${reminder.text}`
        if (state.notified.includes(key)) continue
        new Notification({ title: 'Yestion reminder', body: `${reminder.at.slice(11)} — ${reminder.text}` }).show()
        state.notified.push(key)
        dirty = true
      }

      // Daily digest, once per local day, from 08:00.
      if (now.getHours() >= 8 && state.lastDigest !== today) {
        const lines = digestLines(snapshot, today)
        if (lines.length) {
          new Notification({ title: 'Today in Yestion', body: lines.join('\n') }).show()
        }
        state.lastDigest = today
        dirty = true
      }

      if (state.notified.length > 300) state.notified = state.notified.slice(-300)
      if (dirty) await writeJson(statePath(root), state)
    } catch (err) {
      void logLine(`calendar notifications failed: ${String((err as Error)?.message ?? err)}`, 'warn')
    }
  }
  void tick()
  scheduler = setInterval(() => void tick(), 30_000)
}

export function stopCalendarNotifications(): void {
  if (scheduler) {
    clearInterval(scheduler)
    scheduler = null
  }
}
