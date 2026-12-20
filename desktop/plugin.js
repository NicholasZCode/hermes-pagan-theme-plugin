// src/plugin.tsx
import {
  APPEARANCE_AREAS,
  PALETTE_AREA,
  requestTheme,
  THEMES_AREA
} from "@hermes/plugin-sdk";

// src/logic.ts
var PLUGIN_ID = "pagan";
var PLUGIN_LABEL = "Pagan";
var THEME_NAME = "pagan";
var GOLD = "#c8a45e";
var SILVER = "#cfd7de";
var MUTED_DARK = "#0e0e11";
var MUTED_LIGHT = "#0e0e12";
var STAFF_MIN = 0.15;
var STAFF_MAX = 0.7;
var STAFF_MIN_PANE_PX = 900;
function isPaganThemeName(name) {
  if (!name) return false;
  const normalized = name.replace(/-(light|dark)$/, "");
  return normalized === THEME_NAME || normalized.startsWith(`${THEME_NAME}-accent-`);
}
function accentsFor(choice) {
  return choice === "silver" ? { light: SILVER, dark: SILVER } : { light: GOLD, dark: GOLD };
}
function parseHex(hex) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}
function parseColor(value) {
  const v = value.trim();
  if (v.startsWith("#")) return parseHex(v);
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(v);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}
function toneOfColor(value) {
  const rgb = value ? parseColor(value) : null;
  if (!rgb) return "gold";
  const [r, g, b] = rgb.map((c) => c / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const saturation = max === 0 ? 0 : (max - min) / max;
  return saturation < 0.16 ? "silver" : "gold";
}
function clampStaff(value) {
  if (!Number.isFinite(value)) return 0.5;
  return Math.min(STAFF_MAX, Math.max(STAFF_MIN, value));
}
var SPINE_SNAP_AT = 0.06;
var SPINE_UNSNAP_AT = STAFF_MIN;
function spineDrag(raw, snapped) {
  if (!Number.isFinite(raw)) return { snapped, pos: 0.5 };
  if (snapped) return raw >= SPINE_UNSNAP_AT ? { snapped: false, pos: clampStaff(raw) } : { snapped: true, pos: STAFF_MIN };
  return raw <= SPINE_SNAP_AT ? { snapped: true, pos: STAFF_MIN } : { snapped: false, pos: clampStaff(raw) };
}
function staffShown(params) {
  return params.enabled && !params.landing && params.paneWidth >= STAFF_MIN_PANE_PX;
}
function clock(ms) {
  const s = Math.floor(Math.max(0, ms) / 1e3);
  const minutes = Math.floor(s / 60);
  const seconds = String(s % 60).padStart(2, "0");
  return `${String(minutes).padStart(2, "0")}:${seconds}`;
}
function presenceLine(p) {
  if (p.blocked) return "Needs you";
  const step = p.runningStep?.replace(/\s+/g, " ").trim();
  if (step) return `${step.length > 64 ? `${step.slice(0, 63).trimEnd()}` : step.replace(/[.…]+$/, "")}\u2026`;
  if (p.streaming) return "Writing it up\u2026";
  return p.doneSteps ? "Weighing what he found\u2026" : "Considering\u2026";
}
function chooseHost(candidates) {
  const visible = candidates.filter((c) => !c.hidden);
  const pick = visible.find((c) => c.containsOrigin) ?? visible.find((c) => c.containsFocus) ?? visible.find((c) => c.primary) ?? visible[0];
  return pick ? pick.host : null;
}
var AXIS = {
  /** New chat: the crown waits for the old staff to draw up into it. */
  travelDelay: 460,
  /** One leg along the head of the chat (skipped when the staff stands at the centre). */
  slide: 380,
  /** New chat: the crown's descent to its seat. */
  descend: 620,
  coldSkyAt: 250,
  /** Send: the climb starts, and how long it takes. */
  riseAt: 380,
  climb: 600,
  /** Send: the staff firing down from the crown once it has arrived. */
  fire: 380,
  beadMs: 620
};
function rookLegs(dx, along = AXIS.slide) {
  return Math.abs(dx) < 4 ? 0 : along;
}
var JEWEL_Y = 13 / 80;
var STEM_Y = 24.5 / 80;
var LANDING_CROWN = { w: 120, h: 80 };
var STAFF_CROWN = { w: 64, h: 42 };
var BODIES = [
  { glyph: "\u263D", name: "Moon", day: "Monday", metal: "Silver", period: 9 },
  { glyph: "\u2640", name: "Venus", day: "Friday", metal: "Copper", period: 18 },
  { glyph: "\u2609", name: "Sun", day: "Sunday", metal: "Gold", period: 28 },
  { glyph: "\u2642", name: "Mars", day: "Tuesday", metal: "Iron", period: 44 },
  { glyph: "\u2643", name: "Jupiter", day: "Thursday", metal: "Tin", period: 70 },
  { glyph: "\u2644", name: "Saturn", day: "Saturday", metal: "Lead", period: 110 }
];
var clamp01 = (v) => Math.max(0, Math.min(1, v));
var easeOut = (t) => 1 - Math.pow(1 - clamp01(t), 3);
function syzygyAngle(angle, t, target = -Math.PI / 2) {
  const goal = target + Math.round((angle - target) / (2 * Math.PI)) * 2 * Math.PI;
  return angle + (goal - angle) * easeOut(t);
}
var easeIn = (t) => Math.pow(clamp01(t), 3);
function sendPhases(ms) {
  return {
    align: easeOut(ms / 560),
    orbits: 1 - easeOut(ms / 600),
    stars: 1 - easeOut((ms - 300) / 900),
    gather: 1 - easeIn((ms - 520) / 700)
  };
}
function rgbOf(value) {
  const v = (value ?? "").trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v);
  if (hex) {
    const h = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join("") : hex[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  }
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(v);
  return m ? [Math.round(Number(m[1])), Math.round(Number(m[2])), Math.round(Number(m[3]))] : null;
}

// src/sun.ts
var DAY_MS = 864e5;
var J2000_NOON_UTC = Date.UTC(2e3, 0, 1, 12);
var rad = (deg2) => deg2 * Math.PI / 180;
var deg = (r) => r * 180 / Math.PI;
var mod360 = (x) => (x % 360 + 360) % 360;
function sunDay(date, where) {
  const n2 = Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12) - J2000_NOON_UTC) / DAY_MS);
  const jStar = n2 - where.lon / 360;
  const M = mod360(357.5291 + 0.98560028 * jStar);
  const C = 1.9148 * Math.sin(rad(M)) + 0.02 * Math.sin(rad(2 * M)) + 3e-4 * Math.sin(rad(3 * M));
  const lambda = mod360(M + C + 180 + 102.9372);
  const transit = jStar + 53e-4 * Math.sin(rad(M)) - 69e-4 * Math.sin(rad(2 * lambda));
  const sinDec = Math.sin(rad(lambda)) * Math.sin(rad(23.4397));
  const cosDec = Math.cos(Math.asin(sinDec));
  const phi = rad(where.lat);
  const cosH = (Math.sin(rad(-0.833)) - Math.sin(phi) * sinDec) / (Math.cos(phi) * cosDec);
  if (cosH > 1) return { sunrise: null, sunset: null, polar: "night" };
  if (cosH < -1) return { sunrise: null, sunset: null, polar: "day" };
  const half = deg(Math.acos(cosH)) / 360;
  const at = (days) => new Date(J2000_NOON_UTC + days * DAY_MS);
  return { sunrise: at(transit - half), sunset: at(transit + half), polar: null };
}
function toneBySun(now, where) {
  const day = sunDay(now, where);
  if (day.polar) return day.polar === "day" ? "gold" : "silver";
  const t = now.getTime();
  return t >= day.sunrise.getTime() && t < day.sunset.getTime() ? "gold" : "silver";
}
function nextSunChange(now, where) {
  for (let d = 0; d < 3; d++) {
    const day = sunDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, 12), where);
    const events = [
      [day.sunrise, "gold"],
      [day.sunset, "silver"]
    ];
    for (const [at, to] of events) if (at && at.getTime() > now.getTime()) return { at, to };
  }
  return null;
}
function validLatLon(v) {
  if (!v || typeof v !== "object") return false;
  const { lat, lon } = v;
  return typeof lat === "number" && typeof lon === "number" && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
}
function parseLatLon(text2) {
  const parts = text2.trim().split(/[\s,;]+/).filter(Boolean);
  if (parts.length !== 2) return null;
  const read = (s, pos, neg) => {
    const m = /^([+-]?\d+(?:\.\d+)?)°?([a-z])?$/i.exec(s);
    if (!m) return Number.NaN;
    const value = Number(m[1]);
    const hemi = m[2]?.toUpperCase();
    if (!hemi) return value;
    if (hemi === pos) return Math.abs(value);
    if (hemi === neg) return -Math.abs(value);
    return Number.NaN;
  };
  const where = { lat: read(parts[0], "N", "S"), lon: read(parts[1], "E", "W") };
  return validLatLon(where) ? where : null;
}
var SOUTHERN = /^(Australia|Antarctica)\/|^Pacific\/(Auckland|Chatham|Fiji|Tongatapu|Apia|Noumea|Efate|Tahiti)|^America\/(Argentina|Sao_Paulo|Santiago|Montevideo|Asuncion|La_Paz|Lima|Punta_Arenas)|^Africa\/(Johannesburg|Maputo|Harare|Lusaka|Windhoek|Gaborone|Maseru|Mbabane|Luanda|Lubumbashi|Blantyre|Dar_es_Salaam)|^Indian\/(Mauritius|Reunion|Antananarivo)/;
function estimateFromZone(timeZone, now) {
  const jan = new Date(now.getFullYear(), 0, 1).getTimezoneOffset();
  const jul = new Date(now.getFullYear(), 6, 1).getTimezoneOffset();
  const standardOffsetMin = Math.max(jan, jul);
  const lon = Math.max(-180, Math.min(180, -standardOffsetMin / 60 * 15));
  const lat = timeZone && SOUTHERN.test(timeZone) ? -33 : 40;
  return { lat, lon };
}

// src/prefs.ts
var DEFAULT_PREFS = {
  tone: "sun",
  place: null,
  staff: true,
  staffPos: 0.5,
  presence: true,
  motion: true,
  chatsFolded: false,
  split: true,
  agentBadge: false
};
var TONE_CHOICES = [
  ["sun", "Sun"],
  ["gold", "Gold"],
  ["silver", "Silver"]
];
var STORAGE_KEY = "prefs.v2";
var LEGACY_KEY = "prefs.v1";
var isTone = (value) => value === "sun" || value === "gold" || value === "silver";
var bool = (value, fallback) => typeof value === "boolean" ? value : fallback;
var round4 = (n2) => Math.round(n2 * 1e4) / 1e4;
function sanitizePrefs(raw) {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_PREFS };
  const v = raw;
  return {
    tone: isTone(v.tone) ? v.tone : DEFAULT_PREFS.tone,
    place: validLatLon(v.place) ? { lat: round4(v.place.lat), lon: round4(v.place.lon) } : null,
    staff: bool(v.staff, DEFAULT_PREFS.staff),
    staffPos: typeof v.staffPos === "number" ? Math.round(clampStaff(v.staffPos) * 1e3) / 1e3 : DEFAULT_PREFS.staffPos,
    presence: bool(v.presence, DEFAULT_PREFS.presence),
    motion: bool(v.motion, DEFAULT_PREFS.motion),
    chatsFolded: bool(v.chatsFolded, DEFAULT_PREFS.chatsFolded),
    split: bool(v.split, DEFAULT_PREFS.split),
    agentBadge: bool(v.agentBadge, DEFAULT_PREFS.agentBadge)
  };
}
function migrateLegacyPrefs(raw) {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_PREFS };
  const { tone, ...rest } = raw;
  return sanitizePrefs(tone === "silver" ? { ...rest, tone } : rest);
}
var currentPrefs = { ...DEFAULT_PREFS };
var boundStorage = null;
var listeners = /* @__PURE__ */ new Set();
function emit() {
  for (const listener of listeners) listener();
}
function bindPrefsStorage(storage2) {
  boundStorage = storage2;
  try {
    const stored = storage2.get(STORAGE_KEY, null);
    currentPrefs = stored ? sanitizePrefs(stored) : migrateLegacyPrefs(storage2.get(LEGACY_KEY, null));
  } catch {
    currentPrefs = { ...DEFAULT_PREFS };
  }
  emit();
}
function getPrefs() {
  return currentPrefs;
}
function updatePrefs(patch) {
  currentPrefs = sanitizePrefs({ ...currentPrefs, ...patch });
  if (boundStorage) {
    try {
      boundStorage.set(STORAGE_KEY, currentPrefs);
    } catch {
    }
  }
  emit();
  return currentPrefs;
}
function resetPrefs() {
  return updatePrefs({ ...DEFAULT_PREFS });
}
function subscribePrefs(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// src/daylight.ts
var GEO_URL = "https://get.geojs.io/v1/ip/geo.json";
var GEO_KEY = "geo.v1";
var GEO_MAX_AGE_MS = 7 * 864e5;
var RETRY_MS = 30 * 6e4;
var storage = null;
var detected = null;
var detecting = null;
var lastAttempt = 0;
var listeners2 = /* @__PURE__ */ new Set();
var emit2 = () => {
  for (const fn of listeners2) fn();
};
function subscribeDaylight(listener) {
  listeners2.add(listener);
  return () => {
    listeners2.delete(listener);
  };
}
function readDetected(raw) {
  if (!validLatLon(raw)) return null;
  const r = raw;
  return {
    lat: r.lat,
    lon: r.lon,
    label: typeof r.label === "string" ? r.label.slice(0, 80) : "",
    at: typeof r.at === "number" ? r.at : 0
  };
}
function bindDaylightStorage(s) {
  storage = s;
  try {
    detected = readDetected(s.get(GEO_KEY, null));
  } catch {
    detected = null;
  }
  emit2();
}
function parseGeoResponse(body) {
  if (!body || typeof body !== "object") return null;
  const b = body;
  const where = { lat: Number(b.latitude), lon: Number(b.longitude) };
  if (!validLatLon(where)) return null;
  const label = [b.city, b.region].filter((v) => typeof v === "string" && v.trim()).join(", ");
  return { ...where, label };
}
function detectPlace(force = false) {
  if (detecting) return detecting;
  const now = Date.now();
  if (!force && detected && now - detected.at < GEO_MAX_AGE_MS) return Promise.resolve();
  if (!force && now - lastAttempt < RETRY_MS) return Promise.resolve();
  if (typeof fetch !== "function" || typeof window === "undefined") return Promise.resolve();
  lastAttempt = now;
  detecting = (async () => {
    try {
      const res = await fetch(GEO_URL, { cache: "no-store", credentials: "omit" });
      if (!res.ok) return;
      const place = parseGeoResponse(await res.json());
      if (!place) return;
      detected = { ...place, at: Date.now() };
      try {
        storage?.set(GEO_KEY, detected);
      } catch {
      }
      emit2();
    } catch {
    } finally {
      detecting = null;
      emit2();
    }
  })();
  emit2();
  return detecting;
}
function isDetecting() {
  return detecting !== null;
}
function currentPlace(now = /* @__PURE__ */ new Date()) {
  const manual = getPrefs().place;
  if (manual) return { ...manual, source: "manual", label: "" };
  if (detected) return { lat: detected.lat, lon: detected.lon, source: "detected", label: detected.label };
  let zone;
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    zone = void 0;
  }
  return { ...estimateFromZone(zone, now), source: "estimated", label: zone ?? "" };
}
function effectiveTone(now = /* @__PURE__ */ new Date()) {
  const { tone } = getPrefs();
  return tone === "sun" ? toneBySun(now, currentPlace(now)) : tone;
}

// src/orrery.ts
import { host as host2 } from "@hermes/plugin-sdk";

// src/overlay.ts
import { host } from "@hermes/plugin-sdk";

// src/greeting.ts
var HERMETIC = [
  "Everything is mind; the Universe is mental.",
  "As above, so below; as below, so above.",
  "Nothing rests; everything moves; everything vibrates.",
  "Everything is dual; everything has poles.",
  "Everything flows, out and in; everything has its tides.",
  "Every cause has its effect; every effect has its cause.",
  "Gender is in everything."
];
var PRINCIPLE_VAR = "--pg-principle";
function nextPrinciple(current, random = Math.random) {
  const pool = HERMETIC.filter((text2) => text2 !== current);
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
}
function principleCssValue(text2) {
  return `"${text2.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, " ")}"`;
}

