# Pagan — Theme Plugin for Hermes Desktop

![Pagan for Hermes Desktop — true black, antique gold & quicksilver, Cormorant Garamond, the Spine of Light, and the engraved Astrolabe](media/pagan-marketing-card.png)

**Pagan** brings Mercury's Pagan skin (v3 + Quicksilver) to **Hermes Desktop**: true black (or paper & Carrara marble in Light mode), antique gold or quicksilver accents, book-serif Cormorant Garamond and Cinzel typography, a movable Spine of Light with the Caduceus Crown, and a centered Astrolabe New Chat with one-shot GPU transitions.

| Movable Spine of Light & Caduceus Crown | Centered Astrolabe & Crown (Dark Gold) | Light Mode with Carrara Marble |
| --- | --- | --- |
| ![Movable Spine of Light & Caduceus Crown in Dark Gold](media/pagan-reply.jpg) | ![Centered Astrolabe & Crown with Hermetic principle in Dark Gold](media/pagan-new-chat.jpg) | ![Light Mode with paper stage and Carrara marble chrome](media/pagan-new-chat-light.jpg) |

| Caduceus Approval Card | Quicksilver Starlight New Chat | Quicksilver Conversation |
| --- | --- | --- |
| ![Caduceus Approval Card straddling the conversation](media/pagan-approval.jpg) | ![Quicksilver Starlight New Chat with engraved Astrolabe](media/pagan-new-chat-silver.jpg) | ![Quicksilver Conversation with silver Spine of Light](media/pagan-reply-silver.jpg) |

## Highlights

- **Sun, Gold, or Silver on true black — plus Light Mode with Carrara marble.** Automatically shifts between antique gold (`#c8a45e`) from sunrise to sunset and quicksilver (`#cfd7de`) from sunset to sunrise for your location, or locks to Gold or Silver in Settings. Silver dark mode carries a subtle Quicksilver starlight glow on accent marks. In Light mode, Pagan switches to crisp paper with bronze/pewter ink on the stage and pale Carrara marble across the sidebar, side panels, and tab headers.
- **Book-serif typography.** Cormorant Garamond across UI and prose at 1.2× scale, Cinzel spaced capitals for headers and chrome labels, and JetBrains Mono for code.
- **Movable Spine of Light with Caduceus Crown.** Every new chat starts with the Spine of Light dead-center (50%), with your bubbleless, right-aligned prompts on the left (always-visible send times aligned to open circles on the spine) and Hermes's replies flowing down the right under a spaced-capitals **HERMES** header aligned to accent diamonds. Hovering the spine brings up a soft glow, and dragging it left or right (15%–70%) along its full height smoothly expands or collapses both sides of the conversation in real time; double-clicking (or pressing `Home` when focused) re-centres it to 50%, and `Left`/`Right` arrow keys nudge it. Below 960px, the spine steps aside automatically — powered by a single lightweight `#pagan-spine-handle` inside the thread with zero idle/typing overhead, zero continuous loops, zero `document.body` MutationObservers, and zero extra `:has()` rules.
- **Continuous transcript, work trail & approval card.** Smooth continuous scrolling with no sticky pinned-prompt clamping, a slim thread-of-light scrollbar in the chat pane, refined work trails (italic thinking, hairline spine with circled checkmarks, pill summary), and a Caduceus-sealed approval card for tool confirmations.
- **Alchemical composer & monad control.** Folder, model, and effort chips carry alchemical sigils (`△ ☉ ☽`), framed by a black-to-accent bottom edge, subtle focus glow, and a single-circle monad **Send / Queue / Stop** control.
- **Centered Astrolabe New Chat & smooth transitions.** Every new chat opens on a dead-centered engraved Astrolabe Ring and Caduceus Crown paired with a fresh Hermetic principle, with the Spine of Light centered at 50%. Entering New Chat sweeps a horizontal Close → Open aperture shutter; First-Send plays a single choreography where your words lift, the Astrolabe fades, and the Caduceus Crown climbs straight up vertically to the head of the spine as the composer glides down — all one-shot GPU animations that respect both the plugin's **Motion** toggle and system `prefers-reduced-motion`.
- **Companion CLI / TUI skin.** Matching terminal palette and styling included in [`skins/pagan.yaml`](skins/pagan.yaml).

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

