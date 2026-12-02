// Floor V creatures added in 3.19, each filling a role the Depths lacked:
//   Knucklebones (swarm: bony hands that rattle, then hop), Bone Mason (environment: raises walls of
//   bone between you and its friends), Charnel Heap (heavy: rears, slams, and sheds Knucklebones).
import type { EnemyDef, Enemy } from './enemy';
import { sprites3 } from '../art/creatures3';
import { chase, keepDistance, distToPlayer, ringShot } from './ai';
import { angleTo, clamp, dist2 } from '../core/math';
import { telegraph } from '../bosses/boss';
import { Ob } from '../rooms/room';
import { TILE } from '../core/constants';
import type { World } from '../game/world';

// ------------------------------------------------------------------ Knucklebones (swarm)
// A hand of bones crawling on its fingertips. Every second or so it stops and rattles (the tell), then
// hops at where you are. Answer: it can't turn mid-hop: step aside as it rattles; one shot breaks it.
const knuckles: EnemyDef = {
  id: 'knuckles', name: 'Knucklebones', desc: 'A bony hand that crawls on its fingertips. It rattles, then hops at where you stand. One shot breaks it.',
  hp: 4, r: 4, speed: 30, role: 'swarm', cost: 0.35, hitY: 5, gore: '#e2d8c0', goreDecal: '#6a5a44', contact: 1,
  sprites: () => sprites3('knuckles'),
  init(e) { e.anim = 'crawl'; e.cd = 0.5 + Math.random() * 1.2; },
  update(e, w, dt) {
    if (e.state === 'idle') {
      chase(e, w, e.def.speed * e.spd(), dt); e.setAnim('crawl'); e.animate(dt, 10);
      e.cd -= dt;
      if (e.cd <= 0 && distToPlayer(e, w) < 150) { e.setState('rattle'); e.setAnim('rattle'); w.audio.play('chitter', { x: e.x, vol: 0.35, pitch: 1.6 }); }
    } else if (e.state === 'rattle') {
      e.animate(dt, 18);
      if (e.st > 0.32) {
        const a = angleTo(e.x, e.y, w.player.x, w.player.y) + (Math.random() - 0.5) * 0.25;
        const d = clamp(Math.hypot(w.player.x - e.x, w.player.y - e.y), 24, 44);
        e.data.hvx = Math.cos(a) * d / 0.3; e.data.hvy = Math.sin(a) * d / 0.3;
        e.setState('hop'); e.setAnim('hop'); w.audio.play('hop', { x: e.x, vol: 0.35, pitch: 1.5 });
      }
    } else if (e.state === 'hop') {
      const k = clamp(e.st / 0.3, 0, 1);
      e.move(w, e.data.hvx * dt * e.spd(), e.data.hvy * dt * e.spd());
      e.z = Math.sin(k * Math.PI) * 8; e.frame = k < 0.5 ? 0 : 1;
      if (k >= 1) { e.z = 0; e.setState('idle'); e.cd = 0.8 + Math.random() * 0.7; e.sx = 1.25; e.sy = 0.8; }
    }
  },
};

