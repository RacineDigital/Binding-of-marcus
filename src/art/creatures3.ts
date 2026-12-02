// Painted sprites for the Floor V–VII creatures added in 3.19: the Depths (Knucklebones, Bone Mason,
// Charnel Heap), the Chapel (Votives, Cantor, Verger) and the Hollow (the Blank, the Faceless, the
// Flicker). Same shaded painter as creatures2.ts. Every one faces right; the game mirrors them.
import { frames, ramp, PixelArt } from './creature';
import type { SpriteSet } from '../enemies/enemy';
const TAU = Math.PI * 2;
const wave = (f: number, n: number, ph = 0) => Math.sin((f / n) * TAU + ph);
const BONE = '#e2d8c0', BONE_D = '#a89c80', BONE_L = '#f6eedc';

/** A bone: a shaft with knobbed ends. */
function bone(p: PixelArt, x0: number, y0: number, x1: number, y1: number, th = 1): void {
  p.tube(x0, y0, x1, y1, th, ramp(BONE));
  p.ellipse(x0, y0, th + 0.6, th + 0.6, BONE_L); p.ellipse(x1, y1, th + 0.6, th + 0.6, BONE);
}
/** A little skull facing right: dome, two sockets, a row of teeth. */
function skull(p: PixelArt, cx: number, cy: number, r: number, eyes = '#1a1410', glow?: string): void {
  p.ball(cx, cy, r, r * 0.9, ramp(BONE), { dither: 0.3 });
  p.rect(cx - r * 0.55, cy + r * 0.45, r * 1.2, r * 0.6, BONE_D);
  const er = Math.max(0.8, r * 0.28);
  p.ellipse(cx - r * 0.15, cy + 0.2, er, er * 1.1, eyes); p.ellipse(cx + r * 0.5, cy + 0.2, er * 0.85, er, eyes);
  if (glow) { p.set(cx - r * 0.15, cy + 0.2, glow); p.set(cx + r * 0.5, cy + 0.2, glow); }
  for (let i = 0; i < Math.max(2, Math.round(r)); i++) p.set(cx - r * 0.45 + i * 1.2, cy + r * 0.7, i % 2 ? BONE_L : '#3a2e22');
}

// ------------------------------------------------------------------ Knucklebones (swarm)
// A bony hand crawling on its fingertips. It rattles before every hop.
function knuckles(p: PixelArt, f: number, n: number, mode: 'crawl' | 'rattle' | 'hop' = 'crawl'): void {
  const st = wave(f, n), shake = mode === 'rattle' ? (f % 2 ? 0.7 : -0.7) : 0, curl = mode === 'hop' ? (f ? 0.2 : 1) : 0.55;
  const by = 5 + (mode === 'hop' ? -1.5 * (1 - f) : Math.abs(st) * 0.4);
  // four fingers, two joints each, reaching down to the floor (they alternate as it crawls)
  for (let i = 0; i < 4; i++) {
    const x = 4 + i * 2.6 + shake, ph = (i % 2 ? 1 : -1) * st * (mode === 'crawl' ? 1 : 0);
    const kx = x + 1.5 + curl, ky = by + 2.2, tx = x + 0.5 + ph * 1.2 + curl * 0.8, ty = 10;
    bone(p, x, by + 0.5, kx, ky, 0.55); bone(p, kx, ky, tx, ty, 0.5);
  }
  // the thumb, off the back
  bone(p, 3 + shake, by + 1, 1 + shake, by + 3.5, 0.55); bone(p, 1 + shake, by + 3.5, 1.5 + shake, 10, 0.45);
  // the palm: a knuckled bony back
  p.ball(7.5 + shake, by, 5, 2.6, ramp(BONE), { dither: 0.3 });
  for (let i = 0; i < 4; i++) p.set(5 + i * 2.4 + shake, by - 1.5, BONE_L);
  for (let i = 0; i < 3; i++) p.set(6.2 + i * 2.4 + shake, by + 0.5, BONE_D);
  // a wrist stump with a little marrow
  p.ellipse(2 + shake, by - 0.5, 1.3, 1.6, '#c8a088'); p.set(2 + shake, by - 0.5, '#8a3a32');
}

