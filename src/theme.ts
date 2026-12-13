import type {
  DesktopTerminalPalette,
  DesktopTheme,
  DesktopThemeColors,
  DesktopThemeTypography
} from '@hermes/plugin-sdk'
import { LIGHT_VARS } from './light'
import { MARBLE_URL } from './marble'
import { accentsFor, PLUGIN_LABEL, THEME_NAME, type Tone, MUTED_DARK, MUTED_LIGHT } from './logic'

/*
 * Mercury Pagan v3 + Quicksilver (MERCURY/shell/theme/pagan.css) for Hermes Desktop.
 *
 * Tier I  — the DesktopTheme itself: colours, type, and token-level customCSS (`--portal-*`).
 * Tier II — customCSS on Desktop's own markup hooks (`data-slot`, `data-role`, portal classes).
 *           These are Desktop internals, not SDK API: when Desktop renames one, that piece quietly
 *           falls back to stock.
 * Tier III — attributes the plugin's overlay code sets (`data-pagan-*`), which turn on the staff layout
 *           and the presence's room. See overlay.ts.
 *
 * Every rule is gated on the Pagan theme being painted, so switching theme removes all of it.
 */

const SERIF = "'Cormorant Garamond', 'Cormorant', Georgia, serif"
/** The thin Garamond for reading and UI alike (Cormorant's light strokes, set a size up). */
const BOOK = "'Cormorant Garamond', 'Cormorant', 'EB Garamond', Georgia, serif"
const CAPS = "'Cinzel', 'Cormorant Garamond', Georgia, serif"
const SANS = "'Inter', 'Mona Sans', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
const MONO = "'JetBrains Mono', 'IBM Plex Mono', ui-monospace, 'SF Mono', 'Cascadia Mono', Consolas, monospace"

/** Pagan reads as a book: the serif is the UI face too, the sans only a fallback. Code stays mono.
 *  Cormorant's small x-height reads about a fifth smaller than Desktop's sans, so every UI type step
 *  is set up by TYPE_SCALE (on top of Desktop's own chat text scale and window zoom). */
export const TYPE_SCALE = 1.2
const UI_SERIF = `${BOOK}, ${SANS}`

export const PAGAN_TYPOGRAPHY: DesktopThemeTypography = {
  fontSans: UI_SERIF,
  fontMono: MONO,
  fontUrl:
    'https://fonts.googleapis.com/css2?family=Cinzel:wght@400;500&family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;0,600;0,700;1,300;1,400;1,500&family=EB+Garamond:ital,wght@0,400;0,500;1,400&family=Inter:wght@300;400;500;600&display=swap'
}

/** The ash grey of the panes either side of the chat (chat list, side panel) and the tab header;
 *  the rail and the chat itself are true black. Opaque, so it never depends on the window's tint. */
export const ASH = '#0b0b0b'

/** Ink on an accent fill: near-black for both gold and silver. */
const ON_ACCENT = '#0a0906'

export function buildColors(accent: string, mode: 'light' | 'dark' = 'dark'): DesktopThemeColors {
  return {
    background: '#000000',
    foreground: '#ece9e2',
    card: '#070708',
    cardForeground: '#ece9e2',
    muted: mode === 'light' ? MUTED_LIGHT : MUTED_DARK,
    mutedForeground: '#a39f96',
    popover: '#050506',
    popoverForeground: '#ece9e2',
    primary: accent,
    primaryForeground: ON_ACCENT,
    secondary: '#0e0e11',
    secondaryForeground: '#ece9e2',
    accent: '#16161a',
    accentForeground: '#ece9e2',
    border: '#1a1a1f',
    input: '#2a2a31',
    ring: accent,
    midground: accent,
    midgroundForeground: ON_ACCENT,
    composerRing: accent,
    destructive: '#e08b72',
    destructiveForeground: ON_ACCENT,
    sidebarBackground: ASH,
    sidebarBorder: '#1a1a1f',
    userBubble: '#0e0e11',
    userBubbleBorder: '#2a2a31'
  }
}

export function buildTerminal(accent: string): DesktopTerminalPalette {
  return {
    foreground: '#ece9e2',
    cursor: accent,
    selectionBackground: `${accent}33`,
    black: '#070708',
    red: '#e08b72',
    green: '#9fbf8a',
    yellow: '#d6b46c',
    blue: '#8fa8c4',
    magenta: '#b89ac4',
    cyan: '#8fbfb8',
    white: '#cfcac0',
    brightBlack: '#5c5850',
    brightRed: '#f0a48c',
    brightGreen: '#b8d6a4',
    brightYellow: '#ecd08f',
    brightBlue: '#adc2da',
    brightMagenta: '#d0b6dc',
    brightCyan: '#aad6cf',
    brightWhite: '#f5f2ea'
  }
}

/** Every rule below applies only while Pagan is the painted theme in the Portal shell. */
export const P = `:root:root[data-shell='portal'][data-custom-skin]:is([data-hermes-theme="${THEME_NAME}"], [data-hermes-theme^="${THEME_NAME}-accent-"])`

/** Running tool rows carry Desktop's spinner (`role=status`), whatever the UI language. */
const RUNNING = `:has([data-slot=tool-glyph] [role=status])`
/** The landing composer, as Desktop's own rule names it (beats its `content: none`). */
const DOCK = `[data-chat-landing='true'] [data-slot='composer-dock'][data-redesigned-composer]:not([data-popped-out])`
/** Chat rows that wear the ribbon: the open chat, and any chat he's working in or that needs you. */
const RIBBON = `.portal-session-row:is([aria-current=page], [data-working], :has(> [data-slot=session-status][data-state='needs-input']))`
/** The pane the overlays live in, while the staff divides it. */
const STAFF = `[data-chat-surface][data-pagan-staff]:not([data-chat-landing='true'])`

const CADUCEUS =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.6' stroke-linecap='round'%3E%3Cpath d='M12 3v19'/%3E%3Ccircle cx='12' cy='3.2' r='1.6' fill='black'/%3E%3Cpath d='M12 6c-3-2-7-2-9-1 2 0 5 1 9 3M12 6c3-2 7-2 9-1-2 0-5 1-9 3'/%3E%3Cpath d='M12 9c4 1 4 4 0 5s-4 4 0 5M12 9c-4 1-4 4 0 5s4 4 0 5'/%3E%3C/svg%3E\")"

