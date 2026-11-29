# Yestion — visual language and UX principles

Yestion is a calm, local-first academic workspace and active-recall studio for
macOS. Its foundation is deliberately simple: Markdown pages, `.qz` exam papers,
a KaTeX editor, PDF export, and the in-process `pi` agent. This document
describes the visual and interaction direction of the app. It is the reference
for how Yestion should look, and it explains why the current interface makes the
choices it does.

The reference is **Octarine**: warm, quiet, batteries-included, and opinionated
about writing rather than about chrome. The goal is not decoration. It is a
surface that disappears while you read and write, and becomes keyboard-fast when
you need to navigate.

## The brief

A school year is long, and the app is open all day next to a browser. It should
feel like paper and a good desk, not a dashboard:

- **Writing first.** The page is the product. Chrome recedes until called.
- **Warm, not sterile.** Paper is warm off-white; dark mode is soft charcoal,
  never pure black. Hairlines are quiet, not high-contrast rails.
- **One system.** One spacing scale, one type scale, one accent, one border
  treatment. Fewer materials, used consistently.
- **Keyboard-first.** Navigation and commands should never require the mouse.
  `Cmd+K` is the front door to the app; `[[` is the front door to a page.
- **Calm AI.** Help is available where the writing happens, but never edits
  silently and never takes over the page.

## Aesthetic and palette

The material rule is **warm paper, quiet glass, one hairline**. A surface is
either:

- **Paper** — the document and reading surface. Opaque, full-bleed, no shadow,
  no rounded card.
- **Chrome** — sidebar, tabs, toolbars, popovers, command palette. A slightly
  lifted surface with a 1px hairline, generous padding, and a soft edge. No
  heavy blur or stacked shadows; translucency is a hint, not a material.

Avoid harsh `#000` / `#fff` contrast. Ink is a warm near-black; paper is a warm
near-white. In dark mode, charcoal panels separate by luminance and a hairline,
not by pure-black holes.

### Core tokens

Light:

```
--paper          #faf7f1   the page
--surface        #f3eee4   chrome / sidebar
--surface-2      #ece4d6   hover, selected row, field fill
--ink            #2d2823   primary text
--ink-2          #6b6257   secondary text
--ink-3          #9a9084   metadata, placeholder
--hairline       rgba(45, 40, 35, 0.10)
--accent         #a86a4a   terracotta: one accent, used sparingly
--accent-soft    rgba(168, 106, 74, 0.12)
--success        #5f7f67   muted sage
--warning        #a4793f   muted ochre
--danger         #a4574f   muted clay
```

Dark:

```
--paper          #1b1a18
--surface        #23211e
--surface-2      #2b2824
--ink            #ece5d9
--ink-2          #b3a99b
--ink-3          #857b6f
--hairline       rgba(236, 229, 217, 0.12)
--accent         #c58a62
--accent-soft    rgba(197, 138, 98, 0.16)
--success        #89a58d
--warning        #c39a62
--danger         #c47b72
```

The shipped token names in `themes.ts` are the implementation of this palette
(`--bg`, `--panel-bg`, `--paper`, `--text`, `--muted`, `--muted-2`, `--muted-3`,
`--accent`, `--border`, `--field-bg`, `--hairline`, the `--shadow-*` family).
Every preset
is a **complete** palette, not a partial override: a missing editor token used
to fall back to the browser's default colour, which reads as black-on-black in
dark themes. Warm shadows are shared by every preset, so a theme swap never
introduces a cold blue-grey edge.

### Theme presets

Themes are CSS-variable palettes applied at the root, so they reach the editor,
sidebar, tabs, modals, PDF print host, and the `.qz` exam runner without any
component opting in:

| Preset | Kind | Character |
| --- | --- | --- |
| Follow macOS System | system | resolves to light/dark at apply time |
| Octarine Dark | dark | soft charcoal, terracotta accent |
| Warm Paper Light | light | warm off-white paper, clay accent |
| Midnight Slate | dark | cooler charcoal, restrained accent |
| Sage Mist | light | green-grey paper |
| Solarized Warm Light | light | low-contrast warm paper |

Rules:

- **Hairlines are 1px and low contrast.** Use them to separate chrome from
  paper, rows in a list, and the edge of a popover. Do not outline every card.
- **One accent.** Terracotta marks focus, active navigation, links, and the
  primary action. Semantic colours are muted and only used for state.
