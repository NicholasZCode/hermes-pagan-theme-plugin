# Pagan — Theme Plugin for Hermes Desktop

![Pagan for Hermes Desktop — true black, antique gold & quicksilver, Garamond, the staff, and the astrolabe](media/pagan-marketing-card.png)

**Pagan** brings Mercury's Pagan skin (v3 + Quicksilver) to **Hermes Desktop**: true black (or paper & Carrara marble in Light mode), antique gold or quicksilver, Cormorant Garamond and Cinzel, the staff and its crown, the engraved astrolabe on new chats, the ouroboros presence while Hermes works, and the Quicksilver motion. It restyles Desktop's own interface (Portal shell); Desktop's layout stays Desktop's.

| Conversation (Dark Gold) | New chat — Astrolabe (Dark) | New chat — Marble (Light) |
| --- | --- | --- |
| ![Pagan on Hermes Desktop: true black, antique gold, the staff dividing the conversation](media/pagan-reply.jpg) | ![The engraved astrolabe, crown, and Hermetic principle on a dark new chat](media/pagan-new-chat.jpg) | ![Paper, Carrara marble, and bronze astrolabe in Light mode](media/pagan-new-chat-light.jpg) |

| Working | Needs you | New chat (Quicksilver) |
| --- | --- | --- |
| ![The ouroboros presence on the staff](media/pagan-working.jpg) | ![The approval card straddling the staff, with the caduceus seal](media/pagan-approval.jpg) | ![Quicksilver starlight astrolabe and Hermetic principle](media/pagan-new-chat-silver.jpg) |

## Highlights

- **Black and one accent, by the sun.** Antique gold (`#c8a45e`) from sunrise to sunset and quicksilver (`#cfd7de`) from sunset to sunrise, worked out for where you are; or lock it to Gold or Silver in Settings. Both sit on true black. Silver alone carries the starlight glow, and only on accent marks.
- **Type.** Cormorant Garamond for display, EB Garamond for Hermes's replies (12% larger, as in Mercury), Cinzel for spaced capitals, Inter for the interface.
- **The conversation.** Your turns sit right with no bubble; his open under **HERMES** in spaced capitals, in Garamond, with gold lozenge bullets and a boxed capital on his first reply. Thinking reads in serif italics, steps sit on a hairline spine with a pulsing dot on the running one, and a finished turn's "Worked for …" becomes a pill.
- **Approval.** The card breathes with the accent and carries the caduceus seal; Desktop's own choices (Reject · Always allow… · Run) in spaced capitals.
- **Composer.** Send, Stop and Talk become the monad (a ring with a ball, or a square while he runs); the folder, model and effort chips carry △ ☉ ☽.
- **The astrolabe (static new-chat backdrop).** Every new chat is crowned: the caduceus crown that heads the staff stands above a Hermetic principle, framed by a subtle, drawn-once engraved astrolabe ring with degree ticks, cardinal hairlines, and a fading horizon line beneath the composer. Zero background animation frames and zero ongoing CPU while you type.
- **Light mode with Carrara marble.** Follows Hermes Desktop's Light / Dark / System setting: crisp paper white and bronze/pewter ink on the stage, with pale Carrara marble behind the chat list, side panel, and tab header.
- **A Hermetic principle on every new chat.** The crown and one of the seven Hermetic principles above the centred composer, a fresh one each new chat (as the Space theme does). Desktop prints its own greeting only on brand-new installs, so the plugin paints this one itself, hides Desktop's newcomer greeting, and steps aside when Desktop's check-in card is due. It is painted by CSS, so it can't be selected or read by screen readers.
- **Chrome.** ☿ on the rail's badge, the current app framed, the chat list in spaced capitals with a ribbon bookmark that carries each chat's state (standing on the open chat, breathing while he works in a chat, flashing when one needs you), the open tab's title in the serif, ribbon scrollbars (the conversation's ends in a swallowtail).
- **The staff.** A line divides the conversation, your turns left and his right, with the Emblem crown at its head and a ring at its foot. Drag it (15–70%), use the arrow keys on it, or click the crown to re-centre. It steps aside in panes narrower than 900px and on new chats.
- **The presence.** While he works: the turning ouroboros on the staff, **HERMES · 00:04.5**, and what he is doing in serif italics, taken from the running step's own words ("Running nmap …", "Reading …"), "Writing it up…" once text arrives, and **Needs you** in the accent when an approval waits.
- **Long prompts fold.** A prompt longer than five lines folds with a fade and SHOW ALL under it; click it to open (SHOW LESS folds it again). The plugin remembers which ones you opened, and that click never opens Desktop's edit composer.
- **Quicksilver motion: the Axis.** One choreography, one mark: the crown is a single element that moves between the head of the staff and the new-chat screen, and the composer always glides, never jumps. The crown moves like a rook, one axis at a time, never on a diagonal. New chat: the old conversation sinks, the staff draws up into the crown, and the crown slides along the head of the chat to the centre, then descends to its seat as the composer rises to meet it. Send from a new chat: your words lift, the planets align and gather into the crown as it climbs straight up and the composer sinks; at the top it slides across to where your staff stands, and only then does the staff fire down from it and a bead fall into the ouroboros. Send in a chat: two lights run along the command bar to the staff and a bead climbs to the crown, then drops into the ouroboros. The reply: the ouroboros closes into Hermes's lozenge as a bead runs down the staff, and (unless you watched it stream) the paragraphs rise in turn. Off with one switch, and always off under the system's reduced motion.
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