// ------------------------------------------------------------------ Bone Mason (environment)
// A hunched skeleton in a leather apron, a trowel in one hand and a bucket of grey mortar in the
// other. It raises its trowel high, then strikes the floor and a wall of bones grows there.
function bonemason(p: PixelArt, f: number, n: number, build = 0): void {
  const st = wave(f, n), bob = build ? 0 : Math.abs(st) * 0.6, lean = build ? 1.5 : 0;
  // legs: thin bones, stepping
  const lx = build ? 0 : st * 2;
  bone(p, 9, 18 - bob, 8 + lx, 25, 0.7); bone(p, 12, 18 - bob, 13 - lx, 25, 0.7);
  p.ellipse(8 + lx, 25.5, 1.6, 0.7, BONE_D); p.ellipse(13 - lx, 25.5, 1.6, 0.7, BONE_D);
  // ribcage under a leather apron
  p.ball(10.5 + lean * 0.5, 13 - bob, 4.5, 5, ramp('#6a4a32'), { dither: 0.4 });
  for (let i = 0; i < 3; i++) p.line(7 + lean * 0.5, 10.5 + i * 2 - bob, 14 + lean * 0.5, 10.5 + i * 2 - bob, i === 0 ? BONE_L : BONE);
  p.rect(7.5 + lean * 0.5, 14 - bob, 6.5, 4.5, '#5a3a26'); p.line(7.5 + lean * 0.5, 14 - bob, 14 + lean * 0.5, 14 - bob, '#8a6a4a');
  // the mortar bucket in the back hand
  bone(p, 8, 11 - bob, 5, 15 - bob, 0.55);
  p.rect(2, 15 - bob, 5, 5, '#6a6a72'); p.line(2, 15 - bob, 6, 15 - bob, '#9a9aa4'); p.ellipse(4.5, 15.5 - bob, 2, 0.8, '#b8b4aa');
  p.line(2, 14 - bob, 4.5, 12.5 - bob, '#4a4a52'); p.line(4.5, 12.5 - bob, 7, 14 - bob, '#4a4a52');
  // the trowel hand: carried low, raised high, or striking down
  const [hx, hy, tx, ty] = build === 1 ? [16, 3, 18, -1] : build === 2 ? [17, 18, 20, 21] : [15, 14 - bob, 18, 15 - bob];
  bone(p, 13 + lean * 0.5, 10.5 - bob, hx, hy, 0.55);
  p.line(hx, hy, tx, ty, '#5a3a22');
  p.poly(build === 1 ? [tx - 1, ty, tx + 2, ty - 3, tx + 2.5, ty + 0.5] : [tx - 0.5, ty - 1, tx + 3.5, ty, tx - 0.5, ty + 1.5], '#c8ccd4');
  // the skull, hunched forward, one socket lit
  skull(p, 11 + lean, 6 - bob + (build === 2 ? 1 : 0), 3.6, '#120c0a');
  p.set(12.6 + lean, 6.2 - bob + (build === 2 ? 1 : 0), build ? '#ffd870' : '#c8a040');
  // a mason's cap
  p.ellipse(10.5 + lean, 3.2 - bob + (build === 2 ? 1 : 0), 4, 1.3, '#3a3a44'); p.line(13 + lean, 3.6 - bob + (build === 2 ? 1 : 0), 15.5 + lean, 3.8 - bob + (build === 2 ? 1 : 0), '#2a2a32');
}
// ------------------------------------------------------------------ Charnel Heap (heavy)
// A lumbering mound of bones and skulls with one great skull on top. It rears up before it slams.
function charnel(p: PixelArt, f: number, n: number, mode: 'walk' | 'rear' | 'slam' = 'walk'): void {
  const st = wave(f, n), rear = mode === 'rear' ? 1 + f * 0.3 : 0, slam = mode === 'slam' ? 1 : 0;
  const h = 14 + rear * 4 - slam * 4, w = 13 + slam * 2.5, cy = 26 - h / 2 - 1;
  // the heap: a dome of packed bones and rags
  p.ball(15, cy, w, h / 2 + 1, ramp('#7a6e5a'), { dither: 0.7 });
  const bones: [number, number, number, number][] = [[4, 22, 12, 20], [16, 23, 26, 21], [7, 17, 15, 19], [17, 16, 25, 18], [10, 24, 20, 25], [6, 20, 3, 25], [24, 20, 27, 25]];
  bones.forEach(([a, b, c, d], i) => bone(p, a + (i % 2 ? st : -st) * 0.4, b - rear * 1.5 + slam * 1.5, c + (i % 2 ? st : -st) * 0.4, d - rear * 1.5 + slam * 1.5, 0.8));
  // ribs curving out of the sides like arms
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const bx = 15 + s * (8 + i * 1.5), by = cy - 2 + i * 3;
    p.line(bx, by, bx + s * (3 + rear * 2), by + 3 - rear * 3 + slam * 2, BONE); p.set(bx + s * (3 + rear * 2), by + 3 - rear * 3 + slam * 2, BONE_L);
  }
  // little skulls packed into the mound
  skull(p, 8, cy + 3, 2.2); skull(p, 21, cy + 4, 2.4); skull(p, 13, cy + 6, 1.8);
  // the great skull on top: jaw open when it rears, eyes burning green
  const sy = cy - h / 2 - 1 - rear * 1.5 + slam * 2, sx = 16;
  p.ball(sx, sy, 6, 5.2, ramp(BONE), { dither: 0.3 });
  p.ellipse(sx - 1, sy + 0.5, 1.8, 2, '#0c0a08'); p.ellipse(sx + 3, sy + 0.5, 1.5, 1.8, '#0c0a08');
  const eye = rear ? '#d8ff60' : '#8ad040';
  p.set(sx - 1, sy + 0.5, eye); p.set(sx + 3, sy + 0.5, eye);
  const jaw = rear ? 3 : slam ? 0.5 : 1;
  p.rect(sx - 3.5, sy + 3.5, 7.5, jaw, '#1a0e0a');
  for (let i = 0; i < 4; i++) { p.set(sx - 3 + i * 2, sy + 3.5, BONE_L); p.set(sx - 2 + i * 2, sy + 3.5 + jaw, BONE_D); }
  p.line(sx - 4, sy - 3, sx - 1, sy - 4.5, BONE_L);
}