- **Whitespace is the main hierarchy tool.** Prefer 24/32/48px gaps over
  dividers, boxes, and uppercase labels.
- **Radii are small and functional.** 6–10px for fields and popovers; the page
  and sidebar are square-edged. No pill-shaped chrome.
- **No decorative gradients in the UI.** Gradients belong to the app icon, not
  to buttons, headings, or panels.
- **Shadows only for floating surfaces.** A popover may use one soft shadow;
  the page and sidebar never do.

## Typography and editor experience

- **Chrome:** the platform system UI face (SF Pro on macOS), sentence case.
- **Reading:** a comfortable serif is available for academic reading, with
  **Computer Modern** bundled for maths-heavy pages and PDF export. The default
  remains the system face; the reading face is a choice, not a costume.
- **Maths:** KaTeX everywhere. `$inline$` and `$$display$$` render in the editor,
  in preview, and in exported PDFs. Do not degrade formulas to images.
- **Code:** a mono face only for code and the Markdown source view.

Type scale:

| Role | Size | Weight | Where |
| --- | --- | --- | --- |
| large title | 32 | 650 | page title, welcome |
| title | 24 | 620 | h1 in a document |
| heading | 18 | 600 | h2 |
| body | 15 | 400 | prose, leading 1.65 |
| ui | 13 | 450 | sidebar, buttons, tabs |
| label | 12 | 500 | toolbar, breadcrumb, metadata |
| micro | 11 | 550 | counts, shortcuts |

Rules:

- Sentence case for every label. No uppercase eyebrows or tracked-out all-caps.
- Tighten tracking slightly as type grows; leave body at 0.
- The editor is **distraction-free WYSIWYG** (TipTap). Markdown syntax such as
  `**bold**` becomes formatting as you type; source mode is available when you
  want the bytes.
- **Slash commands** (`/`) are the primary insert surface: heading, list,
  table, maths, image, page break, columns, quiz. The menu should be fast,
  keyboard-navigable, and dismissible with Escape.
- **Focus Mode** dims everything except the current sentence or paragraph.
  It is a reading/writing aid, not a separate document mode; `Cmd+K` and
  navigation still work while it is on.
- **No animation on keyboard-initiated actions.** Tab switching, focus mode,
  command palette opening, and slash-menu navigation must feel instant.
  Transitions are reserved for pointer gestures and surface entrances.

## The icon system — zero emoji

Interface icons are **strictly monochrome line art**, drawn on a 24×24 grid with
a `1.5px` stroke and `currentColor`. There is no emoji in the chrome: no 📁, no
📘, no ⚙, no 📎. An emoji is a platform-dependent, full-colour glyph in a
one-colour interface, and it is the strongest "toy" signal an app can carry.

`src/renderer/src/icons.ts` is the single source of interface icons:

- `iconSvg(name, size)` returns markup for `innerHTML` sites.
- `iconEl(name, size)` returns an element for DOM sites.
- `applyIcon(slot, icon, size)` is used where a **file's own icon** must win:
  the sidebar tree, page title, breadcrumb, and an in-page page reference.

Everything else is line art, so nothing depends on whichever emoji font the
platform ships and nothing inherits an emoji's colour. A page may still wear its
own emoji or custom icon — that is document content, not chrome. Deliberately
kept as typographic glyphs: `✕ ↑ ↓ ⏎ ⇧ ⌘` and the theme's own coloured
affordances (todo boxes, warning edges, drag cues).

## Layout hierarchy

```
┌──────────────┬─────────────────────────┬────────────────┐
│ ◀ ▶  tabs         +      ∥  ✦  ⤢  ⚙  │   38px titlebar │
├──────────────┼─────────────────────────┴────────────────┤
│ Folder ⌄     │  Note title        ——  H1 · H2 · H3      │  two-zone band
│ Search ⌘K    ├──────────────────────────────────────────┤
│ ▦ ▤ ▥ ◇ ⌂ ✓ ▨ │                                          │
│ Pinned       │        paper — 700px reading column      │
│ Notes tree   │        (centred, cursor-aware gutter)    │
│              │                                          │
│ ┌──────────┐ │                                    123 w │
│ │ calendar │ │                                    stats │
│ └──────────┘ │                                          │
├──────────────┤                                          │
│ New page     │                                          │
└──────────────┴──────────────────────────────────────────┘
```

- **One flush titlebar** across the top, holding the traffic-light inset,
  navigation, open tabs, and view switches. It is a sibling of the app shell so
  the drag strip spans the whole window.