- **Settings → Plugins → Pagan** (and a compact card in **Settings → Appearance**): Accent (Sun, Gold, Silver), The staff, Presence, Quicksilver motion, Reset. Under **Sun** you see today's sunrise and sunset, where they are reckoned from, and a box to set your own place (`41.02, -84.05` or `41.02N 84.05W`).
- **Command palette** (`⌘K` / `Ctrl+K`): `Pagan: Apply theme`, `Pagan: Toggle the staff`, `Pagan: Re-centre the staff`, `Pagan: Switch accent (Sun, Gold, Silver)`.

### Sun accent

Sunrise and sunset come from the standard solar equations (within a minute or two outside the polar circles; under the midnight sun it stays gold, in polar night silver). The accent is re-checked every minute. The place is, in order: the one you set in Settings; otherwise the one found from your IP address (a single request to `https://get.geojs.io/v1/ip/geo.json`, cached for a week); otherwise, offline, an estimate from your time zone.

## Disclosure (Hermes Plugin Catalog Rule 13)

- **Theme-only Desktop plugin** (`provides_tools: []`, `provides_hooks: []`): no Python, no processes, no credentials or files, no telemetry.
- **Network**: with the accent on **Sun** and no place set by hand, one GET to `https://get.geojs.io/v1/ip/geo.json` (no cookies) to find your approximate location, at most once a week (retried after 30 minutes if it fails). geojs.io sees your IP address; the plugin keeps only the latitude, longitude, city and region. Locking the accent to Gold or Silver, or setting your place, makes no request.
- **DOM & styles**: registers through `@hermes/plugin-sdk` (`THEMES_AREA`, `APPEARANCE_AREAS.extra`, `PALETTE_AREA`, `ctx.registerSettingsPage`, `createBudgetedLoop`, `ctx.storage`). All styling ships as the theme's `customCSS`, gated on the Pagan theme being painted. While Pagan is active the plugin mounts one overlay layer (`#pagan-fx`) inside the visible chat pane's zone, sets `data-pagan-tone`, `data-pagan-motion` and `--pg-pos` on `<html>`, and `data-pagan-staff` / `data-pagan-live` on that pane's `[data-chat-surface]`. It never edits Desktop's own elements beyond those attributes; motion uses the Web Animations API. Switching theme or disabling the plugin removes all of it.
- **Input**: listens for clicks and Ctrl/⌘+N/T (to recognise New chat), composer input (to echo your sent words in Send's light), scroll and resize. Nothing is stored or sent anywhere.
- **Fonts**: Cormorant Garamond, EB Garamond, Cinzel and Inter (SIL OFL 1.1) load from Google Fonts through Desktop's standard `DesktopTheme.typography.fontUrl`; offline, Desktop's bundled fonts stand in.
- **Storage**: preferences (accent, your place if you set one, staff on/off and position, presence, motion) and the detected place in plugin-scoped `ctx.storage` (`hermes.plugin.pagan.*`).

## License

MIT © NicholasZCode. Ported from the Pagan skin of Mercury.
