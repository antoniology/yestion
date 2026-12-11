/**
 * The Yestion app icon.
 *
 * A rounded outline with a geometric, round-capped Y inside — no serif, no
 * blue dot. The colours come from the current UI theme, so Midnight Slate gets
 * a dark-blue field with a light-blue mark and Solarized Warm Light gets warm
 * beige with an orange mark. The shape (rounded / circle / square) is a
 * user setting.
 *
 * The SVG is rasterised in a canvas and handed to the main process, which sets
 * the Dock icon at runtime; resources/icon.svg carries the same design for the
 * bundle icon built into the .app.
 */

export type AppIconShape = 'rounded' | 'circle' | 'square'

interface Palette {
  bg: [string, string]
  mark: [string, string]
}

/** Per-theme two-stop gradients. Keep in step with THEMES in themes.ts. */
const PALETTES: Record<string, Palette> = {
  octarineDark: { bg: ['#181513', '#28231d'], mark: ['#d79a62', '#f2d3b0'] },
  warmPaperLight: { bg: ['#f8f3e8', '#e8dcc6'], mark: ['#a44b22', '#d9834f'] },
  midnightSlate: { bg: ['#0c1523', '#1d3149'], mark: ['#8fc2f7', '#dcecff'] },
  sageMist: { bg: ['#eff3e8', '#dae5d1'], mark: ['#4b7250', '#8bae7f'] },
  solarizedWarmLight: { bg: ['#fbf3df', '#eeddbd'], mark: ['#b15410', '#e78a37'] }
}

const FALLBACK: Palette = PALETTES.octarineDark

let shape: AppIconShape = 'rounded'

function palette(): Palette {
  const id = document.documentElement.dataset.theme || 'system'
  const kind = document.documentElement.dataset.themeKind
  const key = id === 'system' ? (kind === 'dark' ? 'octarineDark' : 'warmPaperLight') : id
  return PALETTES[key] ?? FALLBACK
}

function geometry(): { rx: number; innerRx: number; inset: number } {
  if (shape === 'circle') return { rx: 460, innerRx: 352, inset: 160 }
  if (shape === 'square') return { rx: 92, innerRx: 64, inset: 150 }
  return { rx: 210, innerRx: 150, inset: 150 }
}

/** The icon as an SVG string. Shared by the Dock icon and the fallback asset. */
export function appIconSvg(): string {
  const { bg, mark } = palette()
  const { rx, innerRx, inset } = geometry()
  return `<svg width="1024" height="1024" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="52" y1="52" x2="972" y2="972" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="${bg[0]}"/>
      <stop offset="1" stop-color="${bg[1]}"/>
    </linearGradient>
    <linearGradient id="mark" x1="150" y1="150" x2="874" y2="874" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="${mark[0]}"/>
      <stop offset="1" stop-color="${mark[1]}"/>
    </linearGradient>
  </defs>
  <rect x="52" y="52" width="920" height="920" rx="${rx}" fill="url(#bg)"/>
  <rect x="${inset}" y="${inset}" width="${1024 - inset * 2}" height="${1024 - inset * 2}" rx="${innerRx}" fill="none" stroke="url(#mark)" stroke-width="28"/>
  <path d="M356 320 L512 520 L668 320" fill="none" stroke="url(#mark)" stroke-width="92" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M512 520 L512 760" fill="none" stroke="url(#mark)" stroke-width="92" stroke-linecap="round"/>
</svg>`
}

/** Data URL for showing the icon in the settings preview. */
export function appIconDataUrl(): string {
  const svg = appIconSvg()
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
}

/** Rasterise the SVG at Dock resolution and hand it to the main process. */
async function pushAppIcon(): Promise<void> {
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(appIconSvg())
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 1024
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(img, 0, 0, 1024, 1024)
    await window.api.setAppIcon(canvas.toDataURL('image/png'))
  } catch {
    /* the Dock icon is cosmetic; never let it throw into the app */
  }
}

/** Choose the outline shape; persists through the caller. */
export function setAppIconShape(next: AppIconShape, applyNow = true): void {
  shape = next === 'circle' || next === 'square' ? next : 'rounded'
  if (applyNow) void pushAppIcon()
}

/** Re-render after a theme (or system appearance) change. */
export function applyAppIconForCurrentTheme(): void {
  void pushAppIcon()
}