// src/overlay.ts
var EXPLICIT_NEW_CHAT_ARIA_RE = /^new (chat|session)( tab)?$/i;
function isExplicitNewChatTarget(target) {
  if (typeof Element === "undefined" || !(target instanceof Element)) return false;
  if (target.closest(".portal-new-session-main, .new-session-option, .portal-session-tab button")) return true;
  const button = target.closest('button, [role="menuitem"], [role="option"]');
  const label = (button?.getAttribute("aria-label") || "").trim();
  return EXPLICIT_NEW_CHAT_ARIA_RE.test(label);
}
var PaganOverlay = class {
  ctx = null;
  cleanups = [];
  running = false;
  principle = null;
  storedId = null;
  attach(ctx) {
    this.ctx = ctx;
  }
  /** Follow the painted theme: run while Pagan is on screen, tear everything down otherwise. */
  start() {
    if (typeof document === "undefined" || !this.ctx) return () => {
    };
    const root = document.documentElement;
    const sync = () => this.isActive() ? this.activate() : this.deactivate();
    const observer = new MutationObserver(() => {
      sync();
      this.paintRoot();
    });
    observer.observe(root, { attributes: true, attributeFilter: ["data-hermes-theme", "data-shell", "style"] });
    const offPrefs = subscribePrefs(() => {
      this.paintRoot();
    });
    sync();
    return () => {
      observer.disconnect();
      offPrefs();
      this.deactivate();
    };
  }
  isActive() {
    const root = document.documentElement;
    return root.dataset.shell === "portal" && isPaganThemeName(root.dataset.hermesTheme);
  }
  activate() {
    if (this.running || !this.ctx) return;
    this.running = true;
    const ctx = this.ctx;
    this.storedId = host?.state?.focusedStoredSessionId?.get?.() ?? null;
    if (!this.principle) this.principle = nextPrinciple();
    this.paintRoot();
    this.cleanups.push(
      ctx.addEventListener(window, "click", (event) => {
        if (isExplicitNewChatTarget(event.target)) this.rotatePrinciple();
      }, true)
    );
    this.cleanups.push(
      ctx.addEventListener(window, "keydown", (event) => {
        if (!(event instanceof KeyboardEvent)) return;
        if (event.altKey || event.shiftKey || !(event.ctrlKey || event.metaKey)) return;
        const key = event.key.toLowerCase();
        if (key === "n" || key === "t") this.rotatePrinciple();
      }, true)
    );
    this.cleanups.push(ctx.addEventListener(window, "hermes:new-session-shortcut", () => this.rotatePrinciple()));
    if (host?.state?.focusedStoredSessionId?.subscribe) {
      this.cleanups.push(
        host.state.focusedStoredSessionId.subscribe((value) => {
          const next = value ?? null;
          if (this.storedId !== null && next === null) this.rotatePrinciple();
          this.storedId = next;
        })
      );
    }
  }
  deactivate() {
    if (!this.running) return;
    this.running = false;
    for (const fn of this.cleanups.splice(0)) fn();
    const root = document.documentElement;
    root.removeAttribute("data-pagan-tone");
    root.removeAttribute("data-pagan-mode");
    root.removeAttribute("data-pagan-motion");
    root.style.removeProperty(PRINCIPLE_VAR);
  }
  motionOn() {
    if (!getPrefs().motion) return false;
    return !(typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  }
  /** Stamp root attributes & `--pg-principle` (guarded against unchanged writes). */
  paintRoot() {
    if (!this.running) return;
    const root = document.documentElement;
    const tone = toneOfColor(root.style.getPropertyValue("--theme-primary") || getComputedStyle(root).getPropertyValue("--theme-primary"));
    if (root.dataset.paganTone !== tone) root.dataset.paganTone = tone;
    const mode = root.style.getPropertyValue("--dt-muted").trim().toLowerCase() === MUTED_LIGHT ? "light" : "dark";
    if (root.dataset.paganMode !== mode) root.dataset.paganMode = mode;
    const motion = this.motionOn() ? "on" : "off";
    if (root.dataset.paganMotion !== motion) root.dataset.paganMotion = motion;
    const principle = this.principle ? principleCssValue(this.principle) : "";
    if (principle && root.style.getPropertyValue(PRINCIPLE_VAR) !== principle) {
      root.style.setProperty(PRINCIPLE_VAR, principle);
    }
  }
  /** Rotate to a fresh Hermetic principle (never the one just shown). */
  rotatePrinciple() {
    if (!this.running) return;
    this.principle = nextPrinciple(this.principle);
    this.paintRoot();
  }
};
var paganOverlay = new PaganOverlay();

// src/orrery.ts
var BACKDROP_ID = "pagan-orrery";
var APERTURE_ID = "pagan-aperture";
var SPINE_HANDLE_ID = "pagan-spine-handle";
var SPINE_POS_VAR = "--pg-pos";
var SPINE_DEFAULT_POS = 0.5;
var SPINE_MODE_ATTR = "data-pagan-spine";
var BADGE_ATTR = "data-pagan-badge";
var CROWN_ID = "pagan-crown";
var VIEWPORT = "[data-slot='aui_thread-viewport']";
var SPINE_RAIL_VAR = "--pg-rail";
var SPINE_RAIL_DEFAULT = 34;
var SPINE_TITLE_SPLIT = "Drag to move the spine \xB7 Drag far left to snap into one stream \xB7 Double-click to re-centre";
var SPINE_TITLE_STREAM = "Drag right to split the conversation again \xB7 Double-click to split at the centre";
var TREE_GROUP = "[data-tree-group]";
var SURFACE = "[data-chat-surface]";
var LANDING = "[data-chat-surface][data-chat-landing='true']";
var DOCK = "[data-slot='composer-dock']";
var BAR = "[data-slot='composer-surface']";
var INPUT = "[data-slot=composer-rich-input], textarea";
var THREAD = "[data-slot='aui_thread-content']";
var PLACEHOLDER = "[data-slot=portal-composer-placeholder]";
var HIDDEN_PANE = "[data-pane-hidden]";
var GLIDE = "cubic-bezier(.65,0,.35,1)";
var SETTLE = "cubic-bezier(.22,1,.36,1)";
var ACCEL = "cubic-bezier(.55,0,1,.45)";
var APERTURE_SWEEP_MS = 1100;
var APERTURE_OPEN_MS = 980;
var FADE_OUT_MS = 420;
var SPINE_MIN_WIDTH = 960;
var CROWN_SVG = `<svg viewBox="0 0 120 80" fill="none" stroke="currentColor" aria-hidden="true" style="display:block;width:100%;height:100%"><path fill="currentColor" stroke="none" d="M53 26L4 20L11 28L53 32ZM53 35L14 32L21 40L53 41ZM53 44L25 45L32 52L53 49Z"/><path fill="currentColor" stroke="none" d="M67 26L116 20L109 28L67 32ZM67 35L106 32L99 40L67 41ZM67 44L95 45L88 52L67 49Z"/><circle cx="60" cy="13" r="6" fill="currentColor" stroke="none"/><circle cx="60" cy="13" r="11.5" stroke-width="2.2"/><path d="M60 24.5V80" stroke-width="3.75" stroke-opacity="0.85"/></svg>`;
function computeRookMove(from, to, upright, vertical) {
  const k = from.w / Math.max(1, to.w);
  const dx = from.x + from.w / 2 - (to.x + to.w / 2);
  const along = rookLegs(dx);
  const first = upright ? vertical : along;
  const total = vertical + along;
  const start = {
    transformOrigin: "0 0",
    transform: `translate(${(from.x - to.x).toFixed(2)}px, ${(from.y - to.y).toFixed(2)}px) scale(${k.toFixed(4)})`,
    easing: GLIDE
  };
  const end = { transformOrigin: "0 0", transform: "none" };
  const corner = upright ? {
    transformOrigin: "0 0",
    transform: `translate(${(from.x + from.w / 2 - to.w / 2 - to.x).toFixed(2)}px, 0px) scale(1)`,
    offset: first / total,
    easing: GLIDE
  } : {
    transformOrigin: "0 0",
    transform: `translate(${(to.x + to.w / 2 - from.w / 2 - to.x).toFixed(2)}px, ${(from.y - to.y).toFixed(2)}px) scale(${k.toFixed(4)})`,
    offset: first / total,
    easing: GLIDE
  };
  const frames = along ? [start, corner, end] : [start, end];
  return { frames, along, total };
}
var n = (v) => v.toFixed(2);
var op = (v) => clamp01(v).toFixed(3);
function buildAstrolabeSvg(W, H, cx, cy, horizon, acc, k, hideCrown = false) {
  const R1 = Math.min(W, H) * 0.3;
  const R2 = R1 * 0.72;
  const R3 = R1 * 1.05;
  const haloR = R1 * 1.4;
  const ticks = [];
  for (let deg2 = 0; deg2 < 360; deg2 += 15) {
    const rad2 = deg2 * Math.PI / 180;
    const cos = Math.cos(rad2);
    const sin = Math.sin(rad2);
    const major = deg2 % 90 === 0;
    const rIn = R1 - (major ? 10 : 5);
    const rOut = R1 + (major ? 6 : 3);
    const x1 = cx + cos * rIn;
    const y1 = cy + sin * rIn;
    const x2 = cx + cos * rOut;
    const y2 = cy + sin * rOut;
    const strokeOp = op((major ? 0.45 : 0.24) * k);
    const strokeW = major ? "1.1" : "0.8";
    ticks.push(
      `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${acc}" stroke-opacity="${strokeOp}" stroke-width="${strokeW}"/>`
    );
  }
  const cardinals = [];
  const topY = Math.max(16, cy - R1 - 36);
  const botY = cy - 22;
  if (botY > topY) {
    cardinals.push(
      `<line x1="${n(cx)}" y1="${n(topY)}" x2="${n(cx)}" y2="${n(botY)}" stroke="${acc}" stroke-opacity="${op(0.28 * k)}" stroke-width="0.9"/>`
    );
  }
  const hLeftStart = cx - R1 - 44;
  const hLeftEnd = cx - 52;
  if (hLeftEnd > hLeftStart) {
    cardinals.push(
      `<line x1="${n(hLeftStart)}" y1="${n(cy)}" x2="${n(hLeftEnd)}" y2="${n(cy)}" stroke="${acc}" stroke-opacity="${op(0.2 * k)}" stroke-width="0.8"/>`
    );
  }
  const hRightStart = cx + 52;
  const hRightEnd = cx + R1 + 44;
  if (hRightEnd > hRightStart) {
    cardinals.push(
      `<line x1="${n(hRightStart)}" y1="${n(cy)}" x2="${n(hRightEnd)}" y2="${n(cy)}" stroke="${acc}" stroke-opacity="${op(0.2 * k)}" stroke-width="0.8"/>`
    );
  }
  const hx1 = W * 0.12;
  const hx2 = W * 0.88;
  const crownTx = cx - LANDING_CROWN.w / 2;
  const crownTy = cy - LANDING_CROWN.h * JEWEL_Y;
  const crown = `<g transform="translate(${n(crownTx)} ${n(crownTy)})"><g data-pagan-crown style="transform-origin:60px 13px${hideCrown ? ";opacity:0" : ""}" fill="none" stroke="${acc}"><path fill="${acc}" stroke="none" d="M53 26L4 20L11 28L53 32ZM53 35L14 32L21 40L53 41ZM53 44L25 45L32 52L53 49Z"/><path fill="${acc}" stroke="none" d="M67 26L116 20L109 28L67 32ZM67 35L106 32L99 40L67 41ZM67 44L95 45L88 52L67 49Z"/><circle cx="60" cy="13" r="6" fill="${acc}" stroke="none"/><circle cx="60" cy="13" r="11.5" stroke-width="2.2"/><path d="M60 24.5V80" stroke-width="3.75" stroke-opacity="0.85"/></g></g>`;
  return `<svg viewBox="0 0 ${n(W)} ${n(H)}" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="display:block;width:100%;height:100%"><defs><radialGradient id="pg-astrolabe-halo" gradientUnits="userSpaceOnUse" cx="${n(cx)}" cy="${n(cy)}" r="${n(haloR)}"><stop offset="0%" stop-color="${acc}" stop-opacity="${op(0.16 * k)}"/><stop offset="50%" stop-color="${acc}" stop-opacity="${op(0.045 * k)}"/><stop offset="100%" stop-color="${acc}" stop-opacity="0"/></radialGradient><linearGradient id="pg-astrolabe-fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fff" stop-opacity="0.55"/><stop offset="30%" stop-color="#fff" stop-opacity="1"/><stop offset="68%" stop-color="#fff" stop-opacity="0.75"/><stop offset="100%" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="pg-astrolabe-mask"><rect x="0" y="0" width="${n(W)}" height="${n(H)}" fill="url(#pg-astrolabe-fade)"/></mask><linearGradient id="pg-astrolabe-horizon" gradientUnits="userSpaceOnUse" x1="${n(hx1)}" y1="${n(horizon)}" x2="${n(hx2)}" y2="${n(horizon)}"><stop offset="0%" stop-color="${acc}" stop-opacity="0"/><stop offset="50%" stop-color="${acc}" stop-opacity="${op(0.45 * k)}"/><stop offset="100%" stop-color="${acc}" stop-opacity="0"/></linearGradient></defs><g data-pagan-sky style="transform-origin:${n(cx)}px ${n(cy)}px"><rect x="0" y="0" width="${n(W)}" height="${n(H)}" fill="url(#pg-astrolabe-halo)"/><g mask="url(#pg-astrolabe-mask)"><circle cx="${n(cx)}" cy="${n(cy)}" r="${n(R1)}" fill="none" stroke="${acc}" stroke-opacity="${op(0.28 * k)}" stroke-width="1"/><circle cx="${n(cx)}" cy="${n(cy)}" r="${n(R3)}" fill="none" stroke="${acc}" stroke-opacity="${op(0.16 * k)}" stroke-width="0.8" stroke-dasharray="2 6"/><circle cx="${n(cx)}" cy="${n(cy)}" r="${n(R2)}" fill="none" stroke="${acc}" stroke-opacity="${op(0.18 * k)}" stroke-width="0.8"/>` + ticks.join("") + cardinals.join("") + `</g><line x1="${n(hx1)}" y1="${n(horizon)}" x2="${n(hx2)}" y2="${n(horizon)}" stroke="url(#pg-astrolabe-horizon)" stroke-width="1"/></g>` + crown + `</svg>`;
}
var PaganOrrery = class {
  ctx = null;
  running = false;
  cleanups = [];
  surface = null;
  backdrop = null;
  resizeObs = null;
  resizeTimer = null;
  sendingGuardTimer = null;
  sendObs = null;
  sendObsTimer = null;
  syncTimers = [];
  transitionTimers = [];
  renderKey = "";
  /** Cached pre-FLIP resting geometry on the current landing (never overwritten during FLIP). */
  restingSeat = null;
  restingHorizon = null;
  sendAt = 0;
  intentAt = 0;
  sendBar = null;
  sendSeat = null;
  sendPrinciple = "";
  crownInFlight = false;
  transients = /* @__PURE__ */ new Set();
  landingSeen = /* @__PURE__ */ new WeakMap();
  apertureEl = null;
  apertureTimer = null;
  apertureSweepAt = 0;
  spineHandle = null;
  crown = null;
  crownThread = null;
  crownObs = null;
  attach(ctx) {
    this.ctx = ctx;
  }
  /** True while the send fade-out plays on the backdrop. */
  sending() {
    return this.sendAt > 0 && performance.now() - this.sendAt < FADE_OUT_MS;
  }
  start() {
    if (typeof document === "undefined" || !this.ctx) return () => {
    };
    const root = document.documentElement;
    const sync = () => {
      if (this.isActive()) {
        if (!this.running) this.activate();
        else this.render();
      } else {
        this.deactivate();
      }
    };
    const observer = new MutationObserver(sync);
    observer.observe(root, {
      attributes: true,
      attributeFilter: ["data-hermes-theme", "data-shell", "data-pagan-mode", "data-pagan-tone", "style"]
    });
    const offPrefs = subscribePrefs(() => {
      if (!this.running) return;
      this.applySpineMode();
      this.render();
    });
    sync();
    return () => {
      observer.disconnect();
      offPrefs();
      this.deactivate();
    };
  }
  isActive() {
    const root = document.documentElement;
    return root.dataset.shell === "portal" && isPaganThemeName(root.dataset.hermesTheme);
  }
  motionOn() {
    if (!getPrefs().motion) return false;
    return !(typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  }
  activate() {
    if (this.running || !this.ctx) return;
    this.running = true;
    const ctx = this.ctx;
    this.applySpineMode();
    if (typeof ResizeObserver !== "undefined") {
      const obs = new ResizeObserver(() => this.scheduleRender());
      this.resizeObs = obs;
      this.cleanups.push(() => {
        obs.disconnect();
        this.resizeObs = null;
      });
    }
    this.cleanups.push(ctx.addEventListener(window, "resize", () => this.scheduleRender()));
    this.cleanups.push(
      ctx.addEventListener(
        window,
        "keydown",
        (event) => {
          if (!(event instanceof KeyboardEvent)) return;
          if (event.key === "Enter" && !event.shiftKey && !event.isComposing && event.target instanceof Element && event.target.closest(LANDING)) {
            this.intent(event.target.closest(INPUT));
            this.scheduleSync();
            return;
          }
          if (!event.altKey && !event.shiftKey && (event.ctrlKey || event.metaKey)) {
            const key = event.key.toLowerCase();
            if (key === "n" || key === "t") {
              this.triggerNewChatSweep();
              this.scheduleSync();
            }
          }
        },
        true
      )
    );
    this.cleanups.push(
      ctx.addEventListener(
        window,
        "click",
        (event) => {
          const send = event.target instanceof Element ? event.target.closest(`${LANDING} .portal-composer-send`) : null;
          if (send) {
            this.intent(send.closest(LANDING)?.querySelector(INPUT) ?? null);
            this.scheduleSync();
            return;
          }
          if (isExplicitNewChatTarget(event.target)) {
            this.triggerNewChatSweep();
            this.scheduleSync();
          }
        },
        true
      )
    );
    this.cleanups.push(
      ctx.addEventListener(window, "hermes:new-session-shortcut", () => {
        this.triggerNewChatSweep();
        this.scheduleSync();
      })
    );
    if (host2?.state?.focusedStoredSessionId?.subscribe) {
      this.cleanups.push(host2.state.focusedStoredSessionId.subscribe(() => this.scheduleSync()));
    }
    if (host2?.state?.activeSessionId?.subscribe) {
      this.cleanups.push(host2.state.activeSessionId.subscribe(() => this.scheduleSync()));
    }
    if (host2?.state?.focusedSessionId?.subscribe) {
      this.cleanups.push(host2.state.focusedSessionId.subscribe(() => this.scheduleSync()));
    }
    if (host2?.state?.busy?.subscribe) {
      this.cleanups.push(
        host2.state.busy.subscribe((value) => {
          if (value && this.surface?.dataset.chatLanding === "true" && !this.intentAt) {
            this.intentAt = performance.now();
          }
          this.scheduleSync();
        })
      );
    }
    this.sync();
    this.scheduleSync();
  }
  deactivate() {
    if (!this.running) return;
    this.running = false;
    this.intentAt = 0;
    this.sendBar = null;
    this.sendSeat = null;
    this.sendPrinciple = "";
    this.clearSendObserver();
    this.clearSendingGuard();
    for (const el of document.querySelectorAll("[data-pagan-sending]")) {
      el.removeAttribute("data-pagan-sending");
    }
    this.clearTransients();
    this.clearAperture();
    this.apertureSweepAt = 0;
    document.getElementById(APERTURE_ID)?.remove();
    this.removeSpineHandle();
    document.getElementById(SPINE_HANDLE_ID)?.remove();
    document.documentElement.style.removeProperty(SPINE_POS_VAR);
    document.documentElement.removeAttribute(SPINE_MODE_ATTR);
    document.documentElement.removeAttribute(BADGE_ATTR);
    document.getElementById(CROWN_ID)?.remove();
    this.clearSyncTimers();
    this.resizeTimer?.();
    this.resizeTimer = null;
    for (const fn of this.cleanups.splice(0)) fn();
    this.unmount();
  }
  clearSendObserver() {
    this.sendObs?.disconnect();
    this.sendObs = null;
    this.sendObsTimer?.();
    this.sendObsTimer = null;
  }
  clearSendingGuard() {
    this.sendingGuardTimer?.();
    this.sendingGuardTimer = null;
  }
  clearSyncTimers() {
    for (const cancel of this.syncTimers.splice(0)) cancel();
  }
  clearTransients() {
    for (const cancel of this.transitionTimers.splice(0)) cancel();
    for (const el of this.transients) el.remove();
    this.transients.clear();
    this.crownInFlight = false;
  }
  clearAperture() {
    this.apertureTimer?.();
    this.apertureTimer = null;
    this.apertureEl?.remove();
    this.apertureEl = null;
  }
  later(ms, fn) {
    if (!this.ctx) return;
    let cancel = null;
    cancel = this.ctx.setTimeout(() => {
      if (cancel) {
        const idx = this.transitionTimers.indexOf(cancel);
        if (idx >= 0) this.transitionTimers.splice(idx, 1);
      }
      if (!this.running) return;
      fn();
    }, ms);
    this.transitionTimers.push(cancel);
  }
  anim(el, frames, ms, opts = {}) {
    if (!el || !this.motionOn() || typeof el.animate !== "function") return null;
    return el.animate(frames, { duration: ms, easing: GLIDE, fill: "forwards", ...opts });
  }
  play(el, frames, ms, opts) {
    try {
      this.anim(el, frames, ms, opts);
    } catch {
    }
  }
  /** Brief one-shot checks after session/new-chat transitions so React's landing commit is caught cleanly. */
  scheduleSync() {
    if (!this.running || !this.ctx) return;
    this.clearSyncTimers();
    for (const delay of [16, 100]) {
      const cancel = this.ctx.setTimeout(() => {
        if (!this.running) return;
        this.sync();
      }, delay);
      this.syncTimers.push(cancel);
    }
  }
  dockAnimating(dock) {
    return Boolean(dock && typeof dock.getAnimations === "function" && dock.getAnimations().length > 0);
  }
  /** Resting crown seat inside `dock::before` (surface-relative). Never reads while dock is FLIP-animating. */
  measureSeat(surface) {
    const dock = surface.querySelector(DOCK);
    if (!dock) return null;
    if (this.dockAnimating(dock)) return this.restingSeat;
    const sr = surface.getBoundingClientRect();
    const dr = dock.getBoundingClientRect();
    if (dr.width <= 0) return null;
    const room = getComputedStyle(dock, "::before");
    if (room.content === "none" || room.display === "none") return null;
    const dockCs = getComputedStyle(dock);
    const padTop = parseFloat(dockCs.paddingTop) || 0;
    const marginTop = parseFloat(room.marginTop) || 0;
    const w = parseFloat(room.width) || LANDING_CROWN.w;
    const h = parseFloat(room.height) || LANDING_CROWN.h;
    return {
      x: dr.left - sr.left + dr.width / 2 - w / 2,
      y: dr.top - sr.top + padTop + marginTop,
      w,
      h
    };
  }
  /** Resting horizon line 30px below the composer bar (surface-relative). Never reads while dock is FLIP-animating. */
  measureHorizon(surface, H) {
    const dock = surface.querySelector(DOCK);
    if (dock && this.dockAnimating(dock) && this.restingHorizon !== null) {
      return this.restingHorizon;
    }
    const sr = surface.getBoundingClientRect();
    const bar = surface.querySelector(BAR);
    const br = bar ? bar.getBoundingClientRect() : null;
    return br && br.height > 0 ? br.bottom - sr.top + 30 : H * 0.62;
  }
  /** Pinned crown box (64x42, 10px below the top of the chat scroller, centered on the spine at `--pg-pos`). */
  spineCrownBox(surface) {
    const sr = surface.getBoundingClientRect();
    if (sr.width < SPINE_MIN_WIDTH) return null;
    const thread = surface.querySelector(THREAD);
    if (!thread) return null;
    const tr = thread.getBoundingClientRect();
    if (tr.width <= 0) return null;
    const cs = getComputedStyle(thread);
    const pl = parseFloat(cs.paddingLeft) || 16;
    const pr = parseFloat(cs.paddingRight) || 16;
    const rootCs = getComputedStyle(document.documentElement);
    const pos = parseFloat(rootCs.getPropertyValue(SPINE_POS_VAR)) || SPINE_DEFAULT_POS;
    const spineX = this.spineSnapped() ? tr.left - sr.left + (parseFloat(rootCs.getPropertyValue(SPINE_RAIL_VAR)) || SPINE_RAIL_DEFAULT) : tr.left - sr.left + pl + Math.max(0, tr.width - pl - pr) * pos;
    const vr = (thread.closest(VIEWPORT) ?? thread).getBoundingClientRect();
    const topY = Math.max(10, vr.top - sr.top + 10);
    return {
      x: spineX - STAFF_CROWN.w / 2,
      y: topY,
      w: STAFF_CROWN.w,
      h: STAFF_CROWN.h
    };
  }
  /** Read the active Hermetic principle text from `--pg-principle` on `<html>`. */
  readPrincipleText() {
    const raw = document.documentElement.style.getPropertyValue("--pg-principle").trim();
    if (!raw) return "As above, so below; as below, so above.";
    return raw.replace(/^["']|["']$/g, "").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  }
  /** Enter or Send on the landing: read text once, capture resting seat & bar rect, lift words, fade principle. */
  intent(input) {
    const typed = input ? input.value ?? input.textContent ?? "" : "";
    const trimmed = typed.trim();
    if (!trimmed) return;
    this.intentAt = performance.now();
    if (!this.motionOn()) return;
    const surface = this.surface ?? input?.closest(LANDING) ?? null;
    if (!surface || !surface.isConnected) return;
    surface.setAttribute("data-pagan-sending", "");
    this.clearSendingGuard();
    if (this.ctx) {
      this.sendingGuardTimer = this.ctx.setTimeout(() => {
        this.sendingGuardTimer = null;
        surface.removeAttribute("data-pagan-sending");
      }, 3e3);
    }
    const bar = surface.querySelector(BAR);
    const br = bar ? bar.getBoundingClientRect() : null;
    this.sendBar = br && br.height > 0 ? br : null;
    this.sendSeat = this.restingSeat ?? this.measureSeat(surface);
    this.sendPrinciple = this.readPrincipleText();
    this.clearSendObserver();
    if (typeof MutationObserver !== "undefined") {
      const obs = new MutationObserver(() => {
        if (!this.running || !surface.isConnected) {
          this.clearSendObserver();
          return;
        }
        if (surface.dataset.chatLanding !== "true" && !this.sending()) {
          this.clearSendObserver();
          this.landingSeen.set(surface, false);
          this.sendAt = performance.now();
          this.intentAt = 0;
          this.sendFromLanding(surface);
        }
      });
      obs.observe(surface, { attributes: true, attributeFilter: ["data-chat-landing"] });
      this.sendObs = obs;
      if (this.ctx) {
        this.sendObsTimer = this.ctx.setTimeout(() => {
          this.clearSendObserver();
        }, 2500);
      }
    }
    const dock = surface.querySelector(DOCK);
    if (dock) {
      this.play(
        dock,
        [
          { opacity: 1, transform: "none" },
          { opacity: 0, transform: "translateY(-10px)" }
        ],
        360,
        { easing: ACCEL, fill: "forwards", pseudoElement: "::after" }
      );
    }
    if (!input) return;
    const sr = surface.getBoundingClientRect();
    const ir = input.getBoundingClientRect();
    if (ir.width <= 0 || ir.height <= 0) return;
    const el = document.createElement("div");
    const cs = getComputedStyle(input);
    el.setAttribute("aria-hidden", "true");
    el.textContent = trimmed;
    el.style.position = "absolute";
    el.style.pointerEvents = "none";
    el.style.zIndex = "40";
    el.style.whiteSpace = "pre-wrap";
    el.style.overflow = "hidden";
    el.style.boxSizing = "border-box";
    el.style.left = `${(ir.left - sr.left).toFixed(1)}px`;
    el.style.top = `${(ir.top - sr.top + (parseFloat(cs.paddingTop) || 0)).toFixed(1)}px`;
    el.style.width = `${ir.width.toFixed(1)}px`;
    el.style.maxHeight = `${Math.max(ir.height, 24).toFixed(1)}px`;
    el.style.fontFamily = cs.fontFamily;
    el.style.fontSize = cs.fontSize;
    el.style.fontWeight = cs.fontWeight;
    el.style.lineHeight = cs.lineHeight;
    el.style.letterSpacing = cs.letterSpacing;
    el.style.color = cs.color;
    el.style.paddingLeft = cs.paddingLeft;
    el.style.paddingRight = cs.paddingRight;
    surface.appendChild(el);
    this.transients.add(el);
    this.anim(
      el,
      [
        { opacity: 1, transform: "none" },
        { opacity: 0, transform: "translateY(-34px)" }
      ],
      560,
      { easing: ACCEL, fill: "forwards" }
    );
    this.later(600, () => {
      el.remove();
      this.transients.delete(el);
    });
    this.play(surface.querySelector(PLACEHOLDER), [{ opacity: 0 }, { opacity: 1 }], 400, {
      delay: 650,
      fill: "backwards"
    });
  }
  /** Slide the composer dock from `from` (client rect) to where Desktop just laid it out, cleanly matching widths. */
  flipDock(surface, from, ms, delay) {
    const dock = surface.querySelector(DOCK);
    const bar = surface.querySelector(BAR);
    if (!dock || !bar || !from || !this.motionOn() || typeof dock.animate !== "function") return;
    const w1 = dock.getBoundingClientRect().width;
    const w0 = from.width + (w1 - bar.getBoundingClientRect().width);
    const inline = dock.style.width;
    dock.style.width = `${w0}px`;
    const m = bar.getBoundingClientRect();
    dock.style.width = inline;
    const dx = from.left - m.left;
    const dy = from.top - m.top;
    if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1 && Math.abs(w0 - w1) <= 1) return;
    this.anim(
      dock,
      [
        { transform: `translate(${dx}px, ${dy}px)`, width: `${w0}px` },
        { transform: "translate(0, 0)", width: `${w1}px` }
      ],
      ms,
      { delay, easing: GLIDE, fill: "backwards" }
    );
  }
  /** Expanding ring at the crown's jewel on arrival. */
  pingJewel(surface, x, y, acc) {
    if (!this.running || !this.motionOn() || !surface.isConnected) return;
    const ping = document.createElement("div");
    ping.setAttribute("aria-hidden", "true");
    ping.style.cssText = `position:absolute;left:${n(x - 5)}px;top:${n(y - 5)}px;width:10px;height:10px;border-radius:50%;border:1.5px solid ${acc};pointer-events:none;z-index:41;box-sizing:border-box`;
    surface.appendChild(ping);
    this.transients.add(ping);
    this.anim(
      ping,
      [
        { transform: "scale(1)", opacity: 1 },
        { transform: "scale(5)", opacity: 0 }
      ],
      900,
      { easing: "ease-out", fill: "forwards" }
    );
    this.later(950, () => {
      ping.remove();
      this.transients.delete(ping);
    });
  }
  /** Spawn a transient flying caduceus crown positioned at `to`, animated via rook-move from `from`. */
  flyRookCrown(surface, from, to, upright, vertical, delay, acc, onArrive) {
    const { frames, along, total } = computeRookMove(from, to, upright, vertical);
    const flyer = document.createElement("div");
    flyer.setAttribute("aria-hidden", "true");
    flyer.style.cssText = `position:absolute;left:${n(to.x)}px;top:${n(to.y)}px;width:${n(to.w)}px;height:${n(to.h)}px;pointer-events:none;z-index:40;color:${acc};will-change:transform`;
    flyer.innerHTML = CROWN_SVG;
    surface.appendChild(flyer);
    this.transients.add(flyer);
    this.crownInFlight = true;
    this.anim(flyer, frames, total, { delay, easing: "linear", fill: "backwards" });
    this.later(delay + total, () => {
      flyer.remove();
      this.transients.delete(flyer);
      this.crownInFlight = false;
      onArrive();
    });
    return { along, total };
  }
  setStaticCrownVisible(visible) {
    const crown = this.backdrop?.querySelector("[data-pagan-crown]");
    if (crown) crown.style.opacity = visible ? "" : "0";
  }
  scheduleRender() {
    if (!this.running || !this.ctx) return;
    this.resizeTimer?.();
    this.resizeTimer = this.ctx.setTimeout(() => {
      this.resizeTimer = null;
      if (!this.running) return;
      this.render();
    }, 32);
  }
  pickLanding() {
    const visible = [...document.querySelectorAll(LANDING)].filter((el) => {
      const r = el.getBoundingClientRect();
      return !el.closest(HIDDEN_PANE) && r.width > 0 && r.height > 0;
    });
    return visible.find((el) => el.dataset.sessionAnchor === "workspace") ?? visible[0] ?? null;
  }
  /** Axis first-send transition when landing gives way to conversation. */
  sendFromLanding(surface) {
    this.clearSendingGuard();
    const fromBar = this.sendBar;
    const fromSeat = this.sendSeat ?? this.restingSeat;
    const principleText = this.sendPrinciple;
    this.sendBar = null;
    this.sendSeat = null;
    this.sendPrinciple = "";
    const { acc } = this.readAccent();
    this.setStaticCrownVisible(false);
    const sky = this.backdrop?.querySelector("[data-pagan-sky]") ?? this.backdrop;
    this.anim(
      sky,
      [
        { opacity: 1, transform: "scale(1)" },
        { opacity: 0, transform: "scale(1.04)" }
      ],
      FADE_OUT_MS,
      { easing: ACCEL, fill: "forwards" }
    );
    if (fromSeat && principleText) {
      const width = Math.min(620, Math.max(fromSeat.w, (fromBar?.width ?? 600) + 10));
      const p = document.createElement("div");
      p.setAttribute("aria-hidden", "true");
      p.textContent = principleText;
      p.style.cssText = `position:absolute;left:${n(fromSeat.x + fromSeat.w / 2 - width / 2)}px;top:${n(fromSeat.y + fromSeat.h + 12)}px;width:${n(width)}px;padding:0 24px;box-sizing:border-box;text-align:center;pointer-events:none;z-index:39;font:italic 400 31px/1.25 var(--pg-serif);letter-spacing:0.005em;color:currentColor`;
      surface.appendChild(p);
      this.transients.add(p);
      this.anim(
        p,
        [
          { opacity: 0.9, transform: "none" },
          { opacity: 0, transform: "translateY(-10px)" }
        ],
        360,
        { easing: ACCEL, fill: "forwards" }
      );
      this.later(400, () => {
        p.remove();
        this.transients.delete(p);
      });
    }
    this.flipDock(surface, fromBar, AXIS.climb, AXIS.riseAt);
    const thread = surface.querySelector(THREAD);
    this.play(thread, [{ opacity: 0 }, { opacity: 1 }], 450, {
      delay: AXIS.riseAt + AXIS.climb - 150,
      easing: "ease-out",
      fill: "backwards"
    });
    const spineTarget = this.spineCrownBox(surface);
    if (fromSeat && spineTarget && thread) {
      this.flyRookCrown(surface, fromSeat, spineTarget, true, AXIS.climb, AXIS.riseAt, acc, () => {
        surface.removeAttribute("data-pagan-sending");
        this.syncSpineHandle();
        this.play(
          thread,
          [
            { transformOrigin: "top", transform: "scaleY(0)" },
            { transformOrigin: "top", transform: "scaleY(1)" }
          ],
          AXIS.fire,
          { easing: SETTLE, fill: "backwards", pseudoElement: "::before" }
        );
        this.pingJewel(surface, spineTarget.x + spineTarget.w / 2, spineTarget.y + spineTarget.h * JEWEL_Y, acc);
      });
    } else {
      surface.removeAttribute("data-pagan-sending");
      this.syncSpineHandle();
    }
    this.later(FADE_OUT_MS + 20, () => {
      this.unmount();
      this.sync();
    });
  }
  pickVisibleSurface() {
    const visible = [...document.querySelectorAll(SURFACE)].filter((el) => {
      const r = el.getBoundingClientRect();
      return !el.closest(HIDDEN_PANE) && r.width > 0 && r.height > 0;
    });
    return visible.find((el) => el.dataset.sessionAnchor === "workspace") ?? visible[0] ?? null;
  }
  apertureContainer(surface) {
    const target = surface ?? this.pickVisibleSurface();
    if (!target) return null;
    return target.closest(TREE_GROUP) ?? target;
  }
  resetSpinePos() {
    document.documentElement.style.setProperty(SPINE_POS_VAR, String(SPINE_DEFAULT_POS));
  }
  readSpinePos() {
    const raw = document.documentElement.style.getPropertyValue(SPINE_POS_VAR) || getComputedStyle(document.documentElement).getPropertyValue(SPINE_POS_VAR);
    const parsed = parseFloat(raw);
    return Number.isFinite(parsed) ? parsed : SPINE_DEFAULT_POS;
  }
  setSpinePos(pos) {
    document.documentElement.style.setProperty(SPINE_POS_VAR, clampStaff(pos).toFixed(4));
  }
  /** Snapped to the left edge: the conversation runs as one vertical stream. */
  spineSnapped() {
    return !getPrefs().split;
  }
  /** Snap (one stream) or un-snap (side by side). Persisted, so the choice survives new chats and restarts. */
  setSpineSnapped(snapped) {
    if (this.spineSnapped() === snapped) return;
    updatePrefs({ split: !snapped });
  }
  /** Mirror the `split` and `agentBadge` prefs onto `<html>` for the theme's CSS (same-value writes skipped). */
  applySpineMode() {
    const root = document.documentElement;
    const badge = getPrefs().agentBadge;
    if (badge !== root.hasAttribute(BADGE_ATTR)) {
      if (badge) root.setAttribute(BADGE_ATTR, "show");
      else root.removeAttribute(BADGE_ATTR);
    }
    const snapped = this.spineSnapped();
    if (snapped !== root.hasAttribute(SPINE_MODE_ATTR)) {
      if (snapped) root.setAttribute(SPINE_MODE_ATTR, "stream");
      else root.removeAttribute(SPINE_MODE_ATTR);
    }
    const handle = this.spineHandle;
    if (handle) {
      const title = snapped ? SPINE_TITLE_STREAM : SPINE_TITLE_SPLIT;
      if (handle.title !== title) handle.title = title;
    }
  }
  pickOpenThread() {
    const surface = this.pickVisibleSurface();
    if (!surface || surface.dataset.chatLanding === "true") return null;
    return surface.querySelector(THREAD);
  }
  createSpineHandle() {
    const el = document.createElement("div");
    el.id = SPINE_HANDLE_ID;
    el.setAttribute("role", "separator");
    el.setAttribute("aria-orientation", "vertical");
    el.setAttribute("aria-label", "Move spine of light");
    el.tabIndex = 0;
    el.title = this.spineSnapped() ? SPINE_TITLE_STREAM : SPINE_TITLE_SPLIT;
    let dragging = false;
    let innerLeft = 0;
    let innerWidth = 1;
    el.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      const thread = el.parentElement;
      if (!thread) return;
      e.preventDefault();
      dragging = true;
      const rect = thread.getBoundingClientRect();
      innerLeft = rect.left + 16;
      innerWidth = Math.max(1, rect.width - 32);
      el.setAttribute("data-dragging", "");
      el.setPointerCapture?.(e.pointerId);
    });
    el.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const raw = (e.clientX - innerLeft) / innerWidth;
      const step = spineDrag(raw, this.spineSnapped());
      if (!step.snapped) this.setSpinePos(step.pos);
      this.setSpineSnapped(step.snapped);
    });
    const stopDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      el.removeAttribute("data-dragging");
      if (el.hasPointerCapture?.(e.pointerId)) {
        el.releasePointerCapture(e.pointerId);
      }
    };
    el.addEventListener("pointerup", stopDrag);
    el.addEventListener("pointercancel", stopDrag);
    el.addEventListener("dblclick", () => {
      this.resetSpinePos();
      this.setSpineSnapped(false);
    });
    el.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (this.spineSnapped()) return;
        const pos = this.readSpinePos();
        if (pos <= STAFF_MIN + 1e-4) this.setSpineSnapped(true);
        else this.setSpinePos(pos - 0.02);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (this.spineSnapped()) {
          this.setSpinePos(STAFF_MIN);
          this.setSpineSnapped(false);
        } else {
          this.setSpinePos(this.readSpinePos() + 0.02);
        }
      } else if (e.key === "Home") {
        e.preventDefault();
        this.resetSpinePos();
        this.setSpineSnapped(false);
      }
    });
    return el;
  }
  syncSpineHandle() {
    if (!this.running) return;
    const thread = this.pickOpenThread();
    if (!thread) {
      this.removeSpineHandle();
      return;
    }
    if (!(this.spineHandle && this.spineHandle.parentElement === thread && this.spineHandle.isConnected)) {
      this.spineHandle?.remove();
      this.spineHandle = null;
      document.getElementById(SPINE_HANDLE_ID)?.remove();
      const handle = this.createSpineHandle();
      thread.appendChild(handle);
      this.spineHandle = handle;
    }
    this.syncCrown(thread);
  }
  removeSpineHandle() {
    this.spineHandle?.remove();
    this.spineHandle = null;
    this.removeCrown();
  }
  /** Mount the pinned crown beside the chat scroller (its non-scrolling parent) and keep it on the column. */
  syncCrown(thread) {
    const stage = thread.closest(VIEWPORT)?.parentElement ?? null;
    if (!stage) {
      this.removeCrown();
      return;
    }
    if (this.crown && this.crown.parentElement === stage && this.crown.isConnected) {
      if (this.crownThread !== thread) {
        this.crownThread = thread;
        this.measureCrown();
      }
      return;
    }
    this.removeCrown();
    document.getElementById(CROWN_ID)?.remove();
    const el = document.createElement("div");
    el.id = CROWN_ID;
    el.setAttribute("aria-hidden", "true");
    stage.appendChild(el);
    this.crown = el;
    this.crownThread = thread;
    this.measureCrown();
    if (typeof ResizeObserver !== "undefined") {
      const obs = new ResizeObserver(() => this.measureCrown());
      obs.observe(stage);
      this.crownObs = obs;
    }
  }
  /** Write the conversation column's left edge and width (relative to the stage) for the crown's CSS. */
  measureCrown() {
    const el = this.crown;
    const thread = this.crownThread;
    const stage = el?.parentElement;
    if (!el || !thread || !stage || !thread.isConnected) return;
    const sr = stage.getBoundingClientRect();
    const tr = thread.getBoundingClientRect();
    if (tr.width <= 0) return;
    const left = `${(tr.left - sr.left).toFixed(1)}px`;
    const width = `${tr.width.toFixed(1)}px`;
    if (el.style.getPropertyValue("--pg-col-left") !== left) el.style.setProperty("--pg-col-left", left);
    if (el.style.getPropertyValue("--pg-col-w") !== width) el.style.setProperty("--pg-col-w", width);
  }
  removeCrown() {
    this.crownObs?.disconnect();
    this.crownObs = null;
    this.crown?.remove();
    this.crown = null;
    this.crownThread = null;
  }
  triggerNewChatSweep() {
    if (!this.running) return;
    this.resetSpinePos();
    if (!this.motionOn()) return;
    const container = this.apertureContainer();
    if (!container) return;
    this.apertureSweepAt = performance.now();
    this.playAperture(container, "sweep");
  }
  /** Space-style horizontal Close -> Open (or Open-only) Aperture mounted in [data-tree-group] (fallback [data-chat-surface]). */
  playAperture(container, phase) {
    if (!this.running || !this.motionOn() || !container.isConnected) return;
    this.clearAperture();
    container.querySelector(`#${APERTURE_ID}`)?.remove();
    const el = document.createElement("div");
    el.id = APERTURE_ID;
    el.dataset.phase = phase;
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = '<div class="pg-ap-top"></div><div class="pg-ap-bottom"></div><div class="pg-ap-h"></div>';
    container.appendChild(el);
    this.apertureEl = el;
    const ms = phase === "sweep" ? APERTURE_SWEEP_MS : APERTURE_OPEN_MS;
    if (this.ctx) {
      this.apertureTimer = this.ctx.setTimeout(() => {
        this.apertureTimer = null;
        if (this.apertureEl === el) this.apertureEl = null;
        el.remove();
      }, ms);
    }
  }
  sync() {
    if (!this.running) return;
    if (this.surface && this.surface.isConnected && this.surface.dataset.chatLanding !== "true" && !this.sending()) {
      const surface = this.surface;
      const sent = this.intentAt > 0 && performance.now() - this.intentAt < 2500;
      this.clearSendObserver();
      this.landingSeen.set(surface, false);
      if (sent && this.motionOn()) {
        this.sendAt = performance.now();
        this.intentAt = 0;
        this.sendFromLanding(surface);
        return;
      }
      this.intentAt = 0;
      this.sendBar = null;
      this.sendSeat = null;
      this.sendPrinciple = "";
      this.clearSendingGuard();
      surface.removeAttribute("data-pagan-sending");
    }
    if (this.sending()) return;
    for (const el of document.querySelectorAll(SURFACE)) {
      if (el.dataset.chatLanding !== "true") this.landingSeen.set(el, false);
    }
    const next = this.pickLanding();
    if (!next) {
      this.unmount();
      this.syncSpineHandle();
      return;
    }
    this.removeSpineHandle();
    const fresh = this.landingSeen.get(next) !== true;
    this.landingSeen.set(next, true);
    this.mount(next);
    if (fresh) {
      this.restingSeat = null;
      this.restingHorizon = null;
      this.resetSpinePos();
    }
    this.render();
    if (fresh && this.motionOn()) {
      const sweeping = this.apertureSweepAt > 0 && performance.now() - this.apertureSweepAt < APERTURE_SWEEP_MS;
      if (!sweeping) {
        this.playAperture(this.apertureContainer(next) ?? next, "open");
      }
    }
  }
  mount(surface) {
    if (this.backdrop && this.surface === surface && this.backdrop.isConnected) return;
    this.unmount();
    const el = document.createElement("div");
    el.id = BACKDROP_ID;
    el.setAttribute("aria-hidden", "true");
    el.style.cssText = "position:absolute;inset:0;z-index:-1;pointer-events:none;overflow:hidden;contain:strict";
    surface.prepend(el);
    this.surface = surface;
    this.backdrop = el;
    this.renderKey = "";
    this.restingSeat = null;
    this.restingHorizon = null;
    this.resizeObs?.observe(surface);
  }
  unmount() {
    this.resizeTimer?.();
    this.resizeTimer = null;
    if (this.resizeObs && this.surface) {
      this.resizeObs.unobserve(this.surface);
    }
    this.backdrop?.remove();
    this.backdrop = null;
    this.surface = null;
    this.sendAt = 0;
    this.renderKey = "";
    this.restingSeat = null;
    this.restingHorizon = null;
  }
  readAccent() {
    const root = document.documentElement;
    const raw = root.style.getPropertyValue("--theme-primary") || getComputedStyle(root).getPropertyValue("--theme-primary");
    const fallback = root.dataset.paganTone === "silver" ? [184, 196, 208] : [200, 164, 94];
    let rgb = rgbOf(raw) ?? fallback;
    const paper = root.dataset.paganMode === "light";
    if (paper) {
      const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
      const scale = Math.min(1, Math.sqrt(0.16 / Math.max(lum, 0.01)));
      rgb = rgb.map((c) => Math.round(c * scale));
    }
    return { acc: `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`, paper };
  }
  render() {
    if (!this.running || !this.surface || !this.backdrop || !this.backdrop.isConnected) return;
    const sr = this.surface.getBoundingClientRect();
    const W = Math.round(sr.width);
    const H = Math.round(sr.height);
    if (W < 1 || H < 1) return;
    const dock = this.surface.querySelector(DOCK);
    const animating = this.dockAnimating(dock);
    if (animating && !this.restingSeat) {
      const firstAnim = dock?.getAnimations?.()[0];
      firstAnim?.finished?.then(() => {
        if (this.running) this.render();
      }).catch(() => {
      });
      return;
    }
    const seat = animating ? this.restingSeat : this.measureSeat(this.surface);
    if (!animating) this.restingSeat = seat;
    const cx = seat ? seat.x + seat.w / 2 : W / 2;
    const cy = seat ? seat.y + seat.h * JEWEL_Y : H * 0.5;
    const horizon = this.measureHorizon(this.surface, H);
    if (!animating) this.restingHorizon = horizon;
    const { acc, paper } = this.readAccent();
    const k = paper ? 1.25 : 1;
    const key = `${W}x${H}|${Math.round(cx)},${Math.round(cy)}|${Math.round(horizon)}|${acc}|${paper ? 1 : 0}`;
    if (key === this.renderKey) return;
    this.renderKey = key;
    this.backdrop.innerHTML = buildAstrolabeSvg(W, H, cx, cy, horizon, acc, k, this.crownInFlight);
  }
};
var paganOrrery = new PaganOrrery();

