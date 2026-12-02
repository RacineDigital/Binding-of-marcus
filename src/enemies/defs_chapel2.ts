// Floor VI creatures added in 3.19, each filling a role the Chapel lacked:
//   Votives (swarm: little candle flames that flock, flare white, then dart), Cantor (support: sings
//   a halo onto every creature near it, and a halo stops one hit), Verger (melee: raises its staff,
//   then sweeps an arc in front of it).
import type { EnemyDef, Enemy } from './enemy';
import { sprites3 } from '../art/creatures3';
import { chase, keepDistance, distToPlayer } from './ai';
import { angleTo, angleDiff, clamp, dist2 } from '../core/math';

// ------------------------------------------------------------------ Votives (swarm)
// Votive candles that drift after you in a loose flock. One at a time they flare white (the tell),
// then dart straight at where you were. Answer: one hit snuffs one; sidestep the dart.
const votive: EnemyDef = {
  id: 'votive', name: 'Votive', desc: 'Little candle flames that drift after you in a flock. One flares white, then darts at where you stood. One hit snuffs it.',
  hp: 3, r: 4, speed: 40, flying: true, role: 'swarm', cost: 0.3, hitY: 9, gore: '#ffb040', goreDecal: '#5a2a1a', contact: 1, light: [16, '#ffb050'],
  sprites: () => sprites3('votive'),
  init(e) { e.anim = 'idle'; e.cd = 1.5 + Math.random() * 2; e.data.ph = Math.random() * 6.28; },
  update(e, w, dt) {
    e.z = 6 + Math.sin(e.t * 3 + e.data.ph) * 1.5;
    if (e.state === 'idle') {
      // drift after you, keeping a little apart from the rest of the flock
      let ax = 0, ay = 0;
      for (const o of w.enemies) if (o !== e && !o.dead && o.def.id === 'votive') { const d2 = dist2(o.x, o.y, e.x, e.y); if (d2 < 18 * 18 && d2 > 0.01) { const d = Math.sqrt(d2); ax += (e.x - o.x) / d; ay += (e.y - o.y) / d; } }
      chase(e, w, e.def.speed * e.spd(), dt);
      e.move(w, ax * 30 * dt + Math.cos(e.t * 2 + e.data.ph) * 10 * dt, ay * 30 * dt + Math.sin(e.t * 2.3 + e.data.ph) * 10 * dt);
      e.setAnim('idle'); e.animate(dt, 10);
      e.cd -= dt;
      // only one of a flock flares at once, so each dart can be read
      const busy = w.enemies.some((o) => o !== e && !o.dead && o.def.id === 'votive' && (o.state === 'flare' || o.state === 'dart'));
      if (e.cd <= 0 && !busy && distToPlayer(e, w) < 140) { e.setState('flare'); e.setAnim('flare'); w.audio.play('fireSpit', { x: e.x, vol: 0.3, pitch: 1.6 }); }
    } else if (e.state === 'flare') {
      e.animate(dt, 14);
      if (e.st > 0.35) { const a = angleTo(e.x, e.y, w.player.x, w.player.y); e.data.dx = Math.cos(a); e.data.dy = Math.sin(a); e.setState('dart'); }
    } else if (e.state === 'dart') {
      const h = e.move(w, e.data.dx * 150 * e.spd() * dt, e.data.dy * 150 * e.spd() * dt);
      if (Math.random() < 0.5) w.fx.burst(e.x, e.y - e.z, 1, 1, '#ffd070', 0, 0.25, 1, 0);
      if (e.st > 0.38 || h.hx || h.hy) { e.setState('idle'); e.cd = 2.4 + Math.random() * 1.6; }
    }
  },
};

