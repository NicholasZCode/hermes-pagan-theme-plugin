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
var ENTRANCE_MS = 1400;
var SEND_MS = 1300;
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
var PROMPT_FOLD_LINES = 5;
function promptFolds(fullHeight, lineHeight) {
  if (!(lineHeight > 0) || !Number.isFinite(fullHeight)) return false;
  return fullHeight > lineHeight * (PROMPT_FOLD_LINES + 0.5);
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
  const n = Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12) - J2000_NOON_UTC) / DAY_MS);
  const jStar = n - where.lon / 360;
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
  chatsFolded: false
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
var round4 = (n) => Math.round(n * 1e4) / 1e4;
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
    chatsFolded: bool(v.chatsFolded, DEFAULT_PREFS.chatsFolded)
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
import { createBudgetedLoop, host } from "@hermes/plugin-sdk";
var CANVAS_ID = "pagan-orrery";
var SURFACE = "[data-chat-surface]";
var LANDING = "[data-chat-surface][data-chat-landing='true']";
var DOCK = "[data-slot='composer-dock']";
var BAR = "[data-slot='composer-surface']";
var INPUT = "[data-slot=composer-rich-input], textarea";
var HIDDEN_PANE = "[data-pane-hidden]";
var CROWN = "#pagan-fx .crown";
var QUIET = "[data-slot='composer-dock'], #pagan-fx, #pagan-orrery";
var STAR_FRAME_MS = 100;
function landingMayChange(records) {
  return records.some((r) => {
    const el = r.target instanceof Element ? r.target : r.target.parentElement;
    return !el || !el.closest(QUIET);
  });
}
var PaganOrrery = class {
  ctx = null;
  running = false;
  cleanups = [];
  loop = null;
  choreo = null;
  surface = null;
  canvas = null;
  g = null;
  W = 0;
  H = 0;
  dpr = 1;
  stars = [];
  angles = BODIES.map(() => Math.random() * Math.PI * 2);
  tilt = { x: 0, y: 0 };
  mouse = { x: -1e4, y: -1e4, in: false };
  lastTime = 0;
  entranceAt = 0;
  geo = null;
  barClient = null;
  sendAt = 0;
  draft = "";
  intentAt = 0;
  staticDrawn = false;
  stars2 = null;
  starsKey = "";
  starsAt = 0;
  accent = null;
  landingSeen = /* @__PURE__ */ new WeakMap();
  attach(ctx) {
    this.ctx = ctx;
  }
  /** True while the send plays out on the canvas. */
  sending() {
    return this.sendAt > 0 && performance.now() - this.sendAt < SEND_MS;
  }
  /** A send from the new-chat screen is the Axis's: the overlay's own send light stands aside. */
  ownsSend() {
    return this.sending() || this.intentAt > 0 && performance.now() - this.intentAt < 2500;
  }
  start() {
    if (typeof document === "undefined" || !this.ctx) return () => {
    };
    const root = document.documentElement;
    const sync = () => this.isActive() ? this.activate() : this.deactivate();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["data-hermes-theme", "data-shell"] });
    const offPrefs = subscribePrefs(() => {
      this.staticDrawn = false;
      this.loop?.wake();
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
    this.loop = createBudgetedLoop((now) => this.frame(now), {
      fps: 60,
      idleWhen: () => !this.running || !this.canvas || !this.motionOn() && this.staticDrawn && !this.sending()
    });
    this.cleanups.push(() => this.loop?.dispose());
    const body = new MutationObserver((records) => {
      if (landingMayChange(records)) this.sync();
    });
    body.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-chat-landing", "data-pane-hidden"] });
    this.cleanups.push(() => body.disconnect());
    this.cleanups.push(ctx.addEventListener(window, "resize", () => this.resize()));
    this.cleanups.push(
      ctx.addEventListener(window, "pointermove", (event) => {
        if (!this.surface || !(event instanceof PointerEvent)) return;
        const r = this.surface.getBoundingClientRect();
        this.mouse.x = event.clientX - r.left;
        this.mouse.y = event.clientY - r.top;
        this.mouse.in = this.mouse.x >= 0 && this.mouse.y >= 0 && this.mouse.x <= r.width && this.mouse.y <= r.height;
      }, { passive: true })
    );
    this.cleanups.push(
      ctx.addEventListener(document, "input", (event) => {
        const el = event.target instanceof Element ? event.target.closest(INPUT) : null;
        if (el && el.closest(LANDING)) this.draft = (el.innerText ?? el.value ?? "").trim();
      }, true)
    );
    this.cleanups.push(
      ctx.addEventListener(window, "keydown", (event) => {
        if (!(event instanceof KeyboardEvent) || event.key !== "Enter" || event.shiftKey || event.isComposing) return;
        if (event.target instanceof Element && event.target.closest(LANDING)) this.intent(event.target.closest(INPUT));
      }, true)
    );
    this.cleanups.push(
      ctx.addEventListener(window, "click", (event) => {
        const send = event.target instanceof Element ? event.target.closest(`${LANDING} .portal-composer-send`) : null;
        if (send) this.intent(send.closest(LANDING)?.querySelector(INPUT) ?? null);
      }, true)
    );
    if (host?.state?.busy?.subscribe) {
      this.cleanups.push(host.state.busy.subscribe((value) => {
        if (value && this.surface?.dataset.chatLanding === "true" && !this.intentAt) this.intentAt = performance.now();
      }));
    }
    this.sync();
  }
  deactivate() {
    if (!this.running) return;
    this.running = false;
    for (const fn of this.cleanups.splice(0)) fn();
    this.loop = null;
    this.unmount();
  }
  /** Enter or Send on the landing: remember it, and let the words leave the composer right away. */
  intent(input) {
    const typed = input ? input.value ?? input.innerText ?? "" : "";
    const text2 = typed.trim() || this.draft;
    if (!text2) return;
    this.intentAt = performance.now();
    this.draft = text2;
    if (input && this.motionOn()) this.choreo?.lift(input, text2);
  }
  /* ───────────────────────────── which pane, and when ───────────────────────────── */
  pickLanding() {
    const visible = [...document.querySelectorAll(LANDING)].filter((el) => {
      const r = el.getBoundingClientRect();
      return !el.closest(HIDDEN_PANE) && !el.closest("#pagan-fx") && r.width > 0 && r.height > 0;
    });
    return visible.find((el) => el.dataset.sessionAnchor === "workspace") ?? visible[0] ?? null;
  }
  sync() {
    if (!this.running) return;
    if (this.surface && this.surface.isConnected && this.surface.dataset.chatLanding !== "true" && !this.sending()) {
      const sent = this.intentAt > 0 && performance.now() - this.intentAt < 2500;
      this.landingSeen.set(this.surface, false);
      if (sent && this.motionOn() && this.geo) {
        this.sendAt = performance.now();
        this.draft = "";
        this.intentAt = 0;
        this.choreo?.send(this.surface, this.barClient);
        this.loop?.wake();
        this.ctx?.setTimeout(() => this.sync(), SEND_MS + 40);
        return;
      }
      this.intentAt = 0;
    }
    if (this.sending()) return;
    for (const el of document.querySelectorAll(SURFACE)) {
      if (el.dataset.chatLanding !== "true") this.landingSeen.set(el, false);
    }
    const next = this.pickLanding();
    if (!next) {
      this.unmount();
      return;
    }
    const fresh = this.landingSeen.get(next) !== true;
    this.landingSeen.set(next, true);
    this.mount(next);
    if (fresh) this.entrance();
    this.loop?.wake();
  }
  mount(surface) {
    if (this.canvas && this.surface === surface && this.canvas.isConnected) return;
    this.unmount();
    const canvas = document.createElement("canvas");
    canvas.id = CANVAS_ID;
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none";
    surface.prepend(canvas);
    this.surface = surface;
    this.canvas = canvas;
    this.g = canvas.getContext("2d");
    this.staticDrawn = false;
    this.resize();
  }
  unmount() {
    this.canvas?.remove();
    this.canvas = null;
    this.g = null;
    this.surface = null;
    this.geo = null;
    this.barClient = null;
    this.sendAt = 0;
    this.starsAt = 0;
  }
  resize() {
    if (!this.canvas || !this.surface) return;
    const r = this.surface.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = r.width;
    this.H = r.height;
    this.canvas.width = Math.max(1, Math.round(r.width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(r.height * this.dpr));
    if (!this.stars.length) {
      this.stars = Array.from({ length: 300 }, () => ({ x: Math.random(), y: Math.random(), s: Math.random() * 1.4 + 0.5, tw: Math.random() * 6 }));
    }
    this.staticDrawn = false;
    this.loop?.wake();
  }
  rel(el) {
    const a = el.getBoundingClientRect();
    const s = this.surface.getBoundingClientRect();
    return { x: a.left - s.left, y: a.top - s.top, w: a.width, h: a.height };
  }
  /** The crown's jewel, wherever the overlay has drawn the crown (it moves; the sky follows). */
  jewel() {
    const crown = document.querySelector(CROWN);
    if (!crown || crown.hidden || !this.surface) return null;
    const r = crown.getBoundingClientRect();
    if (r.width < 1) return null;
    const s = this.surface.getBoundingClientRect();
    return { x: r.left - s.left + r.width / 2, y: r.top - s.top + r.height * JEWEL_Y };
  }
  /* ───────────────────────────── 1 · entrance ───────────────────────────── */
  entrance() {
    if (!this.motionOn() || !this.surface) {
      this.entranceAt = 0;
      return;
    }
    const wait = this.choreo?.landing(this.surface) ?? 0;
    this.entranceAt = performance.now() + wait;
  }
  /* ───────────────────────────── drawing ───────────────────────────── */
  frame(now) {
    const g = this.g;
    if (!this.running || !g || !this.surface || !this.canvas) return;
    if (!this.canvas.isConnected) {
      this.sync();
      return;
    }
    const r = this.surface.getBoundingClientRect();
    if (Math.abs(r.width - this.W) > 0.5 || Math.abs(r.height - this.H) > 0.5) this.resize();
    const motion = this.motionOn();
    const t = performance.now();
    const dt = this.lastTime ? Math.min(50, now - this.lastTime) : 16;
    this.lastTime = now;
    const sendMs = this.sendAt ? t - this.sendAt : -1;
    if (sendMs < 0 || !this.geo) {
      const dock = this.surface.querySelector(DOCK);
      const bar2 = this.surface.querySelector(BAR);
      if (!dock || !bar2) return;
      const still = !dock.getAnimations?.().length;
      if (still || !this.geo) {
        const d = this.rel(dock);
        this.geo = { gx: d.x + d.w / 2, gy: d.y + 80 * JEWEL_Y, bar: this.rel(bar2) };
        this.barClient = bar2.getBoundingClientRect();
      }
    }
    const { bar } = this.geo;
    const at = this.jewel();
    const gx = at?.x ?? this.geo.gx;
    const gy = at?.y ?? this.geo.gy;
    const sending = sendMs >= 0;
    const send = sendPhases(sending ? sendMs : 0);
    const p = this.entranceAt && motion ? clamp01((t - this.entranceAt) / ENTRANCE_MS) : 1;
    if (!this.accent || t - this.accent.at > 1e3) {
      let rgb = rgbOf(getComputedStyle(document.documentElement).getPropertyValue("--theme-primary")) ?? [200, 164, 94];
      const paper2 = document.documentElement.dataset.paganMode === "light";
      if (paper2) {
        const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
        const k = Math.min(1, Math.sqrt(0.16 / Math.max(lum, 0.01)));
        rgb = rgb.map((c) => Math.round(c * k));
      }
      this.accent = { at: t, rgb, paper: paper2 };
    }
    const [ar, ag, ab] = this.accent.rgb;
    const paper = this.accent.paper;
    const acc = `rgb(${ar}, ${ag}, ${ab})`;
    const W = this.W;
    const H = this.H;
    const horizon = bar.y + bar.h + 28;
    const orbitsA = sending ? send.orbits : 1;
    const starsA = sending ? send.stars : 1;
    const gather = sending ? send.gather : 1;
    const align = sending ? send.align : 0;
    const tx = this.mouse.in && motion && !sending ? this.mouse.x / W - 0.5 : 0;
    const ty = this.mouse.in && motion && !sending ? this.mouse.y / H - 0.5 : 0;
    this.tilt.x += (tx - this.tilt.x) * 0.05;
    this.tilt.y += (ty - this.tilt.y) * 0.05;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.globalAlpha = 1;
    const ink = (a) => `rgba(${ar}, ${ag}, ${ab}, ${clamp01(a).toFixed(3)})`;
    const key = `${this.canvas.width}x${this.canvas.height}|${Math.round(horizon)}|${Math.round(this.tilt.x * 400)}|${ar},${ag},${ab}`;
    const settled = p >= 1 && !sending;
    if (!this.stars2 || key !== this.starsKey || !settled || motion && t - this.starsAt >= STAR_FRAME_MS || this.starsAt === 0) {
      if (!this.stars2) this.stars2 = document.createElement("canvas");
      const layer = this.stars2;
      if (layer.width !== this.canvas.width || layer.height !== this.canvas.height) {
        layer.width = this.canvas.width;
        layer.height = this.canvas.height;
      }
      const sg = layer.getContext("2d");
      if (sg) {
        sg.setTransform(1, 0, 0, 1, 0, 0);
        sg.clearRect(0, 0, layer.width, layer.height);
        sg.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        const maxD = Math.hypot(W, H);
        sg.fillStyle = acc;
        for (const s of this.stars) {
          const sx = s.x * W;
          const sy = s.y * horizon;
          const reveal = clamp01(p * 1.7 - Math.hypot(sx - gx, sy - gy) / maxD * 1.4) * starsA;
          if (reveal <= 0) continue;
          const a = (motion ? 0.45 + 0.4 * Math.sin(t / 900 + s.tw) : 0.6) * reveal;
          const x = sx - this.tilt.x * 14 * s.s;
          sg.globalAlpha = a;
          sg.fillRect(x, sy, s.s, s.s);
          const ry = horizon + (horizon - sy) * 0.55;
          if (ry < H) {
            sg.globalAlpha = a * 0.28;
            sg.fillRect(x + (motion ? Math.sin(ry * 0.08 + t / 700) * 1.5 : 0), ry, s.s * 1.6, s.s * 0.6);
          }
        }
      }
      this.starsKey = key;
      this.starsAt = t;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.stars2, 0, 0);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.globalAlpha = 1;
    const hw = W * easeOut(p * 1.3) * orbitsA;
    if (hw > 0) {
      const hg = g.createLinearGradient(W / 2 - hw / 2, 0, W / 2 + hw / 2, 0);
      hg.addColorStop(0, ink(0));
      hg.addColorStop(0.5, ink(0.35));
      hg.addColorStop(1, ink(0));
      g.fillStyle = hg;
      g.fillRect(W / 2 - hw / 2, horizon, hw, 1);
    }
    const flat = 0.26 + this.tilt.y * 0.22;
    const rot = this.tilt.x * 0.35;
    const r0 = Math.min(W, H) * 0.075;
    const step = Math.min(W * 0.06, H * 0.07);
    const items = [];
    BODIES.forEach((body, i) => {
      const op = clamp01(p * 2.2 - i * 0.2);
      const rx = (r0 + step * (i + 1)) * (0.3 + 0.7 * easeOut(op));
      const ry = rx * flat;
      if (op > 0 && orbitsA > 0) {
        g.save();
        g.translate(gx, gy);
        g.rotate(rot);
        g.strokeStyle = ink((paper ? 0.4 : 0.24) * op * orbitsA);
        g.lineWidth = 0.9;
        g.beginPath();
        g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }
      if (motion && !sending) this.angles[i] += dt / 1e3 * (2 * Math.PI / body.period);
      const ang = syzygyAngle(this.angles[i], align);
      const x = Math.cos(ang) * rx * gather;
      const y = Math.sin(ang) * ry * gather;
      items.push({
        body,
        X: gx + x * Math.cos(rot) - y * Math.sin(rot),
        Y: gy + x * Math.sin(rot) + y * Math.cos(rot),
        depth: Math.sin(ang),
        op: op * (sending ? clamp01(gather * 1.4) : 1)
      });
    });
    items.sort((a, b) => a.depth - b.depth);
    let hover = null;
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (const it of items) {
      if (it.op <= 0) continue;
      const near = this.mouse.in && !sending && Math.hypot(this.mouse.x - it.X, this.mouse.y - it.Y) < 22;
      if (near) hover = it;
      const size = 20 + it.depth * 5 + (near ? 8 : 0);
      let alpha = Math.min(1, it.op * (0.55 + (it.depth + 1) * 0.22 + (near ? 0.3 : 0) + align * 0.4));
      if (!near && !sending && it.Y > gy + 40 && it.Y < bar.y && Math.abs(it.X - gx) < bar.w / 2 + 20) alpha *= 0.25;
      g.globalAlpha = alpha;
      g.font = `${size}px 'Cormorant Garamond', serif`;
      g.fillStyle = acc;
      g.shadowColor = acc;
      g.shadowBlur = near || align > 0.5 ? 14 : 0;
      g.fillText(it.body.glyph, it.X, it.Y);
      g.shadowBlur = 0;
      if (near) {
        g.strokeStyle = ink(0.6);
        g.beginPath();
        g.arc(it.X, it.Y, 16, 0, Math.PI * 2);
        g.stroke();
      }
      const ry = horizon + (horizon - it.Y) * 0.55;
      if (!sending && ry > horizon && ry < H) {
        g.globalAlpha = it.op * 0.22;
        g.save();
        g.translate(it.X, ry);
        g.scale(1, -0.6);
        g.font = `${size * 0.9}px 'Cormorant Garamond', serif`;
        g.fillText(it.body.glyph, 0, 0);
        g.restore();
      }
    }
    if (hover) {
      g.globalAlpha = 1;
      g.font = `500 ${Math.round(11 * 1.2)}px 'Cinzel', 'Cormorant Garamond', serif`;
      g.fillStyle = acc;
      g.shadowColor = "#000";
      g.shadowBlur = 6;
      g.fillText(`${hover.body.name} \xB7 ${hover.body.day} \xB7 ${hover.body.metal}`.toUpperCase(), hover.X, hover.Y + 26);
      g.shadowBlur = 0;
    }
    g.globalAlpha = 1;
    if (sending && sendMs >= SEND_MS) {
      this.unmount();
      this.sync();
      return;
    }
    if (!motion) this.staticDrawn = true;
  }
};
var paganOrrery = new PaganOrrery();

// src/overlay.ts
import { createBudgetedLoop as createBudgetedLoop2, host as host2 } from "@hermes/plugin-sdk";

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
function show(el, visible) {
  if (el && el.hidden === visible) el.hidden = !visible;
}
var FX_ID = "pagan-fx";
var SURFACE2 = "[data-chat-surface]";
var HIDDEN_PANE2 = "[data-pane-hidden]";
var RUNNING_ROW = "[data-tool-row]:has([data-slot=tool-glyph] [role=status])";
var EXPLICIT_NEW_CHAT_ARIA_RE = /^new (chat|session)( tab)?$/i;
var EASE = "cubic-bezier(.32,.72,0,1)";
var GLIDE = "cubic-bezier(.65,0,.35,1)";
var SETTLE = "cubic-bezier(.22,1,.36,1)";
var ACCEL = "cubic-bezier(.55,0,1,.45)";
var VIEWPORT = "[data-slot=aui_thread-viewport]";
var DOCK2 = "[data-slot=composer-dock]";
var BAR2 = "[data-slot=composer-surface]";
var PROMPT_ROOT = "[data-slot=aui_user-message-root]";
var PROMPT_TEXT = `${PROMPT_ROOT} [data-slot=aui_user-message-text]`;
var LOOSE_CHATS = ".portal-agent-projects + .portal-session-list";
var CROWN_SVG = `<svg viewBox="0 0 120 80" fill="none" stroke="currentColor" aria-hidden="true"><path fill="currentColor" stroke="none" d="M53 26L4 20L11 28L53 32ZM53 35L14 32L21 40L53 41ZM53 44L25 45L32 52L53 49Z"/><path fill="currentColor" stroke="none" d="M67 26L116 20L109 28L67 32ZM67 35L106 32L99 40L67 41ZM67 44L95 45L88 52L67 49Z"/><circle cx="60" cy="13" r="6" fill="currentColor" stroke="none"/><circle cx="60" cy="13" r="11.5" stroke-width="2.2"/><path d="M60 24.5V82" stroke-width="3.75" stroke-opacity=".85"/></svg>`;
var OURO_SVG = `<svg class="spin" viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="pagan-qs" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f7f9"/><stop offset=".5" stop-color="#8e9aa4"/><stop offset="1" stop-color="#e6ecf0"/></linearGradient></defs><circle cx="20" cy="20" r="14" fill="none" stroke="url(#pagan-qs)" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="78 10"/><circle cx="30.6" cy="10.8" r="2.7" fill="currentColor"/></svg><svg class="scales" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="9.5" fill="none" stroke="currentColor" stroke-width=".8" stroke-dasharray="1.5 3" opacity=".55"/></svg>`;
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
  loop = null;
  running = false;
  hostEl = null;
  zone = null;
  fx = null;
  parts = {};
  origin = null;
  dirtyFrames = 0;
  watchedContent = null;
  busy = false;
  busyAt = 0;
  line = "";
  lastDraft = "";
  dragging = false;
  pos = 0.5;
  principle = null;
  storedId = null;
  /** The staff and the presence wait for the Axis send to hand over (performance.now() times). */
  holds = { staff: 0, presence: 0 };
  /** The chat just left by New chat: where its crown and command bar were. */
  leaving = null;
  /** The crown's seat on the landing, read while nothing is moving the dock. */
  seat = null;
  presenceGhost = null;
  /** His reply text showed while he worked (so it is already read, and doesn't rise again). */
  streamed = false;
  /** Prompts that run past the fold, and the ones you've opened (by Desktop's message id). */
  folds = /* @__PURE__ */ new WeakMap();
  foldWatch = null;
  openPrompts = /* @__PURE__ */ new Set();
  /** The presence clock's one text node, edited in place. Setting textContent swaps in a new node
   *  every tick, and an inserted node makes the browser re-check every :has() rule up the page
   *  (Desktop's and the theme's): ~1,000 elements restyled 30 times a second while he worked. */
  clockText = null;
  /** The command bar the staff ends at: its height changing (a longer draft) moves the staff's foot. */
  barWatch = null;
  watchedBar = null;
  attach(ctx) {
    this.ctx = ctx;
  }
  /** Follow the painted theme: run while Pagan is on screen, tear everything down otherwise. */
  start() {
    if (typeof document === "undefined" || !this.ctx) return () => {
    };
    const ctx = this.ctx;
    const root = document.documentElement;
    const sync = () => this.isActive() ? this.activate() : this.deactivate();
    const observer = new MutationObserver(() => {
      sync();
      this.paintRoot();
    });
    observer.observe(root, { attributes: true, attributeFilter: ["data-hermes-theme", "data-shell", "style"] });
    const offPrefs = subscribePrefs(() => {
      this.paintRoot();
      this.kick();
    });
    sync();
    return () => {
      observer.disconnect();
      offPrefs();
      this.deactivate();
      void ctx;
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
    this.busy = Boolean(host2?.state?.busy?.get?.());
    this.busyAt = Date.now();
    this.pos = getPrefs().staffPos;
    this.storedId = host2?.state?.focusedStoredSessionId?.get?.() ?? null;
    if (!this.principle) this.principle = nextPrinciple();
    this.paintRoot();
    this.loop = createBudgetedLoop2(() => this.frame(), {
      fps: 30,
      idleWhen: () => !this.running || this.dirtyFrames <= 0 && !this.dragging && performance.now() > Math.max(this.holds.staff, this.holds.presence)
    });
    this.cleanups.push(() => this.loop?.dispose());
    this.cleanups.push(ctx.setInterval(() => {
      if (this.busy) this.kick(1);
    }, 250));
    paganOrrery.choreo = {
      landing: (surface) => this.landing(surface),
      lift: (input, text2) => this.lift(input, text2),
      send: (surface, bar) => this.sendFromLanding(surface, bar)
    };
    this.cleanups.push(() => {
      paganOrrery.choreo = null;
    });
    if (typeof ResizeObserver !== "undefined") {
      const bars = new ResizeObserver(() => this.kick(2));
      this.barWatch = bars;
      this.cleanups.push(() => {
        bars.disconnect();
        this.barWatch = null;
        this.watchedBar = null;
        this.watchedContent = null;
      });
      const watch = new ResizeObserver((entries) => {
        for (const entry of entries) this.measureFold(entry.target);
      });
      this.foldWatch = watch;
      this.cleanups.push(() => {
        watch.disconnect();
        this.foldWatch = null;
        this.folds = /* @__PURE__ */ new WeakMap();
      });
    }
    const body = new MutationObserver((records) => {
      if (landingMayChange(records)) this.kick();
    });
    body.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-chat-landing", "data-pane-hidden", "aria-current"] });
    this.cleanups.push(() => body.disconnect());
    this.cleanups.push(ctx.addEventListener(window, "resize", () => this.kick()));
    this.cleanups.push(ctx.addEventListener(document, "scroll", () => this.kick(), { capture: true, passive: true }));
    this.cleanups.push(
      ctx.addEventListener(document, "input", (event) => {
        const target = event.target instanceof Element ? event.target.closest("[data-slot=composer-rich-input], textarea") : null;
        if (target) this.lastDraft = target.innerText ?? target.value ?? "";
      }, true)
    );
    for (const type of ["pointerdown", "mousedown"]) {
      this.cleanups.push(
        ctx.addEventListener(window, type, (event) => {
          if (!this.foldHit(event)) return;
          event.preventDefault();
          event.stopPropagation();
        }, true)
      );
    }
    this.cleanups.push(
      ctx.addEventListener(window, "click", (event) => {
        const fold = this.foldHit(event);
        if (fold) {
          event.preventDefault();
          event.stopPropagation();
          this.toggleFold(fold);
          return;
        }
        if (this.onChatsHeader(event)) {
          event.preventDefault();
          event.stopPropagation();
          updatePrefs({ chatsFolded: !getPrefs().chatsFolded });
          return;
        }
        if (event.target instanceof Element && event.target.closest(SURFACE2)) this.origin = event.target;
        if (isExplicitNewChatTarget(event.target)) this.newChat();
      }, true)
    );
    this.cleanups.push(
      ctx.addEventListener(window, "keydown", (event) => {
        if (!(event instanceof KeyboardEvent) || event.altKey || event.shiftKey || !(event.ctrlKey || event.metaKey)) return;
        const key = event.key.toLowerCase();
        if (key === "n" || key === "t") this.newChat();
      }, true)
    );
    this.cleanups.push(ctx.addEventListener(window, "hermes:new-session-shortcut", () => this.newChat()));
    if (host2?.state?.focusedStoredSessionId?.subscribe) {
      this.cleanups.push(
        host2.state.focusedStoredSessionId.subscribe((value) => {
          const next = value ?? null;
          if (this.storedId !== null && next === null) this.rotatePrinciple();
          this.storedId = next;
        })
      );
    }
    if (host2?.state?.busy?.subscribe) {
      this.cleanups.push(
        host2.state.busy.subscribe((value) => {
          const next = Boolean(value);
          if (next === this.busy) return;
          this.busy = next;
          if (next) {
            this.busyAt = Date.now();
            this.streamed = false;
            this.line = "";
            this.kick();
            this.ctx?.setTimeout(() => this.sendLight(), 0);
          } else {
            this.keepPresence();
            if (!this.landReply()) this.ctx?.setTimeout(() => this.landReply(), 160);
            this.kick();
          }
        })
      );
    }
    this.kick();
  }
  deactivate() {
    if (!this.running) return;
    this.running = false;
    for (const fn of this.cleanups.splice(0)) fn();
    this.loop = null;
    this.unmount();
    for (const el of document.querySelectorAll("[data-pagan-staff], [data-pagan-live]")) {
      el.removeAttribute("data-pagan-staff");
      el.removeAttribute("data-pagan-live");
    }
    const root = document.documentElement;
    root.removeAttribute("data-pagan-tone");
    root.removeAttribute("data-pagan-mode");
    root.removeAttribute("data-pagan-motion");
    root.removeAttribute("data-pagan-chats");
    for (const el of document.querySelectorAll("[data-pagan-count]")) el.removeAttribute("data-pagan-count");
    for (const el of document.querySelectorAll("[data-pagan-fold]")) el.removeAttribute("data-pagan-fold");
    this.holds = { staff: 0, presence: 0 };
    this.leaving = null;
    this.seat = null;
    root.style.removeProperty("--pg-pos");
    root.style.removeProperty(PRINCIPLE_VAR);
  }
  motionOn() {
    if (!getPrefs().motion) return false;
    return !(typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  }
  /** Root attributes the CSS keys on: tone (silver gets starlight), light/dark, motion, staff position. */
  paintRoot() {
    if (!this.running) return;
    const root = document.documentElement;
    const tone = toneOfColor(root.style.getPropertyValue("--theme-primary") || getComputedStyle(root).getPropertyValue("--theme-primary"));
    if (root.dataset.paganTone !== tone) root.dataset.paganTone = tone;
    const mode = root.style.getPropertyValue("--dt-muted").trim().toLowerCase() === MUTED_LIGHT ? "light" : "dark";
    if (root.dataset.paganMode !== mode) root.dataset.paganMode = mode;
    const chats = getPrefs().chatsFolded ? "folded" : "open";
    if (root.dataset.paganChats !== chats) root.dataset.paganChats = chats;
    const motion = this.motionOn() ? "on" : "off";
    if (root.dataset.paganMotion !== motion) root.dataset.paganMotion = motion;
    if (!this.dragging) this.pos = getPrefs().staffPos;
    const pos = String(this.pos);
    if (root.style.getPropertyValue("--pg-pos") !== pos) root.style.setProperty("--pg-pos", pos);
    const principle = this.principle ? principleCssValue(this.principle) : "";
    if (principle && root.style.getPropertyValue(PRINCIPLE_VAR) !== principle) root.style.setProperty(PRINCIPLE_VAR, principle);
  }
  /** A fresh Hermetic principle under the ☿ on the new-chat screen (never the one just shown). */
  rotatePrinciple() {
    if (!this.running) return;
    this.principle = nextPrinciple(this.principle);
    this.paintRoot();
  }
  newChat() {
    this.rotatePrinciple();
    this.leaveChat();
  }
  kick(frames = 8) {
    if (!this.running) return;
    this.dirtyFrames = Math.max(this.dirtyFrames, frames);
    this.loop?.wake();
  }
  /* ───────────────────────────── layout, every frame while needed ───────────────────────────── */
  resolveHost() {
    const active = document.activeElement;
    const origin = this.origin?.isConnected ? this.origin : null;
    const candidates = [...document.querySelectorAll(SURFACE2)].filter((el) => !el.closest(`#${FX_ID}`)).map((el) => {
      const r = el.getBoundingClientRect();
      return {
        host: el,
        hidden: Boolean(el.closest(HIDDEN_PANE2)) || r.width < 1 || r.height < 1,
        containsOrigin: Boolean(origin && el.contains(origin)),
        containsFocus: Boolean(active && active !== document.body && el.contains(active)),
        primary: el.dataset.sessionAnchor === "workspace"
      };
    });
    return chooseHost(candidates);
  }
  mount(surface) {
    const zone = surface.closest("[data-tree-group]");
    const container = zone && getComputedStyle(zone).position !== "static" ? zone : surface;
    if (this.fx && this.zone === container && this.fx.isConnected) return;
    this.unmount();
    const fx = document.createElement("div");
    fx.id = FX_ID;
    fx.innerHTML = `<i class="staff"></i><i class="flow"></i><i class="foot"></i><button type="button" class="grab" title="Drag to move the staff" aria-label="Move Hermes\u2019s staff"></button><button type="button" class="crown" title="Re-centre the staff" aria-label="Re-centre Hermes\u2019s staff">${CROWN_SVG}</button><div class="presence" hidden aria-hidden="true"><span class="ouro">${OURO_SVG}</span><div><div class="who"><span class="name">Hermes</span><span>\xB7</span><span class="time"></span></div><div class="act"></div></div></div>`;
    container.appendChild(fx);
    this.fx = fx;
    this.zone = container;
    this.parts = Object.fromEntries(
      ["staff", "flow", "foot", "grab", "crown", "presence", "ouro", "time", "act"].map((n) => [n, fx.querySelector(`.${n}`)])
    );
    this.clockText = document.createTextNode("");
    this.parts.time.appendChild(this.clockText);
    this.wireStaff();
  }
  unmount() {
    this.fx?.remove();
    this.fx = null;
    this.zone = null;
    this.parts = {};
    this.clockText = null;
    this.line = "";
  }
  rel(el) {
    const a = el.getBoundingClientRect();
    const z = this.zone.getBoundingClientRect();
    return { x: a.left - z.left, y: a.top - z.top, w: a.width, h: a.height };
  }
  /** The column the conversation's turns are laid in (inside the thread's side padding). */
  column(surface) {
    const content = surface.querySelector("[data-slot=aui_thread-content]");
    if (!content || !this.zone) return null;
    const box = this.rel(content);
    const cs = getComputedStyle(content);
    const pl = parseFloat(cs.paddingLeft) || 0;
    const pr = parseFloat(cs.paddingRight) || 0;
    return { x: box.x + pl, y: box.y, w: Math.max(0, box.w - pl - pr), h: box.h };
  }
  staffX(surface) {
    const col = this.column(surface);
    return col ? col.x + col.w * this.pos : null;
  }
  /** A click on the CHATS header: it is the list's own ::before, so the hit lands on the list itself. */
  onChatsHeader(event) {
    if (!(event instanceof MouseEvent) || !(event.target instanceof HTMLElement) || !event.target.matches(LOOSE_CHATS)) return false;
    const list = event.target;
    const head = getComputedStyle(list, "::before");
    const height = (parseFloat(head.height) || 0) + (parseFloat(head.marginBottom) || 0) + (parseFloat(getComputedStyle(list).paddingTop) || 0);
    return event.clientY - list.getBoundingClientRect().top <= Math.max(height, 12);
  }
  /** How many chats the folded CHATS header stands for. */
  countChats() {
    for (const list of document.querySelectorAll(LOOSE_CHATS)) {
      const n = String(list.querySelectorAll("[data-slot=row-button]").length);
      if (list.dataset.paganCount !== n) list.dataset.paganCount = n;
    }
  }
  frame() {
    if (!this.running) return;
    this.countChats();
    this.dirtyFrames -= 1;
    const surface = this.resolveHost();
    for (const el of document.querySelectorAll("[data-pagan-staff], [data-pagan-live]")) {
      if (el !== surface && !el.closest(`#${FX_ID}`)) {
        el.removeAttribute("data-pagan-staff");
        el.removeAttribute("data-pagan-live");
      }
    }
    if (!surface) {
      this.unmount();
      this.hostEl = null;
      return;
    }
    this.hostEl = surface;
    this.mount(surface);
    const prefs = getPrefs();
    const landing = surface.dataset.chatLanding === "true";
    const showStaff = staffShown({ enabled: prefs.staff, paneWidth: surface.getBoundingClientRect().width, landing });
    surface.toggleAttribute("data-pagan-staff", showStaff);
    const blocked = Boolean(surface.querySelector("[data-slot=tool-approval-card]"));
    const live = this.busy && prefs.presence && !landing;
    surface.toggleAttribute("data-pagan-live", live);
    const fx = this.fx;
    fx.toggleAttribute("data-busy", this.busy);
    fx.toggleAttribute("data-blocked", blocked);
    fx.toggleAttribute("data-landing", landing);
    this.foldPrompts(surface);
    const now = performance.now();
    const viewport = surface.querySelector("[data-slot=aui_thread-viewport]");
    const composer = surface.querySelector(DOCK2) ?? surface.querySelector(BAR2);
    if (composer !== this.watchedBar && this.barWatch) {
      if (this.watchedBar) this.barWatch.unobserve(this.watchedBar);
      if (composer) this.barWatch.observe(composer);
      this.watchedBar = composer;
    }
    const content = surface.querySelector("[data-slot=aui_thread-content]");
    if (content !== this.watchedContent && this.barWatch) {
      if (this.watchedContent) this.barWatch.unobserve(this.watchedContent);
      if (content) this.barWatch.observe(content);
      this.watchedContent = content;
    }
    const header = this.zone?.querySelector("[data-panel-header]");
    const vp = viewport ? this.rel(viewport) : this.rel(surface);
    const top = header ? Math.max(0, this.rel(header).y + this.rel(header).h) : vp.y;
    const groups = surface.querySelectorAll("[data-slot=aui_message-group]");
    const lastGroup = groups[groups.length - 1];
    const lastTurn = lastGroup?.querySelector("[data-slot=aui_response-group]") ?? lastGroup;
    const floor = (composer ? this.rel(composer).y : vp.y + vp.h) - 18;
    const bottom = lastTurn ? Math.min(floor, this.rel(lastTurn).y + this.rel(lastTurn).h + 14) : floor;
    const x = this.staffX(surface);
    const staffHeld = now < this.holds.staff;
    for (const n of ["staff", "flow", "foot", "grab"]) show(this.parts[n], !(!showStaff || x === null || staffHeld));
    const crown = this.parts.crown;
    const seat = landing ? this.landingSeat(surface) : null;
    show(crown, !(landing ? !seat : !showStaff || x === null));
    if (seat) {
      Object.assign(crown.style, { left: `${seat.x + seat.w / 2}px`, top: `${seat.y}px`, width: `${seat.w}px`, height: `${seat.h}px`, marginLeft: `${-seat.w / 2}px` });
      if (crown.tabIndex !== -1) crown.tabIndex = -1;
    } else if (showStaff && x !== null) {
      const crownTop = top + 10;
      const staffTop = crownTop + 38;
      const height = `${Math.max(0, bottom - staffTop)}px`;
      Object.assign(this.parts.staff.style, { left: `${x}px`, top: `${staffTop}px`, height });
      Object.assign(this.parts.grab.style, { left: `${x}px`, top: `${staffTop}px`, height });
      Object.assign(this.parts.flow.style, { left: `${x}px`, top: `${staffTop}px` });
      fx.style.setProperty("--pg-fall", `${Math.max(0, bottom - staffTop - 120)}px`);
      Object.assign(this.parts.foot.style, { left: `${x}px`, top: `${bottom}px` });
      Object.assign(crown.style, { left: `${x}px`, top: `${crownTop}px`, width: "", height: "", marginLeft: "" });
      if (crown.tabIndex !== 0) crown.tabIndex = 0;
    }
    this.layoutPresence(surface, live, blocked, showStaff ? x : null);
  }
  layoutPresence(surface, live, blocked, staffX) {
    const presence = this.parts.presence;
    if (!live) {
      show(presence, false);
      this.line = "";
      this.parts.act.replaceChildren();
      return;
    }
    const groups = surface.querySelectorAll("[data-slot=aui_message-group]");
    const group = groups[groups.length - 1];
    const anchor = group?.querySelector("[data-slot=aui_response-group]");
    if (!group) {
      show(presence, false);
      return;
    }
    show(presence, true);
    const visibility = performance.now() < this.holds.presence ? "hidden" : "";
    if (presence.style.visibility !== visibility) presence.style.visibility = visibility;
    const a = anchor ? this.rel(anchor) : (() => {
      const g = this.rel(group);
      return { x: g.x, y: g.y + g.h, w: g.w, h: 0 };
    })();
    presence.style.left = `${staffX !== null ? staffX - 21 : a.x}px`;
    presence.style.top = `${a.y + 8}px`;
    const running = [...group.querySelectorAll(RUNNING_ROW)].pop();
    const rows = group.querySelectorAll("[data-tool-row]").length;
    const next = presenceLine({
      blocked,
      runningStep: running?.querySelector("[data-slot=tool-title]")?.textContent ?? null,
      // The streaming marker flags the whole running turn, so "writing" is read from reply text appearing.
      streaming: Boolean(group.querySelector(".aui-md")?.textContent?.trim()),
      doneSteps: rows - (running ? 1 : 0)
    });
    if (group.querySelector(".aui-md")?.textContent?.trim()) this.streamed = true;
    if (next !== this.line) this.say(next);
    const time = blocked ? "waiting for you" : clock(Date.now() - this.busyAt);
    if (this.clockText && this.clockText.data !== time) this.clockText.data = time;
  }
  say(text2) {
    this.line = text2;
    const act = this.parts.act;
    for (const old of act.querySelectorAll("span:not(.out)")) {
      old.classList.add("out");
      this.ctx?.setTimeout(() => old.remove(), 600);
    }
    const span = document.createElement("span");
    span.textContent = text2;
    act.appendChild(span);
  }
  /* ───────────────────────────── the staff: drag and re-centre ───────────────────────────── */
  wireStaff() {
    const grab = this.parts.grab;
    const crown = this.parts.crown;
    const setPos = (value, save) => {
      this.pos = clampStaff(value);
      document.documentElement.style.setProperty("--pg-pos", String(this.pos));
      if (save) updatePrefs({ staffPos: this.pos });
      this.kick();
    };
    grab.addEventListener("pointerdown", (event) => {
      const surface = this.hostEl;
      const col = surface && this.column(surface);
      if (!col || !this.zone) return;
      event.preventDefault();
      grab.setPointerCapture(event.pointerId);
      this.dragging = true;
      const zoneLeft = this.zone.getBoundingClientRect().left;
      const move = (e) => setPos((e.clientX - zoneLeft - col.x) / Math.max(1, col.w), false);
      const up = () => {
        this.dragging = false;
        grab.removeEventListener("pointermove", move);
        grab.removeEventListener("pointerup", up);
        grab.removeEventListener("pointercancel", up);
        setPos(this.pos, true);
      };
      grab.addEventListener("pointermove", move);
      grab.addEventListener("pointerup", up);
      grab.addEventListener("pointercancel", up);
    });
    grab.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      setPos(this.pos + (event.key === "ArrowLeft" ? -0.02 : 0.02), true);
    });
    crown.addEventListener("click", () => {
      setPos(0.5, true);
      const c = this.rel(crown);
      this.radiate(c.x + c.w / 2, c.y + 8);
    });
  }
  /* ───────────────────────────── Quicksilver motion ───────────────────────────── */
  dot(cls, style) {
    const el = document.createElement("i");
    el.className = cls;
    Object.assign(el.style, style);
    this.fx.appendChild(el);
    return el;
  }
  anim(el, frames, ms, opts = {}) {
    if (!el || !this.motionOn() || typeof el.animate !== "function") return null;
    return el.animate(frames, { duration: ms, easing: EASE, fill: "forwards", ...opts });
  }
  later(ms, fn) {
    this.ctx?.setTimeout(fn, ms);
  }
  radiate(x, y) {
    if (!this.fx || !this.motionOn()) return;
    const ping = this.dot("ping", { left: `${x}px`, top: `${y}px` });
    this.anim(ping, [{ transform: "scale(1)", opacity: 1 }, { transform: "scale(5)", opacity: 0 }], 900, { easing: "ease-out" });
    this.anim(this.parts.crown, [{}, { filter: "drop-shadow(0 0 14px var(--pg-acc)) brightness(1.6)", offset: 0.3 }, {}], 1200, { fill: "none" });
    this.later(1e3, () => ping.remove());
  }
  /** Send: two lights run along the command bar's edge to the staff, and a bead climbs it to the crown. */
  sendLight() {
    if (!this.running || !this.motionOn() || paganOrrery.ownsSend()) return;
    const surface = this.resolveHost();
    if (!surface) return;
    this.mount(surface);
    const bar = surface.querySelector("[data-slot=composer-surface]");
    if (!bar || !this.fx) return;
    const b = this.rel(bar);
    const showStaff = surface.hasAttribute("data-pagan-staff") || staffShown({ enabled: getPrefs().staff, paneWidth: surface.getBoundingClientRect().width, landing: false });
    const x = (showStaff ? this.staffX(surface) : null) ?? b.x + b.w / 2;
    const input = surface.querySelector("[data-slot=composer-rich-input]");
    if (input && this.lastDraft.trim()) {
      const r = this.rel(input);
      const ghost = this.dot("ghost", { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, font: getComputedStyle(input).font });
      ghost.textContent = this.lastDraft.trim();
      this.anim(ghost, [{ opacity: 1 }, { opacity: 0, transform: "translateY(-26px)", filter: "blur(6px)" }], 900, { easing: "ease-out" });
      this.later(900, () => ghost.remove());
    }
    this.lastDraft = "";
    const left = this.dot("edge", { left: `${b.x + 14}px`, top: `${b.y - 1}px` });
    const right = this.dot("edge", { left: `${b.x + b.w - 94}px`, top: `${b.y - 1}px` });
    this.anim(left, [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: `translateX(${x - b.x - 54}px)`, opacity: 1 }], 800);
    this.anim(right, [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: `translateX(${x - (b.x + b.w - 94) - 40}px)`, opacity: 1 }], 800);
    this.anim(bar, [{}, { borderColor: "var(--pg-acc)", boxShadow: "0 0 16px -2px color-mix(in srgb, var(--pg-acc) 45%, transparent)", offset: 0.45 }, {}], 1600, { fill: "none" });
    this.later(780, () => {
      left.remove();
      right.remove();
      if (!this.fx) return;
      const spark = this.dot("spark", { left: `${x}px`, top: `${b.y}px` });
      this.anim(spark, [{ transform: "scale(.3)" }, { transform: "scale(1.5)", offset: 0.4 }, { transform: "scale(.4)", opacity: 0 }], 500);
      if (!showStaff || this.parts.crown.hidden) {
        this.later(500, () => spark.remove());
        return;
      }
      const topY = this.rel(this.parts.crown).y + 8;
      const climb = b.y - topY;
      const trail = this.dot("trail", { left: `${x}px`, top: `${topY}px`, height: `${climb}px` });
      const bead = this.dot("bead", { left: `${x}px`, top: `${b.y}px` });
      this.anim(trail, [{ transform: "scaleY(0)", opacity: 1 }, { transform: "scaleY(1)", opacity: 0.9, offset: 0.7 }, { transform: "scaleY(1)", opacity: 0 }], 1100);
      this.anim(bead, [{ transform: "none" }, { transform: `translateY(${-climb}px)` }], 760, { easing: "cubic-bezier(.5,0,.2,1)" });
      this.later(760, () => {
        bead.remove();
        this.radiate(x, topY);
        this.later(300, () => this.dropToPresence());
      });
      this.later(1700, () => {
        trail.remove();
        spark.remove();
      });
    });
  }
  /* ───────────────────────────── the Axis ───────────────────────────── */
  /** Where the crown sits on the landing: the dock's ::before is its (empty) room. Read while the
   *  dock stands still: a FLIP in flight would carry the seat along with it. */
  landingSeat(surface) {
    const dock = surface.querySelector(DOCK2);
    if (!dock) return null;
    if (this.seat && dock.getAnimations?.().length) return this.seat;
    const room = getComputedStyle(dock, "::before");
    if (!room.content || room.content === "none" || room.display === "none") return this.seat = null;
    const d = this.rel(dock);
    const top = d.y + (parseFloat(getComputedStyle(dock).paddingTop) || 0) + (parseFloat(room.marginTop) || 0);
    const w = parseFloat(room.width) || LANDING_CROWN.w;
    const h = parseFloat(room.height) || LANDING_CROWN.h;
    this.seat = { x: d.x + d.w / 2 - w / 2, y: top, w, h };
    return this.seat;
  }
  /** The crown's own box in the zone (its layout box, without any FLIP transform). */
  crownBox() {
    const crown = this.parts.crown;
    if (!crown || crown.hidden) return null;
    const w = parseFloat(crown.style.width) || STAFF_CROWN.w;
    const h = parseFloat(crown.style.height) || STAFF_CROWN.h;
    return { x: (parseFloat(crown.style.left) || 0) - w / 2, y: parseFloat(crown.style.top) || 0, w, h };
  }
  /** Move the crown from `from` to wherever it now stands (FLIP: Desktop's layout is already final),
   *  like a rook: along one axis, then the other, never on a diagonal. `upright` climbs or descends
   *  first and slides along the top after (Send); otherwise it slides along the top first and then
   *  descends (New chat). The size changes on the vertical leg. Returns the whole move's length. */
  rookCrown(from, upright, vertical, delay) {
    const to = this.crownBox();
    if (!to) return 0;
    const k = from.w / Math.max(1, to.w);
    const dx = from.x + from.w / 2 - (to.x + to.w / 2);
    const along = rookLegs(dx);
    const first = upright ? vertical : along;
    const total = vertical + along;
    const start = { transformOrigin: "0 0", transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${k})`, easing: GLIDE };
    const end = { transformOrigin: "0 0", transform: "none" };
    const corner = upright ? { transform: `translate(${from.x + from.w / 2 - to.w / 2 - to.x}px, 0px) scale(1)` } : { transform: `translate(${to.x + to.w / 2 - from.w / 2 - to.x}px, ${from.y - to.y}px) scale(${k})` };
    const frames = along ? [start, { transformOrigin: "0 0", ...corner, offset: first / total, easing: GLIDE }, end] : [start, end];
    this.anim(this.parts.crown, frames, total, { delay, easing: "linear", fill: "backwards" });
    return total;
  }
  /** Slide the command bar from where it was (`from`, client) to where Desktop just put it. */
  flipDock(surface, from, ms, delay) {
    const dock = surface.querySelector(DOCK2);
    const bar = surface.querySelector(BAR2);
    if (!dock || !bar || !from || !this.motionOn()) return;
    const w1 = dock.getBoundingClientRect().width;
    const w0 = from.width + (w1 - bar.getBoundingClientRect().width);
    const inline = dock.style.width;
    dock.style.width = `${w0}px`;
    const m = bar.getBoundingClientRect();
    dock.style.width = inline;
    this.anim(dock, [
      { transform: `translate(${from.left - m.left}px, ${from.top - m.top}px)`, width: `${w0}px` },
      { transform: "translate(0, 0)", width: `${w1}px` }
    ], ms, { delay, easing: GLIDE, fill: "backwards" });
  }
  play(el, frames, ms, opts) {
    try {
      this.anim(el, frames, ms, opts);
    } catch {
    }
  }
  /** The principle comes into focus under the crown. */
  revealPrinciple(surface, delay) {
    this.play(surface.querySelector(DOCK2), [
      { opacity: 0, letterSpacing: "0.24em", filter: "blur(5px)" },
      { opacity: 1, letterSpacing: "0.005em", filter: "blur(0)" }
    ], 800, { delay, easing: SETTLE, fill: "backwards", pseudoElement: "::after" });
  }
  /** New chat: the old conversation sinks and dims, the staff draws up into the crown. The crown's
   *  journey to the landing starts when the landing appears (landing()). */
  leaveChat() {
    if (!this.running || !this.motionOn()) return;
    const surface = this.resolveHost();
    const viewport = surface?.querySelector(VIEWPORT);
    if (!surface || !viewport || surface.dataset.chatLanding === "true") return;
    this.mount(surface);
    if (!this.fx) return;
    this.leaving = { at: performance.now(), crown: this.crownBox(), bar: surface.querySelector(BAR2)?.getBoundingClientRect() ?? null };
    const old = this.cloneTranscript(surface, viewport);
    this.anim(old, [{ opacity: 1, transform: "none", filter: "none" }, { opacity: 0, transform: "translateY(22px) scale(.985)", filter: "blur(5px)" }], 620, { easing: ACCEL });
    this.later(700, () => old.remove());
    const staff = this.parts.staff;
    if (!staff.hidden) {
      const line = this.dot("axis", { left: staff.style.left, top: staff.style.top, height: staff.style.height });
      this.anim(line, [{ transform: "scaleY(1)" }, { transform: "scaleY(0)" }], 520, { easing: ACCEL });
      this.later(560, () => line.remove());
    }
  }
  /** A copy of the conversation over itself, laid out as it was (the staff layout and the prompt
   *  widths key on ancestors and content a bare copy would lose). */
  cloneTranscript(surface, viewport) {
    const v = this.rel(viewport);
    const box = document.createElement("b");
    box.className = "old";
    Object.assign(box.style, { left: `${v.x}px`, top: `${v.y}px`, width: `${v.w}px`, height: `${v.h}px` });
    let at = surface.cloneNode(false);
    at.removeAttribute("id");
    at.removeAttribute("data-session-anchor");
    at.removeAttribute("data-pagan-live");
    at.style.position = "absolute";
    at.style.inset = "0";
    box.appendChild(at);
    const chain = [];
    for (let e = viewport.parentElement; e && e !== surface; e = e.parentElement) chain.unshift(e);
    for (const e of chain) {
      const c = e.cloneNode(false);
      c.removeAttribute("id");
      at.appendChild(c);
      at = c;
    }
    const copy = viewport.cloneNode(true);
    copy.removeAttribute("data-slot");
    copy.style.cssText = "position:absolute;inset:0;overflow:hidden";
    at.appendChild(copy);
    box.inert = true;
    box.setAttribute("aria-hidden", "true");
    this.fx.appendChild(box);
    copy.scrollTop = viewport.scrollTop;
    const widths = [...viewport.querySelectorAll("[data-slot=aui_user-bubble-actions]")].map((e) => e.getBoundingClientRect().width);
    copy.querySelectorAll("[data-slot=aui_user-bubble-actions]").forEach((e, i) => {
      if (widths[i]) e.style.width = `${widths[i]}px`;
    });
    return box;
  }
  /** A landing appeared (orrery.ts): the crown comes to its seat; returns when the sky may open. */
  landing(surface) {
    if (!this.running) return 0;
    const left = this.leaving && performance.now() - this.leaving.at < 900 ? this.leaving : null;
    this.leaving = null;
    this.seat = null;
    this.origin = null;
    this.frame();
    if (!this.motionOn() || this.parts.crown?.hidden) return 0;
    if (left) {
      let along = 0;
      if (left.crown) {
        along = this.rookCrown(left.crown, false, AXIS.descend, AXIS.travelDelay) - AXIS.descend;
      } else {
        this.anim(this.parts.crown, [{ opacity: 0, transform: "translateY(-14px) scale(.92)" }, { opacity: 1, transform: "none" }], 700, { delay: AXIS.travelDelay, easing: SETTLE, fill: "backwards" });
      }
      const arrive = AXIS.travelDelay + along + AXIS.descend;
      this.flipDock(surface, left.bar, AXIS.descend, AXIS.travelDelay + along);
      this.revealPrinciple(surface, arrive - 100);
      this.later(arrive, () => this.pingJewel());
      return arrive;
    }
    this.anim(this.parts.crown, [{ opacity: 0, transform: "translateY(-14px) scale(.92)" }, { opacity: 1, transform: "none" }], 900, { easing: SETTLE, fill: "backwards" });
    this.revealPrinciple(surface, 200);
    return AXIS.coldSkyAt;
  }
  pingJewel() {
    const c = this.crownBox();
    if (c) this.radiate(c.x + c.w / 2, c.y + c.h * JEWEL_Y);
  }
  /** Enter on the landing: your words lift out of the composer (Desktop has just emptied it). */
  lift(input, text2) {
    const surface = input.closest(SURFACE2);
    if (!this.running || !this.motionOn() || !surface) return;
    this.mount(surface);
    if (!this.fx) return;
    const r = this.rel(input);
    const cs = getComputedStyle(input);
    const ghost = this.dot("ghost", { left: `${r.x}px`, top: `${r.y + (parseFloat(cs.paddingTop) || 0)}px`, width: `${r.w}px`, font: cs.font, lineHeight: cs.lineHeight });
    ghost.textContent = text2;
    this.anim(ghost, [{ opacity: 1, transform: "none", filter: "none" }, { opacity: 0, transform: "translateY(-34px)", filter: "blur(5px)" }], 560, { easing: ACCEL });
    this.later(600, () => ghost.remove());
    this.play(surface.querySelector("[data-slot=portal-composer-placeholder]"), [{ opacity: 0 }, { opacity: 1 }], 400, { delay: 650, fill: "backwards" });
  }
  /** The landing gave way to the conversation after a send (orrery.ts). The crown rises to the head
   *  of the chat as the composer sinks, the line between them becomes the staff, and a bead falls
   *  from the crown into the ouroboros. */
  sendFromLanding(surface, bar) {
    if (!this.running || !this.motionOn()) return;
    this.mount(surface);
    if (!this.fx) return;
    const seat = this.seat;
    const dockBox = seat ? { x: seat.x + seat.w / 2, y: seat.y + seat.h } : null;
    const now = performance.now();
    this.holds = { staff: now + 6e4, presence: now + 6e4 };
    this.origin = null;
    this.frame();
    if (seat && dockBox && this.principle) {
      const width = Math.min(620, Math.max(seat.w, (bar?.width ?? 600) + 10));
      const p = this.dot("prin", { left: `${dockBox.x - width / 2}px`, top: `${dockBox.y + 12}px`, width: `${width}px` });
      p.textContent = this.principle;
      this.anim(p, [{ opacity: 1, filter: "none" }, { opacity: 0, transform: "translateY(-10px)", filter: "blur(4px)" }], 360, { easing: ACCEL });
      this.later(400, () => p.remove());
    }
    this.flipDock(surface, bar, AXIS.climb, AXIS.riseAt);
    this.play(surface.querySelector("[data-slot=aui_thread-content]"), [{ opacity: 0 }, { opacity: 1 }], 450, { delay: AXIS.riseAt + AXIS.climb - 150, easing: "ease-out", fill: "backwards" });
    const crown = this.crownBox();
    if (!seat || !crown) {
      this.holds = { staff: 0, presence: 0 };
      return;
    }
    const arrive = AXIS.riseAt + this.rookCrown(seat, true, AXIS.climb, AXIS.riseAt);
    this.holds = { staff: now + 6e4, presence: now + 6e4 };
    this.later(arrive + 30, () => {
      this.holds.staff = 0;
      this.holds.presence = performance.now() + AXIS.fire + AXIS.beadMs + 200;
      this.frame();
      this.pingJewel();
      const staff = this.parts.staff;
      if (staff.hidden) {
        this.holds.presence = 0;
        return;
      }
      this.anim(staff, [{ transformOrigin: "top", transform: "scaleY(0)" }, { transformOrigin: "top", transform: "scaleY(1)" }], AXIS.fire, { easing: SETTLE, fill: "backwards" });
      this.anim(this.parts.foot, [{ opacity: 0, transform: "scale(.3)" }, { opacity: 1, transform: "none" }], 300, { delay: AXIS.fire - 60, easing: SETTLE, fill: "backwards" });
      this.later(AXIS.fire, () => this.dropToPresence(AXIS.beadMs));
    });
  }
  /** The drop falls from the crown into the ouroboros as he wakes. */
  dropToPresence(ms = 700) {
    const ouro = this.parts.ouro;
    this.frame();
    if (!this.fx || !ouro || this.parts.presence.hidden || this.parts.crown.hidden) return;
    const r = this.rel(ouro);
    const c = this.crownBox();
    const x0 = c.x + c.w / 2;
    const top = c.y + c.h * JEWEL_Y;
    const x = r.x + r.w / 2;
    const fall = r.y + r.h / 2 - top;
    if (fall <= 0) return;
    const bead = this.dot("bead", { left: `${x0}px`, top: `${top}px` });
    this.anim(bead, [{ transform: "none", opacity: 0 }, { opacity: 1, offset: 0.1 }, { transform: `translate(${x - x0}px, ${fall}px)`, opacity: 1 }], ms, { easing: "cubic-bezier(.6,0,.4,1)" });
    this.later(ms, () => {
      bead.remove();
      this.holds.presence = 0;
      this.frame();
      this.anim(ouro, [{ transform: "scale(.3)", filter: "brightness(3) blur(2px)", opacity: 0 }, { transform: "none", opacity: 1 }], 700, { easing: SETTLE, fill: "backwards" });
      this.anim(this.parts.presence.lastElementChild, [{ opacity: 0, transform: "translateX(-8px)" }, { opacity: 1, transform: "none" }], 600, { delay: 200, fill: "backwards" });
      this.radiate(x, r.y + r.h / 2);
    });
  }
  /** He's done: a copy of the ouroboros stays put while Desktop swaps in the reply, and the room his
   *  presence held at the head of the reply closes smoothly instead of snapping shut. */
  keepPresence() {
    const presence = this.parts.presence;
    this.presenceGhost?.remove();
    this.presenceGhost = null;
    if (!this.fx || !presence || presence.hidden || presence.style.visibility === "hidden" || !this.motionOn()) return;
    const ghost = presence.cloneNode(true);
    ghost.classList.add("ghosted");
    this.fx.appendChild(ghost);
    this.presenceGhost = ghost;
    this.later(1400, () => ghost.remove());
    const groups = this.hostEl?.querySelectorAll("[data-slot=aui_message-group]");
    const group = groups?.[groups.length - 1]?.querySelector("[data-slot=aui_response-group]") ?? null;
    if (group) this.anim(group, [{ paddingTop: getComputedStyle(group).paddingTop }, {}], 520, { easing: GLIDE, fill: "none" });
  }
  /** The reply lands: the ouroboros closes into Hermes's lozenge on the staff as a bead runs down to
   *  it, and (unless you watched it stream in) his paragraphs rise in turn. False when the reply
   *  isn't on screen yet. */
  landReply() {
    const ghost = this.presenceGhost;
    if (!this.running || !this.motionOn() || this.busy) {
      ghost?.remove();
      this.presenceGhost = null;
      return true;
    }
    const surface = this.hostEl ?? this.resolveHost();
    const groups = surface?.querySelectorAll("[data-slot=aui_message-group]");
    const group = groups?.[groups.length - 1]?.querySelector("[data-slot=aui_response-group]");
    const md = group?.querySelector(".aui-md");
    if (!surface || !group || !this.fx || !md?.textContent?.trim()) return false;
    this.presenceGhost = null;
    surface.removeAttribute("data-pagan-live");
    const x = surface.hasAttribute("data-pagan-staff") ? this.staffX(surface) : null;
    let start = 0;
    if (ghost && x !== null) {
      const g = this.rel(group);
      const ouro = ghost.querySelector(".ouro");
      const o = ouro ? this.rel(ouro) : this.rel(ghost);
      const lz = { x, y: g.y + 7 };
      this.anim(ghost, [
        { transformOrigin: "21px 21px", transform: "none", opacity: 1 },
        { transformOrigin: "21px 21px", transform: `translate(${lz.x - (o.x + o.w / 2)}px, ${lz.y - (o.y + o.h / 2)}px) scale(.2)`, opacity: 0 }
      ], 520, { easing: GLIDE });
      this.later(520, () => {
        ghost.remove();
        this.radiate(lz.x, lz.y);
      });
      const c = this.crownBox();
      if (c) {
        const top = c.y + c.h * JEWEL_Y;
        const bead = this.dot("bead", { left: `${x}px`, top: `${top}px` });
        this.anim(bead, [{ transform: "none", opacity: 0 }, { opacity: 1, offset: 0.1 }, { transform: `translateY(${lz.y - top}px)`, opacity: 1 }], 520, { easing: GLIDE });
        this.later(540, () => bead.remove());
      }
      this.play(group, [{ opacity: 0 }, { opacity: 1 }], 400, { delay: 450, fill: "backwards", pseudoElement: "::after" });
      this.play(group, [{ opacity: 0 }, { opacity: 1 }], 600, { delay: 300, fill: "backwards", pseudoElement: "::before" });
      start = 560;
    } else {
      ghost?.remove();
    }
    if (!this.streamed) {
      ;
      [...md.children].slice(0, 8).forEach(
        (child, i) => this.anim(child, [{ opacity: 0, transform: "translateY(10px)", filter: "blur(3px)" }, { opacity: 1, transform: "none", filter: "none" }], 650, { delay: start + i * 130, easing: SETTLE, fill: "backwards" })
      );
    }
    this.streamed = false;
    return true;
  }
  /* ───────────────────────────── long prompts fold ───────────────────────────── */
  foldPrompts(surface) {
    for (const text2 of surface.querySelectorAll(PROMPT_TEXT)) {
      if (!this.folds.has(text2)) {
        this.folds.set(text2, false);
        if (this.foldWatch) this.foldWatch.observe(text2);
        else this.measureFold(text2);
      }
      this.stampFold(text2);
    }
  }
  measureFold(text2) {
    if (!text2.isConnected) {
      this.foldWatch?.unobserve(text2);
      return;
    }
    const cs = getComputedStyle(text2);
    const line = parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) || 16) * 1.5;
    this.folds.set(text2, promptFolds(text2.scrollHeight, line));
    this.stampFold(text2);
  }
  stampFold(text2) {
    const root = text2.closest(PROMPT_ROOT);
    if (!root) return;
    const id = root.dataset.messageId ?? "";
    const want = this.folds.get(text2) ? id && this.openPrompts.has(id) ? "open" : "closed" : null;
    if (want === null) {
      if (root.hasAttribute("data-pagan-fold")) root.removeAttribute("data-pagan-fold");
    } else if (root.dataset.paganFold !== want) {
      root.dataset.paganFold = want;
    }
  }
  /** A click on a folded prompt's SHOW ALL / SHOW LESS line (the text's wrapper's ::after, so the
   *  hit lands on the wrapper itself, below the text). */
  foldHit(event) {
    if (!(event instanceof MouseEvent) || !(event.target instanceof HTMLElement)) return null;
    const root = event.target.closest(`${PROMPT_ROOT}[data-pagan-fold]`);
    const text2 = root ? [...event.target.children].find((c) => c.matches("[data-slot=aui_user-message-text]")) : null;
    if (!root || !text2) return null;
    return event.clientY >= text2.getBoundingClientRect().bottom ? root : null;
  }
  toggleFold(root) {
    const id = root.dataset.messageId ?? "";
    const open = root.dataset.paganFold !== "open";
    if (id) {
      if (open) this.openPrompts.add(id);
      else this.openPrompts.delete(id);
    }
    root.dataset.paganFold = open ? "open" : "closed";
    this.kick();
  }
};
var paganOverlay = new PaganOverlay();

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
var TYPE_SCALE = 1.2;
var UI_SERIF = `${BOOK}, ${SANS}`;
var PAGAN_TYPOGRAPHY = {
  fontSans: UI_SERIF,
  fontMono: MONO,
  fontUrl: "https://fonts.googleapis.com/css2?family=Cinzel:wght@400;500&family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;0,600;0,700;1,300;1,400;1,500&family=EB+Garamond:ital,wght@0,400;0,500;1,400&family=Inter:wght@300;400;500;600&display=swap"
};
var ASH = "#0b0b0b";
var ON_ACCENT = "#0a0906";
function buildColors(accent, mode = "dark") {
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
    border: "#1a1a1f",
    input: "#2a2a31",
    ring: accent,
    midground: accent,
    midgroundForeground: ON_ACCENT,
    composerRing: accent,
    destructive: "#e08b72",
    destructiveForeground: ON_ACCENT,
    sidebarBackground: ASH,
    sidebarBorder: "#1a1a1f",
    userBubble: "#0e0e11",
    userBubbleBorder: "#2a2a31"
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
var RUNNING = `:has([data-slot=tool-glyph] [role=status])`;
var DOCK3 = `[data-chat-landing='true'] [data-slot='composer-dock'][data-redesigned-composer]:not([data-popped-out])`;
var RIBBON = `.portal-session-row:is([aria-current=page], [data-working], :has(> [data-slot=session-status][data-state='needs-input']))`;
var STAFF = `[data-chat-surface][data-pagan-staff]:not([data-chat-landing='true'])`;
var CADUCEUS = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.6' stroke-linecap='round'%3E%3Cpath d='M12 3v19'/%3E%3Ccircle cx='12' cy='3.2' r='1.6' fill='black'/%3E%3Cpath d='M12 6c-3-2-7-2-9-1 2 0 5 1 9 3M12 6c3-2 7-2 9-1-2 0-5 1-9 3'/%3E%3Cpath d='M12 9c4 1 4 4 0 5s-4 4 0 5M12 9c-4 1-4 4 0 5s4 4 0 5'/%3E%3C/svg%3E")`;
var STILL = (scope) => `${[
  `[data-slot=tool-block][data-tool-row]::after`,
  `[data-slot=tool-block][data-tool-row] [data-slot=tool-title] > span`,
  `[data-slot=tool-approval-stack] [data-slot=card-stack] > *`,
  `.portal-session-row::after`,
  `${DOCK3}::before`,
  `${DOCK3}::after`,
  `#pagan-fx, #pagan-fx *, #pagan-fx *::before, #pagan-fx *::after`
].flatMap((sel) => sel.split(", ")).map((sel) => `${scope} ${sel}`).join(",\n")} { animation: none !important; }`;
var glow = (pct) => `color-mix(in srgb, var(--pg-acc) ${pct}%, transparent)`;
var TOKENS = `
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
`;
var RESTYLE = `
/* Rail: the \u263F badge, the current app framed, the divider as a double rule. */
${P} [data-slot=global-nav-badge] { position: relative; }
${P} [data-slot=global-nav-badge], ${P} [data-slot=global-nav-badge] * { background: transparent !important; box-shadow: none !important; }
${P} [data-slot=global-nav-badge] > * { opacity: 0; }
${P} [data-slot=global-nav-badge]::before {
  content: '\u263F'; position: absolute; inset: 0; display: grid; place-items: center;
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
  content: '\u25BE\\2002 Chats'; display: flex; align-items: center; gap: 10px; margin: 0 0 6px 12px; padding: 4px 0;
  font: 500 calc(10px * var(--pg-type))/1 var(--pg-caps); letter-spacing: 0.3em; text-transform: uppercase; color: #86827a;
  background: linear-gradient(#2a2a31, #2a2a31) right center / calc(100% - 7em) 1px no-repeat;
  cursor: pointer; transition: color 0.15s ease;
}
/* Folded (the header toggles it; see overlay.ts): only the open chat, if it is here, stays in view. */
${P}[data-pagan-chats='folded'] .portal-agent-projects + .portal-session-list:has([data-slot=row-button])::before {
  content: '\u25B8\\2002 Chats\\2002 \\00B7\\2002 ' attr(data-pagan-count); background-size: calc(100% - 10em) 1px;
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
  content: '\u2713'; position: absolute; left: 0; top: calc(var(--conversation-line-height, 1.5em) / 2 - 7px); width: 13px; height: 13px;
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
${P} [data-slot=coding-status-folder]::before { content: '\u25B3 '; color: var(--pg-acc); font-family: var(--pg-serif); }
${P} [data-testid=model-pill] > span:first-child::before { content: '\u2609 '; color: var(--pg-acc); font-family: var(--pg-serif); }
${P} [data-testid=reasoning-pill] > span:first-child::before { content: '\u263D '; color: var(--pg-acc); font-family: var(--pg-serif); }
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

/* New chat: \u263F and a Hermetic principle (a fresh one each new chat, --pg-principle from the overlay)
   painted above the centred composer on every landing. Desktop prints its own greeting only for
   newcomers; that one is hidden, and its check-in card still wins when due. */
${P} [data-chat-landing='true'] .discovery-landing-greeting[data-moment] { display: none; }
${P} ${DOCK3}::before, ${P} ${DOCK3}::after {
  position: static; inset: auto; z-index: auto; display: block; height: auto; background: none;
  -webkit-mask-image: none; mask-image: none; text-align: center; pointer-events: none;
}
/* The caduceus crown stands here: the overlay draws it (the same node that heads the staff in a
   conversation, so New chat and Send can carry it between the two); this only keeps its room. */
${P} ${DOCK3}::before {
  content: ''; order: -2; width: 120px; height: 80px; margin: 0 auto 12px;
}
${P} ${DOCK3}::after {
  content: var(--pg-principle, 'As above, so below; as below, so above.'); order: -1;
  box-sizing: border-box; width: 100%; max-width: 620px; margin: 0 auto 26px; padding: 0 24px;
  font: italic 400 31px/1.25 var(--pg-serif); letter-spacing: 0.005em; color: #ece9e2; text-wrap: balance;
  text-shadow: 0 1px 0 rgba(255, 255, 255, 0.04), 0 -1px 0 rgba(0, 0, 0, 0.9);
  animation: pagan-greet 0.9s cubic-bezier(0.22, 1, 0.36, 1) both;
}
${P} ${DOCK3}:has(> .discovery-landing-greeting:not([data-moment]))::before,
${P} ${DOCK3}:has(> .discovery-landing-greeting:not([data-moment]))::after { content: none; }

${P} [data-slot=portal-status-bar] { background: #000; }

@keyframes pagan-pulse { 50% { opacity: 0.4; } }
@keyframes pagan-ribbon-breathe { 50% { opacity: 0.4; } }
@keyframes pagan-ribbon-flash { 50% { opacity: 0; } }
@keyframes pagan-breathe { 50% { box-shadow: 0 0 0 1px ${glow(25)}, 0 0 30px -6px ${glow(45)}; } }
@keyframes pagan-greet { from { opacity: 0; transform: translateY(10px); filter: blur(3px); } }
@keyframes pagan-glow { 50% { text-shadow: 0 0 22px ${glow(35)}; } }
`;
var STAFF_LAYOUT = `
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
`;
var F = `${P} #pagan-fx`;
var FX = `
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
`;
var L = `${P}[data-pagan-mode='light']`;
var RAIL = `[data-slot=global-nav].portal-rail`;
var CHAT = `[data-tree-group]:has([data-chat-surface]):not([data-zone-pane='sessions'])`;
var INK = "#181510";
var RULE = "#e2ded6";
var SESSIONS = `[data-tree-group][data-zone-pane='sessions']`;
var PANEL = `[data-tree-group][data-window-end]:not([data-window-start], [data-pane-host], [data-composer-owner], [data-zone-pane='sessions']):not(:has([data-chat-surface]))`;
var HEADER = `${CHAT} > [data-panel-header]`;
var LIGHT = `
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
${L} ${CHAT} ${DOCK3}::after { color: ${INK}; text-shadow: none; }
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
`;
var PAGAN_CUSTOM_CSS = `/* Pagan for Hermes Desktop */
${TOKENS}
${RESTYLE}
${STAFF_LAYOUT}
${FX}
${LIGHT}`;
function buildPaganTheme(choice) {
  const { light, dark } = accentsFor(choice);
  return {
    name: THEME_NAME,
    label: PLUGIN_LABEL,
    description: "Mercury\u2019s Pagan skin: true black, antique gold or quicksilver, Garamond and Cinzel, the staff and the ouroboros",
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
        hint: "Your turns left of a line, his right. Drag it to move; click the crown to re-centre. Steps aside in panes under 900px.",
        k: "staff",
        label: "The staff"
      }
    ),
    /* @__PURE__ */ jsx(Toggle, { hint: "The ouroboros, a running clock and what he is doing, while he works.", k: "presence", label: "Presence" }),
    /* @__PURE__ */ jsx(
      Toggle,
      {
        hint: "Send\u2019s light, the seam on New chat, the reply\u2019s landing. Off also follows your system\u2019s reduced motion.",
        k: "motion",
        label: "Quicksilver motion"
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
      id: "pagan.toggle-chats",
      label: "Pagan: Fold or unfold the Chats section",
      keywords: ["pagan", "chats", "sidebar", "collapse", "expand", "fold"],
      run: () => updatePrefs({ chatsFolded: !getPrefs().chatsFolded })
    },
    {
      id: "pagan.toggle-staff",
      label: "Pagan: Toggle the staff",
      keywords: ["pagan", "staff", "columns", "layout"],
      run: () => updatePrefs({ staff: !getPrefs().staff })
    },
    {
      id: "pagan.recentre-staff",
      label: "Pagan: Re-centre the staff",
      keywords: ["pagan", "staff", "centre", "center", "reset"],
      run: () => updatePrefs({ staffPos: 0.5, staff: true })
    },
    {
      id: "pagan.cycle-accent",
      label: "Pagan: Switch accent (Sun, Gold, Silver)",
      keywords: ["pagan", "accent", "gold", "silver", "quicksilver", "sun", "sunrise", "sunset", "day", "night", "lock"],
      run: () => {
        const order = TONE_CHOICES.map(([id]) => id);
        updatePrefs({ tone: order[(order.indexOf(getPrefs().tone) + 1) % order.length] });
      }
    }
  ];
  return commands.map((data) => ({ id: data.id, area: PALETTE_AREA, data }));
}
var plugin = {
  id: PLUGIN_ID,
  name: PLUGIN_LABEL,
  description: "Mercury\u2019s Pagan skin for Hermes Desktop: true black with antique gold or quicksilver, Garamond and Cinzel, the staff, the ouroboros presence, and Quicksilver motion.",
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
    ctx.setInterval(() => {
      locate();
      syncTheme();
    }, 6e4);
    ctx.onDispose(() => {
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
  BODIES,
  PAGAN_CUSTOM_CSS,
  accentsFor,
  buildPaganTheme,
  chooseHost,
  clampStaff,
  clock,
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
  staffShown,
  sunDay,
  syzygyAngle,
  toneBySun,
  toneOfColor
};
