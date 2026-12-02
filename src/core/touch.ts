// Touch controls for phones and tablets: twin sticks and a few buttons laid over the game, and taps,
// drags and swipes for the menus. It all lives in one HTML layer above the canvas, so it is sized in
// screen pixels (thumb-sized whatever the game's scale) and keeps clear of a notch or home bar.
//
// In play: a touch anywhere on the left of the screen puts a movement stick under the thumb; a touch
// on the right puts an aiming stick there (it fires while held, at any angle, like a controller's
// right stick). The buttons sit along the right edge and the top. In menus: a tap clicks, a drag
// scrolls, a sideways swipe turns the page, and Back is in the top corner.
import type { Action, MenuKey } from './input';

export type TouchMode = 'off' | 'menu' | 'play';
/** What the game tells the layer each frame, so the buttons show only what can be used. */
export interface TouchHud {
  mode: TouchMode;
  /** The game's picture on screen, in CSS pixels. */
  rect: { x: number; y: number; w: number; h: number };
  bombs?: number; hasActive?: boolean; activeReady?: boolean; activeIcon?: HTMLCanvasElement | null;
  consumables?: number; consumableIcon?: HTMLCanvasElement | null; charms?: number;
  /** A screen that wants Back hidden (the title has nowhere to go back to). */
  noBack?: boolean;
}
interface Stick { id: number; ox: number; oy: number; x: number; y: number }
type ButtonId = 'bomb' | 'active' | 'consumable' | 'swap' | 'drop' | 'map' | 'pause' | 'back';

const STICK_R = 52;        // how far the knob travels (CSS px)
const DEAD = 7;            // a touch that moves less than this is still at rest
const AIM_DEAD = 14;       // aiming needs a little more, so a resting thumb doesn't fire

export class TouchControls {
  /** Touch is the input in use (the last thing touched the screen rather than a key, pad or mouse). */
  active = false;
  mode: TouchMode = 'off';
  move = { x: 0, y: 0 };
  aim: { x: number; y: number } | null = null;
  readonly held = new Set<Action>();
  readonly pressed = new Set<Action>();
  readonly menu: MenuKey[] = [];
  /** A tap in a menu, in client pixels, for the game to treat as a click there. */
  tap: { x: number; y: number } | null = null;
  /** Menu scrolling from a drag (wheel steps, like the mouse wheel). */
  wheel = 0;
  /** 'auto' shows the layer once the screen is touched; 'off' never does. */
  setting: 'auto' | 'off' = 'auto';
  /** Called when a touch happens (so the game can start audio, which phones only allow after a touch). */
  onTouch: (() => void) | null = null;

  private root: HTMLDivElement;
  private moveStick: Stick | null = null;
  private aimStick: Stick | null = null;
  private moveEls: [HTMLDivElement, HTMLDivElement];
  private aimEls: [HTMLDivElement, HTMLDivElement];
  private buttons = new Map<ButtonId, HTMLDivElement>();
  private buttonTouch = new Map<number, ButtonId>();
  private menuTouch: { id: number; x0: number; y0: number; x: number; y: number; t0: number; scrolled: number; swiped: boolean } | null = null;
  private hud: TouchHud = { mode: 'off', rect: { x: 0, y: 0, w: 0, h: 0 } };
  private icons = new WeakMap<HTMLCanvasElement, string>();
  private rotate: HTMLDivElement;
  private hint: HTMLDivElement;