// ------------------------------------------------------------------ Cantor (support)
// A singer with a hymnal. It keeps behind the others; it lifts the book and sings (gold notes rise),
// and a halo settles on every other creature near it. A halo stops the next hit completely, then
// breaks. Its halos fade when it dies. Answer: silence the Cantor first; spray to strip halos.
const cantor: EnemyDef = {
  id: 'cantor', name: 'Cantor', desc: 'Lifts its hymnal and sings: a halo settles on every creature near it, and a halo stops one hit. Silence it and the halos fade.',
  hp: 18, r: 7, speed: 28, role: 'special', cost: 1.8, hitY: 16, gore: '#ece6d8', goreDecal: '#5a1a1e', cast: { max: 1, company: 2 },
  sprites: () => sprites3('cantor'),
  init(e) { e.anim = 'idle'; e.cd = 2 + Math.random(); },
  update(e, w, dt) {
    e.flip = w.player.x < e.x;
    if (e.state === 'idle') {
      keepDistance(e, w, 110, 170, e.def.speed * e.spd(), dt); e.setAnim('idle'); e.animate(dt, 4);
      e.cd -= dt;
      if (e.cd <= 0 && blessable(e, w).length) { e.setState('sing'); e.setAnim('sing'); w.audio.play('choir', { x: e.x, vol: 0.4 }); }
    } else if (e.state === 'sing') {
      e.animate(dt, 6);
      if (Math.random() < 0.3) w.fx.burst(e.x + 4, e.y - 26, 1, 1, '#ffe08a', 0, 0.8, 1, 0);
      if (e.st > 1) {
        for (const x of blessable(e, w)) { x.data.halo = e; w.fx.ring(x.x, x.y - x.hitY - 6, 2, 8, '#ffe08a', 0.3); }
        w.audio.play('chime', { x: e.x, vol: 0.4, pitch: 1.3 });
        e.setState('idle'); e.cd = 5 + Math.random();
      }
    }
  },
  onDeath(e, w) {
    for (const x of w.enemies) if (x.data.halo === e) { x.data.halo = null; w.fx.ring(x.x, x.y - x.hitY - 6, 2, 8, '#a89870', 0.2); }
  },
};
function blessable(e: Enemy, w: { enemies: Enemy[] }): Enemy[] {
  return w.enemies.filter((x) => x !== e && !x.dead && !x.isBoss && !x.friendly && x.spawnT <= 0 && !x.data.halo && x.def.id !== 'cantor' && dist2(x.x, x.y, e.x, e.y) < 120 * 120);
}

// ------------------------------------------------------------------ Verger (melee)
// A gaunt verger with a long brass candle-lighter. It stalks you; close in, it raises the staff (the
// arc it will sweep shows on the floor), then sweeps it round in front of it with a short lunge.
// Answer: back out of the arc, or get round behind it while it recovers.
export const SWEEP_R = 40, SWEEP_ARC = 1.2;
const verger: EnemyDef = {
  id: 'verger', name: 'Verger', desc: 'Stalks you with a long brass staff. It raises the staff (the arc shows on the floor), then sweeps it round in front of it.',
  hp: 26, r: 7, speed: 40, role: 'melee', cost: 1.6, hitY: 16, gore: '#2a2630', goreDecal: '#1a1620', contact: 1,
  sprites: () => sprites3('verger'),
  init(e) { e.anim = 'walk'; e.cd = 0.8; },
  update(e, w, dt) {
    if (e.state === 'idle') {
      chase(e, w, e.def.speed * e.spd(), dt); e.setAnim('walk'); e.animate(dt, 6); e.flip = w.player.x < e.x;
      e.cd -= dt;
      if (e.cd <= 0 && distToPlayer(e, w) < SWEEP_R + 6) {
        e.setState('raise'); e.setAnim('raise');
        e.data.sweep = { a: angleTo(e.x, e.y, w.player.x, w.player.y), r: SWEEP_R, arc: SWEEP_ARC, t: 0 };
        w.audio.play('swing', { x: e.x, vol: 0.3, pitch: 0.7 });
      }
    } else if (e.state === 'raise') {
      e.data.sweep.t = e.st;
      if (e.st > 0.5) {
        e.setState('sweep'); e.setAnim('sweep'); w.audio.play('swing', { x: e.x, vol: 0.55 });
        const s = e.data.sweep, pl = w.player, d = Math.hypot(pl.x - e.x, pl.y - e.y);
        if (d < s.r + pl.hitR && Math.abs(angleDiff(angleTo(e.x, e.y, pl.x, pl.y), s.a)) < s.arc) w.hurtPlayer(w.dmgScale(1), e.def.name);
        w.fx.burst(e.x + Math.cos(s.a) * 26, e.y + Math.sin(s.a) * 18 - 8, 3, 6, '#ffe090', 60, 0.25);
      }
    } else if (e.state === 'sweep') {
      const s = e.data.sweep;
      e.animate(dt, 10, false);
      if (e.st < 0.15) e.move(w, Math.cos(s.a) * 90 * dt, Math.sin(s.a) * 90 * dt);
      if (e.st > 0.25) { e.data.sweep = null; e.setState('recover'); }
    } else if (e.state === 'recover') {
      if (e.st > 0.6) { e.setState('idle'); e.cd = 1 + Math.random() * 0.5; }
    }
  },
};
void clamp;

export const CHAPEL2_ENEMIES: EnemyDef[] = [votive, cantor, verger];
