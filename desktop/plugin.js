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
  const s = Math.max(0, ms) / 1e3;
  const minutes = Math.floor(s / 60);
  const seconds = (s % 60).toFixed(1).padStart(4, "0");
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
      const rgb = rgbOf(getComputedStyle(this.surface).getPropertyValue("--pg-acc")) ?? rgbOf(getComputedStyle(document.documentElement).getPropertyValue("--theme-primary")) ?? [200, 164, 94];
      this.accent = { at: t, rgb };
    }
    const [ar, ag, ab] = this.accent.rgb;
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
        g.strokeStyle = ink(0.24 * op * orbitsA);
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
      idleWhen: () => !this.running || !this.busy && this.dirtyFrames <= 0 && !this.dragging && performance.now() > Math.max(this.holds.staff, this.holds.presence)
    });
    this.cleanups.push(() => this.loop?.dispose());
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
  /** Root attributes the CSS keys on: tone (silver gets starlight), motion, staff position. */
  paintRoot() {
    if (!this.running) return;
    const root = document.documentElement;
    const tone = toneOfColor(root.style.getPropertyValue("--theme-primary") || getComputedStyle(root).getPropertyValue("--theme-primary"));
    if (root.dataset.paganTone !== tone) root.dataset.paganTone = tone;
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
    for (const n of ["staff", "flow", "foot", "grab"]) this.parts[n].hidden = !showStaff || x === null || staffHeld;
    const crown = this.parts.crown;
    const seat = landing ? this.landingSeat(surface) : null;
    crown.hidden = landing ? !seat : !showStaff || x === null;
    if (seat) {
      Object.assign(crown.style, { left: `${seat.x + seat.w / 2}px`, top: `${seat.y}px`, width: `${seat.w}px`, height: `${seat.h}px`, marginLeft: `${-seat.w / 2}px` });
      crown.tabIndex = -1;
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
      crown.tabIndex = 0;
    }
    this.layoutPresence(surface, live, blocked, showStaff ? x : null);
  }
  layoutPresence(surface, live, blocked, staffX) {
    const presence = this.parts.presence;
    if (!live) {
      presence.hidden = true;
      this.line = "";
      this.parts.act.replaceChildren();
      return;
    }
    const groups = surface.querySelectorAll("[data-slot=aui_message-group]");
    const group = groups[groups.length - 1];
    const anchor = group?.querySelector("[data-slot=aui_response-group]");
    if (!group) {
      presence.hidden = true;
      return;
    }
    presence.hidden = false;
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
function buildColors(accent) {
  return {
    background: "#000000",
    foreground: "#ece9e2",
    card: "#070708",
    cardForeground: "#ece9e2",
    muted: "#0e0e11",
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
  font: italic 400 calc(var(--conversation-tool-font-size) * 1.2) var(--pg-serif);
  background: linear-gradient(100deg, #ece9e2 40%, #fff 50%, #ece9e2 60%); background-size: 300% 100%;
  -webkit-background-clip: text; background-clip: text; color: transparent; mask-image: none !important;
  animation: pagan-sheen 2.6s steps(40) infinite;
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
${P} :is(.portal-composer-send, .portal-composer-stop, .portal-composer-talk) {
  position: relative; background: transparent !important; color: var(--pg-acc) !important; box-shadow: inset 0 0 0 2px var(--pg-acc); filter: var(--pg-star);
}
${P} :is(.portal-composer-send, .portal-composer-stop, .portal-composer-talk) > svg { opacity: 0; }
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
/* The text sheens step (15 a second): each step repaints the text, which a smooth 60 would do
   every frame while he works. */
@keyframes pagan-sheen { from { background-position: 100% 0; } to { background-position: 0 0; } }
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
  background: linear-gradient(100deg, #ece9e2 40%, #fff 50%, #ece9e2 60%); background-size: 300% 100%;
  -webkit-background-clip: text; background-clip: text; color: transparent;
  animation: pagan-sheen 2.6s steps(40) infinite, pagan-act-in 0.6s cubic-bezier(0.32, 0.72, 0, 1) both;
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
var PAGAN_CUSTOM_CSS = `/* Pagan for Hermes Desktop */
${TOKENS}
${RESTYLE}
${STAFF_LAYOUT}
${FX}`;
function buildPaganTheme(choice) {
  const { light, dark } = accentsFor(choice);
  return {
    name: THEME_NAME,
    label: PLUGIN_LABEL,
    description: "Mercury\u2019s Pagan skin: true black, antique gold or quicksilver, Garamond and Cinzel, the staff and the ouroboros",
    colors: buildColors(light),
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