// src/light.ts
var LIGHT_VARS = `
  --theme-foreground: #181510;
  --theme-secondary: #f0f0f0;
  --theme-accent-soft: #e8e7e7;
  --theme-background-seed: #ffffff;
  --theme-sidebar-seed: #f4f3f3;
  --theme-card-seed: #f8f8f7;
  --theme-elevated-seed: #fafafa;
  --theme-bubble-seed: #f0f0f0;
  --dt-secondary-foreground: #181510;
  --dt-accent-foreground: #181510;
  --dt-border: #e4e3e3;
  --dt-input: #d3d2d1;
  --dt-muted: #f0f0f0;
  --dt-primary-solid-foreground: #181510;
  --dt-sidebar-border: #e4e3e3;
  --dt-user-bubble-border: #d3d2d1;
  --mp-ink-4: rgba(24, 21, 16, 0.04);
  --mp-ink-8: rgba(24, 21, 16, 0.08);
  --mp-ink-10: rgba(24, 21, 16, 0.1);
  --mp-ink-12: rgba(24, 21, 16, 0.12);
  --mp-ink-50: rgba(24, 21, 16, 0.5);
  --mp-ink-90: rgba(24, 21, 16, 0.9);
  --tw-ring-offset-color: #181510;
  --color-black: #ffffff;
  --color-white: #181510;
  --color-foreground: #181510;
  --color-muted-foreground: rgba(24, 21, 16, 0.64);
  --stroke-nous: rgba(24, 21, 16, 0.03);
  --theme-neutral-chrome: #f1f1f1;
  --theme-neutral-sidebar: #f5f4f4;
  --theme-neutral-card: #e8e8e7;
  --ui-base: #181510;
  --context-usage-system: rgba(24, 21, 16, 0.55);
  --tool-memory-legendary-meta: rgba(24, 21, 16, 0.8488);
  --ui-bg-chrome: #fbfbfb;
  --ui-bg-sidebar: #f4f3f3;
  --ui-bg-editor: #eeeeed;
  --ui-bg-elevated: #f0f0f0;
  --ui-bg-card: #f8f8f7;
  --ui-bg-primary: rgba(24, 21, 16, 0.1);
  --ui-bg-secondary: rgba(24, 21, 16, 0.07);
  --ui-bg-tertiary: rgba(24, 21, 16, 0.05);
  --ui-bg-quaternary: rgba(24, 21, 16, 0.04);
  --ui-bg-quinary: rgba(24, 21, 16, 0.03);
  --ui-row-hover-background: rgba(24, 21, 16, 0.03);
  --ui-row-active-background: rgba(24, 21, 16, 0.05);
  --ui-control-hover-background: rgba(24, 21, 16, 0.04);
  --ui-control-active-background: rgba(24, 21, 16, 0.05);
  --ui-text-primary: #181510;
  --ui-text-secondary: rgba(24, 21, 16, 0.7);
  --ui-text-tertiary: rgba(24, 21, 16, 0.64);
  --ui-text-quaternary: rgba(24, 21, 16, 0.6);
  --conversation-scaffold-text: rgba(24, 21, 16, 0.64);
  --conversation-scaffold-meta: rgba(24, 21, 16, 0.44);
  --ui-stroke-primary: rgba(24, 21, 16, 0.28);
  --ui-stroke-secondary: rgba(24, 21, 16, 0.14);
  --ui-stroke-tertiary: rgba(24, 21, 16, 0.1);
  --ui-stroke-quaternary: rgba(24, 21, 16, 0.1);
  --ui-surface-background: #eeeeed;
  --ui-sidebar-surface-background: #f4f3f3;
  --ui-chat-surface-background: #ffffff;
  --ui-editor-surface-background: #ffffff;
  --ui-terminal-surface-background: #fbfbfb;
  --ui-widget-surface-background: #f0f0ef;
  --ui-chat-bubble-background: #ecebeb;
  --ui-chat-bubble-opaque-background: #eeeeed;
  --ui-inline-code-background: rgba(24, 21, 16, 0.07);
  --ui-inline-code-foreground: rgba(24, 21, 16, 0.88);
  --dt-background: #fbfbfb;
  --dt-foreground: #181510;
  --dt-card: #eeeeed;
  --dt-muted-foreground: rgba(24, 21, 16, 0.64);
  --dt-popover-foreground: #181510;
  --dt-secondary: #f0f0f0;
  --dt-accent: #e8e7e7;
  --dt-sidebar-bg: #f4f3f3;
  --sidebar: #f4f3f3;
  --sidebar-foreground: #181510;
  --sidebar-accent: rgba(24, 21, 16, 0.05);
  --sidebar-accent-foreground: #181510;
  --sidebar-border: #e4e3e3;
  --sidebar-edge-border: rgba(24, 21, 16, 0.1);
  --chrome-action-hover: rgba(24, 21, 16, 0.04);
  --background: #fbfbfb;
  --foreground: #181510;
  --portal-raw-white: #181510;
  --portal-raw-pure-white: #181510;
  --portal-raw-black: #ffffff;
  --portal-raw-elevated-light: #181510;
  --portal-raw-thumb-canvas-light: #181510;
  --portal-raw-badge-green-tint: #181510;
  --portal-raw-badge-red-tint: #181510;
  --portal-raw-badge-amber-tint: #181510;
  --portal-raw-badge-neutral-ink: #181510;
  --portal-raw-badge-neutral-ink-strong: #bdbcbb;
  --portal-raw-badge-neutral-tint: #181510;
  --portal-raw-msg-chip-good-ink: #181510;
  --portal-raw-msg-chip-warn-ink: #181510;
  --portal-raw-msg-chip-attention-ink: #181510;
  --portal-raw-msg-chip-danger-ink: #181510;
  --portal-raw-msg-chip-neutral-fill: #b1b0ae;
  --portal-raw-msg-chip-neutral-ink: #181510;
  --portal-raw-gray: #817f7d;
  --portal-raw-highlight-5: rgba(24, 21, 16, 0.05);
  --portal-raw-ink-2: rgba(24, 21, 16, 0.02);
  --portal-raw-ink-3: rgba(24, 21, 16, 0.03);
  --portal-raw-ink-4: rgba(24, 21, 16, 0.04);
  --portal-raw-ink-5: rgba(24, 21, 16, 0.05);
  --portal-raw-ink-7: rgba(24, 21, 16, 0.07);
  --portal-raw-ink-8: rgba(24, 21, 16, 0.08);
  --portal-raw-ink-10: rgba(24, 21, 16, 0.1);
  --portal-raw-ink-14: rgba(24, 21, 16, 0.14);
  --portal-raw-ink-20: rgba(24, 21, 16, 0.2);
  --portal-raw-ink-22: rgba(24, 21, 16, 0.22);
  --portal-raw-ink-28: rgba(24, 21, 16, 0.28);
  --portal-raw-ink-40: rgba(24, 21, 16, 0.4);
  --portal-raw-ink-50: rgba(24, 21, 16, 0.5);
  --portal-raw-ink-60: rgba(24, 21, 16, 0.6);
  --portal-raw-ink-85: rgba(24, 21, 16, 0.85);
  --portal-raw-ink-90: rgba(24, 21, 16, 0.9);
  --portal-loading-subtitle: rgba(24, 21, 16, 0.7);
  --portal-thumb-pill: rgba(24, 21, 16, 0.05);
  --portal-thumb-stroke: rgba(24, 21, 16, 0.14);
  --portal-thumb-bar-strong: rgba(24, 21, 16, 0.24);
  --portal-thumb-bar: rgba(24, 21, 16, 0.14);
  --portal-thumb-frame: rgba(24, 21, 16, 0.14);
  --portal-composer-fill: #f8f8f7;
  --portal-composer-prompt-ink: rgba(24, 21, 16, 0.64);
  --portal-composer-cta-fill: rgba(24, 21, 16, 0.9);
  --portal-composer-cta-ink: #f8f8f7;
  --portal-text-primary: #181510;
  --portal-text-secondary: rgba(24, 21, 16, 0.7);
  --portal-text-tertiary: rgba(24, 21, 16, 0.64);
  --portal-text-quaternary: rgba(24, 21, 16, 0.6);
  --portal-breadcrumb-ink: rgba(24, 21, 16, 0.6);
  --portal-breadcrumb-link-ink: rgba(24, 21, 16, 0.9);
  --portal-page-description-ink: rgba(24, 21, 16, 0.72);
  --portal-surface-canvas: #ffffff;
  --portal-artwork-ground-light: #181510;
  --portal-surface-stage: #ffffff;
  --portal-sidebar-background: #f4f3f3;
  --portal-page-background: #ffffff;
  --portal-page-sidebar-background: #f4f3f3;
  --portal-surface-collection: #f8f8f7;
  --portal-surface-elevated: #f0f0f0;
  --portal-surface-floating: #f0f0f0;
  --portal-surface-card: #f8f8f7;
  --portal-settings-card: #f5f5f5;
  --portal-settings-divider: rgba(24, 21, 16, 0.1);
  --portal-welcome-card: #f3f3f2;
  --portal-badge-ok-ink: #181510;
  --portal-badge-error-ink: #181510;
  --portal-badge-neutral-ink: #181510;
  --portal-settings-section-ink: rgba(24, 21, 16, 0.8);
  --portal-settings-link: rgba(24, 21, 16, 0.05);
  --portal-surface-selected: rgba(24, 21, 16, 0.1);
  --portal-surface-row-hover: rgba(24, 21, 16, 0.07);
  --portal-surface-skeleton: rgba(24, 21, 16, 0.08);
  --portal-surface-chrome: #fafafa;
  --portal-surface-chrome-hover: rgba(24, 21, 16, 0.08);
  --portal-surface-chrome-pressed: rgba(24, 21, 16, 0.1);
  --portal-text-chrome: rgba(24, 21, 16, 0.6);
  --portal-status-chip-fill: #fafafa;
  --portal-rail-fill: #ffffff;
  --portal-rail-fill-hover: rgba(24, 21, 16, 0.07);
  --portal-rail-fill-selected: rgba(24, 21, 16, 0.1);
  --portal-rail-ink: rgba(24, 21, 16, 0.6);
  --portal-rail-ink-selected: #181510;
  --portal-panel-action: rgba(24, 21, 16, 0.05);
  --portal-panel-action-hover: rgba(24, 21, 16, 0.08);
  --portal-surface-control: rgba(24, 21, 16, 0.05);
  --portal-surface-control-hover: rgba(24, 21, 16, 0.08);
  --portal-surface-control-pressed: rgba(24, 21, 16, 0.1);
  --portal-surface-field: rgba(24, 21, 16, 0.04);
  --portal-surface-select: rgba(24, 21, 16, 0.08);
  --portal-surface-floating-hover: rgba(24, 21, 16, 0.07);
  --portal-text-on-danger: #181510;
  --portal-stroke-hairline: rgba(24, 21, 16, 0.1);
  --portal-stroke-divider: rgba(24, 21, 16, 0.1);
  --portal-stroke-edge: rgba(24, 21, 16, 0.1);
  --portal-stroke-control: rgba(24, 21, 16, 0.18);
  --portal-stroke-field: rgba(24, 21, 16, 0.24);
  --portal-stroke-strong: rgba(24, 21, 16, 0.28);
  --portal-stroke-selected: rgba(24, 21, 16, 0.05);
  --portal-stroke-floating: rgba(24, 21, 16, 0.1);
  --portal-stroke-floating-menu: rgba(24, 21, 16, 0.14);
  --portal-surface-alert: rgba(24, 21, 16, 0.02);
  --portal-stroke-alert: rgba(24, 21, 16, 0.05);
  --portal-surface-keycap: rgba(24, 21, 16, 0.04);
  --portal-stroke-keycap: rgba(24, 21, 16, 0.14);
  --portal-pr-draft-ink: rgba(24, 21, 16, 0.64);
  --msg-chip-good-ink: #181510;
  --msg-chip-warn-ink: #181510;
  --msg-chip-attention-ink: #181510;
  --msg-chip-danger-ink: #181510;
  --msg-chip-neutral-fill: #b1b0ae;
  --msg-chip-neutral-ink: #181510;
  --portal-surface-switch-hover: rgba(24, 21, 16, 0.2);
  --portal-stroke-checkbox-hover: rgba(24, 21, 16, 0.45);
  --portal-surface-card-inline: #f3f3f2;
  --portal-sidebar-panel-background: #f4f3f3;
  --portal-orb-ring: rgba(24, 21, 16, 0.1);
  --portal-tab-ink: rgba(24, 21, 16, 0.72);
  --portal-tab-ink-active: rgba(24, 21, 16, 0.9);
  --portal-tab-count-ink: rgba(24, 21, 16, 0.6);
  --portal-tab-underline-hover: rgba(24, 21, 16, 0.2);
  --portal-tab-underline-active: rgba(24, 21, 16, 0.9);
  --portal-nav-brand-ink: rgba(24, 21, 16, 0.98);
  --portal-nav-ink: rgba(24, 21, 16, 0.72);
  --portal-nav-ink-active: rgba(24, 21, 16, 0.9);
  --portal-nav-count-ink: rgba(24, 21, 16, 0.6);
  --portal-nav-fill-hover: rgba(24, 21, 16, 0.05);
  --portal-nav-fill-selected: rgba(24, 21, 16, 0.1);
  --portal-sidebar-hover: rgba(24, 21, 16, 0.04);
  --portal-sidebar-press: rgba(24, 21, 16, 0.07);
  --portal-sidebar-row-ink: #181510;
  --portal-sidebar-chat-ink: rgba(24, 21, 16, 0.6);
  --portal-sidebar-row-selected-ink: #181510;
  --portal-sidebar-row-selected: rgba(24, 21, 16, 0.05);
  --portal-sidebar-row-hover-rule: rgba(24, 21, 16, 0.2);
  --portal-sidebar-card: rgba(24, 21, 16, 0.05);
  --portal-sidebar-action: rgba(24, 21, 16, 0.05);
  --portal-sidebar-action-key: rgba(24, 21, 16, 0.05);
  --portal-sidebar-action-rim: rgba(24, 21, 16, 0.1);
  --portal-sidebar-key-ink: rgba(24, 21, 16, 0.64);
  --portal-sidebar-machine-fill: rgba(24, 21, 16, 0.02);
  --portal-sidebar-agent-fill: #f8f8f7;
  --portal-sidebar-agent-fill-open: #f3f3f3;
  --portal-sidebar-agent-rule: #e4e3e3;
  --portal-sidebar-agent-hover: rgba(24, 21, 16, 0.04);
  --portal-sidebar-agent-subtitle: rgba(24, 21, 16, 0.6);
  --portal-sidebar-agent-subtitle-open: rgba(24, 21, 16, 0.7);
  --portal-sidebar-dot-ink: rgba(24, 21, 16, 0.6);
  --portal-sidebar-label: rgba(24, 21, 16, 0.6);
  --portal-sidebar-meta: rgba(24, 21, 16, 0.6);
  --portal-sidebar-offer-fill: rgba(24, 21, 16, 0.05);
  --portal-sidebar-offer-ground: #f4f3f3;
  --portal-sidebar-offer-title-ink: #181510;
  --portal-sidebar-offer-body-ink: rgba(24, 21, 16, 0.6);
  --portal-sidebar-offer-share-ink: #181510;
  --portal-sidebar-offer-decline-ink: rgba(24, 21, 16, 0.6);
  --pg-ash: #f4f3f3;
  --portal-skin-window: #ffffff;
`;