- **The note header is a flush two-zone band**, not a floating card. The left
  zone carries the page identity (icon, title, breadcrumb); the right zone
  carries quiet metadata and actions. One hairline under the band separates it
  from paper — no shadow, no card radius.
- **The reading column is 700px**, centred in the paper. Headings get a
  cursor-aware left gutter: `H1`, `H2`, `H3` tags appear only while the caret is
  in the block (or the block is hovered), then fade back so the margin is quiet
  while reading.
- **A floating stats pill** sits bottom-right over the page: word count and
  reading time, low contrast, never in the document flow.
- **The sidebar is a three-zone column**: (1) workspace switcher and 7-mode
  strip at the top, (2) scrolling pinned list + notes tree in the middle, (3) a
  docked calendar above the footer at the bottom. The calendar is chrome: it is
  drawn even before a folder is open, so the sidebar always has its footing.
- **Row heights come from one scale**: 24 / 28 / 32, not from padding picked
  per component.

## The 7-mode sidebar

The top of the sidebar is a fixed three-part workspace header: the **workspace
switcher** (`Folder ⌄`) and the **search button** (`Cmd+K`), then a **seven-icon
mode strip**. The mode strip is a radio group, not a menu; the active mode is a
soft fill plus a hairline, and the mode persists across launches.

| Mode | What it shows |
| --- | --- |
| **Notes** | The folder tree of Markdown pages and `.qz` papers. |
| **Templates** | Reusable page templates; create a page from one. |
| **Views** | Recently Written, Pending Tasks, Exam Papers (`.qz`), All Notes. |
| **Graph** | The `[[wikilink]]` network over the same files. |
| **Inbox** | `Inbox.md` as a quick-capture surface. |
| **Tasks** | Every `- [ ]` checkbox aggregated across the workspace. |
| **Files & Media** | Images, scans, PDFs, and other attachments. |

Below the strip, the **Pinned** section is persistent and appears in every mode.
Pins are per-workspace and stored locally; they are a navigation aid, never a
second copy of the file.

The **Notes** tree is deliberately clean: it hides `Daily/`, `Weekly/`,
`Inbox.md`, and the hidden attachment folders, because those surfaces are
reachable through the calendar, Inbox mode, and Files & Media instead. There is
**no `Bin` folder**. Deleting a page moves the file to the macOS native Trash
(`shell.trashItem`), so the workspace never accumulates an in-app graveyard and
a deletion is still recoverable in Finder.

## Daily and Weekly Desk calendar

A monthly calendar is **docked at the bottom of the sidebar**. It is a desk
calendar, not a widget: week numbers (`WN`) are shown in the first column, days
with a note carry a small indicator dot, and clicking a day opens that note.

Notes are plain files with human-readable titles derived from the date:

- `Daily/YYYY-MM-DD.md` → **Wednesday, November 25**
- `Weekly/YYYY-Www.md` → **Week 48**

The calendar is **stutter-free by construction**:

- Creating a daily or weekly note opens it **optimistically in memory** — the
  tab, title, and calendar dot paint before the file round-trip completes.
- The filesystem watcher is aware of the app's own writes and suppresses the
  resulting event, so the note never flickers closed and reopened while saving.
- The calendar re-reads only what changed; it does not rebuild the whole grid on
  every keystroke or every watcher tick.

## Tabs

Tabs are **Obsidian-style but deduplicated**: opening the same file twice
activates the existing tab instead of creating a second one. Tabs preserve more
than a path — each tab remembers its scroll position, cursor selection, and (for
a `.qz` paper) the live exam attempt and timer state.

- `Cmd+T` opens a new blank tab, `Cmd+W` closes the current tab, and
  `Cmd+Shift+T` reopens the most recently closed tab.
- Tabs can be dragged to reorder; the shown page follows its tab.
- The open tab set is restored on launch.
- `Ctrl+Tab` / `Ctrl+Shift+Tab` cycle, `Cmd+1…9` jump directly, and the app menu
  exposes the same commands as a second path.

## Settings and keybinds

`Cmd+,` opens a two-column Settings modal: a nav rail on the left (Appearance &
Themes, Editor & Typography, Keybinds, Agent, About) and one pane at a time on
the right. It inherits the active theme tokens like every other surface.

- **Appearance & Themes** chooses the workspace and a theme preset. Presets are
  swatches, not a raw dropdown, but a plain `<select>` remains for keyboard use.
