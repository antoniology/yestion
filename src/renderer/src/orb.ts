import { renderAgentMarkdown } from './agent-markdown'
import { iconEl } from './icons'
import type { OrbState } from '../../preload/index.d'

export interface OrbPanelOpts {
  onOpenDaily?: () => void
  onOpenPage?: (relPath: string) => void
  onStateUpdated?: (state: OrbState) => void
}

export function setupOrbPanel(
  host: HTMLElement,
  opts: OrbPanelOpts = {}
): {
  refresh: () => Promise<void>
  getState: () => OrbState | null
} {
  let state: OrbState | null = null
  let sending = false

  function relativeTime(iso: string | null): string {
    if (!iso) return 'Never'
    const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000))
    if (mins < 1) return 'Just now'
    if (mins < 60) return `${mins}m ago`
    const hrs = Math.round(mins / 60)
    if (hrs < 24) return `${hrs}h ago`
    return new Date(iso).toLocaleDateString()
  }

  function render(): void {
    host.innerHTML = ''
    const s = state
    const pending = s?.proposals.filter((p) => p.status === 'pending') ?? []
    const isRunning = Boolean(s?.running || sending)

    // ---- header card ----
    const head = document.createElement('div')
    head.className = 'orb-head-card'

    const titleRow = document.createElement('div')
    titleRow.className = 'orb-title-row'
    const icon = document.createElement('span')
    icon.className = 'orb-mark' + (isRunning ? ' is-running' : pending.length > 0 ? ' has-pending' : '')
    icon.append(iconEl('orb', 16))
    const titleText = document.createElement('div')
    titleText.className = 'orb-title-text'
    const nameEl = document.createElement('div')
    nameEl.className = 'orb-name'
    nameEl.textContent = 'Orb'
    const statusEl = document.createElement('div')
    statusEl.className = 'orb-status'
    if (isRunning) {
      statusEl.textContent = 'Working on your daily check-in…'
    } else if (s?.config.paused) {
      statusEl.textContent = 'Paused'
    } else if (pending.length > 0) {
      statusEl.textContent = `${pending.length} decision${pending.length === 1 ? '' : 's'} waiting`
    } else if (s?.config.lastRunAt) {
      statusEl.textContent = `Last check-in ${relativeTime(s.config.lastRunAt)} · Daily at ${s.config.scheduleTime}`
    } else {
      statusEl.textContent = `Scheduled daily at ${s?.config.scheduleTime ?? '08:30'}`
    }
    titleText.append(nameEl, statusEl)
    titleRow.append(icon, titleText)

    const actions = document.createElement('div')
    actions.className = 'orb-head-actions'

    const runBtn = document.createElement('button')
    runBtn.type = 'button'
    runBtn.className = 'btn small primary'
    runBtn.textContent = isRunning ? 'Stop' : 'Run check-in'
    runBtn.addEventListener('click', () => {
      if (isRunning) {
        void window.api.orbAbort().then((next) => {
          state = next
          render()
        })
      } else {
        sending = true
        render()
        void window.api
          .orbRun()
          .then((next) => {
            state = next
          })
          .finally(() => {
            sending = false
            render()
          })
      }
    })

    const pauseBtn = document.createElement('button')
    pauseBtn.type = 'button'
    pauseBtn.className = 'btn small'
    pauseBtn.textContent = s?.config.paused ? 'Resume' : 'Pause'
    pauseBtn.addEventListener('click', () => {
      void window.api.orbConfig({ paused: !s?.config.paused }).then((next) => {
        state = next
        render()
      })
    })

    const dailyBtn = document.createElement('button')
    dailyBtn.type = 'button'
    dailyBtn.className = 'btn small'
    dailyBtn.textContent = 'Briefing'
    dailyBtn.title = 'Open today’s Orb briefing'
    dailyBtn.addEventListener('click', () => opts.onOpenDaily?.())

    actions.append(runBtn, pauseBtn, dailyBtn)
    head.append(titleRow, actions)
    host.appendChild(head)

    if (s?.lastError) {
      const errBox = document.createElement('div')
      errBox.className = 'agent-notice warn'
      errBox.textContent = s.lastError
      host.appendChild(errBox)
    }

    // ---- pending proposals ----
    if (pending.length > 0) {
      const sec = document.createElement('section')
      sec.className = 'orb-section'
      const secHead = document.createElement('div')
      secHead.className = 'orb-section-head'
      secHead.textContent = `Needs your approval (${pending.length})`
      sec.appendChild(secHead)

      for (const p of pending) {
        const card = document.createElement('div')
        card.className = 'orb-proposal'

        const pHead = document.createElement('div')
        pHead.className = 'orb-proposal-head'
        const badge = document.createElement('span')
        badge.className = 'orb-badge'
        badge.textContent = p.kind === 'quiz' ? 'Quiz' : p.kind === 'create' ? 'New page' : 'Edit'
        const pTitle = document.createElement('span')
        pTitle.className = 'orb-proposal-title'
        pTitle.textContent = p.title
        pHead.append(badge, pTitle)

        const pPath = document.createElement('div')
        pPath.className = 'orb-proposal-path'
        pPath.textContent = p.targetRelPath

        const pSum = document.createElement('div')
        pSum.className = 'orb-proposal-summary'
        pSum.textContent = p.summary

        const pBtns = document.createElement('div')
        pBtns.className = 'orb-proposal-actions'
        const approveBtn = document.createElement('button')
        approveBtn.type = 'button'
        approveBtn.className = 'btn small primary'
        approveBtn.textContent = 'Approve & write'
        approveBtn.addEventListener('click', () => {
          approveBtn.disabled = true
          void window.api.orbApprove(p.id).then((next) => {
            state = next
            render()
            opts.onOpenPage?.(p.targetRelPath)
          })
        })
        const dismissBtn = document.createElement('button')
        dismissBtn.type = 'button'
        dismissBtn.className = 'btn small'
        dismissBtn.textContent = 'Dismiss'
        dismissBtn.addEventListener('click', () => {
          dismissBtn.disabled = true
          void window.api.orbDismiss(p.id).then((next) => {
            state = next
            render()
          })
        })
        pBtns.append(approveBtn, dismissBtn)
        card.append(pHead, pPath, pSum, pBtns)
        sec.appendChild(card)
      }
      host.appendChild(sec)
    }

    // ---- latest briefing ----
    const briefSec = document.createElement('section')
    briefSec.className = 'orb-section'
    const briefHead = document.createElement('div')
    briefHead.className = 'orb-section-head'
    briefHead.textContent = 'Latest briefing'
    briefSec.appendChild(briefHead)

    const briefBody = document.createElement('div')
    briefBody.className = 'orb-brief markdown-body'
    if (s?.config.lastSummary) {
      briefBody.innerHTML = renderAgentMarkdown(s.config.lastSummary)
    } else {
      briefBody.innerHTML =
        '<p class="muted small">No check-in yet. Click <strong>Run check-in</strong> to have Orb review your Inbox and pending tasks and write today’s briefing.</p>'
    }
    briefSec.appendChild(briefBody)
    host.appendChild(briefSec)

    // ---- memory ----
    if (s?.memory.trim()) {
      const memDet = document.createElement('details')
      memDet.className = 'orb-memory-details'
      const sum = document.createElement('summary')
      sum.textContent = 'Orb memory (.yestion/orb/memory.md)'
      const pre = document.createElement('pre')
      pre.className = 'orb-memory-pre'
      pre.textContent = s.memory
      memDet.append(sum, pre)
      host.appendChild(memDet)
    }

    // ---- quick message composer ----
    const msgForm = document.createElement('form')
    msgForm.className = 'orb-msg-form'
    const msgInput = document.createElement('input')
    msgInput.type = 'text'
    msgInput.className = 'orb-msg-input'
    msgInput.placeholder = 'Steer Orb (e.g. “Focus on Physics Paper 2 today”)…'
    msgInput.disabled = isRunning
    const msgBtn = document.createElement('button')
    msgBtn.type = 'submit'
    msgBtn.className = 'btn small'
    msgBtn.textContent = 'Send'
    msgBtn.disabled = isRunning
    msgForm.append(msgInput, msgBtn)
    msgForm.addEventListener('submit', (e) => {
      e.preventDefault()
      const text = msgInput.value.trim()
      if (!text || isRunning) return
      msgInput.value = ''
      sending = true
      render()
      void window.api
        .orbRun(text)
        .then((next) => {
          state = next
        })
        .finally(() => {
          sending = false
          render()
        })
    })
    host.appendChild(msgForm)
  }

  async function refresh(): Promise<void> {
    try {
      state = await window.api.orbState()
      opts.onStateUpdated?.(state)
    } catch {
      /* ignore when no workspace */
    }
    render()
  }

  window.api.onOrbState((next) => {
    state = next
    opts.onStateUpdated?.(next)
    render()
  })

  void refresh()

  return {
    refresh,
    getState: () => state
  }
}