// src/marble.ts
var MARBLE_URL = "data:image/jpeg;base64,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";

// src/theme.ts
var SERIF = "'Cormorant Garamond', 'Cormorant', Georgia, serif";
var BOOK = "'Cormorant Garamond', 'Cormorant', 'EB Garamond', Georgia, serif";
var CAPS = "'Cinzel', 'Cormorant Garamond', Georgia, serif";
var SANS = "'Inter', 'Mona Sans', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif";
var MONO = "'JetBrains Mono', 'IBM Plex Mono', ui-monospace, 'SF Mono', 'Cascadia Mono', Consolas, monospace";
var UI_SERIF = `${BOOK}, ${SANS}`;
var CADUCEUS = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.6' stroke-linecap='round'%3E%3Cpath d='M12 3v19'/%3E%3Ccircle cx='12' cy='3.2' r='1.6' fill='black'/%3E%3Cpath d='M12 6c-3-2-7-2-9-1 2 0 5 1 9 3M12 6c3-2 7-2 9-1-2 0-5 1-9 3'/%3E%3Cpath d='M12 9c4 1 4 4 0 5s-4 4 0 5M12 9c-4 1-4 4 0 5s4 4 0 5'/%3E%3C/svg%3E")`;
var CROWN_MASK = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 80' fill='none' stroke='black'%3E%3Cpath fill='black' stroke='none' d='M53 26L4 20L11 28L53 32ZM53 35L14 32L21 40L53 41ZM53 44L25 45L32 52L53 49Z'/%3E%3Cpath fill='black' stroke='none' d='M67 26L116 20L109 28L67 32ZM67 35L106 32L99 40L67 41ZM67 44L95 45L88 52L67 49Z'/%3E%3Ccircle cx='60' cy='13' r='6' fill='black' stroke='none'/%3E%3Ccircle cx='60' cy='13' r='11.5' stroke-width='2.2'/%3E%3Cpath d='M60 24.5V82' stroke-width='3.75'/%3E%3C/svg%3E")`;
var PAGAN_TYPOGRAPHY = {
  fontSans: UI_SERIF,
  fontMono: MONO,
  fontUrl: "https://fonts.googleapis.com/css2?family=Cinzel:wght@400;500&family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;0,600;0,700;1,300;1,400;1,500&family=EB+Garamond:ital,wght@0,400;0,500;1,400&family=Inter:wght@300;400;500;600&display=swap"
};
var ASH = "#0b0b0b";
var ON_ACCENT = "#0a0906";
function buildColors(accent, mode = "dark") {
  const silver = toneOfColor(accent) === "silver";
  return {
    background: "#000000",
    foreground: "#ece9e2",
    card: "#070708",
    cardForeground: "#ece9e2",
    muted: mode === "light" ? MUTED_LIGHT : MUTED_DARK,
    mutedForeground: "#a39f96",
    popover: "#050506",
    popoverForeground: "#ece9e2",
    primary: accent,
    primaryForeground: ON_ACCENT,
    secondary: "#0e0e11",
    secondaryForeground: "#ece9e2",
    accent: "#16161a",
    accentForeground: "#ece9e2",
    border: silver ? "#2c323a" : "#362c18",
    input: "#2a2a31",
    ring: accent,
    midground: accent,
    midgroundForeground: ON_ACCENT,
    composerRing: accent,
    destructive: "#e08b72",
    destructiveForeground: ON_ACCENT,
    sidebarBackground: "#101012",
    sidebarBorder: silver ? "#505a64" : "#6b552c",
    userBubble: silver ? "#181d23" : "#1f180b",
    userBubbleBorder: accent
  };
}
function buildTerminal(accent) {
  return {
    foreground: "#ece9e2",
    cursor: accent,
    selectionBackground: `${accent}33`,
    black: "#070708",
    red: "#e08b72",
    green: "#9fbf8a",
    yellow: "#d6b46c",
    blue: "#8fa8c4",
    magenta: "#b89ac4",
    cyan: "#8fbfb8",
    white: "#cfcac0",
    brightBlack: "#5c5850",
    brightRed: "#f0a48c",
    brightGreen: "#b8d6a4",
    brightYellow: "#ecd08f",
    brightBlue: "#adc2da",
    brightMagenta: "#d0b6dc",
    brightCyan: "#aad6cf",
    brightWhite: "#f5f2ea"
  };
}
var P = `:root:root[data-shell='portal'][data-custom-skin]:is([data-hermes-theme="${THEME_NAME}"], [data-hermes-theme^="${THEME_NAME}-accent-"])`;
var DOCK2 = `[data-chat-landing='true'] [data-slot='composer-dock'][data-redesigned-composer]:not([data-popped-out])`;
var PANEL = `[data-tree-group][data-window-end]:not([data-window-start], [data-pane-host], [data-composer-owner], [data-zone-pane='sessions'])`;
var CHAT_OPEN = `[data-chat-surface]:not([data-chat-landing='true'])`;
var SPINE_STREAM = `[data-pagan-spine='stream']`;
var SPLIT = `${P}:not(${SPINE_STREAM})`;
var STREAM = `${P}${SPINE_STREAM}`;
var STILL = (scope) => [`${scope} ${DOCK2}::before`, `${scope} ${DOCK2}::after`].join(",\n") + ` { animation: none !important; }
${scope} #pagan-aperture { display: none !important; }`;
var TOKENS = `
${P} {
  --pg-acc: var(--theme-primary);
  --pg-on-acc: ${ON_ACCENT};
  --pg-acc-dim: color-mix(in srgb, var(--pg-acc) 42%, #000);
  --pg-serif: ${SERIF};
  --pg-book: ${BOOK};
  --pg-caps: ${CAPS};
  --pg-ash: ${ASH};
  --pg-type: 1.2;
  --pg-pos: 0.5;
  --pg-gap: 26px;
  --pg-rail: 34px;
  --pg-veil: #000;
  --pg-star: none;
  --pg-star-text: none;
  --pg-caduceus: ${CADUCEUS};
  --pg-crown: ${CROWN_MASK};

  /* Every UI type step scaled up for Cormorant Garamond's smaller x-height. */
  --portal-type-section-size: calc(0.875rem * var(--pg-type));
  --portal-type-body-size: calc(0.875rem * var(--pg-type));
  --portal-type-ui-size: calc(0.875rem * var(--pg-type));
  --portal-type-meta-size: calc(0.75rem * var(--pg-type));
  --portal-type-micro-size: calc(0.75rem * var(--pg-type));
  --portal-type-keycap-size: calc(0.6875rem * var(--pg-type));
  --portal-type-compact-size: calc(0.8125rem * var(--pg-type));
  --portal-type-caption-size: calc(0.75rem * var(--pg-type));
  --portal-type-chip-size: calc(0.75rem * var(--pg-type));
  --portal-type-display-sm-size: calc(1.25rem * var(--pg-type));
  --portal-type-composer-size: calc(0.9375rem * var(--pg-type));
  --portal-type-composer-line: calc(1.375rem * var(--pg-type));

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
${P}[data-pagan-tone='silver'] {
  --pg-star: drop-shadow(0 0 3px rgba(232, 240, 248, 0.45)) drop-shadow(0 0 10px rgba(200, 216, 232, 0.16));
  --pg-star-text: 0 0 6px rgba(232, 240, 248, 0.35);
}
`;
var RESTYLE = `
/* Rail: the \u263F badge, active nav row border, double-rule divider, true-black stage & floor. */
${P} [data-slot=global-nav-badge] { position: relative; }
${P} [data-slot=global-nav-badge], ${P} [data-slot=global-nav-badge] > * { background: transparent !important; box-shadow: none !important; }
${P} [data-slot=global-nav-badge] > * { opacity: 0; }
${P} [data-slot=global-nav-badge]::before {
  content: '\u263F'; position: absolute; inset: 0; display: grid; place-items: center;
  font: 400 26px/1 var(--pg-serif); color: var(--pg-acc); text-shadow: var(--pg-star-text);
}
${P} [data-slot=global-nav] .portal-nav-row { border-radius: 2px; }
${P} [data-slot=global-nav] .portal-nav-row[aria-current=page] { box-shadow: inset 0 0 0 1px var(--pg-acc-dim); background: #070708; color: #ece9e2; }
${P} [data-slot=rail-divider] { height: 3px; border-top: 1px solid #2a2a31; border-bottom: 1px solid #2a2a31; background: none; opacity: 1; }
${P} [data-slot=global-nav].portal-rail { background: #000; }
${P}, ${P} body, ${P} [data-contrib-shell] { background: #000 !important; }
${P} [data-slot=portal-status-bar] { background: #000; }
${P} [data-tone=brand] { color: var(--pg-acc); font-family: var(--pg-caps); letter-spacing: 0.1em; }

/* Sidebar: wordmark, active agent rule, session & project typography, project-tree hairlines. */
${P} .portal-sidebar-wordmark { font: 500 calc(12px * var(--pg-type))/1 var(--pg-caps); letter-spacing: 0.32em; text-transform: uppercase; color: #a39f96; }
${P} .portal-sidebar [data-slot=agent-heading][data-active-agent] { --portal-agent-card-rule: var(--pg-acc-dim); }
${P} [data-slot=row-button] [data-slot=session-title] { font-size: calc(var(--portal-type-ui-size) * 1.04); font-weight: 500; }
${P} .portal-project-row .portal-project-name { font-weight: 600; letter-spacing: 0.01em; }
${P} .portal-project-group[data-open] > .portal-project-item .portal-project-row svg:first-child { color: var(--pg-acc); }
${P} .portal-project-chats { position: relative; margin-left: 18px; padding-left: 6px !important; }
${P} .portal-project-chats::before { content: ''; position: absolute; left: 0; top: 2px; bottom: 8px; width: 1px; background: linear-gradient(var(--pg-acc-dim), color-mix(in srgb, var(--pg-acc-dim) 25%, transparent)); }
${P} .portal-project-chats .portal-session-row::before { content: ''; position: absolute; inset: auto; left: -6px; top: 50%; width: 8px; height: 1px; border-radius: 0; background: var(--pg-acc-dim); opacity: 0.7; z-index: 0; }

/* Side panels & tab headers: ash ground matching the sessions sidebar. */
${P} ${PANEL} { background: var(--pg-ash) !important; }
${P} ${PANEL} > [data-panel-header]::before { background: var(--pg-ash); }
${P} [data-tree-group]:not([data-zone-pane='sessions']) > [data-panel-header] { background-color: var(--pg-ash); }

/* Composer: alchemical chip sigils, bottom accent edge and monad Send / Stop / Talk / Queue circle. */
${P} [data-slot=coding-status-folder]::before { content: '\u25B3 '; color: var(--pg-acc); font-family: var(--pg-serif); }
${P} [data-testid=model-pill] > span:first-child::before { content: '\u2609 '; color: var(--pg-acc); font-family: var(--pg-serif); }
${P} [data-testid=reasoning-pill] > span:first-child::before { content: '\u263D '; color: var(--pg-acc); font-family: var(--pg-serif); }
${P} [data-redesigned-composer] [data-slot='composer-rich-input'] { --conversation-text-base-size: calc(0.875rem * var(--pg-type)); }
${P} [data-slot=composer-surface] { border-color: #2a2a31; }
${P} [data-slot=composer-root]:focus-within [data-slot=composer-surface] { border-color: var(--pg-acc-dim); box-shadow: 0 -14px 30px -18px color-mix(in srgb, var(--pg-acc) 55%, transparent); }
${P} .portal-composer-edge { background: linear-gradient(to right, #000, var(--pg-acc-dim) 55%, var(--pg-acc)); }
${P} [data-portal-composer] :is(.portal-composer-send, .portal-composer-stop, .portal-composer-talk, .portal-composer-queue) {
  flex: none; width: var(--composer-control-size) !important; height: var(--composer-control-size) !important; min-width: 0; padding: 0; border-radius: 999px !important;
}
${P} :is(.portal-composer-send, .portal-composer-stop, .portal-composer-talk, .portal-composer-queue) {
  position: relative; background: transparent !important; color: var(--pg-acc) !important; box-shadow: inset 0 0 0 2px var(--pg-acc); filter: var(--pg-star);
}
${P} :is(.portal-composer-send, .portal-composer-stop, .portal-composer-talk, .portal-composer-queue) > svg { opacity: 0; }
${P} :is(.portal-composer-send, .portal-composer-talk, .portal-composer-queue)::after { content: ''; position: absolute; inset: 26%; border-radius: 50%; background: var(--pg-acc); }
${P} .portal-composer-stop::after { content: ''; position: absolute; inset: 32%; border-radius: 1px; background: var(--pg-acc); }
${P} .portal-composer-queue ~ .portal-composer-stop { display: none; }

/* Book-serif UI accents & Hermes's turns: tab title, Overview headings, HERMES label, Garamond prose. */
${P} .portal-overview :is(h1, h2, [class*=title]) { font-family: var(--pg-serif); }
${P} [data-zone-tabstrip] [data-slot=pane-tab][data-active=true] [data-slot=pane-tab-label] { font: 500 calc(15px * var(--pg-type))/1.1 var(--pg-serif); letter-spacing: 0.01em; }
${P} :is([data-slot='aui_thread-content'], [data-room-transcript]) {
  --conversation-text-base-size: calc(0.875rem * var(--pg-type));
  --conversation-tool-base-size: calc(0.75rem * var(--pg-type));
  --conversation-caption-base-size: calc(0.75rem * var(--pg-type));
}
${P} [data-slot=aui_user-message-text] { font-family: var(--pg-book); font-weight: 400; }
${P} [data-slot=aui_response-group]::before {
  content: 'Hermes'; display: block; margin: 2px 0 10px;
  font: 600 15px/1 var(--pg-serif); letter-spacing: 0.34em; text-transform: uppercase; color: var(--pg-acc);
  text-shadow: var(--pg-star-text);
}
${P} .aui-md { font-family: var(--pg-book); font-size: calc(var(--conversation-text-font-size) * 1.12); font-weight: 400; line-height: 1.55; color: #e6e2da; }
${P} .aui-md ul { list-style: none; padding-left: 18px; }
${P} .aui-md ul > li { position: relative; }
${P} .aui-md ul > li::before { content: ''; position: absolute; left: -15px; top: 0.66em; width: 5px; height: 5px; background: var(--pg-acc); transform: rotate(45deg); filter: var(--pg-star); }
${P} .aui-md code { font-size: 0.8em; color: #dfe6ea; background: #16161a; border-radius: 2px; }

/* Continuous transcript & bubbleless right-aligned user turns. */
${P} [data-slot=aui_user-message-root] { position: relative !important; top: auto !important; }
${P} .sticky-human-clamp { max-height: none !important; overflow: visible !important; cursor: auto; -webkit-mask-image: none !important; mask-image: none !important; }
${P} [data-sticky-prompt-clip] { clip-path: none !important; }
${P} [data-slot='aui_sticky-prompt-edge'] { display: none !important; }
${P} [data-slot=aui_user-message-root] .composer-human-message { background: transparent; border-color: transparent; box-shadow: none; backdrop-filter: none; -webkit-backdrop-filter: none; padding-inline: 0; }
${P} [data-slot=aui_user-message-root] [data-slot=aui_user-message-text] { text-align: right; }

/* Spine of Light: pure-CSS split on wide viewports + movable drag handle (zero JS loops, zero extra :has()). */
${P} :is(#pagan-spine-handle, #pagan-crown) { display: none; }

/* Desktop's "whose chat is this" agent badge: hidden under Pagan unless Settings \u2192 Pagan turns it back on. */
${P}:not([data-pagan-badge='show']) [data-slot=chat-agent-chip-anchor] { display: none !important; }

@media (min-width: 960px) {
  /* Room for the pinned crown and its veil; a pinned prompt rests just below them. */
  ${P} ${CHAT_OPEN} [data-slot=aui_thread-content] { position: relative; padding-top: 80px; --sticky-human-top: 72px; }
  ${P} ${CHAT_OPEN} [data-slot=aui_thread-content]::before {
    content: ''; position: absolute; left: calc(var(--pg-pos) * (100% - 2rem) + 1rem); top: 50px; bottom: 24px;
    width: 2px; margin-left: -1px; pointer-events: none; opacity: 0.82;
    background: linear-gradient(var(--pg-acc), var(--pg-acc) calc(100% - 24px), transparent);
  }
  /* The crown is pinned at the head of the chat (#pagan-crown, mounted beside the scroller), so it stays in
     view however far you scroll. Its veil dissolves the lines passing beneath it; the spine ends in the crown.
     --pg-col-left / --pg-col-w are the conversation column's left edge and width, measured on resize only. */
  ${P} ${CHAT_OPEN} #pagan-crown {
    display: block; position: absolute; left: 0; right: var(--portal-scrollbar-size, 0px); top: 0; height: 76px;
    z-index: 46; pointer-events: none;
    background: linear-gradient(var(--pg-veil), var(--pg-veil) 40px, transparent);
    --pg-spine-x: calc(var(--pg-col-left, 0px) + var(--pg-pos) * (var(--pg-col-w, 100%) - 2rem) + 1rem);
  }
  ${P} ${CHAT_OPEN} #pagan-crown::before {
    content: ''; position: absolute; left: var(--pg-spine-x); top: 50px; bottom: 0;
    width: 2px; margin-left: -1px; opacity: 0.82;
    background: linear-gradient(var(--pg-acc), transparent);
  }
  ${P} ${CHAT_OPEN} #pagan-crown::after {
    content: ''; position: absolute; left: var(--pg-spine-x); top: 10px;
    width: 64px; height: 42px; margin-left: -32px;
    background: var(--pg-acc); opacity: 0.88;
    -webkit-mask: var(--pg-crown) center / contain no-repeat; mask: var(--pg-crown) center / contain no-repeat;
    filter: var(--pg-star);
  }
  ${P} [data-chat-surface][data-pagan-sending] [data-slot=aui_thread-content]::before,
  ${P} [data-chat-surface][data-pagan-sending] #pagan-crown { opacity: 0 !important; }
  ${P} ${CHAT_OPEN} #pagan-spine-handle {
    display: block; position: absolute; left: calc(var(--pg-pos) * (100% - 2rem) + 1rem);
    top: 50px; bottom: 24px; width: 16px; margin-left: -8px; z-index: 45;
    cursor: col-resize; touch-action: none; outline: none; background: transparent;
  }
  ${P} ${CHAT_OPEN} #pagan-spine-handle::after {
    content: ''; position: absolute; left: 50%; top: 0; bottom: 0; width: 4px; margin-left: -2px;
    border-radius: 2px; pointer-events: none; opacity: 0; transition: opacity 0.18s ease;
    background: linear-gradient(var(--pg-acc), var(--pg-acc) calc(100% - 24px), transparent);
    box-shadow: 0 0 10px 2px color-mix(in srgb, var(--pg-acc) 75%, transparent), 0 0 22px 4px color-mix(in srgb, var(--pg-acc) 35%, transparent);
  }
  ${P} ${CHAT_OPEN} #pagan-spine-handle:is(:hover, :focus-visible, [data-dragging])::after { opacity: 1; }
  ${P} [data-chat-surface][data-pagan-sending] #pagan-spine-handle { display: none; }
  ${SPLIT} ${CHAT_OPEN} [data-slot=aui_user-message-root] {
    padding-right: calc((1 - var(--pg-pos)) * 100% + 1rem + var(--pg-gap)) !important;
  }
  ${SPLIT} ${CHAT_OPEN} [data-slot=aui_user-message-root] [data-slot=aui_user-bubble-actions] { align-items: flex-end; }
  ${SPLIT} ${CHAT_OPEN} [data-slot=aui_user-bubble-tail] {
    inset: 0 0 auto auto !important; height: 20px; align-items: center; opacity: 1 !important;
  }
  ${SPLIT} ${CHAT_OPEN} [data-slot=aui_user-message-root] .composer-human-message { overflow: visible; padding-top: 24px; }
  ${SPLIT} ${CHAT_OPEN} [data-slot=aui_user-message-root] .composer-human-message::after {
    content: ''; position: absolute; right: calc(-1 * var(--pg-gap) - 4px); top: 6px; width: 8px; height: 8px; box-sizing: border-box;
    border: 1.5px solid var(--pg-acc); border-radius: 50%; background: #000;
  }
  ${SPLIT} ${CHAT_OPEN} [data-slot=aui_response-group] {
    position: relative; width: auto; max-width: none;
    margin-left: calc(var(--pg-pos) * 100% + var(--pg-gap));
  }
  ${SPLIT} ${CHAT_OPEN} [data-slot=aui_response-group]::after {
    content: ''; position: absolute; left: calc(-1 * var(--pg-gap) - 5px); top: 3px; width: 9px; height: 9px;
    background: var(--pg-acc); transform: rotate(45deg); filter: var(--pg-star);
  }
  /* Desktop's "Self-improvement review" note is its own row, not part of the reply: keep it on Hermes's side. */
  ${SPLIT} ${CHAT_OPEN} [data-slot=aui_system-message-root][data-review-entrance] {
    width: auto; max-width: none; margin-left: calc(var(--pg-pos) * 100% + var(--pg-gap));
  }
  ${SPLIT} ${CHAT_OPEN} [data-slot=tool-approval-stack] {
    position: relative; z-index: 3; width: min(400px, 92%); max-width: none;
    margin-left: clamp(0px, calc(var(--pg-pos) * 100% - min(200px, 46%)), calc(100% - min(400px, 92%)));
  }

  /* Snapped to the left: one vertical stream, the spine as a rail down the left edge. */
  ${STREAM} ${CHAT_OPEN} [data-slot=aui_thread-content] { padding-left: calc(var(--pg-rail) + var(--pg-gap)); }
  ${STREAM} ${CHAT_OPEN} [data-slot=aui_thread-content]::before,
  ${STREAM} ${CHAT_OPEN} #pagan-spine-handle { left: var(--pg-rail); }
  ${STREAM} ${CHAT_OPEN} #pagan-crown { --pg-spine-x: calc(var(--pg-col-left, 0px) + var(--pg-rail)); }
  ${STREAM} ${CHAT_OPEN} [data-slot=aui_user-message-root]::before {
    content: ''; position: absolute; left: calc(1rem - var(--pg-gap) - 4px); top: 14px; width: 8px; height: 8px; box-sizing: border-box;
    border: 1.5px solid var(--pg-acc); border-radius: 50%; background: #000; pointer-events: none;
  }
  ${STREAM} ${CHAT_OPEN} [data-slot=aui_response-group] { position: relative; }
  ${STREAM} ${CHAT_OPEN} [data-slot=aui_response-group]::after {
    content: ''; position: absolute; left: calc(-1 * var(--pg-gap) - 5px); top: 3px; width: 9px; height: 9px;
    background: var(--pg-acc); transform: rotate(45deg); filter: var(--pg-star); pointer-events: none;
  }
}

/* Tool approval card: caduceus medallion crest, serif header, caps buttons. */
${P} [data-slot=tool-approval-stack] [data-slot=card-stack] > * { margin-top: 18px; overflow: visible; border-radius: 2px; border-color: var(--pg-acc) !important; background: #030303; }
${P} [data-slot=tool-approval-card] { position: relative; padding-top: 16px; }
${P} [data-slot=tool-approval-card]::before { content: ''; position: absolute; left: 50%; top: -18px; width: 34px; height: 34px; transform: translateX(-50%); border: 1px solid var(--pg-acc); border-radius: 50%; background: #000; box-shadow: 0 0 0 4px #000; }
${P} [data-slot=tool-approval-card]::after { content: ''; position: absolute; left: 50%; top: -12px; width: 22px; height: 22px; transform: translateX(-50%); background: var(--pg-acc); -webkit-mask: var(--pg-caduceus) center / contain no-repeat; mask: var(--pg-caduceus) center / contain no-repeat; }
${P} [data-slot=tool-approval-card] > div:first-child { justify-content: center; font: 500 18px/1 var(--pg-serif); letter-spacing: 0.02em; color: #ece9e2; }
${P} [data-slot=tool-approval-card] > div:first-child svg { display: none; }
${P} [data-slot=tool-approval-card] pre, ${P} [data-slot=tool-approval-target] { text-align: center; color: #dfe6ea; }
${P} [data-slot=tool-approval-actions] { justify-content: center; gap: 8px; padding-bottom: 12px; }
${P} [data-slot=tool-approval-actions] [data-slot=button] { border-radius: 2px; padding: 8px 12px; font: 500 10px/1 var(--pg-caps); letter-spacing: 0.16em; text-transform: uppercase; }
${P} [data-slot=tool-approval-actions] [data-slot=button][data-variant=default] { background: var(--pg-acc); color: var(--pg-on-acc); }

/* Work trail: italic serif thinking row, timeline rail & check nodes, mono timers, caps summary pill. */
${P} [data-slot=aui_thinking-disclosure] [data-slot=disclosure-row-toggle] > span > span > span:first-child { flex: none; overflow: visible; padding-right: 2px; font: italic 400 calc(var(--conversation-tool-font-size) * 1.18) var(--pg-serif); color: #a39f96; }
${P} [data-slot=tool-block][data-tool-row] { position: relative; padding-left: 22px; }
${P} [data-slot=tool-block][data-tool-row]::before { content: ''; position: absolute; left: 6px; top: 0; bottom: 0; width: 1px; background: #2a2a31; }
${P} [data-slot=tool-block][data-tool-row]::after { content: '\u2713'; position: absolute; left: 0; top: calc(var(--conversation-line-height, 1.5em) / 2 - 7px); width: 13px; height: 13px; border: 1px solid var(--pg-acc-dim); border-radius: 50%; background: #000; color: var(--pg-acc); font: 8px/12px var(--portal-font-body); text-align: center; }
${P} [data-slot=tool-block][data-tool-row] [data-slot=tool-glyph] { display: none; }
${P} [data-slot=tool-duration], ${P} [data-slot=activity-timer] { font-family: var(--dt-font-mono); }
${P} [data-slot=aui_turn-work-summary] [data-slot=disclosure-row-toggle] { border: 1px solid var(--pg-acc-dim); border-radius: 999px; padding: 2px 10px; font: 500 10px/1.6 var(--pg-caps); letter-spacing: 0.14em; text-transform: uppercase; }

/* Chat transcript scrollbar: a slim "thread of light" thumb (a 2px gold line that tapers at both ends, like the spine)
   in a 10px hit area; it thickens and brightens on hover/drag. Scoped strictly to the thread viewport. */
${P} [data-slot=aui_thread-viewport] { scrollbar-width: auto; scrollbar-color: auto; --pg-scroll: color-mix(in srgb, var(--pg-acc) 70%, transparent); }
${P} [data-slot=aui_thread-viewport]::-webkit-scrollbar { width: 10px; height: 10px; }
${P} [data-slot=aui_thread-viewport]::-webkit-scrollbar-track, ${P} [data-slot=aui_thread-viewport]::-webkit-scrollbar-corner { background: transparent; }
${P} [data-slot=aui_thread-viewport]::-webkit-scrollbar-thumb {
  min-height: 48px; border: solid transparent; border-width: 0 4px; border-radius: 0; background-clip: padding-box;
  background: linear-gradient(transparent, var(--pg-scroll) 12px, var(--pg-scroll) calc(100% - 12px), transparent);
}
${P} [data-slot=aui_thread-viewport]::-webkit-scrollbar-thumb:hover,
${P} [data-slot=aui_thread-viewport]::-webkit-scrollbar-thumb:active {
  border-width: 0 3px;
  background: linear-gradient(transparent, var(--pg-acc) 12px, var(--pg-acc) calc(100% - 12px), transparent);
}

/* New chat landing: dead-center crown seat, hide Desktop's newcomer greeting, reserve crown space for #pagan-orrery, show principle. */
${P} ${DOCK2} { padding-top: min(230px, 26vh); }
${P} [data-chat-landing='true'] .discovery-landing-greeting[data-moment] { display: none; }
${P} ${DOCK2}::before, ${P} ${DOCK2}::after {
  position: static; inset: auto; z-index: auto; display: block; height: auto; background: none;
  -webkit-mask-image: none; mask-image: none; text-align: center; pointer-events: none;
}
${P} ${DOCK2}::before {
  content: ''; order: -2; width: 120px; height: 80px; margin: 0 auto 12px;
}
${P} ${DOCK2}::after {
  content: var(--pg-principle, 'As above, so below; as below, so above.'); order: -1;
  box-sizing: border-box; width: 100%; max-width: 620px; margin: 0 auto 26px; padding: 0 24px;
  font: italic 400 31px/1.25 var(--pg-serif); letter-spacing: 0.005em; color: #ece9e2; text-wrap: balance;
  text-shadow: 0 1px 0 rgba(255, 255, 255, 0.04), 0 -1px 0 rgba(0, 0, 0, 0.9);
  animation: pagan-greet 0.9s cubic-bezier(0.22, 1, 0.36, 1) both;
}
${P} ${DOCK2}:has(> .discovery-landing-greeting:not([data-moment]))::before,
${P} ${DOCK2}:has(> .discovery-landing-greeting:not([data-moment]))::after { content: none; }

@keyframes pagan-greet { from { opacity: 0; transform: translateY(10px); filter: blur(3px); } }

/* New chat entrance: Space-style Horizontal Close -> Open Aperture mounted in [data-tree-group] (fallback [data-chat-surface]). */
${P} #pagan-aperture {
  position: absolute; inset: 0; z-index: 9999; pointer-events: none; overflow: hidden; contain: strict;
}
${P} #pagan-aperture :is(.pg-ap-top, .pg-ap-bottom) {
  position: absolute; left: 0; right: 0; height: 50%; background: #000; will-change: transform;
}
${P} #pagan-aperture .pg-ap-top { top: 0; }
${P} #pagan-aperture .pg-ap-bottom { bottom: 0; }
${P} #pagan-aperture :is(.pg-ap-top, .pg-ap-bottom)::after {
  content: ''; position: absolute; left: 0; right: 0; height: 1px;
  background: linear-gradient(to right, transparent, color-mix(in srgb, var(--pg-acc) 75%, transparent) 22%, var(--pg-acc) 50%, color-mix(in srgb, var(--pg-acc) 75%, transparent) 78%, transparent);
}
${P} #pagan-aperture .pg-ap-top::after { bottom: 0; }
${P} #pagan-aperture .pg-ap-bottom::after { top: 0; }
${P} #pagan-aperture .pg-ap-h {
  position: absolute; top: 50%; left: 0; right: 0; height: 2px; margin-top: -1px;
  background: linear-gradient(to right, transparent, var(--pg-acc) 22%, var(--pg-acc) 78%, transparent);
  box-shadow: 0 0 12px color-mix(in srgb, var(--pg-acc) 65%, transparent);
  transform-origin: center; will-change: transform, opacity;
}
${P} #pagan-aperture[data-phase='sweep'] .pg-ap-top { animation: pg-ap-top-sweep 1.05s both; }
${P} #pagan-aperture[data-phase='sweep'] .pg-ap-bottom { animation: pg-ap-bottom-sweep 1.05s both; }
${P} #pagan-aperture[data-phase='sweep'] .pg-ap-h { animation: pg-ap-beam-sweep 1.05s cubic-bezier(0.22, 1, 0.36, 1) both; }
${P} #pagan-aperture[data-phase='open'] .pg-ap-top { animation: pg-ap-top-open 0.68s cubic-bezier(0.75, 0, 0.2, 1) 0.24s both; }
${P} #pagan-aperture[data-phase='open'] .pg-ap-bottom { animation: pg-ap-bottom-open 0.68s cubic-bezier(0.75, 0, 0.2, 1) 0.24s both; }
${P} #pagan-aperture[data-phase='open'] .pg-ap-h { animation: pg-ap-beam-open 0.42s cubic-bezier(0.22, 1, 0.36, 1) both; }
@keyframes pg-ap-top-sweep {
  0% { transform: translateY(-100%); animation-timing-function: cubic-bezier(0.4, 0, 0.2, 1); }
  22% { transform: translateY(0); }
  38% { transform: translateY(0); animation-timing-function: cubic-bezier(0.75, 0, 0.2, 1); }
  100% { transform: translateY(-100%); }
}
@keyframes pg-ap-bottom-sweep {
  0% { transform: translateY(100%); animation-timing-function: cubic-bezier(0.4, 0, 0.2, 1); }
  22% { transform: translateY(0); }
  38% { transform: translateY(0); animation-timing-function: cubic-bezier(0.75, 0, 0.2, 1); }
  100% { transform: translateY(100%); }
}
@keyframes pg-ap-beam-sweep {
  0%, 18% { opacity: 0; transform: scaleX(0); }
  34% { opacity: 1; transform: scaleX(1); }
  52%, 100% { opacity: 0; transform: scaleX(1); }
}
@keyframes pg-ap-top-open {
  0% { transform: translateY(0); }
  100% { transform: translateY(-100%); }
}
@keyframes pg-ap-bottom-open {
  0% { transform: translateY(0); }
  100% { transform: translateY(100%); }
}
@keyframes pg-ap-beam-open {
  0% { opacity: 0; transform: scaleX(0); }
  55% { opacity: 1; transform: scaleX(1); }
  100% { opacity: 0; transform: scaleX(1); }
}

/* Motion opt-outs (plugin setting or system reduced motion). */
${STILL(`${P}[data-pagan-motion='off']`)}
@media (prefers-reduced-motion: reduce) {
${STILL(P)}
}
`;
var L = `${P}[data-pagan-mode='light']`;
var RAIL = `[data-slot=global-nav].portal-rail`;
var SESSIONS = `[data-tree-group][data-zone-pane='sessions']`;
var HEADER = `[data-panel-header]`;
var INK = "#181510";
var RULE = "#e2ded6";
var LIGHT = `
${L} body {${LIGHT_VARS}
  --portal-shadow-floating: 0 1px 2px rgba(24, 21, 16, 0.06), 0 6px 18px rgba(24, 21, 16, 0.08);
  --portal-shadow-composer: 0 6px 22px rgba(24, 21, 16, 0.08);
  --portal-sidebar-background: transparent;
  --portal-sidebar-panel-background: transparent;
  --portal-page-sidebar-background: transparent;
  /* Ink-depth accent on paper: antique gold -> bronze, quicksilver -> pewter. */
  --pg-acc: oklch(from var(--theme-primary) 0.52 calc(c * 1.15) h);
  --pg-acc-dim: oklch(from var(--theme-primary) 0.8 calc(c * 0.8) h);
  --pg-star: none;
  --pg-star-text: none;
  --pg-veil: #fff;
  color: ${INK};
}
${L}, ${L} body, ${L} [data-contrib-shell] { background: #fff !important; }
${L} ${RAIL}, ${L} [data-chat-surface], ${L} [data-slot=portal-status-bar] { background: #fff; }
${L} [data-slot=portal-status-bar] { color: #4a453c; border-top: 1px solid ${RULE}; }
${L} :is(${SESSIONS}, ${PANEL}, ${HEADER}) {
  background: #f1efea url("${MARBLE_URL}") center / cover !important;
}
${L} ${PANEL} > [data-panel-header]::before { background: transparent; }
${L} :is(${SESSIONS}, ${PANEL}) { box-shadow: inset 0 0 0 1px rgba(24, 21, 16, 0.05); }
${L} .portal-sidebar-wordmark { color: #6f6a60; }
${L} ${RAIL} .portal-nav-row[aria-current=page] { background: #f4f2ed; color: ${INK}; box-shadow: inset 0 0 0 1px var(--pg-acc-dim); }
${L} [data-slot=rail-divider] { border-color: ${RULE}; }
${L} ${DOCK2}::after { color: ${INK}; text-shadow: none; }
${L} #pagan-aperture :is(.pg-ap-top, .pg-ap-bottom) { background: #fff; }
${L} [data-slot=composer-surface] { border-color: ${RULE}; }
${L} .portal-composer-edge { background: linear-gradient(to right, #fff, var(--pg-acc-dim) 55%, var(--pg-acc)); }
${L} .aui-md { color: #2a261f; }
${L} .aui-md code { color: ${INK}; background: #f1eee7; }
${L} ${CHAT_OPEN} [data-slot=aui_user-message-root] .composer-human-message::after { background: #fff; }
${L} ${CHAT_OPEN} [data-slot=aui_user-message-root]::before { background: #fff; }
${L} [data-slot=tool-block][data-tool-row]::before { background: ${RULE}; }
${L} [data-slot=tool-block][data-tool-row]::after { background: #fff; }
${L} [data-slot=tool-block] [data-slot=tool-title] { color: #6f6a60; }
${L} [data-slot=aui_thinking-disclosure] [data-slot=disclosure-row-toggle] > span > span > span:first-child { color: #6f6a60; }
${L} [data-slot=tool-approval-stack] [data-slot=card-stack] > * { background: #faf8f3; }
${L} [data-slot=tool-approval-card]::before { background: #fff; box-shadow: 0 0 0 4px #fff; }
${L} [data-slot=tool-approval-card] > div:first-child { color: ${INK}; }
${L} :is([data-slot=tool-approval-card] pre, [data-slot=tool-approval-target]) { color: #2a261f; }
`;
var PAGAN_CUSTOM_CSS = `/* Pagan for Hermes Desktop */
${TOKENS}
${RESTYLE}
${LIGHT}`;
function buildPaganTheme(choice) {
  const { light, dark } = accentsFor(choice);
  return {
    name: THEME_NAME,
    label: PLUGIN_LABEL,
    description: "Mercury\u2019s Pagan skin: true black, antique gold or quicksilver, Cormorant Garamond & Cinzel, and the New Chat Astrolabe",
    colors: buildColors(light, "light"),
    darkColors: buildColors(dark),
    typography: PAGAN_TYPOGRAPHY,
    terminal: buildTerminal(light),
    darkTerminal: buildTerminal(dark),
    customCSS: PAGAN_CUSTOM_CSS
  };
}