- **Editor & Typography** sets the reading font, size, and counting mode.
- **Agent** configures `pi`: providers, models, the default model, thinking
  level, and live status. Provider keys are stored in the **macOS Keychain**;
  anything already in `~/.pi/agent` is imported on first run.
- **Keybinds** is the central registry. Every navigation, tab, sidebar, focus,
  and daily-note shortcut is described in one place
  (`src/renderer/src/keybinds.ts`), matched by one capture-phase listener, and
  editable from this pane.

The keybind registry stores a shortcut as a canonical string
(`Meta+Shift+T`, `Ctrl+Tab`) so the same value can be recorded, rendered in a
pill, compared for conflicts, and persisted without representations drifting.
Recording a combination **checks for conflicts before saving** and names the
command that already owns it; every binding can be reset individually, and the
whole registry can be reset to defaults. Menu accelerators remain as a second
path because macOS fires them without a renderer key event.

## AI philosophy

AI is **optional and non-intrusive**.

- **Default:** the in-process `pi` agent in an optional sidebar. It can read,
  write, and search the workspace, and the user can close it entirely.
- **One harness.** Yestion ships `pi`; the Settings Agent pane configures it
  directly. There is no second harness to choose, and no "Off means a different
  agent" ambiguity.
- **Inline selection rewrite:** select a passage, describe the change, and
  review a **diff preview** before accepting. The original text is undoable.
  This is Octarine's writing-assistant model, applied to academic prose.
- **No silent edits.** The agent may propose and write when asked, but the UI
  must show what changed and keep an undo path.
- **Local by default.** Notes stay in the chosen folder. Provider keys stay in
  the macOS Keychain. A local model is a first-class option; a cloud provider
  receives only the prompt and context the user sends.

## Motion

- Durations: 140ms for press/focus feedback, 240ms for popovers, 380ms for
  larger surface changes.
- Easing: `cubic-bezier(.16, 1, .3, 1)`, asymmetric exits.
- Honour `prefers-reduced-motion`.
- **Nothing animates on a keyboard-initiated action.** Keyboard speed is part of
  the design, not an optimisation.

## Technical foundations that must not regress

The visual direction must never compromise the file model or the editor's
round-trip guarantees.

### Electron architecture

```
src/main      Electron main process: workspace filesystem, watcher, daily and
              weekly notes, agent, printing, settings, vault, Trash
src/preload   contextBridge API; src/preload/index.d.ts is the renderer contract
src/renderer  UI, TipTap editor, quiz runner, agent panel
```

- `contextIsolation` is on. Renderer code calls `window.api.*` only, never
  `ipcRenderer` directly.
- A new capability needs three pieces: an `ipcMain.handle` in
  `src/main/index.ts`, a forwarder in `src/preload/index.ts`, and its signature
  in `src/preload/index.d.ts`.
- Main → renderer pushes use `webContents.send` plus an `on…` subscriber that
  returns an unsubscribe function.
- Filesystem, dialogs, PDF printing, agent execution, settings, and Trash stay
  in main. Rendering, editing, calendars, and the save queue stay in the
  renderer.
- **Quit is clean.** `before-quit` stops the watcher, disposes the `pi` session,
  destroys the print host, closes the vault, destroys every window, and exits
  directly, so `Cmd+Q` leaves no orphaned process behind.

### Save path

Saves are debounced and queued in `src/renderer/src/main.ts`
(`enqueueSave` → `drainSaveQueue` → `window.api.wsSave`). An unedited page writes
back the **original loaded Markdown bytes**, so viewing a page never reformats
it. Rich edits use `richEditor.getMarkdown()`; source edits come from CodeMirror.
Main writes through `serializePageFile(title, icon, body)`:

```
---
title: <yaml-escaped title>
icon: <yaml-escaped icon, only if set>
---

<body>
```

`parsePageFile` is the only front-matter parser: CRLF tolerant, tolerant of an
empty block, and it heals legacy double-escaped values.

### TipTap Markdown round-trips

Custom syntax has a parse path and a serialize path. Open an unedited page and
save it: the bytes must be unchanged. Every supported construct must survive a
save → close → reload cycle.

- **Highlights:** `<h>text</h>` is yellow; `<h><g>…</h>`, `<h><b>…</h>`,
  `<h><p>…</h>`, `<h><v>…</h>`, `<h><o>…</h>`, `<h><r>…</h>` are coloured.
  `<h>` must stay an inline tag in the lenient HTML-block rule, or its inner
  Markdown comes back as raw text.