// ------------------------------------------------------------------ Votive (swarm)
// A little red glass votive cup with a flame. It flares white-hot before it darts.
function votive(p: PixelArt, f: number, n: number, flare = 0): void {
  const fl = wave(f, n), glass = ramp('#a82a32');
  p.ball(4.5, 9, 3.6, 2.8, glass, { dither: 0.3 });
  p.line(1.5, 7, 7.5, 7, '#e86a70'); p.set(2, 9, '#f4a0a0');
  p.ellipse(4.5, 6.8, 2.6, 0.8, '#efe2c8');
  // the flame: a teardrop with a hot core
  const fh = 4 + flare * 2 + fl * 0.6, sway = fl * 0.5;
  p.poly([2.8, 6.5, 6.2, 6.5, 4.5 + sway, 6.5 - fh], flare ? '#fff2b0' : '#ffb040');
  p.ellipse(4.5, 5.5, 1.2 + flare * 0.5, 1.4, flare ? '#ffffff' : '#ffe080');
  if (flare) { p.set(4.5 + sway, 6.5 - fh - 1, '#fff8e0'); p.set(1.5, 4, '#ffe8a0'); p.set(7.5, 4.5, '#ffe8a0'); }
}

// ------------------------------------------------------------------ Cantor (support)
// A tall singer in a white surplice over red, a hymnal held open. It lifts the book and sings, and a
// halo of light settles on every other creature near it.
function cantor(p: PixelArt, f: number, n: number, sing = 0): void {
  const sw = wave(f, n) * 0.6, robe = ramp('#8a1e26'), white = ramp('#ece6d8');
  p.poly([3, 27, 6, 12, 13, 12, 16, 27, 12, 26 + sw, 7, 27 - sw], robe[1]);
  p.ball(9.5, 19, 5.5, 8, robe, { dither: 0.5 });
  // the surplice, a white over-gown to the knees, with lace at the hem
  p.poly([5, 22, 7, 11, 12, 11, 14, 22], white[2]); p.shadeV(5, 11, 9, 11, white, 0.4);
  for (let x = 5; x < 14; x += 2) p.set(x, 22, '#d8cfbe');
  // arms and the hymnal: held at the chest, or lifted high while it sings
  const by = sing ? 8 : 15, bx = sing ? 14 : 13;
  p.tube(11, 13, bx - 1, by + 1.5, 1, white);
  p.rect(bx - 3, by - 1, 6, 4, '#3a1a12'); p.rect(bx - 2.5, by - 1.5, 2.5, 3.5, '#f0e8d0'); p.rect(bx + 0.2, by - 1.5, 2.5, 3.5, '#e6dcc0');
  p.line(bx - 2, by, bx - 0.8, by, '#7a6a5a'); p.line(bx + 0.7, by + 0.6, bx + 2, by + 0.6, '#7a6a5a');
  // a red shoulder cape over the surplice, so the head stands out from the white
  p.ball(9.5, 11.8, 5, 2.4, robe, { dither: 0.3 }); p.line(5, 12.5, 14, 12.5, '#5a1218');
  // the head: shaved, ruddy, eyes shut, the mouth a round O when it sings
  p.ball(9.5, 6.8, 3.4, 3.8, ramp('#d8a890'));
  p.line(8, 6.3, 9, 6.3, '#3a1a14'); p.line(10.6, 6.3, 11.6, 6.3, '#3a1a14');
  if (sing) { p.ellipse(10.5, 8.8, 1.2, 1.4 + (f % 2) * 0.4, '#2a0808'); } else p.line(9.6, 8.8, 11, 8.8, '#7a4038');
  // a stiff white collar and a red skullcap
  p.ellipse(9.5, 10.4, 2.6, 0.8, '#f4f0e6'); p.ellipse(9.5, 3.6, 3, 1.3, '#a82030');
  if (sing) for (let i = 0; i < 2; i++) { const nx = 15 + i * 3, ny = 3 - ((f + i) % 3); p.set(nx, ny, '#ffe08a'); p.set(nx, ny - 1, '#ffe08a'); p.set(nx + 1, ny - 2, '#ffe08a'); }
}