  constructor(parent: HTMLElement = document.body) {
    const root = this.root = document.createElement('div');
    root.id = 'touch';
    root.setAttribute('aria-hidden', 'true');
    parent.appendChild(root);
    injectStyle();
    const stick = (cls: string): [HTMLDivElement, HTMLDivElement] => {
      const base = div(root, `stick ${cls}`), knob = div(base, 'knob');
      return [base, knob];
    };
    this.moveEls = stick('move');
    this.aimEls = stick('aim');
    const btn = (id: ButtonId, label: string, cls = '') => { const b = div(root, `btn ${cls}`); b.dataset.id = id; const l = div(b, 'label'); l.textContent = label; this.buttons.set(id, b); return b; };
    btn('bomb', 'Bomb', 'big');
    btn('active', 'Use', 'big');
    btn('consumable', 'Page');
    btn('swap', 'Swap', 'small');
    btn('drop', 'Drop', 'small');
    btn('map', 'Map', 'pill');
    btn('pause', 'II', 'pill');
    btn('back', '‹ Back', 'pill');
    this.rotate = div(root, 'rotate');
    this.rotate.innerHTML = '<div><b>Turn your phone sideways</b><span>Lost Marcus plays in landscape.</span></div>';
    // in Safari on an iPhone the page can't go full screen by itself; from the home screen it can
    this.hint = div(root, 'hint');
    this.hint.innerHTML = '<b>Play full screen</b> Tap <span class="share"></span> Share, then <i>Add to Home Screen</i>. <u>Got it</u>';

    const opts = { passive: false } as AddEventListenerOptions;
    root.addEventListener('pointerdown', (e) => this.down(e), opts);
    root.addEventListener('pointermove', (e) => this.moveEv(e), opts);
    root.addEventListener('pointerup', (e) => this.up(e), opts);
    root.addEventListener('pointercancel', (e) => this.up(e), opts);
    // the first touch anywhere (the canvas included) switches the layer on
    window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.wake(); }, true);
    // no pinch-zoom, double-tap zoom, pull-to-refresh or text-selection callouts while playing
    for (const ev of ['gesturestart', 'gesturechange', 'dblclick'] as const) document.addEventListener(ev, (e) => e.preventDefault(), opts);
    document.addEventListener('touchmove', (e) => { if (this.active) e.preventDefault(); }, opts);
    this.layout();
  }

  /** Touch is in use: show the layer (unless switched off in Options). */
  wake(): void {
    if (this.setting === 'off') return;
    if (!this.active) {
      this.active = true; this.layout();
      // Android and iPad browsers can fill the screen straight away; an iPhone needs the home screen
      if (!standalone() && !isIPhone() && !document.fullscreenElement && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions)
          .then(() => (screen.orientation as any)?.lock?.('landscape')).catch(() => {});
      }
    }
    this.onTouch?.();
  }
  /** A key, controller or mouse took over: hide the layer and let go of everything. */
  sleep(): void {
    if (!this.active) return;
    this.active = false; this.releaseAll(); this.layout();
  }

  /** Each frame: what the game is showing, so the right controls are up and in the right place. */
  update(h: TouchHud): void {
    const changed = h.mode !== this.hud.mode || h.rect.w !== this.hud.rect.w || h.rect.h !== this.hud.rect.h || h.rect.x !== this.hud.rect.x;
    if (h.mode !== this.mode) { this.releaseAll(); this.mode = h.mode; }
    this.hud = h;
    if (changed) this.layout();
    if (!this.active) return;
    const vis = (id: ButtonId, on: boolean) => { const b = this.buttons.get(id)!; const d = on ? '' : 'none'; if (b.style.display !== d) b.style.display = d; };
    const play = this.mode === 'play';
    vis('bomb', play); vis('active', play); vis('map', play); vis('pause', play);
    vis('consumable', play && (h.consumables ?? 0) > 0);
    vis('swap', play && (h.consumables ?? 0) > 1);
    vis('drop', play && (h.charms ?? 0) > 0);
    vis('back', this.mode === 'menu' && !h.noBack);
    if (play) {
      const bomb = this.buttons.get('bomb')!; bomb.classList.toggle('empty', (h.bombs ?? 0) <= 0);
      this.setLabel('bomb', `Bomb${(h.bombs ?? 0) > 0 ? ' ' + h.bombs : ''}`);
      const act = this.buttons.get('active')!;
      act.classList.toggle('ready', !!h.hasActive && !!h.activeReady);
      this.setIcon('active', h.activeIcon ?? null, 'Use');
      this.setIcon('consumable', h.consumableIcon ?? null, 'Page');
    }
    const showHint = this.mode === 'menu' && !!h.noBack && isIPhone() && !standalone() && !recall('lm-touch-hint');
    const hd = showHint ? 'block' : 'none';
    if (this.hint.style.display !== hd) this.hint.style.display = hd;
    const portrait = window.innerHeight > window.innerWidth * 1.05;
    const r = portrait ? 'block' : 'none';
    if (this.rotate.style.display !== r) this.rotate.style.display = r;
  }
  /** Whether the phone is held upright (the game asks to be turned, and stays paused). */
  portrait(): boolean { return this.active && window.innerHeight > window.innerWidth * 1.05; }

  /** Presses consumed by one simulation step. */
  endStep(): void { this.pressed.clear(); }
  takeMenu(): MenuKey[] { const q = this.menu.splice(0); return q; }
  takeTap(): { x: number; y: number } | null { const t = this.tap; this.tap = null; return t; }
  takeWheel(): number { const w = this.wheel; this.wheel = 0; return w; }

  private setLabel(id: ButtonId, s: string): void { const l = this.buttons.get(id)!.querySelector('.label')!; if (l.textContent !== s) l.textContent = s; }
  private setIcon(id: ButtonId, icon: HTMLCanvasElement | null, fallback: string): void {
    const b = this.buttons.get(id)!;
    let url = '';
    if (icon) { url = this.icons.get(icon) ?? ''; if (!url) { url = `url(${icon.toDataURL()})`; this.icons.set(icon, url); } }
    if (b.style.backgroundImage !== url) b.style.backgroundImage = url;
    b.classList.toggle('icon', !!url);
    this.setLabel(id, url ? '' : fallback);
  }

  /** Put the buttons on the game's picture: the right edge for actions, the top for map and pause. */
  private layout(): void {
    const show = this.active && this.mode !== 'off';
    this.root.style.display = show ? 'block' : 'none';
    if (!show) return;
    const g = this.hud.rect, vw = window.innerWidth, vh = window.innerHeight;
    // thumb-sized, but never so large on a small phone that they cover the room
    const u = clampN(Math.min(vw, vh) * 0.13, 44, 64);
    this.root.style.setProperty('--u', `${u}px`);
    // a little above the bottom edge, so the HUD's pocket items in that corner stay readable
    const right = Math.min(vw - 10, g.x + g.w - 10), bottom = Math.min(vh - 10, g.y + g.h - 10) - u * 0.5;
    const place = (id: ButtonId, cx: number, cy: number) => { const b = this.buttons.get(id)!; b.style.left = `${cx}px`; b.style.top = `${cy}px`; };
    // the action cluster in the bottom-right corner, like a controller's face buttons
    place('bomb', right - u * 0.62, bottom - u * 0.62);
    place('active', right - u * 1.95, bottom - u * 0.5);
    place('consumable', right - u * 0.55, bottom - u * 1.95);
    place('swap', right - u * 1.55, bottom - u * 1.6);
    place('drop', right - u * 0.5, bottom - u * 3.05);
    // map and pause at the top, left of the minimap
    const top = Math.max(8, g.y + 8) + u * 0.22;
    place('pause', g.x + g.w * 0.79, top);
    place('map', g.x + g.w * 0.79 - u * 1.25, top);
    place('back', Math.max(10, g.x + 8) + u * 0.75, top);
  }

  private hitButton(x: number, y: number): ButtonId | null {
    for (const [id, b] of this.buttons) {
      if (b.style.display === 'none') continue;
      const r = b.getBoundingClientRect();
      // a little bigger than it looks: thumbs land off-centre
      const pad = 6;
      if (x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad) return id;
    }
    return null;
  }

  private down(e: PointerEvent): void {
    // a mouse on a touchscreen laptop takes over: the layer goes and the click lands on the game
    if (e.pointerType === 'mouse') { this.sleep(); return; }
    e.preventDefault();
    this.wake();
    try { this.root.setPointerCapture(e.pointerId); } catch { /* not every browser */ }
    const x = e.clientX, y = e.clientY;
    if (this.hint.style.display !== 'none' && this.hint.contains(e.target as Node)) { this.hint.style.display = 'none'; store('lm-touch-hint', '1'); return; }
    const b = this.hitButton(x, y);
    if (b) { this.buttonTouch.set(e.pointerId, b); this.press(b, true); return; }
    if (this.mode === 'menu') { this.menuTouch = { id: e.pointerId, x0: x, y0: y, x, y, t0: performance.now(), scrolled: 0, swiped: false }; return; }
    if (this.mode !== 'play') return;
    // left part of the screen moves, the rest aims
    const split = this.hud.rect.x + this.hud.rect.w * 0.42;
    if (x < split && !this.moveStick) { this.moveStick = { id: e.pointerId, ox: x, oy: y, x, y }; this.drawStick(this.moveStick, this.moveEls); }
    else if (x >= split && !this.aimStick) { this.aimStick = { id: e.pointerId, ox: x, oy: y, x, y }; this.drawStick(this.aimStick, this.aimEls); }
    else if (!this.moveStick) { this.moveStick = { id: e.pointerId, ox: x, oy: y, x, y }; this.drawStick(this.moveStick, this.moveEls); }
  }

  private moveEv(e: PointerEvent): void {
    if (e.pointerType === 'mouse' && e.buttons === 0) return;
    e.preventDefault();
    const x = e.clientX, y = e.clientY;
    const mt = this.menuTouch;
    if (mt && mt.id === e.pointerId) {
      mt.x = x; mt.y = y;
      // a drag scrolls a step at a time; a quick sideways swipe turns the page
      const step = 18, dy = y - mt.y0 - mt.scrolled * step;
      if (Math.abs(dy) >= step) { const n = Math.trunc(dy / step); this.wheel -= n; mt.scrolled += n; }
      const dx = x - mt.x0;
      if (!mt.swiped && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(y - mt.y0) * 1.6) { this.menu.push(dx < 0 ? 'right' : 'left'); mt.swiped = true; }
      return;
    }
    for (const [s, els] of [[this.moveStick, this.moveEls], [this.aimStick, this.aimEls]] as [Stick | null, [HTMLDivElement, HTMLDivElement]][]) {
      if (!s || s.id !== e.pointerId) continue;
      s.x = x; s.y = y;
      // a thumb that drags past the edge pulls the stick along behind it
      const dx = x - s.ox, dy = y - s.oy, l = Math.hypot(dx, dy);
      if (l > STICK_R * 1.25) { const k = (l - STICK_R * 1.25) / l; s.ox += dx * k; s.oy += dy * k; }
      this.drawStick(s, els);
    }
    this.readSticks();
  }

  private up(e: PointerEvent): void {
    e.preventDefault();
    const b = this.buttonTouch.get(e.pointerId);
    if (b) { this.buttonTouch.delete(e.pointerId); this.press(b, false); return; }
    const mt = this.menuTouch;
    if (mt && mt.id === e.pointerId) {
      this.menuTouch = null;
      // a tap (not a drag or swipe) is a click where it landed
      if (!mt.swiped && mt.scrolled === 0 && Math.hypot(mt.x - mt.x0, mt.y - mt.y0) < 16 && performance.now() - mt.t0 < 700) this.tap = { x: mt.x0, y: mt.y0 };
      return;
    }
    if (this.moveStick?.id === e.pointerId) { this.moveStick = null; this.drawStick(null, this.moveEls); }
    if (this.aimStick?.id === e.pointerId) { this.aimStick = null; this.drawStick(null, this.aimEls); }
    this.readSticks();
  }

  private press(b: ButtonId, on: boolean): void {
    const el = this.buttons.get(b)!; el.classList.toggle('down', on);
    if (b === 'back') { if (on) this.menu.push('back'); return; }
    const a = b as Action;
    if (on) { this.held.add(a); this.pressed.add(a); navigator.vibrate?.(8); } else this.held.delete(a);
  }

  private readSticks(): void {
    const m = this.moveStick;
    if (m) {
      const dx = m.x - m.ox, dy = m.y - m.oy, l = Math.hypot(dx, dy);
      // analog: a small push walks, a full push runs
      const k = l < DEAD ? 0 : Math.min(1, (l - DEAD) / (STICK_R - DEAD));
      this.move = l > 0 ? { x: (dx / l) * k, y: (dy / l) * k } : { x: 0, y: 0 };
    } else this.move = { x: 0, y: 0 };
    const a = this.aimStick;
    if (a) {
      const dx = a.x - a.ox, dy = a.y - a.oy, l = Math.hypot(dx, dy);
      this.aim = l < AIM_DEAD ? null : { x: dx / l, y: dy / l };
    } else this.aim = null;
  }

  private drawStick(s: Stick | null, [base, knob]: [HTMLDivElement, HTMLDivElement]): void {
    if (!s) { base.style.display = 'none'; return; }
    base.style.display = 'block';
    base.style.left = `${s.ox}px`; base.style.top = `${s.oy}px`;
    const dx = s.x - s.ox, dy = s.y - s.oy, l = Math.hypot(dx, dy), k = l > STICK_R ? STICK_R / l : 1;
    knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
  }

  private releaseAll(): void {
    this.moveStick = null; this.aimStick = null; this.menuTouch = null;
    this.drawStick(null, this.moveEls); this.drawStick(null, this.aimEls);
    this.move = { x: 0, y: 0 }; this.aim = null;
    this.held.clear(); this.pressed.clear(); this.buttonTouch.clear();
    for (const b of this.buttons.values()) b.classList.remove('down');
  }
}

