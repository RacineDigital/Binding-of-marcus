// Floor VII creatures added in 3.19, each filling a role the Hollow lacked:
//   the Blank (zoning: erases patches of floor; your shots vanish in them and you wade through them),
//   the Faceless (heavy: shrugs off shots until a face flickers into its blank head), the Flicker
//   (support: threads static to the creatures near it and jerks them aside from your shots).
import type { EnemyDef, Enemy } from './enemy';
import { sprites3 } from '../art/creatures3';
import { chase, keepDistance, buzz, ringShot } from './ai';
import { angleTo, dist2 } from '../core/math';
import { Team } from '../projectiles/projectiles';
import type { World } from '../game/world';

// ------------------------------------------------------------------ The Blank (zoning)
// A white figure with its face rubbed out. Every few seconds it shivers (the tell) and the floor under
// it goes blank: inside a blank patch your shots are erased and you wade slowly. At most three patches
// at once; they fade after a while, and all at once when it dies. Answer: don't fight from inside a
// patch; shoot round them, and take the Blank down to wipe the floor clean.
export interface BlankPatch { x: number; y: number; r: number; t: number; life: number }
const blank: EnemyDef = {
  id: 'blank', name: 'The Blank', desc: 'Its face is rubbed out. It shivers and the floor under it goes blank: your shots vanish in a blank patch and you wade slowly through it.',
  hp: 20, r: 7, speed: 18, flying: true, role: 'special', cost: 1.8, hitY: 12, gore: '#e8ecf0', goreDecal: '#b8bcc8', cast: { max: 2 },
  sprites: () => sprites3('blank'),
  init(e) { e.anim = 'idle'; e.cd = 2 + Math.random(); e.data.patches = []; },
  update(e, w, dt) {
    e.z = 5 + Math.sin(e.t * 2) * 1.5;
    const patches = e.data.patches as BlankPatch[];
    for (let i = patches.length - 1; i >= 0; i--) { const q = patches[i]; q.t += dt; if (q.t > q.life) patches.splice(i, 1); }
    blankEffect(w, patches);
    if (e.state === 'idle') {
      keepDistance(e, w, 50, 120, e.def.speed * e.spd(), dt); e.setAnim('idle'); e.animate(dt, 5);
      e.cd -= dt;
      if (e.cd <= 0) { e.setState('shiver'); e.setAnim('shiver'); w.audio.play('stitch', { x: e.x, vol: 0.35, pitch: 0.6 }); }
    } else if (e.state === 'shiver') {
      e.animate(dt, 16);
      if (e.st > 0.6) {
        if (patches.length >= 3) patches.shift();
        patches.push({ x: e.x, y: e.y, r: 28, t: 0, life: 6 });
        w.fx.burst(e.x, e.y, 4, 10, '#f0f2f6', 50, 0.5, 1, 0);
        e.setState('idle'); e.cd = 3.4 + Math.random();
      }
    }
  },
  onDeath(e, w) {
    for (const q of (e.data.patches ?? []) as BlankPatch[]) w.fx.burst(q.x, q.y, 6, 8, '#f0f2f6', 40, 0.5, 1, 0);
    e.data.patches = [];
  },
};
/** Inside a patch: the player wades, and the player's own shots are erased. */
function blankEffect(w: World, patches: BlankPatch[]): void {
  if (!patches.length) return;
  const pl = w.player, inside = (x: number, y: number) => patches.some((q) => q.t > 0.2 && dist2(x, y, q.x, q.y) < q.r * q.r);
  if (!pl.dead && !pl.flight && inside(pl.x, pl.y)) pl.mire = Math.max(pl.mire, 0.12);
  for (const p of w.proj.list) if (p.active && p.team === Team.Player && inside(p.x, p.y)) { w.fx.burst(p.x, p.y - p.z, 2, 3, '#ffffff', 30, 0.3, 1, 0); w.proj.kill(p); }
}