// src/ui.tsx
import { Badge, Button, haptic, Switch, useTheme } from "@hermes/plugin-sdk";
import { useEffect, useState, useSyncExternalStore } from "react";
import { jsx, jsxs } from "react/jsx-runtime";
function usePaganPrefs() {
  return useSyncExternalStore(subscribePrefs, getPrefs, getPrefs);
}
function useActive() {
  const { theme, themeName, setTheme } = useTheme();
  return {
    active: isPaganThemeName(theme?.name) || isPaganThemeName(themeName),
    apply: () => setTheme(THEME_NAME)
  };
}
var text = {
  primary: { color: "var(--ui-text-primary)" },
  secondary: { fontSize: "0.75rem", color: "var(--ui-text-tertiary)", lineHeight: 1.45 }
};
function Row({ label, hint, children }) {
  return /* @__PURE__ */ jsxs("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }, children: [
    /* @__PURE__ */ jsxs("div", { style: { display: "flex", flexDirection: "column", gap: 2 }, children: [
      /* @__PURE__ */ jsx("span", { style: { ...text.primary, fontSize: "0.8125rem" }, children: label }),
      /* @__PURE__ */ jsx("span", { style: text.secondary, children: hint })
    ] }),
    children
  ] });
}
function Toggle({ k, label, hint }) {
  const prefs = usePaganPrefs();
  return /* @__PURE__ */ jsx(Row, { hint, label, children: /* @__PURE__ */ jsx(
    Switch,
    {
      "aria-label": label,
      checked: prefs[k],
      onCheckedChange: (checked) => {
        haptic?.("tap");
        updatePrefs({ [k]: checked });
      }
    }
  ) });
}
var fmtTime = (d) => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
var fmtPlace = (lat, lon) => `${Math.abs(lat).toFixed(2)}\xB0${lat >= 0 ? "N" : "S"} ${Math.abs(lon).toFixed(2)}\xB0${lon >= 0 ? "E" : "W"}`;
function useDaylightTick() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick((t) => t + 1);
    const off = subscribeDaylight(bump);
    const timer = window.setInterval(bump, 6e4);
    return () => {
      off();
      window.clearInterval(timer);
    };
  }, []);
  return tick;
}
function SunControls() {
  useDaylightTick();
  const prefs = usePaganPrefs();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const now = /* @__PURE__ */ new Date();
  const place = currentPlace(now);
  const tone = effectiveTone(now);
  const next = nextSunChange(now, place);
  const day = sunDay(now, place);
  const today = day.polar ? day.polar === "day" ? "The sun stays up today." : "The sun stays down today." : `Sunrise ${fmtTime(day.sunrise)} \xB7 sunset ${fmtTime(day.sunset)}.`;
  const where = place.source === "manual" ? `Your place, ${fmtPlace(place.lat, place.lon)}.` : place.source === "detected" ? `Near ${place.label || fmtPlace(place.lat, place.lon)}, found from your IP address.` : `Estimated from your time zone${place.label ? ` (${place.label})` : ""}${isDetecting() ? "; locating\u2026" : ""}.`;
  const save = () => {
    const parsed = parseLatLon(draft);
    if (!parsed) {
      setError("Enter latitude, longitude, e.g. 41.02, -84.05");
      return;
    }
    haptic?.("tap");
    setError("");
    setDraft("");
    updatePrefs({ place: parsed });
  };
  return /* @__PURE__ */ jsxs("div", { style: { display: "flex", flexDirection: "column", gap: 8, paddingLeft: 12, borderLeft: "1px solid var(--ui-border, rgba(127,127,127,.3))" }, children: [
    /* @__PURE__ */ jsxs("span", { style: { ...text.primary, fontSize: "0.8125rem" }, children: [
      "Now ",
      tone,
      next ? `, ${next.to} at ${next.to === "gold" ? "sunrise" : "sunset"} ${fmtTime(next.at)}` : "",
      "."
    ] }),
    /* @__PURE__ */ jsxs("span", { style: text.secondary, children: [
      today,
      " ",
      where
    ] }),
    /* @__PURE__ */ jsxs("div", { style: { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }, children: [
      /* @__PURE__ */ jsx(
        "input",
        {
          "aria-label": "Latitude, longitude",
          onChange: (e) => setDraft(e.currentTarget.value),
          onKeyDown: (e) => {
            if (e.key === "Enter") save();
          },
          placeholder: prefs.place ? fmtPlace(prefs.place.lat, prefs.place.lon) : "Latitude, longitude",
          style: {
            flex: "1 1 160px",
            minWidth: 0,
            padding: "5px 8px",
            borderRadius: 4,
            font: "inherit",
            fontSize: "0.8125rem",
            color: "var(--ui-text-primary)",
            background: "transparent",
            border: "1px solid var(--ui-border, rgba(127,127,127,.35))"
          },
          value: draft
        }
      ),
      /* @__PURE__ */ jsx(Button, { disabled: !draft.trim(), onClick: save, size: "sm", variant: "secondary", children: "Set place" }),
      prefs.place ? /* @__PURE__ */ jsx(
        Button,
        {
          onClick: () => {
            haptic?.("tap");
            updatePrefs({ place: null });
          },
          size: "sm",
          variant: "ghost",
          children: "Find automatically"
        }
      ) : /* @__PURE__ */ jsx(
        Button,
        {
          disabled: isDetecting(),
          onClick: () => {
            haptic?.("tap");
            void detectPlace(true);
          },
          size: "sm",
          variant: "ghost",
          children: "Locate again"
        }
      )
    ] }),
    error ? /* @__PURE__ */ jsx("span", { style: { ...text.secondary, color: "var(--ui-text-danger, #e08b72)" }, children: error }) : null
  ] });
}
function PaganControls() {
  const prefs = usePaganPrefs();
  return /* @__PURE__ */ jsxs("div", { style: { display: "flex", flexDirection: "column", gap: 14 }, children: [
    /* @__PURE__ */ jsx(
      Row,
      {
        hint: "Sun paints gold from sunrise to sunset and silver (Quicksilver\u2019s starlight) through the night. Gold or Silver locks it.",
        label: "Accent",
        children: /* @__PURE__ */ jsx("div", { style: { display: "flex", gap: 6 }, children: TONE_CHOICES.map(([id, label]) => /* @__PURE__ */ jsx(
          Button,
          {
            onClick: () => {
              haptic?.("tap");
              updatePrefs({ tone: id });
            },
            size: "sm",
            variant: prefs.tone === id ? "default" : "secondary",
            children: label
          },
          id
        )) })
      }
    ),
    prefs.tone === "sun" ? /* @__PURE__ */ jsx(SunControls, {}) : null,
    /* @__PURE__ */ jsx(
      Toggle,
      {
        hint: "Your prompts left of the Spine of Light, Hermes\u2019s replies right. Off snaps the spine to the left and runs the chat as one stream. You can also drag the spine far left to snap it, and back right to split again.",
        k: "split",
        label: "Side-by-side conversation"
      }
    ),
    /* @__PURE__ */ jsx(
      Toggle,
      {
        hint: "Desktop\u2019s badge at the top-left of the chat naming the agent you\u2019re talking to. Off keeps the head of the chat to the crown alone.",
        k: "agentBadge",
        label: "Show agent badge"
      }
    ),
    /* @__PURE__ */ jsx(
      Toggle,
      {
        hint: "Gentle New Chat Astrolabe fade-in and Send fade-out transitions. Off also follows your system\u2019s reduced motion.",
        k: "motion",
        label: "Motion"
      }
    )
  ] });
}
function PaganSettingsPage() {
  const { active, apply } = useActive();
  const prefs = usePaganPrefs();
  const changed = JSON.stringify(prefs) !== JSON.stringify(DEFAULT_PREFS);
  return /* @__PURE__ */ jsxs("div", { style: { display: "flex", flexDirection: "column", gap: 18, maxWidth: 560, padding: "8px 4px" }, children: [
    /* @__PURE__ */ jsxs("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }, children: [
      /* @__PURE__ */ jsxs("div", { style: { display: "flex", alignItems: "center", gap: 8 }, children: [
        /* @__PURE__ */ jsx("span", { style: { ...text.primary, fontWeight: 600, fontSize: "1rem" }, children: "Pagan" }),
        /* @__PURE__ */ jsx(Badge, { variant: active ? "default" : "secondary", children: active ? "Active" : "Inactive" })
      ] }),
      /* @__PURE__ */ jsxs("div", { style: { display: "flex", gap: 8 }, children: [
        changed ? /* @__PURE__ */ jsx(Button, { onClick: () => resetPrefs(), size: "sm", variant: "ghost", children: "Reset" }) : null,
        !active ? /* @__PURE__ */ jsx(
          Button,
          {
            onClick: () => {
              haptic?.("tap");
              apply();
            },
            size: "sm",
            children: "Apply theme"
          }
        ) : null
      ] })
    ] }),
    /* @__PURE__ */ jsx(PaganControls, {})
  ] });
}
function PaganAppearanceCard() {
  const { active, apply } = useActive();
  return /* @__PURE__ */ jsxs("div", { style: { display: "flex", flexDirection: "column", gap: 12, padding: "12px 0" }, children: [
    /* @__PURE__ */ jsxs("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }, children: [
      /* @__PURE__ */ jsx("span", { style: { ...text.primary, fontWeight: 600, fontSize: "0.875rem" }, children: "Pagan" }),
      !active ? /* @__PURE__ */ jsx(
        Button,
        {
          onClick: () => {
            haptic?.("tap");
            apply();
          },
          size: "sm",
          variant: "secondary",
          children: "Apply"
        }
      ) : null
    ] }),
    active ? /* @__PURE__ */ jsx(PaganControls, {}) : null
  ] });
}