// ------------------------------------------------------------------ Verger (melee)
// A gaunt church verger in a black gown, carrying a long brass candle-lighter like a staff. It raises
// the staff overhead, then sweeps it round in front of it.
function verger(p: PixelArt, f: number, n: number, mode: 'walk' | 'raise' | 'sweep' = 'walk'): void {
  const st = wave(f, n), gown = ramp('#262230');
  const stride = mode === 'walk' ? st : 0;
  // a long gown, swinging with the stride
  p.poly([4, 28, 7, 9, 13, 9, 17, 28, 12, 27 + stride, 8, 28 - stride], gown[1]);
  p.ball(10, 18, 5, 9.5, gown, { dither: 0.5 });
  p.line(10, 10, 10 + stride * 0.6, 27, '#3a3448');
  p.ellipse(7 + stride * 1.5, 28, 1.8, 0.8, '#0c0a10'); p.ellipse(13 - stride * 1.5, 28, 1.8, 0.8, '#0c0a10');
  // the staff: carried upright, raised overhead, or swept out level in front
  const brass = '#d0a040', dark = '#6a4a1a';
  if (mode === 'raise') {
    p.line(4, 2, 19, -1 + 3, brass); p.line(4, 3, 19, 2 + 0.5, dark);
    p.ellipse(19.5, 1.5, 1.2, 1.2, '#ffe090'); p.tube(12, 11, 13, 3.5, 0.9, ramp('#e6d6c4'));
  } else if (mode === 'sweep') {
    p.line(9, 15, 21, 18 + f, brass); p.line(9, 16, 21, 19 + f, dark);
    p.ellipse(21.5, 18.5 + f, 1.4, 1.4, '#ffe090'); p.tube(12, 11, 13, 15, 0.9, ramp('#e6d6c4'));
    p.set(22, 17 + f, '#ffffff');
  } else {
    p.line(15, 2, 15, 27, brass); p.line(16, 3, 16, 27, dark);
    p.ellipse(15, 1.5, 1.2, 1.4, '#c8a040'); p.set(15, 0.5, '#ffd870');
    p.tube(12, 11, 14.5, 15, 0.9, ramp('#e6d6c4'));
  }
  // a long pale face, hollow-cheeked, a white collar band
  p.ball(10, 6, 2.8, 3.8, ramp('#d8ccc0'));
  p.line(9, 5.4, 9.8, 5.4, '#2a2028'); p.line(11.2, 5.4, 12, 5.4, '#2a2028');
  if (mode !== 'walk') { p.set(9.4, 5.6, '#ff4a3a'); p.set(11.6, 5.6, '#ff4a3a'); }
  p.line(10, 8.6, 11.5, 8.6, '#6a5a5a');
  p.rect(8.5, 9.5, 3, 1.4, '#f0ece4');
  p.ellipse(10, 2.8, 2.8, 1.1, '#141018');
}