/** Opened from the home screen (no browser bars), where a phone gives the page the whole screen. */
function standalone(): boolean {
  return (navigator as any).standalone === true || matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: standalone)').matches;
}
function isIPhone(): boolean { return /iPhone|iPod/.test(navigator.userAgent); }
function store(k: string, v: string): void { try { localStorage.setItem(k, v); } catch { /* private mode */ } }
function recall(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } }
function div(parent: HTMLElement, cls: string): HTMLDivElement { const d = document.createElement('div'); d.className = cls; parent.appendChild(d); return d; }
function clampN(v: number, a: number, b: number): number { return Math.max(a, Math.min(b, v)); }

let styled = false;
function injectStyle(): void {
  if (styled) return; styled = true;
  const s = document.createElement('style');
  s.textContent = `
#touch { position: fixed; inset: 0; z-index: 5; display: none; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; --u: 52px; }
#touch .stick { position: absolute; display: none; width: calc(var(--u) * 2); height: calc(var(--u) * 2); margin: calc(var(--u) * -1) 0 0 calc(var(--u) * -1);
  border-radius: 50%; border: 2px solid rgba(232,218,198,0.32); background: radial-gradient(circle, rgba(20,12,16,0.18), rgba(20,12,16,0.34)); pointer-events: none; }
#touch .stick .knob { position: absolute; left: 50%; top: 50%; width: calc(var(--u) * 0.86); height: calc(var(--u) * 0.86); margin: calc(var(--u) * -0.43) 0 0 calc(var(--u) * -0.43);
  border-radius: 50%; background: rgba(232,218,198,0.42); box-shadow: 0 0 0 2px rgba(20,12,16,0.35); }
#touch .stick.aim { border-color: rgba(240,170,120,0.4); }
#touch .stick.aim .knob { background: rgba(240,170,120,0.5); }
#touch .btn { position: absolute; width: var(--u); height: var(--u); margin: calc(var(--u) * -0.5) 0 0 calc(var(--u) * -0.5); border-radius: 50%;
  background: rgba(20,12,16,0.46) center / 62% no-repeat; border: 2px solid rgba(232,218,198,0.42); display: flex; align-items: center; justify-content: center;
  image-rendering: pixelated; transition: transform 60ms; }
#touch .btn .label { font: 600 calc(var(--u) * 0.27)/1 'Barlow Condensed', sans-serif; color: rgba(244,234,216,0.92); letter-spacing: 0.04em; text-align: center; pointer-events: none; }
#touch .btn.big { width: calc(var(--u) * 1.16); height: calc(var(--u) * 1.16); margin: calc(var(--u) * -0.58) 0 0 calc(var(--u) * -0.58); }
#touch .btn.small { width: calc(var(--u) * 0.78); height: calc(var(--u) * 0.78); margin: calc(var(--u) * -0.39) 0 0 calc(var(--u) * -0.39); }
#touch .btn.small .label { font-size: calc(var(--u) * 0.22); }
#touch .btn.pill { width: calc(var(--u) * 1.05); height: calc(var(--u) * 0.6); margin: calc(var(--u) * -0.3) 0 0 calc(var(--u) * -0.525); border-radius: calc(var(--u) * 0.3); }
#touch .btn.down { transform: scale(0.9); background-color: rgba(240,170,120,0.42); }
#touch .btn.empty { opacity: 0.45; }
#touch .btn.ready { border-color: rgba(255,214,120,0.95); box-shadow: 0 0 10px rgba(255,200,90,0.6); }
#touch .hint { position: fixed; left: 50%; bottom: calc(env(safe-area-inset-bottom, 0px) + 10px); transform: translateX(-50%); display: none; max-width: 86vw;
  padding: 8px 14px; border-radius: 10px; background: rgba(230,218,189,0.95); color: #2a1e18; font: 600 15px/1.35 'Barlow Condensed', sans-serif; text-align: center; box-shadow: 0 2px 10px rgba(0,0,0,0.5); }
#touch .hint b { margin-right: 4px; }
#touch .hint u { margin-left: 8px; color: #8a2a2a; }
#touch .hint .share { display: inline-block; width: 12px; height: 14px; vertical-align: -2px; border: 2px solid #2a1e18; border-top: none; border-radius: 0 0 2px 2px; position: relative; margin: 0 2px; }
#touch .hint .share::before { content: ''; position: absolute; left: 50%; top: -6px; width: 2px; height: 11px; background: #2a1e18; transform: translateX(-50%); }
#touch .rotate { position: fixed; inset: 0; display: none; background: #07050a; color: #e8dac6; align-items: center; justify-content: center; text-align: center;
  font: 600 18px/1.4 'Barlow Condensed', sans-serif; z-index: 6; }
#touch .rotate > div { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 80%; }
#touch .rotate b { display: block; font-size: 24px; margin-bottom: 6px; }
`;
  document.head.appendChild(s);
}