// ------------------------------------------------------------------ Bone Mason (environment)
// A skeleton with a trowel and a bucket of mortar. It keeps behind its friends; now and then it marks
// three spots on the floor between you and them (dust rises there), raises its trowel, strikes, and
// a wall of bones grows on the marks. The walls stop your shots and theirs, and crumble when the
// Mason dies. Answer: kill the Mason, or shoot a way through (a wall breaks in a few shots).
const WALL_HP = 8, WALL_VAR = 4, MAX_WALL = 6;
const bonemason: EnemyDef = {
  id: 'bonemason', name: 'Bone Mason', desc: 'Marks the floor between you and its friends, then raises a wall of bones there. Its walls stop shots both ways and fall when it dies.',
  hp: 20, r: 7, speed: 30, role: 'special', cost: 1.7, hitY: 13, gore: '#e2d8c0', goreDecal: '#5a4a3a', cast: { max: 1, company: 1 },
  sprites: () => sprites3('bonemason'),
  init(e) { e.anim = 'walk'; e.cd = 1.8 + Math.random(); e.data.walls = []; },
  update(e, w, dt) {
    e.flip = w.player.x < e.x;
    if (e.state === 'idle') {
      keepDistance(e, w, 100, 170, e.def.speed * e.spd(), dt); e.setAnim('walk'); e.animate(dt, 5);
      e.cd -= dt;
      if (e.cd <= 0) {
        e.cd = 0.6;
        const live = liveWalls(e, w);
        const cells = live < MAX_WALL ? wallCells(e, w) : [];
        if (cells.length >= 2) {
          e.data.plan = cells; e.setState('mark'); e.setAnim('raise');
          for (const [c, r] of cells) { const p = w.room.cellCenter(c, r); telegraph(w, p.x, p.y + 2, 9, 0.85, '#c8b89a'); w.fx.smoke(p.x, p.y + 4, 2, 'rgba(170,150,120,', 3, 0.5); }
          w.audio.play('clang', { x: e.x, vol: 0.4, pitch: 1.5 });
        }
      }
    } else if (e.state === 'mark') {
      if (e.st > 0.85) {
        e.setAnim('strike'); e.setState('strike');
        // the cells may have been taken while it worked: only build where the floor is still clear
        for (const [c, r] of e.data.plan as [number, number][]) {
          if (w.room.at(c, r) !== Ob.None || !clearOfBodies(w, c, r, 9)) continue;
          w.room.setOb(c, r, Ob.Heap, WALL_HP, WALL_VAR); (e.data.walls as [number, number][]).push([c, r]);
          const p = w.room.cellCenter(c, r); w.fx.shards(p.x, p.y, 6, '#e2d8c0', 70); w.fx.smoke(p.x, p.y + 2, 3, 'rgba(150,140,120,', 5, 0.6);
        }
        w.obstacleDirty = true; w.shake(2); w.audio.play('rockBreak', { x: e.x, vol: 0.5, pitch: 0.8 });
      }
    } else if (e.state === 'strike') {
      if (e.st > 0.4) { e.setState('idle'); e.cd = 5 + Math.random() * 1.5; }
    }
  },
  onDeath(e, w) {
    // its walls fall with it
    for (const [c, r] of (e.data.walls ?? []) as [number, number][]) if (w.room.at(c, r) === Ob.Heap && w.room.gvar[w.room.idx(c, r)] === WALL_VAR) w.destroyObstacle(c, r, false);
    e.data.walls = [];
  },
};
function liveWalls(e: Enemy, w: World): number {
  e.data.walls = (e.data.walls as [number, number][]).filter(([c, r]) => w.room.at(c, r) === Ob.Heap);
  return e.data.walls.length;
}
/** Nothing standing on (or right beside) a cell: walls never grow on top of anyone. */
function clearOfBodies(w: World, c: number, r: number, pad: number): boolean {
  const p = w.room.cellCenter(c, r);
  if (dist2(p.x, p.y, w.player.x, w.player.y) < (TILE + pad) ** 2) return false;
  for (const x of w.enemies) if (!x.dead && x.mode !== 'fly' && dist2(p.x, p.y, x.x, x.y) < (TILE * 0.5 + x.r + pad * 0.3) ** 2) return false;
  return true;
}
/** Three cells across the line from the Mason to the player, nearer the Mason, clear of doors and bodies. */
function wallCells(e: Enemy, w: World): [number, number][] {
  const pl = w.player, room = w.room;
  const d = Math.hypot(pl.x - e.x, pl.y - e.y);
  if (d < TILE * 3.5) return [];
  const k = clamp((d - TILE * 2.2) / d, 0.3, 0.6), mx = e.x + (pl.x - e.x) * k, my = e.y + (pl.y - e.y) * k;
  const [c0, r0] = room.cellAt(mx, my);
  // across the line: a wall runs along whichever axis is more perpendicular to it
  const horiz = Math.abs(pl.x - e.x) < Math.abs(pl.y - e.y);
  const doors = room.doors.map((dd) => room.doorInner(dd.side, dd.slot));
  const out: [number, number][] = [];
  for (const o of [0, -1, 1]) {
    const c = horiz ? c0 + o : c0, r = horiz ? r0 : r0 + o;
    if (c < 1 || r < 1 || c >= room.cols - 1 || r >= room.rows - 1) continue;
    if (room.at(c, r) !== Ob.None) continue;
    // keep the door cross open: never within two cells of a doorway
    if (doors.some(([dc, dr]) => Math.abs(dc - c) + Math.abs(dr - r) <= 2)) continue;
    if (!clearOfBodies(w, c, r, 10)) continue;
    out.push([c, r]);
  }
  return out;
}