/** Pagan's animated pieces, frozen under `scope`. */
const STILL = (scope: string) => `${[
  `[data-slot=tool-block][data-tool-row]::after`,
  `[data-slot=tool-block][data-tool-row] [data-slot=tool-title] > span`,
  `[data-slot=tool-approval-stack] [data-slot=card-stack] > *`,
  `.portal-session-row::after`,
  `${DOCK}::before`,
  `${DOCK}::after`,
  `#pagan-fx, #pagan-fx *, #pagan-fx *::before, #pagan-fx *::after`
]
  .flatMap(sel => sel.split(', '))
  .map(sel => `${scope} ${sel}`)
  .join(',\n')} { animation: none !important; }`

const glow = (pct: number) => `color-mix(in srgb, var(--pg-acc) ${pct}%, transparent)`

/* ─────────────────────────────── Tier I: tokens ─────────────────────────────── */
const TOKENS = `
${P} {
  --pg-acc: var(--theme-primary);
  --pg-on-acc: ${ON_ACCENT};
  --pg-acc-dim: color-mix(in srgb, var(--pg-acc) 42%, #000);
  --pg-star: none;
  --pg-star-text: none;
  --pg-serif: ${SERIF};
  --pg-book: ${BOOK};
  --pg-caps: ${CAPS};
  --pg-caduceus: ${CADUCEUS};
  --pg-pos: 0.5;
  --pg-gap: 26px;
  --pg-type: ${TYPE_SCALE};
  --pg-ash: ${ASH};

  /* Every UI type step a size up for the serif (Desktop: type.css). */
  --portal-type-section-size: calc(0.875rem * var(--pg-type));
  --portal-type-body-size: calc(0.875rem * var(--pg-type));
  --portal-type-ui-size: calc(0.875rem * var(--pg-type));
  --portal-type-meta-size: calc(0.75rem * var(--pg-type));
  --portal-type-micro-size: calc(0.75rem * var(--pg-type));
  --portal-type-keycap-size: calc(0.6875rem * var(--pg-type));
  --portal-type-composer-size: calc(0.9375rem * var(--pg-type));
  --portal-type-composer-line: calc(1.375rem * var(--pg-type));
  --portal-type-compact-size: calc(0.8125rem * var(--pg-type));
  --portal-type-caption-size: calc(0.75rem * var(--pg-type));
  --portal-type-chip-size: calc(0.75rem * var(--pg-type));
  --portal-type-display-sm-size: calc(1.25rem * var(--pg-type));

  --portal-font-display: ${SERIF};
  --portal-font-body: var(--dt-font-chosen, 'Cormorant Garamond'), ${UI_SERIF};
  --portal-font-signal: var(--dt-font-chosen, 'Cormorant Garamond'), ${UI_SERIF};
  --portal-weight-display: 500;
  --portal-tracking-display: 0.01em;
  --portal-tracking-title: 0.01em;
  --portal-tracking-caption: 0.24em;
  --portal-sidebar-wordmark-tracking: 0.32em;

  --portal-radius-composer: 3px;
  --portal-radius-composer-control: 999px;
  --portal-radius-chip: 2px;
  --portal-radius-control: 2px;
  --portal-radius-surface: 2px;
  --portal-radius-card: 2px;
  --portal-radius-floating: 3px;
  --portal-radius-panel: 3px;
  --portal-radius-tile: 2px;

  --portal-skin-window: #000;
  --artwork-paint: linear-gradient(transparent);
  --artwork-panel-noise: linear-gradient(transparent);
  --artwork-stage-noise: linear-gradient(transparent) !important;
  --portal-surface-canvas: #000 !important;
  --portal-surface-stage: #000 !important;
  --portal-surface-stage-veil: transparent !important;
  --portal-surface-stage-veil-conversation: transparent !important;
  --portal-page-background: #000;
  --portal-sidebar-background: var(--pg-ash);
  --portal-sidebar-panel-background: var(--pg-ash);
  --portal-page-sidebar-background: var(--pg-ash);
  --portal-rail-fill: #000;
  --portal-composer-fill: #070708;
  --portal-surface-chrome: #050506;
  --portal-surface-card: #070708;
  --portal-sidebar-agent-fill: #070708;
  --portal-sidebar-agent-fill-open: #0b0b0d;
  --portal-sidebar-agent-rule: #1a1a1f;
  --portal-sidebar-agent-rule-open: var(--pg-acc-dim);
  --portal-sidebar-agent-shadow: none;
  --portal-sidebar-agent-texture-opacity: 0;
  --portal-shadow-composer: 0 18px 50px rgba(0, 0, 0, 0.6);
  --portal-shadow-floating: 0 20px 50px rgba(0, 0, 0, 0.7);
  --portal-status-online: var(--pg-acc);
  --portal-status-attention: #d6b46c;
  --portal-status-error-ink: #e08b72;

  /* Desktop's brand blue (links, badges, toggles, focus rings) wears the Pagan accent instead. */
  --portal-raw-accent: var(--pg-acc);
  --portal-raw-accent-on: ${ON_ACCENT};
  --portal-raw-accent-ink-light: var(--pg-acc);
  --portal-raw-accent-ink-dark: var(--pg-acc);
  --portal-text-brand: var(--pg-acc);
  --portal-surface-brand: var(--pg-acc);
  --portal-text-on-brand: ${ON_ACCENT};
}

/* Silver (Quicksilver): starlight on accent marks only, never on text or surfaces. */
${P}[data-pagan-tone='silver'] {
  --pg-star: drop-shadow(0 0 3px rgba(232, 240, 248, 0.45)) drop-shadow(0 0 10px rgba(200, 216, 232, 0.16));
  --pg-star-text: 0 0 6px rgba(232, 240, 248, 0.35);
}

/* Ribbon scrollbars: a hairline that thickens on hover; the conversation's ends in a swallowtail. */
${P}, ${P} * { scrollbar-width: auto; scrollbar-color: auto; }
${P} ::-webkit-scrollbar { width: 12px; height: 12px; }
${P} ::-webkit-scrollbar-track, ${P} ::-webkit-scrollbar-corner { background: transparent; }
${P} ::-webkit-scrollbar-thumb {
  border: 0;
  border-radius: 0;
  background: linear-gradient(var(--pg-acc-dim), var(--pg-acc-dim)) center / 2px 100% no-repeat;
}
${P} :hover::-webkit-scrollbar-thumb { background-image: linear-gradient(var(--pg-acc), var(--pg-acc)); background-size: 3px 100%; }
${P} [data-slot=aui_thread-viewport]::-webkit-scrollbar-thumb {
  background:
    linear-gradient(to bottom right, var(--pg-acc) 50%, transparent 50%) left bottom / 50% 7px no-repeat,
    linear-gradient(to bottom left, var(--pg-acc) 50%, transparent 50%) right bottom / 50% 7px no-repeat,
    linear-gradient(var(--pg-acc), var(--pg-acc)) center top / 100% calc(100% - 7px) no-repeat;
  padding: 0 2px;
  background-origin: content-box;
  background-clip: content-box;
}
`

/* ─────────────────────────────── Tier II: restyle ─────────────────────────────── */
const RESTYLE = `
/* Rail: the ☿ badge, the current app framed, the divider as a double rule. */
${P} [data-slot=global-nav-badge] { position: relative; }
${P} [data-slot=global-nav-badge], ${P} [data-slot=global-nav-badge] * { background: transparent !important; box-shadow: none !important; }
${P} [data-slot=global-nav-badge] > * { opacity: 0; }
${P} [data-slot=global-nav-badge]::before {
  content: '☿'; position: absolute; inset: 0; display: grid; place-items: center;
  font: 400 26px/1 var(--pg-serif); color: var(--pg-acc); text-shadow: var(--pg-star-text);
}
${P} [data-slot=global-nav] .portal-nav-row { border-radius: 2px; }
${P} [data-slot=global-nav] .portal-nav-row[aria-current=page] { box-shadow: inset 0 0 0 1px var(--pg-acc-dim); background: #070708; color: #ece9e2; }
${P} [data-slot=rail-divider] { height: 3px; border-top: 1px solid #2a2a31; border-bottom: 1px solid #2a2a31; background: none; opacity: 1; }

/* Chat list: spaced capitals and a ribbon bookmark. No row numbers and no status dot: the titles get
   the room, and the ribbon carries the state. It stands on the open chat, breathes on a chat he is
   working in, and flashes on one that needs you. A project's chats hang from the folder on a
   hairline; the chats outside any project sit under their own CHATS rule. */
${P} .portal-sidebar-wordmark { font: 500 calc(12px * var(--pg-type))/1 var(--pg-caps); letter-spacing: 0.32em; text-transform: uppercase; color: #a39f96; }
${P} .portal-sidebar [data-slot=agent-heading][data-active-agent] { --portal-agent-card-rule: var(--pg-acc-dim); }
${P} .portal-session-row > [data-slot=session-status] { display: none; }
${P} [data-slot=row-button] [data-slot=session-title] { font-size: calc(var(--portal-type-ui-size) * 1.04); font-weight: 500; }
${P} .portal-project-row .portal-project-name { font-weight: 600; letter-spacing: 0.01em; }
${P} .portal-project-group[data-open] > .portal-project-item .portal-project-row svg:first-child { color: var(--pg-acc); }
${P} .portal-project-chats { position: relative; margin-left: 18px; padding-left: 6px !important; }
${P} .portal-project-chats::before {
  content: ''; position: absolute; left: 0; top: 2px; bottom: 8px; width: 1px;
  background: linear-gradient(var(--pg-acc-dim), color-mix(in srgb, var(--pg-acc-dim) 25%, transparent));
}
${P} .portal-project-chats .portal-session-row::before {
  content: ''; position: absolute; inset: auto; left: -6px; top: 50%; width: 8px; height: 1px; border-radius: 0;
  background: var(--pg-acc-dim); opacity: 0.7; z-index: 0;
}
${P} .portal-agent-projects + .portal-session-list:has([data-slot=row-button]) { margin-top: 14px; }
${P} .portal-agent-projects + .portal-session-list:has([data-slot=row-button])::before {
  content: '▾\\2002 Chats'; display: flex; align-items: center; gap: 10px; margin: 0 0 6px 12px; padding: 4px 0;
  font: 500 calc(10px * var(--pg-type))/1 var(--pg-caps); letter-spacing: 0.3em; text-transform: uppercase; color: #86827a;
  background: linear-gradient(#2a2a31, #2a2a31) right center / calc(100% - 7em) 1px no-repeat;
  cursor: pointer; transition: color 0.15s ease;
}
/* Folded (the header toggles it; see overlay.ts): only the open chat, if it is here, stays in view. */
${P}[data-pagan-chats='folded'] .portal-agent-projects + .portal-session-list:has([data-slot=row-button])::before {
  content: '▸\\2002 Chats\\2002 \\00B7\\2002 ' attr(data-pagan-count); background-size: calc(100% - 10em) 1px;
}
${P}[data-pagan-chats='folded'] .portal-agent-projects + .portal-session-list > :not(:has([aria-current=page])) { display: none !important; }
/* The ribbon: Desktop's selected-fill layer (::after), reshaped and centred on the row. Drawn with
   gradients rather than clipped, so its glow isn't cut away. */
${P} ${RIBBON}::after {
  content: ''; position: absolute; inset: auto; left: auto; right: 4px; top: 50%; margin-top: -11px; width: 8px; height: 22px;
  border-radius: 0; z-index: 1; opacity: 1; pointer-events: none; transition: none;
  background:
    linear-gradient(var(--pg-acc), var(--pg-acc)) top / 100% 72% no-repeat,
    linear-gradient(to bottom right, var(--pg-acc) 50%, transparent 50%) left bottom / 50% 28% no-repeat,
    linear-gradient(to bottom left, var(--pg-acc) 50%, transparent 50%) right bottom / 50% 28% no-repeat;
  filter: var(--pg-star);
}
${P} ${RIBBON} [data-slot=session-meta] { margin-right: 12px; }
/* While a chat's turn is live, Desktop swaps its age for a status label (Working, Background job,
   Needs input). The ribbon says that already: the label goes, and the title gets the room. */
${P} .portal-session-row[data-working] [data-slot=session-meta] { display: none; }
/* He's working: the ribbon glows and breathes (opacity only, so the compositor carries it). */
${P} .portal-session-row[data-working]::after {
  filter: drop-shadow(0 0 4px ${glow(75)}); will-change: opacity;
  animation: pagan-ribbon-breathe 2.4s ease-in-out infinite;
}
/* Done while you were elsewhere (Desktop's unread): the ribbon waits, half-lit and still, until you
   open the chat. */
${P} .portal-session-row:not([aria-current=page]):has(> [data-slot=session-status][data-state='unread'])::after {
  content: ''; position: absolute; inset: auto; left: auto; right: 4px; top: 50%; margin-top: -11px; width: 8px; height: 22px;
  border-radius: 0; z-index: 1; pointer-events: none; transition: none; opacity: 0.45;
  background:
    linear-gradient(var(--pg-acc), var(--pg-acc)) top / 100% 72% no-repeat,
    linear-gradient(to bottom right, var(--pg-acc) 50%, transparent 50%) left bottom / 50% 28% no-repeat,
    linear-gradient(to bottom left, var(--pg-acc) 50%, transparent 50%) right bottom / 50% 28% no-repeat;
}
${P} .portal-session-row:not([aria-current=page]):has(> [data-slot=session-status][data-state='unread']) [data-slot=session-meta] { margin-right: 12px; }
/* He needs you: the ribbon flashes on and off. */
${P} .portal-session-row:has(> [data-slot=session-status][data-state='needs-input'])::after {
  filter: drop-shadow(0 0 5px ${glow(90)}); will-change: opacity;
  animation: pagan-ribbon-flash 1.1s steps(1, end) infinite;
}
${P} [data-slot=session-branch-tag] { border-radius: 1px; }
${P} [data-tone=brand] { color: var(--pg-acc); font-family: var(--pg-caps); letter-spacing: 0.1em; }

/* Black and ash: the rail and the chat are true black; the chat list, the side panel (Overview,
   Files, Review, Preview) and the chat's tab header are ash. All opaque: the window behind is a
   translucent black (body rgba(0,0,0,.92)), so anything left clear reads as a muddy in-between. */
${P} [data-slot=global-nav].portal-rail { background: #000; }
/* The window's floor (the footer strip with the status chips) and every other bit of canvas. */
${P}, ${P} body, ${P} [data-contrib-shell] { background: #000 !important; }
${P} [data-tree-group][data-window-end]:not([data-window-start], [data-pane-host], [data-composer-owner], [data-zone-pane='sessions']):not(:has([data-chat-surface])) {
  background: var(--pg-ash) !important;
}
${P} [data-tree-group][data-window-end]:not([data-window-start], [data-pane-host], [data-composer-owner], [data-zone-pane='sessions']):not(:has([data-chat-surface])) > [data-panel-header]::before { background: var(--pg-ash); }
${P} [data-tree-group]:has([data-chat-surface]):not([data-zone-pane='sessions']) { background: #000; }
${P} [data-tree-group]:has([data-chat-surface]):not([data-zone-pane='sessions']) > [data-panel-header] { background-color: var(--pg-ash); }
${P} .portal-overview :is(h1, h2, [class*=title]) { font-family: var(--pg-serif); }

/* The open tab's title in the serif. */
${P} [data-zone-tabstrip] [data-slot=pane-tab][data-active=true] [data-slot=pane-tab-label] { font: 500 calc(15px * var(--pg-type))/1.1 var(--pg-serif); letter-spacing: 0.01em; }

/* The whole conversation runs a size up for the serif (Desktop: thread/redesign.css, styles.css). */
${P} :is([data-slot='aui_thread-content'], [data-room-transcript]) {
  --conversation-text-base-size: calc(0.875rem * var(--pg-type));
  --conversation-tool-base-size: calc(0.75rem * var(--pg-type));
  --conversation-caption-base-size: calc(0.75rem * var(--pg-type));
}
${P} [data-redesigned-composer] [data-slot='composer-rich-input'] { --conversation-text-base-size: calc(0.875rem * var(--pg-type)); }

/* Long prompts fold to five lines, SHOW ALL under them (the overlay measures them, remembers the ones
   you open, and keeps the click on that line from opening Desktop's editor). */
${P} [data-slot=aui_user-message-root][data-pagan-fold='closed'] [data-slot=aui_user-message-text] {
  max-height: 5lh; overflow: hidden;
  -webkit-mask-image: linear-gradient(#000 calc(100% - 1.6lh), transparent); mask-image: linear-gradient(#000 calc(100% - 1.6lh), transparent);
}
${P} [data-slot=aui_user-message-root][data-pagan-fold] :has(> [data-slot=aui_user-message-text])::after {
  content: 'Show all \\25BE'; display: block; padding-top: 8px; text-align: right; cursor: pointer;
  font: 500 11px/1 var(--pg-caps); letter-spacing: 0.22em; text-transform: uppercase; color: var(--pg-acc);
}
${P} [data-slot=aui_user-message-root][data-pagan-fold='open'] :has(> [data-slot=aui_user-message-text])::after { content: 'Show less \\25B4'; }
${P} [data-slot=aui_user-message-root][data-pagan-fold] :has(> [data-slot=aui_user-message-text]):hover::after { text-shadow: 0 0 10px ${glow(60)}; }

/* One continuous transcript: your prompt is never pinned over the reply, clamped or faded, and the
   reply is never clipped under it (Desktop: store/prompt-pin.ts, thread/use-sticky-prompt-clip.ts). */
${P} [data-slot=aui_user-message-root] { position: relative !important; top: auto !important; }
${P} .sticky-human-clamp { max-height: none !important; overflow: visible !important; cursor: auto; -webkit-mask-image: none !important; mask-image: none !important; }
${P} [data-sticky-prompt-clip] { clip-path: none !important; }
${P} [data-slot='aui_sticky-prompt-edge'] { display: none !important; }

/* Your turns: no bubble, set right. */
${P} [data-slot=aui_user-message-root] .composer-human-message {
  background: transparent; border-color: transparent; box-shadow: none; backdrop-filter: none; -webkit-backdrop-filter: none; padding-inline: 0;
}
${P} [data-slot=aui_user-message-root] [data-slot=aui_user-message-text] { text-align: right; }

/* His turns: HERMES, Garamond, gold lozenges, and the boxed capital on his first reply. */
${P} [data-slot=aui_response-group]::before {
  content: 'Hermes'; display: block; margin: 2px 0 10px;
  font: 600 calc(13px * var(--pg-type))/1 var(--pg-serif); letter-spacing: 0.34em; text-transform: uppercase; color: var(--pg-acc); text-shadow: var(--pg-star-text);
}
${P} .aui-md { font-family: var(--pg-book); font-size: calc(var(--conversation-text-font-size) * 1.06); font-weight: 400; line-height: 1.55; color: #e6e2da; }
${P} [data-slot=aui_user-message-text] { font-family: var(--pg-book); font-weight: 400; }
${P} .aui-md ul { list-style: none; padding-left: 18px; }
${P} .aui-md ul > li { position: relative; }
${P} .aui-md ul > li::before { content: ''; position: absolute; left: -15px; top: 0.66em; width: 5px; height: 5px; background: var(--pg-acc); transform: rotate(45deg); }
${P} .aui-md code { font-size: 0.8em; color: #dfe6ea; background: #16161a; border-radius: 2px; }
${P} :nth-child(1 of [data-slot=aui_message-group]) .aui-md > p:first-child::first-letter {
  float: left; margin: 4px 10px 0 0; padding: 6px 8px 3px; border: 1px solid var(--pg-acc-dim);
  font: 500 3.2em/0.8 var(--pg-serif); color: var(--pg-acc); text-shadow: var(--pg-star-text);
}

/* Work: thinking in serif italics, steps on a hairline spine, the finished trail as a pill. */
${P} [data-slot=aui_thinking-disclosure] [data-slot=disclosure-row-toggle] > span > span > span:first-child {
  flex: none; overflow: visible; padding-right: 2px;
  font: italic 400 calc(var(--conversation-tool-font-size) * 1.18) var(--pg-serif); color: #a39f96;
}
${P} [data-slot=tool-block][data-tool-row] { position: relative; padding-left: 22px; }
${P} [data-slot=tool-block][data-tool-row]::before { content: ''; position: absolute; left: 6px; top: 0; bottom: 0; width: 1px; background: #2a2a31; }
${P} [data-slot=tool-block][data-tool-row]::after {
  content: '✓'; position: absolute; left: 0; top: calc(var(--conversation-line-height, 1.5em) / 2 - 7px); width: 13px; height: 13px;
  border: 1px solid var(--pg-acc-dim); border-radius: 50%; background: #000; color: var(--pg-acc); font: 8px/12px var(--portal-font-body); text-align: center;
}
${P} [data-slot=tool-block][data-tool-row]${RUNNING}::after {
  content: ''; border-color: var(--pg-acc); background: radial-gradient(circle, var(--pg-acc) 0 2.5px, #000 3px);
  animation: pagan-pulse 1.2s ease-in-out infinite;
}
${P} [data-slot=tool-block][data-tool-row] [data-slot=tool-glyph] { display: none; }
${P} [data-slot=tool-block][data-tool-row]${RUNNING} [data-slot=tool-title] > span {
  /* Steady ink: a sheen sweeping the text repainted it every frame, and an animation the compositor
     can't run alone keeps the whole window drawing on the main thread while he works. */
  font: italic 400 calc(var(--conversation-tool-font-size) * 1.2) var(--pg-serif);
  color: #ece9e2; mask-image: none !important;
}
${P} [data-slot=tool-duration], ${P} [data-slot=activity-timer] { font-family: var(--dt-font-mono); }
${P} [data-slot=aui_turn-work-summary] [data-slot=disclosure-row-toggle] {
  border: 1px solid var(--pg-acc-dim); border-radius: 999px; padding: 2px 10px;
  font: 500 10px/1.6 var(--pg-caps); letter-spacing: 0.14em; text-transform: uppercase;
}

/* Approval: a breathing accent edge, the caduceus seal, spaced-capital choices (Desktop's own choices). */
${P} [data-slot=tool-approval-stack]:has([data-slot=tool-approval-card]) { margin-top: 18px; }
${P} [data-slot=tool-approval-stack] [data-slot=card-stack] > * {
  overflow: visible; border-radius: 2px; border-color: var(--pg-acc) !important; background: #030303;
  animation: pagan-breathe 3.4s ease-in-out infinite;
}
${P} [data-slot=tool-approval-card] { position: relative; padding-top: 16px; }
${P} [data-slot=tool-approval-card]::before {
  content: ''; position: absolute; left: 50%; top: -18px; width: 34px; height: 34px; transform: translateX(-50%);
  border: 1px solid var(--pg-acc); border-radius: 50%; background: #000; box-shadow: 0 0 0 4px #000;
}
${P} [data-slot=tool-approval-card]::after {
  content: ''; position: absolute; left: 50%; top: -12px; width: 22px; height: 22px; transform: translateX(-50%);
  background: var(--pg-acc); -webkit-mask: var(--pg-caduceus) center / contain no-repeat; mask: var(--pg-caduceus) center / contain no-repeat;
}
${P} [data-slot=tool-approval-card] > div:first-child { justify-content: center; font: 500 18px/1 var(--pg-serif); letter-spacing: 0.02em; color: #ece9e2; }
${P} [data-slot=tool-approval-card] > div:first-child svg { display: none; }
${P} [data-slot=tool-approval-card] pre, ${P} [data-slot=tool-approval-target] { text-align: center; color: #dfe6ea; }
${P} [data-slot=tool-approval-actions] { justify-content: center; gap: 8px; padding-bottom: 12px; }
${P} [data-slot=tool-approval-actions] [data-slot=button] { border-radius: 2px; padding: 8px 12px; font: 500 10px/1 var(--pg-caps); letter-spacing: 0.16em; text-transform: uppercase; }
${P} [data-slot=tool-approval-actions] [data-slot=button][data-variant=default] { background: var(--pg-acc); color: var(--pg-on-acc); }

/* Composer: sigils on the chips, the focus glow toward Hermes, Send / Stop / Talk as the monad. */
${P} [data-slot=coding-status-folder]::before { content: '△ '; color: var(--pg-acc); font-family: var(--pg-serif); }
${P} [data-testid=model-pill] > span:first-child::before { content: '☉ '; color: var(--pg-acc); font-family: var(--pg-serif); }
${P} [data-testid=reasoning-pill] > span:first-child::before { content: '☽ '; color: var(--pg-acc); font-family: var(--pg-serif); }
${P} [data-slot=composer-surface] { border-color: #2a2a31; }
/* The edge under the command bar: black into the accent (Desktop paints blue, red, yellow). */
${P} .portal-composer-edge { background: linear-gradient(to right, #000, var(--pg-acc-dim) 55%, var(--pg-acc)); }
${P} [data-slot=composer-root]:focus-within [data-slot=composer-surface] { border-color: var(--pg-acc-dim); box-shadow: 0 -14px 30px -18px ${glow(55)}; }
/* While he works and you've written something, the main button queues it (Desktop's Queue
   message): it takes the send button's place and look, and Stop returns once the box is empty. */
${P} [data-slot=composer-root]:has(.portal-composer-queue) .portal-composer-stop { display: none; }
/* One circle for every state: Send, Talk, Stop and Queue share Desktop's control size exactly; only
   the mark inside changes (a dot to send or queue, a square to stop). */
${P} [data-portal-composer] :is(.portal-composer-send, .portal-composer-stop, .portal-composer-talk, .portal-composer-queue) {
  flex: none; width: var(--composer-control-size) !important; height: var(--composer-control-size) !important; min-width: 0; padding: 0; border-radius: 999px !important;
}
${P} .portal-composer-queue::after { content: ''; position: absolute; inset: 26%; border-radius: 50%; background: var(--pg-acc); }
${P} :is(.portal-composer-send, .portal-composer-stop, .portal-composer-talk, .portal-composer-queue) {
  position: relative; background: transparent !important; color: var(--pg-acc) !important; box-shadow: inset 0 0 0 2px var(--pg-acc); filter: var(--pg-star);
}
${P} :is(.portal-composer-send, .portal-composer-stop, .portal-composer-talk, .portal-composer-queue) > svg { opacity: 0; }
${P} :is(.portal-composer-send, .portal-composer-talk)::after { content: ''; position: absolute; inset: 26%; border-radius: 50%; background: var(--pg-acc); }
${P} .portal-composer-stop::after { content: ''; position: absolute; inset: 32%; border-radius: 1px; background: var(--pg-acc); }

/* New chat: ☿ and a Hermetic principle (a fresh one each new chat, --pg-principle from the overlay)
   painted above the centred composer on every landing. Desktop prints its own greeting only for
   newcomers; that one is hidden, and its check-in card still wins when due. */
${P} [data-chat-landing='true'] .discovery-landing-greeting[data-moment] { display: none; }
${P} ${DOCK}::before, ${P} ${DOCK}::after {
  position: static; inset: auto; z-index: auto; display: block; height: auto; background: none;
  -webkit-mask-image: none; mask-image: none; text-align: center; pointer-events: none;
}
/* The caduceus crown stands here: the overlay draws it (the same node that heads the staff in a
   conversation, so New chat and Send can carry it between the two); this only keeps its room. */
${P} ${DOCK}::before {
  content: ''; order: -2; width: 120px; height: 80px; margin: 0 auto 12px;
}
${P} ${DOCK}::after {
  content: var(--pg-principle, 'As above, so below; as below, so above.'); order: -1;
  box-sizing: border-box; width: 100%; max-width: 620px; margin: 0 auto 26px; padding: 0 24px;
  font: italic 400 31px/1.25 var(--pg-serif); letter-spacing: 0.005em; color: #ece9e2; text-wrap: balance;
  text-shadow: 0 1px 0 rgba(255, 255, 255, 0.04), 0 -1px 0 rgba(0, 0, 0, 0.9);
  animation: pagan-greet 0.9s cubic-bezier(0.22, 1, 0.36, 1) both;
}
${P} ${DOCK}:has(> .discovery-landing-greeting:not([data-moment]))::before,
${P} ${DOCK}:has(> .discovery-landing-greeting:not([data-moment]))::after { content: none; }

${P} [data-slot=portal-status-bar] { background: #000; }

@keyframes pagan-pulse { 50% { opacity: 0.4; } }
@keyframes pagan-ribbon-breathe { 50% { opacity: 0.4; } }
@keyframes pagan-ribbon-flash { 50% { opacity: 0; } }
@keyframes pagan-breathe { 50% { box-shadow: 0 0 0 1px ${glow(25)}, 0 0 30px -6px ${glow(45)}; } }
@keyframes pagan-greet { from { opacity: 0; transform: translateY(10px); filter: blur(3px); } }
@keyframes pagan-glow { 50% { text-shadow: 0 0 22px ${glow(35)}; } }
`

/* ─────────────────── Tier III: the staff layout and the presence's room ─────────────────── */
const STAFF_LAYOUT = `
/* Room under the crown, which stands inside the chat at the head of the staff. */
${P} ${STAFF} [data-slot=aui_thread-content] { padding-top: 52px; }
${P} ${STAFF} [data-slot=aui_user-message-root] {
  padding-right: calc((1 - var(--pg-pos)) * (100% - 2rem) + 2rem + var(--pg-gap)) !important;
}
${P} ${STAFF} [data-slot=aui_user-message-root] [data-slot=aui_user-bubble-actions] { align-items: flex-end; }
${P} ${STAFF} [data-slot=aui_user-message-root] .composer-human-message { overflow: visible; }
${P} ${STAFF} [data-slot=aui_user-message-root] .composer-human-message::after {
  content: ''; position: absolute; right: calc(-1 * var(--pg-gap) - 4px); top: 0; width: 7px; height: 7px;
  border: 1.5px solid var(--pg-acc); border-radius: 50%; background: #000;
}
${P} ${STAFF} [data-slot=aui_response-group] {
  position: relative; width: auto; max-width: none; margin-left: calc(var(--pg-pos) * 100% + var(--pg-gap));
}
${P} ${STAFF} [data-slot=aui_response-group]::after {
  content: ''; position: absolute; left: calc(-1 * var(--pg-gap) - 5px); top: 3px; width: 9px; height: 9px;
  background: var(--pg-acc); transform: rotate(45deg); filter: var(--pg-star);
}
/* The approval card straddles the staff, its seal on the line. */
${P} ${STAFF} [data-slot=tool-approval-stack]:has([data-slot=tool-approval-card]) {
  position: relative; z-index: 3; width: min(400px, 92%); max-width: none;
  margin-left: clamp(0px, calc(var(--pg-pos) * 100% - var(--pg-gap) - min(200px, 46%)), calc(100% - min(400px, 92%)));
}

/* While he works, the presence (drawn by the overlay) takes the head of his live reply. */
${P} [data-chat-surface][data-pagan-live] :nth-last-child(1 of [data-slot=aui_message-group]) [data-slot=aui_response-group] { padding-top: 66px; }
${P} [data-chat-surface][data-pagan-live] :nth-last-child(1 of [data-slot=aui_message-group]) [data-slot=aui_response-group]::before,
${P} [data-chat-surface][data-pagan-live] :nth-last-child(1 of [data-slot=aui_message-group]) [data-slot=aui_response-group]::after { display: none; }

/* Motion off (plugin setting or the system's reduced motion): Pagan's own animations hold still.
   Desktop's spinners are left alone. */
${STILL(`${P}[data-pagan-motion='off']`)}
@media (prefers-reduced-motion: reduce) {
${STILL(P)}
}
`

/* ─────────────── The overlay layer (overlay.ts): staff, crown, presence, Quicksilver ─────────────── */
const F = `${P} #pagan-fx`
const FX = `
${F} { position: absolute; inset: 0; z-index: 40; overflow: hidden; pointer-events: none; }
${F} i, ${F} b, ${F} button { position: absolute; display: block; }
${F} [hidden] { display: none !important; }
${F} button { margin: 0; padding: 0; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; pointer-events: auto; }
${F} button:focus-visible { outline: 1px dashed var(--pg-acc); outline-offset: 3px; }
${F} .staff { width: 2px; margin-left: -1px; background: var(--pg-acc); opacity: 0.85; filter: var(--pg-star); }
${F} .flow { width: 4px; margin-left: -2px; height: 120px; background: linear-gradient(transparent, #fff, transparent); opacity: 0; }
${F}[data-busy] .flow { animation: pagan-flow 2.4s linear infinite; will-change: transform, opacity; }
${F} .foot { width: 13px; height: 13px; margin: -6px 0 0 -6.5px; border: 2px solid var(--pg-acc); border-radius: 50%; background: #000; }
${F} .grab { width: 14px; margin-left: -7px; cursor: col-resize; }
${F} .crown { width: 64px; height: 42px; margin-left: -32px; color: var(--pg-acc); filter: var(--pg-star); }
${F} .crown svg { display: block; width: 100%; height: 100%; overflow: visible; }
/* The landing crown breathes with a halo whose opacity alone animates (the compositor's job): a
   pulsing drop-shadow filter repainted the crown every frame and slowed typing on the new-chat screen. */
${F}[data-landing] .crown { pointer-events: none; }
${F} .crown::before {
  content: ''; position: absolute; inset: -18% -8%; z-index: -1; pointer-events: none; opacity: 0;
  background: radial-gradient(closest-side, ${glow(32)}, transparent); will-change: opacity;
}
${F}[data-landing] .crown::before { animation: pagan-crown-glow 5s ease-in-out infinite; }
${F} .presence { display: flex; align-items: center; gap: 14px; position: absolute; }
${F} .presence[hidden] { display: none; }
${F} .ouro { position: relative; flex: none; width: 42px; height: 42px; color: var(--pg-acc); filter: var(--pg-star); }
${F} .ouro svg { position: absolute; inset: 0; display: block; width: 42px; height: 42px; will-change: transform; }
${F} .ouro .spin { animation: pagan-spin 7s linear infinite; }
${F} .ouro .scales { animation: pagan-spin 11s linear infinite reverse; }
${F}[data-blocked] .ouro .spin, ${F}[data-blocked] .ouro .scales { animation-play-state: paused; }
${F}[data-blocked] .ouro { filter: drop-shadow(0 0 8px ${glow(80)}); }
${F} .who { display: flex; align-items: baseline; gap: 8px; color: #86827a; font: 12px/1 var(--portal-font-body); }
${F} .who .name { font: 500 14px/1 var(--pg-serif); letter-spacing: 0.34em; text-transform: uppercase; color: var(--pg-acc); text-shadow: var(--pg-star-text); }
${F} .who .time { font-family: var(--dt-font-mono); }
${F} .act { position: relative; height: 26px; min-width: 360px; margin-top: 6px; overflow: hidden; }
${F} .act span {
  position: absolute; left: 0; top: 0; white-space: nowrap; font: italic 400 21px/1.2 var(--pg-serif);
  color: #ece9e2;
  animation: pagan-act-in 0.6s cubic-bezier(0.32, 0.72, 0, 1) both;
}
${F} .act span.out { animation: pagan-act-out 0.6s cubic-bezier(0.32, 0.72, 0, 1) both; }
${F}[data-blocked] .act span { background: none; color: var(--pg-acc); }
${F} .edge { height: 2px; width: 80px; background: linear-gradient(90deg, transparent, #fff, transparent); filter: drop-shadow(0 0 6px var(--pg-acc)); }
${F} .spark, ${F} .bead { width: 9px; height: 9px; margin: -4.5px 0 0 -4.5px; border-radius: 50%; background: #fff; box-shadow: 0 0 12px 3px ${glow(95)}; }
${F} .trail { width: 2px; margin-left: -1px; background: linear-gradient(to bottom, rgba(255, 255, 255, 0), rgba(255, 255, 255, 0.95)); filter: drop-shadow(0 0 4px var(--pg-acc)); transform-origin: bottom; }
${F} .ping { width: 12px; height: 12px; margin: -6px 0 0 -6px; border: 1.5px solid var(--pg-acc); border-radius: 50%; }
${F} .ghost { white-space: pre-wrap; color: #ece9e2; }
${F} .old { overflow: hidden; }
${F} .axis { width: 2px; margin-left: -1px; background: linear-gradient(#fff, var(--pg-acc) 30%); filter: drop-shadow(0 0 6px var(--pg-acc)); transform-origin: top; }
${F} .prin { box-sizing: border-box; padding: 0 24px; text-align: center; font: italic 400 31px/1.25 var(--pg-serif); color: #ece9e2; text-wrap: balance; }
${F} .presence.ghosted { pointer-events: none; }
@keyframes pagan-flow { 0% { opacity: 0; transform: translateY(0); } 15%, 85% { opacity: 0.9; } 100% { opacity: 0; transform: translateY(var(--pg-fall, 500px)); } }
@keyframes pagan-spin { to { transform: rotate(360deg); } }
@keyframes pagan-crown-glow { 50% { opacity: 1; } }
@keyframes pagan-act-in { from { opacity: 0; transform: translateY(12px); filter: blur(4px); } }
@keyframes pagan-act-out { to { opacity: 0; transform: translateY(-12px); filter: blur(4px); } }
`


/* ─────────── Light mode: paper and ink in the rail, the chat and the floor; marble where the dark has ash ─────────── */
const L = `${P}[data-pagan-mode='light']`
const RAIL = `[data-slot=global-nav].portal-rail`
const CHAT = `[data-tree-group]:has([data-chat-surface]):not([data-zone-pane='sessions'])`
const INK = '#181510'
const RULE = '#e2ded6'
/* The ash zones: the chat list, the side panel (Overview, Files, Review, Preview), the chat's tab header. */
const SESSIONS = `[data-tree-group][data-zone-pane='sessions']`
const PANEL = `[data-tree-group][data-window-end]:not([data-window-start], [data-pane-host], [data-composer-owner], [data-zone-pane='sessions']):not(:has([data-chat-surface]))`
const HEADER = `${CHAT} > [data-panel-header]`
const LIGHT = `
/* Desktop's own light tokens everywhere (menus, dialogs, Settings too), then Pagan's paper accents. */
${L} body {${LIGHT_VARS}
  --portal-shadow-floating: 0 1px 2px rgba(24, 21, 16, 0.06), 0 6px 18px rgba(24, 21, 16, 0.08);
  --portal-shadow-composer: 0 6px 22px rgba(24, 21, 16, 0.08);
  /* The marble shows through the list's own fills. */
  --portal-sidebar-background: transparent;
  --portal-sidebar-panel-background: transparent;
  --portal-page-sidebar-background: transparent;
  /* The accent at ink depth so it reads on paper: antique gold goes bronze, quicksilver goes pewter.
     Starlight is a glow for the dark; on paper it would only blur. */
  --pg-acc: oklch(from var(--theme-primary) 0.52 calc(c * 1.15) h);
  --pg-acc-dim: oklch(from var(--theme-primary) 0.8 calc(c * 0.8) h);
  --pg-star: none;
  --pg-star-text: none;
  color: ${INK};
}
${L}, ${L} body, ${L} [data-contrib-shell] { background: #fff !important; }
${L} ${RAIL}, ${L} ${CHAT}, ${L} [data-slot=portal-status-bar] { background: #fff; }
${L} [data-slot=portal-status-bar] { color: #4a453c; border-top: 1px solid ${RULE}; }
/* One slab of marble behind the list, the panel and the tab header: fixed to the window, so the veins
   run on from one to the next. */
${L} :is(${SESSIONS}, ${PANEL}, ${HEADER}) {
  background: #f1efea url("${MARBLE_URL}") center / cover fixed !important;
}
${L} ${PANEL} > [data-panel-header]::before { background: transparent; }
${L} :is(${SESSIONS}, ${PANEL}) { box-shadow: inset 0 0 0 1px rgba(24, 21, 16, 0.05); }

${L} ${RAIL} .portal-nav-row[aria-current=page] { background: #f4f2ed; color: ${INK}; box-shadow: inset 0 0 0 1px var(--pg-acc-dim); }
${L} [data-slot=rail-divider] { border-color: ${RULE}; }
${L} .portal-sidebar-wordmark { color: #6f6a60; }
${L} .portal-agent-projects + .portal-session-list:has([data-slot=row-button])::before {
  color: #6f6a60; background-image: linear-gradient(${RULE}, ${RULE});
}
${L} ${CHAT} ${DOCK}::after { color: ${INK}; text-shadow: none; }
${L} [data-slot=composer-surface] { border-color: ${RULE}; }
${L} .portal-composer-edge { background: linear-gradient(to right, #fff, var(--pg-acc-dim) 55%, var(--pg-acc)); }
${L} [data-slot=tool-block][data-tool-row]::before { background: ${RULE}; }
${L} [data-slot=tool-block][data-tool-row]::after { background: #fff; }
${L} [data-slot=tool-block][data-tool-row]${RUNNING}::after { background: radial-gradient(circle, var(--pg-acc) 0 2.5px, #fff 3px); }
${L} [data-slot=tool-block][data-tool-row]${RUNNING} [data-slot=tool-title] > span,
${L} #pagan-fx .act span { color: ${INK}; }
${L} [data-slot=tool-approval-stack] [data-slot=card-stack] > * { background: #faf8f3; }
${L} [data-slot=tool-approval-card]::before { background: #fff; box-shadow: 0 0 0 4px #fff; }
${L} [data-slot=aui_user-message-root] .composer-human-message::after { background: #fff; }
${L} #pagan-fx :is(.prin, .ghost, .gw) { color: ${INK}; }
${L} #pagan-fx .foot { background: #fff; }
${L} #pagan-fx .who { color: #6f6a60; }
${L} .aui-md { color: #2a261f; }
${L} .aui-md code { color: ${INK}; background: #f1eee7; }
${L} [data-slot=tool-approval-card] > div:first-child { color: ${INK}; }
${L} :is([data-slot=tool-approval-card] pre, [data-slot=tool-approval-target]) { color: #2a261f; }
${L} [data-slot=tool-block] [data-slot=tool-title] { color: #6f6a60; }
${L} [data-slot=aui_thinking-disclosure] [data-slot=disclosure-row-toggle] > span > span > span:first-child { color: #6f6a60; }
`

export const PAGAN_CUSTOM_CSS = `/* Pagan for Hermes Desktop */\n${TOKENS}\n${RESTYLE}\n${STAFF_LAYOUT}\n${FX}\n${LIGHT}`

export function buildPaganTheme(choice: Tone): DesktopTheme {
  const { light, dark } = accentsFor(choice)
  return {
    name: THEME_NAME,
    label: PLUGIN_LABEL,
    description: 'Mercury’s Pagan skin: true black, antique gold or quicksilver, Garamond and Cinzel, the staff and the ouroboros',
    colors: buildColors(light, 'light'),
    darkColors: buildColors(dark),
    typography: PAGAN_TYPOGRAPHY,
    terminal: buildTerminal(light),
    darkTerminal: buildTerminal(dark),
    customCSS: PAGAN_CUSTOM_CSS
  }
}
