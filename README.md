# Pagan — Theme Plugin for Hermes Desktop

![Pagan on Hermes Desktop: true black, antique gold, the staff dividing the conversation](media/pagan-reply.jpg)

**Pagan** brings Mercury's Pagan skin (v3 + Quicksilver) to **Hermes Desktop**: true black, antique gold or quicksilver, Cormorant, EB Garamond and Cinzel, the staff and its crown, the ouroboros presence while Hermes works, and the Quicksilver motion. It restyles Desktop's own interface (Portal shell); Desktop's layout stays Desktop's.

| Working | Needs you | New chat (silver) |
| --- | --- | --- |
| ![The ouroboros presence on the staff](media/pagan-working.jpg) | ![The approval card straddling the staff, with the caduceus seal](media/pagan-approval.jpg) | ![☿ and "Speak, friend." above the centred composer](media/pagan-new-chat-silver.jpg) |

## Highlights

- **Black and one accent.** Gold (`#c8a45e`) in Desktop's Light mode and quicksilver (`#cfd7de`) in Dark, both on true black, as in Mercury v3. Silver alone carries the starlight glow, and only on accent marks. Pick Auto, Gold or Silver in Settings.
- **Type.** Cormorant Garamond for display, EB Garamond for Hermes's replies (12% larger, as in Mercury), Cinzel for spaced capitals, Inter for the interface.
- **The conversation.** Your turns sit right with no bubble; his open under **HERMES** in spaced capitals, in Garamond, with gold lozenge bullets and a boxed capital on his first reply. Thinking reads in serif italics, steps sit on a hairline spine with a pulsing dot on the running one, and a finished turn's "Worked for …" becomes a pill.
- **Approval.** The card breathes with the accent and carries the caduceus seal; Desktop's own choices (Reject · Always allow… · Run) in spaced capitals.
- **Composer.** Send, Stop and Talk become the monad (a ring with a ball, or a square while he runs); the folder, model and effort chips carry △ ☉ ☽.
- **"Speak, friend."** ☿ and the line above the centred composer on every new chat. Desktop prints its own greeting only on brand-new installs, so the plugin paints this one itself, hides Desktop's newcomer greeting, and steps aside when Desktop's check-in card is due. It is painted by CSS, so it can't be selected or read by screen readers.
- **Chrome.** ☿ on the rail's badge, the current app framed, the chat list in spaced capitals with roman numerals and a ribbon bookmark on the open chat, the open tab's title in the serif, ribbon scrollbars (the conversation's ends in a swallowtail).
- **The staff.** A line divides the conversation, your turns left and his right, with the Emblem crown at its head and a ring at its foot. Drag it (30–70%), use the arrow keys on it, or click the crown to re-centre. It steps aside in panes narrower than 900px and on new chats.
- **The presence.** While he works: the turning ouroboros on the staff, **HERMES · 00:04.5**, and what he is doing in serif italics, taken from the running step's own words ("Running nmap …", "Reading …"), "Writing it up…" once text arrives, and **Needs you** in the accent when an approval waits.
- **Quicksilver motion.** Send: two lights run along the command bar to the staff and a bead climbs to the crown, then drops into the ouroboros. New chat: a seam of light runs down the staff and the old conversation parts. Landing: the reply's paragraphs rise in turn, with a flare on the capital and a sheen down the text. Off with one switch, and always off under the system's reduced motion.
- **Companion CLI / TUI skin** in [`skins/pagan.yaml`](skins/pagan.yaml).

### What it can't do

Desktop's layout and behaviour belong to Desktop, so some of Mercury's Pagan doesn't carry over:

- The rail, chat list, tabs and status bar keep Desktop's structure; they take Pagan's colours and type, not Mercury's layout.
- No starter tablets on a new chat (Desktop's draft screen has nothing to restyle, and plugins can't add to it).
- Steps fold under Desktop's "Worked for …" row instead of a trail beside HERMES, and the live reply streams below the work, not inside the presence.
- Text arrives in blocks; Mercury's word-by-word condensing isn't reachable.
- Approval choices and wording are Desktop's.
- Mercury's sub-apps and phone layout aren't part of Desktop.

Tiers II and III are keyed to Desktop's internal markup (`data-slot` hooks), not SDK API. When a Desktop update renames a hook, that piece quietly falls back to Desktop's own look; nothing breaks.

---

## Install

Requires **Hermes Agent `>=0.23.1`** with **Hermes Desktop** (Portal shell).

### In Hermes Desktop

1. Open **Hermes Market → Plugins** and click **Install from URL**.
2. Paste:
   ```text
   https://github.com/NicholasZCode/hermes-pagan-theme-plugin
   ```
3. Choose **Settings → Appearance → Theme → Pagan**, or `⌘K` / `Ctrl+K` → **Pagan: Apply theme**.

### From the CLI

```bash
hermes plugins install https://github.com/NicholasZCode/hermes-pagan-theme-plugin
```

Then in Hermes Desktop open **Hermes Market → Plugins**, select **Pagan**, enable **Desktop**, and apply the **Pagan** theme.

### Local development

```bash
npm install
npm run check          # tsc, esbuild -> desktop/plugin.js, unit and bundle tests
npm run install:local  # copies desktop/plugin.js into $HERMES_HOME/desktop-plugins/pagan/
```

Desktop picks up the new bundle within a few seconds.

### Companion CLI / TUI skin

```bash
mkdir -p ~/.hermes/skins
cp skins/pagan.yaml ~/.hermes/skins/pagan.yaml
hermes config set display.skin pagan
```

---

## Controls

- **Settings → Plugins → Pagan** (and a compact card in **Settings → Appearance**): Accent (Auto, Gold, Silver), The staff, Presence, Quicksilver motion, Reset.
- **Command palette** (`⌘K` / `Ctrl+K`): `Pagan: Apply theme`, `Pagan: Toggle the staff`, `Pagan: Re-centre the staff`, `Pagan: Cycle accent (Auto, Gold, Silver)`.

## Disclosure (Hermes Plugin Catalog Rule 13)

- **Theme-only Desktop plugin** (`provides_tools: []`, `provides_hooks: []`): no Python, no processes, no credentials or files, no telemetry or network requests of its own.
- **DOM & styles**: registers through `@hermes/plugin-sdk` (`THEMES_AREA`, `APPEARANCE_AREAS.extra`, `PALETTE_AREA`, `ctx.registerSettingsPage`, `createBudgetedLoop`, `ctx.storage`). All styling ships as the theme's `customCSS`, gated on the Pagan theme being painted. While Pagan is active the plugin mounts one overlay layer (`#pagan-fx`) inside the visible chat pane's zone, sets `data-pagan-tone`, `data-pagan-motion` and `--pg-pos` on `<html>`, and `data-pagan-staff` / `data-pagan-live` on that pane's `[data-chat-surface]`. It never edits Desktop's own elements beyond those attributes; motion uses the Web Animations API. Switching theme or disabling the plugin removes all of it.
- **Input**: listens for clicks and Ctrl/⌘+N/T (to recognise New chat), composer input (to echo your sent words in Send's light), scroll and resize. Nothing is stored or sent anywhere.
- **Fonts**: Cormorant Garamond, EB Garamond, Cinzel and Inter (SIL OFL 1.1) load from Google Fonts through Desktop's standard `DesktopTheme.typography.fontUrl`; offline, Desktop's bundled fonts stand in.
- **Storage**: preferences (accent, staff on/off and position, presence, motion) in plugin-scoped `ctx.storage` (`hermes.plugin.pagan.*`).

## License

MIT © NicholasZCode. Ported from the Pagan skin of Mercury.