// ------------------------------------------------------------------ Charnel Heap (heavy)
// A lumbering mound of bones with one great skull on top. Close in, it rears up (a ring shows how far
// the slam reaches), then slams: anything in the ring is hit and a spray of bone chips flies out.
// Spent, it slumps open for a moment and takes more. Every third of its health it loses sheds a
// Knucklebones. Answer: back off when it rears, and punish the slump.
const charnel: EnemyDef = {
  id: 'charnel', name: 'Charnel Heap', desc: 'A heap of bones that rears up and slams the floor around it, then slumps open. It sheds crawling hands as it breaks apart.',
  hp: 46, r: 10, speed: 18, role: 'heavy', cost: 2.6, hitY: 14, mass: 6, gore: '#e2d8c0', goreDecal: '#5a4a3a', contact: 1, cast: { max: 1 },
  sprites: () => sprites3('charnel'),
  init(e) { e.anim = 'walk'; e.cd = 1.5; e.data.shed = 0; },
  update(e, w, dt) {
    e.flip = w.player.x < e.x;
    if (e.state === 'idle') {
      chase(e, w, e.def.speed * e.spd(), dt); e.setAnim('walk'); e.animate(dt, 4);
      e.cd -= dt;
      if (e.cd <= 0 && distToPlayer(e, w) < 62) { e.setState('rear'); e.setAnim('rear'); telegraph(w, e.x, e.y, 40, 0.65, '#e8d8a8'); w.audio.play('rumble', { x: e.x, vol: 0.5 }); }
    } else if (e.state === 'rear') {
      e.animate(dt, 6, false);
      if (e.st > 0.65) {
        e.setState('slump'); e.setAnim('slam');
        w.shake(4); w.audio.play('slam', { x: e.x });
        ringShot(e, w, w.run.floorIndex >= 5 ? 10 : 8, 105, Math.random(), { r: 3.4, shape: 'spore' });
        w.fx.burst(e.x, e.y, 4, 16, '#c8b8a0', 90, 0.5);
        if (dist2(e.x, e.y, w.player.x, w.player.y) < 40 * 40) w.hurtPlayer(w.dmgScale(1), e.def.name);
      }
    } else if (e.state === 'slump') {
      if (e.st > 0.9) { e.setState('idle'); e.cd = 2.2 + Math.random(); }
    }
  },
  onHurt(e, w, dmg) {
    // a crawling hand breaks off at two-thirds and one-third health
    const left = (e.hp - dmg) / e.maxHp, want = left < 0.34 ? 2 : left < 0.67 ? 1 : 0;
    while ((e.data.shed ?? 0) < want) {
      e.data.shed = (e.data.shed ?? 0) + 1;
      const k = w.spawnEnemy('knuckles', e.x + (Math.random() - 0.5) * 16, e.y + 6, true);
      if (k) { k.noDrop = true; k.spawnT = 0.25; }
      w.audio.play('chitter', { x: e.x, vol: 0.4 });
    }
    return e.state === 'slump' ? dmg * 1.5 : dmg;
  },
};

export const DEPTHS2_ENEMIES: EnemyDef[] = [knuckles, bonemason, charnel];