// ------------------------------------------------------------------ The Blank (zoning)
// A white figure with its face rubbed out, eraser crumbs falling off it. It shivers, and a patch of
// floor goes blank under it.
function blank(p: PixelArt, f: number, n: number, shiver = 0): void {
  const fl = wave(f, n), jx = shiver ? (f % 2 ? 0.8 : -0.8) : 0, white = ramp('#e8ecf0');
  // a ragged pale body tapering to wisps
  p.poly([3 + jx, 9, 15 + jx, 9, 16 + jx, 17, 13 + jx, 19 + fl, 10 + jx, 17, 7 + jx, 20 - fl, 3 + jx, 17], white[2]);
  p.ball(9 + jx, 10, 6, 6.5, white, { dither: 0.4 });
  // the face: smudged away in rubbing strokes, a faint ghost of eyes still there
  for (let i = 0; i < 4; i++) p.line(5 + jx, 6 + i * 1.6, 13 + jx, 5 + i * 1.6, i % 2 ? '#c4c8d0' : '#d8dce2');
  p.set(7 + jx, 8, '#a8acb6'); p.set(11 + jx, 8, '#a8acb6');
  if (shiver) { p.set(7 + jx, 8, '#4a4e5a'); p.set(11 + jx, 8, '#4a4e5a'); }
  // eraser crumbs drifting off
  for (let i = 0; i < 4; i++) p.set(3 + ((i * 5 + f * 2) % 13), 20 - ((i * 3 + f) % 4), '#d07a8a');
  // two thin arms hanging, a little pink rubber end in one hand
  p.line(3 + jx, 11, 2 + jx, 15 + fl * 0.5, '#d8dce2'); p.line(15 + jx, 11, 16 + jx, 15 - fl * 0.5, '#d8dce2');
  p.rect(15 + jx, 15 - fl * 0.5, 2, 2, '#e88a9a');
}

// ------------------------------------------------------------------ The Faceless (heavy)
// A tall figure in a long grey coat, its head a smooth blank oval. Now and then a face flickers into
// the blank: two eyes and a screaming mouth, in static. Only then does it really hurt.
function faceless(p: PixelArt, f: number, n: number, face = 0): void {
  const st = wave(f, n), coat = ramp('#4a4e58');
  // the long coat, its hem stirring
  p.poly([4, 32, 7, 12, 17, 12, 20, 32, 16, 31 + st * 0.6, 12, 32 - st * 0.6, 8, 31 + st * 0.6], coat[1]);
  p.ball(12, 21, 7, 10, coat, { dither: 0.5 });
  p.line(12, 13, 12, 31, '#2a2c34'); for (let y = 15; y < 30; y += 4) p.set(13, y, '#8a8e98');
  // long arms, hands hanging past the knees
  p.tube(6, 14, 4.5, 25 + st * 0.5, 1.3, coat); p.tube(18, 14, 19.5, 25 - st * 0.5, 1.3, coat);
  p.ellipse(4.5, 26.5 + st * 0.5, 1.4, 1.8, '#c8c0c0'); p.ellipse(19.5, 26.5 - st * 0.5, 1.4, 1.8, '#c8c0c0');
  // the head: a smooth pale oval on a long neck
  p.tube(12, 13, 12, 9, 1.4, ramp('#c8c0c0'));
  p.ball(12, 6, 4.5, 5.5, ramp('#d8d2cc'), { dither: 0.2 });
  if (face) {
    // a face in static: scanlines, black eyes and a wide screaming mouth
    for (let y = 2; y < 11; y += 2) for (let x = 8; x < 17; x++) if ((x + y + f) % 3 === 0) p.paint(x, y, '#9a949a');
    p.ellipse(10.3, 5, 1.2, 1.6, '#0a0a0e'); p.ellipse(13.7, 5, 1.2, 1.6, '#0a0a0e');
    p.set(10.3, 5, '#ff3a4a'); p.set(13.7, 5, '#ff3a4a');
    p.ellipse(12, 8.6, 1.8, 1.4 + face * 0.6, '#1a0408');
  } else p.line(10, 4, 14, 4, '#e8e2dc');
}