- **Maths:** `$inline$` and `$$display$$`; multiline display math uses
  `$$\n…\n$$`. `\(…\)`, `\[…\]`, and bare LaTeX environments are accepted on
  read. Empty maths serializes as `$\; $` / `$$\;$$` so it does not collapse.
  TeX whitespace is user-authored; do not normalise it.
- **Line structure:** `breaks: true` makes every newline a real break. An empty
  paragraph serializes as a lone `\`, a hard break as `\`, and a trailing break
  in a paragraph emits only `\` (no extra blank line). A document ending in a
  break gets a terminating newline on save. CJK emphasis repair inserts a
  zero-width space in memory and strips it before writing.
- **Tables:** default pipe tables; `repairTables` runs on read only and tolerates
  a trailing `\` after the final pipe and short separator rows. Simple tables
  stay pipes. Styled tables (`borderless`, `latex`/booktabs) and complex cells
  serialize as complete HTML `<table>` with `data-table-style` /
  `data-bold-axis`; never downgrade them to pipes or drop the wrapper.
- **Raw HTML / inline SVG:** diagrams and embeds are atomic `rawHtml` nodes
  whose exact outerHTML is written back verbatim. Do not sanitise, pretty-print,
  re-escape, or reorder them. Cosmetic `<div align>` wrappers around plain
  images are the one narrow exception and become normal image nodes.
- **Images:** relative paths are canonicalised (`%20`, `%28`, `%29`) so
  filenames with spaces or brackets round-trip. Resized/aligned images are raw
  inline `<img width=… data-align=…>`; markdown has no native size syntax.
- **Other HTML-backed blocks:** `<div data-type="page-break">`, columns
  (`<div data-ycols>` / `<div data-ycol>`), and raw HTML blocks each need both
  parse and serialize sides preserved.

### `.qz` exam engine

A `.qz` file is a full exam, quiz, or flashcard deck: YAML front matter, then
descriptor tags and blocks. `src/renderer/src/qz.ts` is pure TypeScript and
`src/renderer/src/quiz-pane.ts` owns the runner.

- Descriptors: `<type = exam|quiz|flashcard>`, `<page = cont|sep>`,
  `<timing = …|individual>`, `<passage = true|false>`.
- Blocks: `<text>`, `<scoring>`, `<passage:id>`, `<q:type …>`; question types
  are `mcq`, `tf`, `blank`, `short`, `long`, `num`, `match`, `order`, `card`,
  `free`.
- Body conventions: `- [x]` options, `{{answer|alternative}}` blanks,
  `left :: right` pairs, numbered ordering items, `<answer>`, `<unit>`,
  `<tolerance>`.
- Unknown types degrade to `free`; malformed descriptors become parse errors;
  every tag is stripped before a Markdown renderer sees a prompt.
- The runner never opens the paper in the page editor and never saves it back
  through `wsSave`. In-flight attempts live under `.yestion/attempts/` and the
  `.qz` file is read-only.
- The exam runner inherits the active theme tokens, including the reading column
  width and the zero-emoji icon set.

### Compatibility identifiers

Internal names that appear on disk or in serialized DOM are **not** part of the
visual language. Do not rename these without a migration:

- `.yestion/` workspace markers, vault folders, and `.yestion/attempts/` files.
- `data-type="yestion-*"` DOM markers and other internal parse/serialize tokens.
- Existing `.md` and `.qz` files; the file format is unchanged.
- The `YESTION_*` environment variables used by tests and development tools.

User-facing names, window titles, macOS menu labels, the Keychain service name,
and the app-data identifier all use **Yestion**.

## Implementation status

| Direction | Status |
| --- | --- |
| Warm paper / charcoal palette, hairlines | Working — Octarine presets |
| Multi-preset CSS-variable theme system | Working |
| TipTap WYSIWYG, source mode, KaTeX, PDF | Working |
| Slash commands, Computer Modern | Working |
| 3-zone sidebar and 7-mode switcher | Working |
| Daily / Weekly Desk calendar | Working |
| Zero-emoji 1.5px vector icon pack | Working |
| Obsidian-style deduplicated tabs | Working |
| Keybind registry and Settings modal | Working |
| Backlinks, YAML Table/Kanban views | Planned |
| Inline AI rewrite with diff preview | Planned |
| Quick Capture, iPhone QR exam capture | Planned |
