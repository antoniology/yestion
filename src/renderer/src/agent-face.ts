// ---------------------------------------------------------------------------
// The agent's avatar: a smiley face wrapped around Yestion's Y.
//
// It lives as plain inline SVG so the same drawing works in the chat rows,
// the empty state, the header button and the customiser preview, and follows
// the current theme through currentColor + --accent.
// ---------------------------------------------------------------------------

export type AgentEyeStyle = 'open' | 'happy' | 'wink' | 'sleepy' | 'wide'
export type AgentGaze = 'center' | 'left' | 'right' | 'up' | 'down' | 'crossed'
export type AgentMouthStyle = 'smile' | 'grin' | 'flat' | 'smirk' | 'open' | 'frown'

export interface AgentFaceConfig {
  eyes: AgentEyeStyle
  gaze: AgentGaze
  mouth: AgentMouthStyle
}

export const DEFAULT_AGENT_FACE: AgentFaceConfig = {
  eyes: 'open',
  gaze: 'center',
  mouth: 'smile'
}

export const FACE_EYE_OPTIONS: { value: AgentEyeStyle; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'happy', label: 'Happy' },
  { value: 'wink', label: 'Wink' },
  { value: 'sleepy', label: 'Sleepy' },
  { value: 'wide', label: 'Wide-eyed' }
]

export const FACE_GAZE_OPTIONS: { value: AgentGaze; label: string }[] = [
  { value: 'center', label: 'Looking at you' },
  { value: 'left', label: 'Looking left' },
  { value: 'right', label: 'Looking right' },
  { value: 'up', label: 'Looking up' },
  { value: 'down', label: 'Looking down' },
  { value: 'crossed', label: 'Cross-eyed (斗鸡眼)' }
]

export const FACE_MOUTH_OPTIONS: { value: AgentMouthStyle; label: string }[] = [
  { value: 'smile', label: 'Smile' },
  { value: 'grin', label: 'Big grin' },
  { value: 'flat', label: 'Flat' },
  { value: 'smirk', label: 'Smirk' },
  { value: 'open', label: 'Open mouth' },
  { value: 'frown', label: 'Frown' }
]

export function normalizeAgentFace(raw: unknown): AgentFaceConfig {
  const o = (raw ?? {}) as Record<string, unknown>
  const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
    typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback
  return {
    eyes: pick(
      o.eyes,
      FACE_EYE_OPTIONS.map((x) => x.value),
      DEFAULT_AGENT_FACE.eyes
    ),
    gaze: pick(
      o.gaze,
      FACE_GAZE_OPTIONS.map((x) => x.value),
      DEFAULT_AGENT_FACE.gaze
    ),
    mouth: pick(
      o.mouth,
      FACE_MOUTH_OPTIONS.map((x) => x.value),
      DEFAULT_AGENT_FACE.mouth
    )
  }
}

const GAZE_OFFSET: Record<AgentGaze, [number, number]> = {
  center: [0, 0],
  left: [-0.8, 0],
  right: [0.8, 0],
  up: [0, -0.7],
  down: [0, 0.7],
  // Cross-eyed: each pupil points inward toward the Y stem (斗鸡眼).
  crossed: [0.95, 0.2]
}

function eyeSvg(cx: number, cy: number, style: AgentEyeStyle, gaze: AgentGaze, side: 'left' | 'right'): string {
  if (style === 'happy' || (style === 'wink' && side === 'right')) {
    return `<path class="af-eye" d="M${cx - 2.1} ${cy + 0.55} Q${cx} ${cy - 2.05} ${cx + 2.1} ${cy + 0.55}" />`
  }
  if (style === 'sleepy') {
    return `<path class="af-eye" d="M${cx - 2} ${cy - 0.1} Q${cx} ${cy + 1.5} ${cx + 2} ${cy - 0.1}" />`
  }
  const wide = style === 'wide'
  const r = wide ? 2.65 : 2.05
  const pr = wide ? 1.05 : 0.95
  const [ox, oy] = GAZE_OFFSET[gaze]
  const gx = gaze === 'crossed' ? (side === 'left' ? ox : -ox) : ox
  const gy = oy
  const scale = wide ? 1.05 : 1
  return (
    `<circle class="af-eye" cx="${cx}" cy="${cy}" r="${r}" />` +
    `<circle class="af-pupil" cx="${(cx + gx * scale).toFixed(2)}" cy="${(cy + gy * scale).toFixed(2)}" r="${pr}" />`
  )
}

function mouthSvg(style: AgentMouthStyle): string {
  switch (style) {
    case 'grin':
      return '<path class="af-mouth" d="M10.6 21.5 Q16 27.9 21.4 21.5" />'
    case 'flat':
      return '<path class="af-mouth" d="M12.1 23.1 H19.9" />'
    case 'smirk':
      return '<path class="af-mouth" d="M11.5 23.2 Q15.5 25.6 20.6 21.7" />'
    case 'open':
      return '<ellipse class="af-mouth" cx="16" cy="23.2" rx="2.45" ry="1.85" />'
    case 'frown':
      return '<path class="af-mouth" d="M11.7 24.5 Q16 20.6 20.3 24.5" />'
    case 'smile':
    default:
      return '<path class="af-mouth" d="M11.1 22.1 Q16 25.9 20.9 22.1" />'
  }
}

/** Inline SVG for the configured face. */
export function agentFaceSvg(face: AgentFaceConfig, size = 20, strokeWidth = 1.45): string {
  const f = normalizeAgentFace(face)
  return (
    `<svg class="agent-face" viewBox="0 0 32 32" width="${size}" height="${size}" fill="none" ` +
    `stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">` +
    `<circle class="af-outline" cx="16" cy="16" r="13" />` +
    // Yeston's Y: arms from the top plus the stem between the eyes.
    `<path class="af-y" d="M11.3 8.1 L16 13 V18.7" />` +
    `<path class="af-y" d="M20.7 8.1 L16 13" />` +
    eyeSvg(10.85, 16.2, f.eyes, f.gaze, 'left') +
    eyeSvg(21.15, 16.2, f.eyes, f.gaze, 'right') +
    mouthSvg(f.mouth) +
    `</svg>`
  )
}