// ------------------------------------------------------------------ The Faceless (heavy)
// A tall figure in a grey coat with a smooth blank oval for a head. Shots barely mark it. Every few
// seconds static crawls over the blank (the tell) and a face comes through: it screams a slow ring of
// shots, and while the face shows it takes nearly double. Answer: dodge the ring, then unload.
const faceless: EnemyDef = {
  id: 'faceless', name: 'The Faceless', desc: 'A tall figure with a blank oval for a head. Shots barely mark it until a face flickers through the static; then it screams, and it can be hurt.',
  hp: 50, r: 9, speed: 22, role: 'heavy', cost: 2.6, hitY: 22, mass: 5, gore: '#4a4e58', goreDecal: '#1a1c22', contact: 1, cast: { max: 1 },
  sprites: () => sprites3('faceless'),
  init(e) { e.anim = 'idle'; e.cd = 2.5 + Math.random(); },
  update(e, w, dt) {
    e.flip = w.player.x < e.x;
    if (e.state === 'idle') {
      chase(e, w, e.def.speed * e.spd(), dt); e.setAnim('idle'); e.animate(dt, 4);
      e.cd -= dt;
      if (e.cd <= 0) { e.setState('face'); e.setAnim('face'); e.frame = 0; w.audio.play('zap', { x: e.x, vol: 0.35, pitch: 0.6 }); }
    } else if (e.state === 'face') {
      // the face comes through over half a second, screams, then holds a while
      e.frame = Math.min(2, Math.floor(e.st / 0.18));
      if (e.st > 0.5 && !e.data.screamed) {
        e.data.screamed = true;
        ringShot(e, w, 10, 70, Math.random(), { r: 3.6, shape: 'dark' });
        w.audio.play('bossRoar', { x: e.x, vol: 0.35, pitch: 1.8 }); w.shake(2);
      }
      if (e.st > 1.9) { e.data.screamed = false; e.setState('idle'); e.cd = 3 + Math.random(); }
    }
  },
  onHurt(e, _w, dmg) { return e.state === 'face' && e.st > 0.35 ? dmg * 1.75 : dmg * 0.45; },
};

// ------------------------------------------------------------------ The Flicker (support)
// A wisp of television static. It threads static to the two creatures nearest it; when one of your
// shots is about to hit one of them, the static jerks that creature aside (a creature can only be
// jerked every 1.5 seconds). It never protects itself. Answer: kill the Flicker first.
const LINK_R = 130;
const flicker: EnemyDef = {
  id: 'flicker', name: 'The Flicker', desc: 'A wisp of static threaded to the creatures near it. When your shot is about to land on one, the static jerks it aside. It can\'t save itself.',
  hp: 9, r: 5, speed: 60, flying: true, role: 'special', cost: 1.5, hitY: 12, gore: '#9aa0b8', goreDecal: '#2a2e44', cast: { max: 1, company: 2 },
  sprites: () => sprites3('flicker'),
  init(e) { e.anim = 'idle'; e.data.links = []; },
  update(e, w, dt) {
    e.z = 8;
    // hover near its friends, away from you
    const others = w.enemies.filter((x) => x !== e && !x.dead && !x.isBoss && !x.friendly && x.spawnT <= 0 && x.def.id !== 'flicker');
    const links = others.sort((a, b) => dist2(a.x, a.y, e.x, e.y) - dist2(b.x, b.y, e.x, e.y)).slice(0, 2).filter((x) => dist2(x.x, x.y, e.x, e.y) < LINK_R * LINK_R);
    e.data.links = links;
    if (others.length) {
      const cx = others.reduce((s, x) => s + x.x, 0) / others.length, cy = others.reduce((s, x) => s + x.y, 0) / others.length;
      const away = angleTo(w.player.x, w.player.y, cx, cy);
      chase(e, w, e.def.speed * e.spd(), dt, cx + Math.cos(away) * 34, cy + Math.sin(away) * 26);
    } else buzz(e, w, e.def.speed * e.spd(), dt);
    if (e.state === 'jolt') { e.animate(dt, 16); if (e.st > 0.25) { e.setState('idle'); e.setAnim('idle'); } } else e.animate(dt, 10);
    for (const x of links) {
      x.data.blinkCd = (x.data.blinkCd ?? 0) - dt;
      if (x.data.blinkCd > 0) continue;
      const shot = threat(w, x);
      if (!shot) continue;
      // jerk it aside, at right angles to the shot
      const side = (Math.random() < 0.5 ? 1 : -1), a = Math.atan2(shot.vy, shot.vx) + side * Math.PI / 2;
      const fx = x.x, fy = x.y;
      x.move(w, Math.cos(a) * 24, Math.sin(a) * 24);
      x.data.blinkCd = 1.5;
      w.fx.burst(fx, fy - x.hitY, 4, 4, '#a8f0ff', 50, 0.25, 1, 0); w.fx.burst(x.x, x.y - x.hitY, 4, 4, '#f0f4ff', 50, 0.25, 1, 0);
      w.audio.play('zap', { x: x.x, vol: 0.3, pitch: 1.8 });
      e.setState('jolt'); e.setAnim('jolt');
    }
  },
};
/** A player shot about to land on x: close, and moving toward it. */
function threat(w: World, x: Enemy): { vx: number; vy: number } | null {
  for (const p of w.proj.list) {
    if (!p.active || p.team !== Team.Player) continue;
    // the same points the hit test compares: the shot as drawn, the creature's body
    const dx = x.x - p.x, dy = (x.y - x.hitY - x.z) - (p.y - p.z);
    if (dx * dx + dy * dy > 34 * 34) continue;
    if (dx * p.vx + dy * p.vy <= 0) continue;
    return { vx: p.vx, vy: p.vy };
  }
  return null;
}

export const HOLLOW2_ENEMIES: EnemyDef[] = [blank, faceless, flicker];