- **Settings → Plugins → Pagan** (and a compact card in **Settings → Appearance**):
  - **Accent**: `Sun`, `Gold`, or `Silver` — under **Sun**, displays today's sunrise/sunset, the active location source, and a manual coordinate input (`41.02, -84.05` or `41.02N 84.05W`).
  - **Motion**: toggles the New Chat aperture shutter and First-Send choreography (always disabled when system `prefers-reduced-motion` is enabled).
  - **Reset**: restores default Pagan preferences.
- **Command palette** (`⌘K` / `Ctrl+K`):
  - `Pagan: Apply theme`
  - `Pagan: Switch accent (Sun, Gold, Silver)`

### Sun accent

Sunrise and sunset are computed locally from standard solar equations (Gold stays active under midnight sun, Silver during polar night) and re-checked once per minute. Location resolves in order: manual coordinates set in Settings → cached IP lookup (`https://get.geojs.io/v1/ip/geo.json`, refreshed at most once a week) → offline estimate from your system time zone.

---

## Disclosure (Hermes Plugin Catalog Rule 13)

- **Theme-only Desktop plugin** (`provides_tools: []`, `provides_hooks: []`): no Python, no background processes, no credentials or file access, no telemetry.
- **Zero idle/typing overhead, zero continuous loops & zero `document.body` MutationObservers**: layout and styling are CSS-driven and gated on the Pagan theme being active, with zero extra `:has()` rules. Transitions use one-shot Web Animations API (WAAPI) animations and CSS keyframes with no `requestAnimationFrame` loops.
- **DOM & styles**: registers through `@hermes/plugin-sdk` (`THEMES_AREA`, `APPEARANCE_AREAS.extra`, `PALETTE_AREA`, `ctx.registerSettingsPage`, `ctx.storage`). Observes only `document.documentElement` attributes (`data-hermes-theme`, `data-shell`, `style`) to stay in sync with theme/mode changes, sets `data-pagan-tone`, `data-pagan-mode`, `data-pagan-motion`, and `--pg-principle` on `<html>`, and mounts the static engraved SVG Astrolabe (`#pagan-orrery`) inside the New Chat landing pane, a single lightweight drag handle (`#pagan-spine-handle`) inside the thread for the movable Spine of Light, and a transient aperture overlay during New Chat transitions. Switching theme or disabling the plugin removes all attributes and elements cleanly.
- **Network**: when **Accent** is set to **Sun** with no manual location configured, performs at most one weekly cookie-less `GET` to `https://get.geojs.io/v1/ip/geo.json` (retried after 30 minutes on failure). Only latitude, longitude, city, and region are cached. Locking Accent to **Gold** or **Silver**, or entering manual coordinates, makes zero network requests.
- **Input**: listens for New Chat triggers (clicks, `Ctrl/⌘+N/T`, `hermes:new-session-shortcut`) and First-Send triggers strictly to rotate the Hermetic principle and run one-shot transitions. No text or keystrokes are stored or transmitted.
- **Fonts**: Cormorant Garamond, Cinzel, EB Garamond, and Inter (SIL OFL 1.1) load via Desktop's standard `DesktopTheme.typography.fontUrl`, with JetBrains Mono / system monospace for code and bundled fallbacks offline.
- **Storage**: preferences (accent, optional manual location, motion) and cached geo lookup are stored solely in plugin-scoped `ctx.storage`.

## License

MIT © NicholasZCode. Ported from the Pagan skin of Mercury.