// ------------------------------------------------------------------ The Flicker (support)
// A wisp of television static with one scanline eye. It threads static to the creatures near it, and
// when you fire at one of them, the static jerks it aside.
function flicker(p: PixelArt, f: number, n: number, jolt = 0): void {
  const r = 4.2 + wave(f, n) * 0.4;
  for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) {
    const d = Math.hypot(x, y * 1.1);
    if (d > r + ((x * 7 + y * 13 + f * 5) % 3) * 0.6) continue;
    const k = (x * 31 + y * 17 + f * 11) % 7;
    p.set(6 + x, 6 + y, k < 2 ? '#f0f4ff' : k < 4 ? '#9aa0b8' : k < 6 ? '#5a6078' : '#2a2e44');
  }
  // one eye: a bright scanline across the middle
  p.line(3, 6, 9, 6, jolt ? '#ffffff' : '#a8f0ff'); p.set(6, 6, jolt ? '#ff4a6a' : '#ffffff');
  if (jolt) { p.set(1, 3, '#a8f0ff'); p.set(11, 9, '#a8f0ff'); p.set(10, 2, '#ffffff'); }
}

export function sprites3(id: string): SpriteSet {
  switch (id) {
    case 'knuckles': return { crawl: frames(16, 11, 4, (p, f, n) => knuckles(p, f, n)), rattle: frames(16, 11, 2, (p, f, n) => knuckles(p, f, n, 'rattle')), hop: frames(16, 11, 2, (p, f, n) => knuckles(p, f, n, 'hop')) };
    case 'bonemason': return { walk: frames(22, 27, 4, (p, f, n) => bonemason(p, f, n)), raise: frames(22, 27, 1, (p, f, n) => bonemason(p, f, n, 1)), strike: frames(22, 27, 1, (p, f, n) => bonemason(p, f, n, 2)) };
    case 'charnel': return { walk: frames(31, 28, 4, (p, f, n) => charnel(p, f, n)), rear: frames(31, 28, 2, (p, f, n) => charnel(p, f, n, 'rear')), slam: frames(31, 28, 1, (p, f, n) => charnel(p, f, n, 'slam')) };
    case 'votive': return { idle: frames(9, 12, 4, (p, f, n) => votive(p, f, n)), flare: frames(9, 12, 2, (p, f, n) => votive(p, f, n, 1)) };
    case 'cantor': return { idle: frames(19, 28, 4, (p, f, n) => cantor(p, f, n)), sing: frames(19, 28, 3, (p, f, n) => cantor(p, f, n, 1)) };
    case 'verger': return { walk: frames(24, 29, 4, (p, f, n) => verger(p, f, n)), raise: frames(24, 29, 1, (p, f, n) => verger(p, f, n, 'raise')), sweep: frames(24, 29, 2, (p, f, n) => verger(p, f, n, 'sweep')) };
    case 'blank': return { idle: frames(19, 22, 4, (p, f, n) => blank(p, f, n)), shiver: frames(19, 22, 2, (p, f, n) => blank(p, f, n, 1)) };
    case 'faceless': return { idle: frames(24, 33, 4, (p, f, n) => faceless(p, f, n)), face: frames(24, 33, 3, (p, f, n) => faceless(p, f, n, (f + 1) / n)) };
    case 'flicker': return { idle: frames(13, 13, 4, (p, f, n) => flicker(p, f, n)), jolt: frames(13, 13, 2, (p, f, n) => flicker(p, f, n, 1)) };
  }
  throw new Error('no painted sprites for ' + id);
}