// src/plugin.tsx
import { jsx as jsx2 } from "react/jsx-runtime";
function paletteCommands() {
  const apply = () => requestTheme(THEME_NAME);
  const commands = [
    { id: "pagan.apply", label: "Pagan: Apply theme", keywords: ["pagan", "theme", "gold", "black", "mercury"], run: apply },
    {
      id: "pagan.cycle-accent",
      label: "Pagan: Switch accent (Sun, Gold, Silver)",
      keywords: ["pagan", "accent", "gold", "silver", "quicksilver", "sun", "sunrise", "sunset", "day", "night", "lock"],
      run: () => {
        const order = TONE_CHOICES.map(([id]) => id);
        updatePrefs({ tone: order[(order.indexOf(getPrefs().tone) + 1) % order.length] });
      }
    },
    {
      id: "pagan.toggle-split",
      label: "Pagan: Toggle side-by-side / single-stream chat",
      keywords: ["pagan", "spine", "split", "stream", "layout", "side", "snap", "column"],
      run: () => {
        updatePrefs({ split: !getPrefs().split });
      }
    }
  ];
  return commands.map((data) => ({ id: data.id, area: PALETTE_AREA, data }));
}
var plugin = {
  id: PLUGIN_ID,
  name: PLUGIN_LABEL,
  description: "Mercury\u2019s Pagan skin for Hermes Desktop: true black with antique gold or quicksilver, Cormorant Garamond & Cinzel, and the New Chat Astrolabe.",
  register(ctx) {
    bindPrefsStorage(ctx.storage);
    bindDaylightStorage(ctx.storage);
    let registeredTone = "";
    let disposeTheme = null;
    const syncTheme = () => {
      const tone = effectiveTone();
      if (disposeTheme && tone === registeredTone) return;
      disposeTheme?.();
      registeredTone = tone;
      disposeTheme = ctx.register({ id: THEME_NAME, area: THEMES_AREA, data: buildPaganTheme(tone) });
      if (typeof document !== "undefined" && document.documentElement.dataset.hermesTheme === THEME_NAME) {
        ctx.setTimeout(() => requestTheme(THEME_NAME), 24);
      }
    };
    const locate = () => {
      const prefs = getPrefs();
      if (prefs.tone === "sun" && !prefs.place) void detectPlace();
    };
    syncTheme();
    locate();
    const offPrefs = subscribePrefs(() => {
      locate();
      syncTheme();
    });
    const offDaylight = subscribeDaylight(syncTheme);
    const offSunTimer = ctx.setInterval(() => {
      locate();
      syncTheme();
    }, 6e4);
    ctx.onDispose(() => {
      offSunTimer();
      offPrefs();
      offDaylight();
      disposeTheme?.();
      disposeTheme = null;
    });
    paganOverlay.attach(ctx);
    ctx.onDispose(paganOverlay.start());
    paganOrrery.attach(ctx);
    ctx.onDispose(paganOrrery.start());
    if (APPEARANCE_AREAS?.extra) {
      ctx.register({ id: "appearance-card", area: APPEARANCE_AREAS.extra, render: () => /* @__PURE__ */ jsx2(PaganAppearanceCard, {}) });
    }
    if (typeof ctx.registerSettingsPage === "function") {
      ctx.registerSettingsPage({ id: "settings", title: PLUGIN_LABEL, icon: "sparkle", render: () => /* @__PURE__ */ jsx2(PaganSettingsPage, {}) });
    }
    ctx.registerMany(paletteCommands());
  }
};
var plugin_default = plugin;
export {
  ACCEL,
  BODIES,
  GLIDE,
  PAGAN_CUSTOM_CSS,
  SETTLE,
  SPINE_SNAP_AT,
  SPINE_UNSNAP_AT,
  accentsFor,
  buildAstrolabeSvg,
  buildPaganTheme,
  chooseHost,
  clampStaff,
  clock,
  computeRookMove,
  plugin_default as default,
  estimateFromZone,
  isExplicitNewChatTarget,
  isPaganThemeName,
  migrateLegacyPrefs,
  nextSunChange,
  parseGeoResponse,
  parseLatLon,
  presenceLine,
  rgbOf,
  sanitizePrefs,
  sendPhases,
  spineDrag,
  staffShown,
  sunDay,
  syzygyAngle,
  toneBySun,
  toneOfColor
};
