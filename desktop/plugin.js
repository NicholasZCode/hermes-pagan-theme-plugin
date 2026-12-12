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
var STAFF_MIN = 0.3;
var STAFF_MAX = 0.7;
var STAFF_MIN_PANE_PX = 900;
function isPaganThemeName(name) {
  if (!name) return false;
  const normalized = name.replace(/-(light|dark)$/, "");
  return normalized === THEME_NAME || normalized.startsWith(`${THEME_NAME}-accent-`);
}
function accentsFor(choice) {
  if (choice === "gold") return { light: GOLD, dark: GOLD };
  if (choice === "silver") return { light: SILVER, dark: SILVER };
  return { light: GOLD, dark: SILVER };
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

// src/overlay.ts
import { createBudgetedLoop, host } from "@hermes/plugin-sdk";

// src/prefs.ts
var DEFAULT_PREFS = {
  tone: "auto",
  staff: true,
  staffPos: 0.5,
  presence: true,
  motion: true
};
var TONE_CHOICES = [
  ["auto", "Auto"],
  ["gold", "Gold"],
  ["silver", "Silver"]
];
var STORAGE_KEY = "prefs.v1";
var isTone = (value) => value === "auto" || value === "gold" || value === "silver";
var bool = (value, fallback) => typeof value === "boolean" ? value : fallback;
function sanitizePrefs(raw) {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_PREFS };
  const v = raw;
  return {
    tone: isTone(v.tone) ? v.tone : DEFAULT_PREFS.tone,
    staff: bool(v.staff, DEFAULT_PREFS.staff),
    staffPos: typeof v.staffPos === "number" ? Math.round(clampStaff(v.staffPos) * 1e3) / 1e3 : DEFAULT_PREFS.staffPos,
    presence: bool(v.presence, DEFAULT_PREFS.presence),
    motion: bool(v.motion, DEFAULT_PREFS.motion)
  };
}
var currentPrefs = { ...DEFAULT_PREFS };
var boundStorage = null;
var listeners = /* @__PURE__ */ new Set();
function emit() {
  for (const listener of listeners) listener();
}
function bindPrefsStorage(storage) {
  boundStorage = storage;
  try {
    currentPrefs = sanitizePrefs(storage.get(STORAGE_KEY, null));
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

// src/overlay.ts
var FX_ID = "pagan-fx";
var SURFACE = "[data-chat-surface]";
var HIDDEN_PANE = "[data-pane-hidden]";
var RUNNING_ROW = "[data-tool-row]:has([data-slot=tool-glyph] [role=status])";
var EXPLICIT_NEW_CHAT_ARIA_RE = /^new (chat|session)( tab)?$/i;
var EASE = "cubic-bezier(.32,.72,0,1)";
var CROWN_SVG = `<svg viewBox="0 0 120 80" fill="none" stroke="currentColor" aria-hidden="true"><path fill="currentColor" stroke="none" d="M53 26L4 20L11 28L53 32ZM53 35L14 32L21 40L53 41ZM53 44L25 45L32 52L53 49Z"/><path fill="currentColor" stroke="none" d="M67 26L116 20L109 28L67 32ZM67 35L106 32L99 40L67 41ZM67 44L95 45L88 52L67 49Z"/><circle cx="60" cy="13" r="6" fill="currentColor" stroke="none"/><circle cx="60" cy="13" r="11.5" stroke-width="2.2"/><path d="M60 24.5V82" stroke-width="2"/></svg>`;
var OURO_SVG = `<svg viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="pagan-qs" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f7f9"/><stop offset=".5" stop-color="#8e9aa4"/><stop offset="1" stop-color="#e6ecf0"/></linearGradient></defs><g class="spin"><circle cx="20" cy="20" r="14" fill="none" stroke="url(#pagan-qs)" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="78 10"/><circle cx="30.6" cy="10.8" r="2.7" fill="currentColor"/></g><circle class="scales" cx="20" cy="20" r="9.5" fill="none" stroke="currentColor" stroke-width=".8" stroke-dasharray="1.5 3" opacity=".55"/></svg>`;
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
    this.busy = Boolean(host?.state?.busy?.get?.());
    this.busyAt = Date.now();
    this.pos = getPrefs().staffPos;
    this.paintRoot();
    this.loop = createBudgetedLoop(() => this.frame(), {
      fps: 30,
      idleWhen: () => !this.running || !this.busy && this.dirtyFrames <= 0 && !this.dragging
    });
    this.cleanups.push(() => this.loop?.dispose());
    const body = new MutationObserver(() => this.kick());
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
    this.cleanups.push(
      ctx.addEventListener(window, "click", (event) => {
        if (event.target instanceof Element && event.target.closest(SURFACE)) this.origin = event.target;
        if (isExplicitNewChatTarget(event.target)) this.seam();
      }, true)
    );
    this.cleanups.push(
      ctx.addEventListener(window, "keydown", (event) => {
        if (!(event instanceof KeyboardEvent) || event.altKey || event.shiftKey || !(event.ctrlKey || event.metaKey)) return;
        const key = event.key.toLowerCase();
        if (key === "n" || key === "t") this.seam();
      }, true)
    );
    this.cleanups.push(ctx.addEventListener(window, "hermes:new-session-shortcut", () => this.seam()));
    if (host?.state?.busy?.subscribe) {
      this.cleanups.push(
        host.state.busy.subscribe((value) => {
          const next = Boolean(value);
          if (next === this.busy) return;
          this.busy = next;
          if (next) {
            this.busyAt = Date.now();
            this.line = "";
            this.kick();
            this.ctx?.setTimeout(() => this.sendLight(), 0);
          } else {
            this.kick();
            this.ctx?.setTimeout(() => this.landReply(), 160);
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
    root.style.removeProperty("--pg-pos");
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
    const motion = this.motionOn() ? "on" : "off";
    if (root.dataset.paganMotion !== motion) root.dataset.paganMotion = motion;
    if (!this.dragging) this.pos = getPrefs().staffPos;
    const pos = String(this.pos);
    if (root.style.getPropertyValue("--pg-pos") !== pos) root.style.setProperty("--pg-pos", pos);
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
    const candidates = [...document.querySelectorAll(SURFACE)].map((el) => {
      const r = el.getBoundingClientRect();
      return {
        host: el,
        hidden: Boolean(el.closest(HIDDEN_PANE)) || r.width < 1 || r.height < 1,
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
    this.wireStaff();
  }
  unmount() {
    this.fx?.remove();
    this.fx = null;
    this.zone = null;
    this.parts = {};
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
  frame() {
    if (!this.running) return;
    this.dirtyFrames -= 1;
    const surface = this.resolveHost();
    for (const el of document.querySelectorAll("[data-pagan-staff], [data-pagan-live]")) {
      if (el !== surface) {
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
    const viewport = surface.querySelector("[data-slot=aui_thread-viewport]");
    const composer = surface.querySelector("[data-slot=composer-surface]") ?? surface.querySelector("[data-slot=composer-dock]");
    const header = this.zone?.querySelector("[data-panel-header]");
    const vp = viewport ? this.rel(viewport) : this.rel(surface);
    const top = header ? Math.max(0, this.rel(header).y + this.rel(header).h) : vp.y;
    const bottom = (composer ? this.rel(composer).y : vp.y + vp.h) - 18;
    const x = this.staffX(surface);
    for (const n of ["staff", "flow", "foot", "grab", "crown"]) this.parts[n].hidden = !showStaff || x === null;
    if (showStaff && x !== null) {
      const height = `${Math.max(0, bottom - top)}px`;
      Object.assign(this.parts.staff.style, { left: `${x}px`, top: `${top}px`, height });
      Object.assign(this.parts.grab.style, { left: `${x}px`, top: `${top}px`, height });
      Object.assign(this.parts.flow.style, { left: `${x}px`, top: `${top}px` });
      fx.style.setProperty("--pg-fall", `${Math.max(0, bottom - top - 120)}px`);
      Object.assign(this.parts.foot.style, { left: `${x}px`, top: `${bottom}px` });
      Object.assign(this.parts.crown.style, { left: `${x}px`, top: `${Math.max(0, top - 40)}px` });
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
    if (next !== this.line) this.say(next);
    this.parts.time.textContent = blocked ? "waiting for you" : clock(Date.now() - this.busyAt);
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
    if (!this.running || !this.motionOn()) return;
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
  /** The drop falls from the crown into the ouroboros as he wakes. */
  dropToPresence() {
    const ouro = this.parts.ouro;
    if (!this.fx || !ouro || this.parts.presence.hidden || this.parts.crown.hidden) return;
    const r = this.rel(ouro);
    const x = r.x + r.w / 2;
    const top = this.rel(this.parts.crown).y + 8;
    const fall = r.y + r.h / 2 - top;
    if (fall <= 0) return;
    const bead = this.dot("bead", { left: `${x}px`, top: `${top}px` });
    this.anim(bead, [{ transform: "none" }, { transform: `translateY(${fall}px)` }], 700, { easing: "cubic-bezier(.6,0,.4,1)" });
    this.later(700, () => {
      bead.remove();
      this.anim(ouro, [{ transform: "scale(.4)", filter: "brightness(3) blur(2px)" }, { transform: "none" }], 600, { fill: "none" });
      this.radiate(x, r.y + r.h / 2);
    });
  }
  /** The reply lands: its paragraphs rise in turn, a flare on the capital, a sheen down the text. */
  landReply() {
    if (!this.running || !this.motionOn() || this.busy) return;
    const surface = this.hostEl ?? this.resolveHost();
    const groups = surface?.querySelectorAll("[data-slot=aui_message-group]");
    const md = groups?.[groups.length - 1]?.querySelector(".aui-md");
    if (!surface || !md || !this.fx) return;
    [...md.children].slice(0, 8).forEach(
      (child, i) => this.anim(child, [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], 600, { delay: i * 120, fill: "backwards" })
    );
    const first = md.firstElementChild;
    const m = this.rel(md);
    if (first) {
      const p = this.rel(first);
      const flare = this.dot("flare", { left: `${p.x + 22}px`, top: `${p.y + 22}px` });
      this.anim(flare, [{ opacity: 0, transform: "scale(.4)" }, { opacity: 1, offset: 0.25 }, { opacity: 0, transform: "scale(1.4)" }], 1600, { easing: "ease-out" });
      this.later(1700, () => flare.remove());
    }
    const sheen = this.dot("sheen", { left: `${m.x - 8}px`, top: `${m.y}px`, width: `${m.w + 16}px`, height: "80px" });
    this.anim(sheen, [{ transform: "translateY(-40px)", opacity: 1 }, { transform: `translateY(${Math.max(0, m.h)}px)`, opacity: 0 }], 1600, { delay: 300 });
    this.later(2e3, () => sheen.remove());
    this.anim(surface.querySelector("[data-slot=composer-surface]"), [{}, { boxShadow: "0 0 34px -10px color-mix(in srgb, var(--pg-acc) 60%, transparent)", offset: 0.4 }, {}], 1800, { delay: 300, fill: "none" });
  }
  /** New chat: a seam of light down the staff and the old conversation parts to either side. */
  seam() {
    if (!this.running || !this.motionOn()) return;
    const surface = this.resolveHost();
    const viewport = surface?.querySelector("[data-slot=aui_thread-viewport]");
    if (!surface || !viewport || surface.dataset.chatLanding === "true") return;
    this.mount(surface);
    if (!this.fx) return;
    const v = this.rel(viewport);
    const x = (surface.hasAttribute("data-pagan-staff") ? this.staffX(surface) : null) ?? v.x + v.w / 2;
    const scrollTop = viewport.scrollTop;
    const halves = ["l", "r"].map((side) => {
      const half = document.createElement("b");
      half.className = "half";
      Object.assign(half.style, {
        left: `${v.x}px`,
        top: `${v.y}px`,
        width: `${v.w}px`,
        height: `${v.h}px`,
        clipPath: side === "l" ? `inset(0 ${v.x + v.w - x}px 0 0)` : `inset(0 0 0 ${x - v.x}px)`
      });
      const copy = viewport.cloneNode(true);
      copy.removeAttribute("data-slot");
      copy.inert = true;
      copy.style.cssText = "position:absolute;inset:0;overflow:hidden";
      half.appendChild(copy);
      this.fx.appendChild(half);
      copy.scrollTop = scrollTop;
      return half;
    });
    const line = this.dot("seam", { left: `${x}px`, top: `${v.y}px`, height: `${v.h}px` });
    this.anim(line, [{ transform: "scaleY(0)", opacity: 1 }, { transform: "scaleY(1)", opacity: 1, offset: 0.5 }, { transform: "scaleY(1)", opacity: 0 }], 1300);
    this.later(380, () => {
      this.anim(halves[0], [{ transform: "none", opacity: 1 }, { transform: "translateX(-60px)", opacity: 0, filter: "blur(8px)" }], 1e3);
      this.anim(halves[1], [{ transform: "none", opacity: 1 }, { transform: "translateX(60px)", opacity: 0, filter: "blur(8px)" }], 1e3);
    });
    this.later(1500, () => {
      halves.forEach((h) => h.remove());
      line.remove();
    });
  }
};
var paganOverlay = new PaganOverlay();

// src/theme.ts
var SERIF = "'Cormorant Garamond', 'Cormorant', Georgia, serif";
var BOOK = "'EB Garamond', 'Cormorant Garamond', Georgia, serif";
var CAPS = "'Cinzel', 'Cormorant Garamond', Georgia, serif";
var SANS = "'Inter', 'Mona Sans', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif";
var MONO = "'JetBrains Mono', 'IBM Plex Mono', ui-monospace, 'SF Mono', 'Cascadia Mono', Consolas, monospace";
var PAGAN_TYPOGRAPHY = {
  fontSans: SANS,
  fontMono: MONO,
  fontUrl: "https://fonts.googleapis.com/css2?family=Cinzel:wght@400;500&family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500&family=EB+Garamond:ital,wght@0,400;0,500;1,400&family=Inter:wght@300;400;500;600&display=swap"
};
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
    sidebarBackground: "#000000",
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
var DOCK = `[data-chat-landing='true'] [data-slot='composer-dock'][data-redesigned-composer]:not([data-popped-out])`;
var STAFF = `[data-chat-surface][data-pagan-staff]:not([data-chat-landing='true'])`;
var CADUCEUS = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.6' stroke-linecap='round'%3E%3Cpath d='M12 3v19'/%3E%3Ccircle cx='12' cy='3.2' r='1.6' fill='black'/%3E%3Cpath d='M12 6c-3-2-7-2-9-1 2 0 5 1 9 3M12 6c3-2 7-2 9-1-2 0-5 1-9 3'/%3E%3Cpath d='M12 9c4 1 4 4 0 5s-4 4 0 5M12 9c-4 1-4 4 0 5s4 4 0 5'/%3E%3C/svg%3E")`;
var STILL = (scope) => `${[
  `[data-slot=tool-block][data-tool-row]::after`,
  `[data-slot=tool-block][data-tool-row] [data-slot=tool-title] > span`,
  `[data-slot=tool-approval-stack] [data-slot=card-stack] > *`,
  `${DOCK}::before`,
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

  --portal-font-display: ${SERIF};
  --portal-font-body: var(--dt-font-chosen, 'Inter'), var(--dt-font-sans);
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
  --portal-sidebar-background: #000;
  --portal-sidebar-panel-background: #000;
  --portal-page-sidebar-background: #000;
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

/* Chat list: spaced capitals, roman numerals, a ribbon bookmark on the open chat. */
${P} .portal-sidebar-wordmark { font: 500 12px/1 var(--pg-caps); letter-spacing: 0.32em; text-transform: uppercase; color: #a39f96; }
${P} .portal-sidebar [data-slot=agent-heading][data-active-agent] { --portal-agent-card-rule: var(--pg-acc-dim); }
${P} [data-slot=portal-project-group], ${P} [data-slot=agent-group], ${P} .portal-sidebar-content { counter-reset: pg-row; }
${P} :has(> [data-slot=row-button]) { counter-increment: pg-row; position: relative; }
${P} [data-slot=row-button] [data-slot=session-title] { font-size: 13.5px; }
${P} :has(> [data-slot=row-button]) > [data-slot=session-row-leading]::before {
  content: counter(pg-row, upper-roman); display: inline-block; min-width: 20px; margin-right: 6px; text-align: right;
  font: 500 10px/1 var(--pg-caps); letter-spacing: 0.04em; color: #86827a;
}
${P} :has(> [data-slot=row-button])[aria-current=page] > [data-slot=session-row-leading]::before { color: var(--pg-acc); }
${P} :has(> [data-slot=row-button])[aria-current=page]::after {
  content: ''; position: absolute; left: auto; bottom: auto; right: 4px; top: -3px; width: 8px; height: 22px;
  background: var(--pg-acc); clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 72%, 0 100%); filter: var(--pg-star); pointer-events: none;
}
${P} :has(> [data-slot=row-button])[aria-current=page] > [data-slot=session-meta] { margin-right: 12px; }
${P} [data-slot=session-branch-tag] { border-radius: 1px; }
${P} [data-tone=brand] { color: var(--pg-acc); font-family: var(--pg-caps); letter-spacing: 0.1em; }

/* The open tab's title in the serif. */
${P} [data-zone-tabstrip] [data-slot=pane-tab][data-active=true] [data-slot=pane-tab-label] { font: 500 16px/1.1 var(--pg-serif); letter-spacing: 0.01em; }

/* Your turns: no bubble, set right. */
${P} [data-slot=aui_user-message-root] .composer-human-message {
  background: transparent; border-color: transparent; box-shadow: none; backdrop-filter: none; -webkit-backdrop-filter: none; padding-inline: 0;
}
${P} [data-slot=aui_user-message-root] [data-slot=aui_user-message-text] { text-align: right; }

/* His turns: HERMES, Garamond, gold lozenges, and the boxed capital on his first reply. */
${P} [data-slot=aui_response-group]::before {
  content: 'Hermes'; display: block; margin: 2px 0 10px;
  font: 500 14px/1 var(--pg-serif); letter-spacing: 0.34em; text-transform: uppercase; color: var(--pg-acc); text-shadow: var(--pg-star-text);
}
${P} .aui-md { font-family: var(--pg-book); font-size: calc(var(--conversation-text-font-size) * 1.12); color: #e6e2da; }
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
  animation: pagan-sheen 2.6s linear infinite;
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
${P} [data-slot=composer-root]:focus-within [data-slot=composer-surface] { border-color: var(--pg-acc-dim); box-shadow: 0 -14px 30px -18px ${glow(55)}; }
${P} :is(.portal-composer-send, .portal-composer-stop, .portal-composer-talk) {
  position: relative; background: transparent !important; color: var(--pg-acc) !important; box-shadow: inset 0 0 0 2px var(--pg-acc); filter: var(--pg-star);
}
${P} :is(.portal-composer-send, .portal-composer-stop, .portal-composer-talk) > svg { opacity: 0; }
${P} :is(.portal-composer-send, .portal-composer-talk)::after { content: ''; position: absolute; inset: 26%; border-radius: 50%; background: var(--pg-acc); }
${P} .portal-composer-stop::after { content: ''; position: absolute; inset: 32%; border-radius: 1px; background: var(--pg-acc); }

/* New chat: \u263F and "Speak, friend." painted above the centred composer on every landing. Desktop prints
   its own greeting only for newcomers; that one is hidden, and its check-in card still wins when due. */
${P} [data-chat-landing='true'] .discovery-landing-greeting[data-moment] { display: none; }
${P} ${DOCK}::before, ${P} ${DOCK}::after {
  position: static; inset: auto; z-index: auto; display: block; height: auto; background: none;
  -webkit-mask-image: none; mask-image: none; text-align: center; pointer-events: none;
}
${P} ${DOCK}::before {
  content: '\u263F'; order: -2; margin-bottom: 14px;
  font: 400 60px/1 var(--pg-serif); color: var(--pg-acc); text-shadow: var(--pg-star-text);
  animation: pagan-glow 5s ease-in-out infinite;
}
${P} ${DOCK}::after {
  content: 'Speak, friend.'; order: -1; margin-bottom: 26px;
  font: 400 34px/1.1 var(--portal-font-body); letter-spacing: -0.01em; color: #ece9e2;
  text-shadow: 0 1px 0 rgba(255, 255, 255, 0.04), 0 -1px 0 rgba(0, 0, 0, 0.9);
}
${P} ${DOCK}:has(> .discovery-landing-greeting:not([data-moment]))::before,
${P} ${DOCK}:has(> .discovery-landing-greeting:not([data-moment]))::after { content: none; }

${P} [data-slot=portal-status-bar] { background: #000; }

@keyframes pagan-pulse { 50% { opacity: 0.4; } }
@keyframes pagan-sheen { from { background-position: 100% 0; } to { background-position: 0 0; } }
@keyframes pagan-breathe { 50% { box-shadow: 0 0 0 1px ${glow(25)}, 0 0 30px -6px ${glow(45)}; } }
@keyframes pagan-glow { 50% { text-shadow: 0 0 22px ${glow(35)}; } }
`;
var STAFF_LAYOUT = `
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
${F}[data-busy] .flow { animation: pagan-flow 2.4s linear infinite; }
${F} .foot { width: 13px; height: 13px; margin: -6px 0 0 -6.5px; border: 2px solid var(--pg-acc); border-radius: 50%; background: #000; }
${F} .grab { width: 14px; margin-left: -7px; cursor: col-resize; }
${F} .crown { width: 64px; height: 42px; margin-left: -32px; color: var(--pg-acc); filter: var(--pg-star); }
${F} .crown svg { display: block; width: 100%; height: 100%; overflow: visible; }
${F} .presence { display: flex; align-items: center; gap: 14px; position: absolute; }
${F} .presence[hidden] { display: none; }
${F} .ouro { position: relative; flex: none; width: 42px; height: 42px; color: var(--pg-acc); filter: var(--pg-star); }
${F} .ouro svg { display: block; width: 42px; height: 42px; }
${F} .ouro .spin { transform-origin: 20px 20px; animation: pagan-spin 7s linear infinite; }
${F} .ouro .scales { transform-origin: 20px 20px; animation: pagan-spin 11s linear infinite reverse; }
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
  animation: pagan-sheen 2.6s linear infinite, pagan-act-in 0.6s cubic-bezier(0.32, 0.72, 0, 1) both;
}
${F} .act span.out { animation: pagan-act-out 0.6s cubic-bezier(0.32, 0.72, 0, 1) both; }
${F}[data-blocked] .act span { background: none; color: var(--pg-acc); }
${F} .edge { height: 2px; width: 80px; background: linear-gradient(90deg, transparent, #fff, transparent); filter: drop-shadow(0 0 6px var(--pg-acc)); }
${F} .spark, ${F} .bead { width: 9px; height: 9px; margin: -4.5px 0 0 -4.5px; border-radius: 50%; background: #fff; box-shadow: 0 0 12px 3px ${glow(95)}; }
${F} .trail { width: 2px; margin-left: -1px; background: linear-gradient(to bottom, rgba(255, 255, 255, 0), rgba(255, 255, 255, 0.95)); filter: drop-shadow(0 0 4px var(--pg-acc)); transform-origin: bottom; }
${F} .ping { width: 12px; height: 12px; margin: -6px 0 0 -6px; border: 1.5px solid var(--pg-acc); border-radius: 50%; }
${F} .ghost { white-space: pre-wrap; color: #ece9e2; }
${F} .half { overflow: hidden; }
${F} .seam { width: 2px; margin-left: -1px; background: linear-gradient(#fff, var(--pg-acc)); filter: drop-shadow(0 0 8px var(--pg-acc)); transform-origin: bottom; }
${F} .flare { width: 60px; height: 60px; margin: -30px 0 0 -30px; border-radius: 50%; background: radial-gradient(circle, rgba(255, 255, 255, 0.9), ${glow(50)} 40%, transparent 70%); mix-blend-mode: screen; }
${F} .sheen { background: linear-gradient(180deg, transparent, ${glow(14)} 50%, transparent); }
@keyframes pagan-flow { 0% { opacity: 0; transform: translateY(0); } 15%, 85% { opacity: 0.9; } 100% { opacity: 0; transform: translateY(var(--pg-fall, 500px)); } }
@keyframes pagan-spin { to { transform: rotate(360deg); } }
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
import { useSyncExternalStore } from "react";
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
function PaganControls() {
  const prefs = usePaganPrefs();
  return /* @__PURE__ */ jsxs("div", { style: { display: "flex", flexDirection: "column", gap: 14 }, children: [
    /* @__PURE__ */ jsx(Row, { hint: "Auto follows Mercury: gold in Light mode, silver in Dark. Both sit on true black.", label: "Accent", children: /* @__PURE__ */ jsx("div", { style: { display: "flex", gap: 6 }, children: TONE_CHOICES.map(([id, label]) => /* @__PURE__ */ jsx(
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
    )) }) }),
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
      label: "Pagan: Cycle accent (Auto, Gold, Silver)",
      keywords: ["pagan", "accent", "gold", "silver", "quicksilver"],
      run: () => {
        const order = ["auto", "gold", "silver"];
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
    let registeredTone = "";
    let disposeTheme = null;
    const syncTheme = () => {
      const tone = getPrefs().tone;
      if (disposeTheme && tone === registeredTone) return;
      disposeTheme?.();
      registeredTone = tone;
      disposeTheme = ctx.register({ id: THEME_NAME, area: THEMES_AREA, data: buildPaganTheme(tone) });
      if (typeof document !== "undefined" && document.documentElement.dataset.hermesTheme === THEME_NAME) {
        ctx.setTimeout(() => requestTheme(THEME_NAME), 24);
      }
    };
    syncTheme();
    const offPrefs = subscribePrefs(syncTheme);
    ctx.onDispose(() => {
      offPrefs();
      disposeTheme?.();
      disposeTheme = null;
    });
    paganOverlay.attach(ctx);
    ctx.onDispose(paganOverlay.start());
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
  PAGAN_CUSTOM_CSS,
  accentsFor,
  buildPaganTheme,
  chooseHost,
  clampStaff,
  clock,
  plugin_default as default,
  isExplicitNewChatTarget,
  isPaganThemeName,
  presenceLine,
  sanitizePrefs,
  staffShown,
  toneOfColor
};
