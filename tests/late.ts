// Floor V–VII creatures added in 3.19, in a real browser, stepped frame by frame (part of
// npm run test:e2e): each one's tell, behaviour and counterplay works as its description says.
//   npx tsx tests/late.ts
import { chromium } from 'playwright-core';
import { CHROME } from './browser';
const base = process.env.BASE_URL || 'http://localhost:5173/';
(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base); await page.waitForTimeout(2500);
  const r: any = await page.evaluate(`(async () => {
    const d = window.__bomDebug, g = d.game;
    g.menus.stack = []; g.newRun('marcus', 'LATE19');
    await new Promise((res) => setTimeout(res, 2500));
    window.requestAnimationFrame = () => 0;
    await new Promise((res) => setTimeout(res, 100));
    const w = d.world, pl = w.player, inp = g.input, out = {};
    inp.moveVector = () => ({ x: 0, y: 0 }); inp.aimVector = () => null;
    const step = (n = 1) => { for (let i = 0; i < n; i++) { g.step(1 / 60); inp.endStep(); } };
    const c = w.room.center();
    const clear = () => { for (const e of w.enemies) e.dead = true; w.enemies = []; w.proj.clear(); w.pickups = []; w.creep = []; w.telegraphs.length = 0; w.room.grid.fill(0); w.room.cleared = false; w.lockdown = true; w.roomTime = 5; pl.mire = 0; };
    const spawn = (id, dx = 0, dy = -40) => { const e = d.spawn(id, c.x + dx, c.y + dy); e.spawnT = 0; return e; };
    const hit = (e, n = 10) => { const hp = e.hp; w.damageEnemy(e, n, { ang: 0, knock: 0, source: 'shot' }); return +(hp - e.hp).toFixed(2); };
    // count hits on the player without letting them hurt
    let hurts = 0; const realHurt = w.hurtPlayer.bind(w); w.hurtPlayer = (n, by) => { hurts++; return false; };
    // a plain player shot: from (x, y), flying at ang
    const fire = (x, y, ang, spd = 260) => w.proj.player(w, pl.prof, x, y, 6, ang, 3.5, spd, 400, 1);

    // Knucklebones: rattles first, then hops at where you stood; one shot breaks it
    clear(); pl.x = c.x + 60; pl.y = c.y; const K = spawn('knuckles', -40, 0); K.cd = 0.01;
    let rattled = false, hopped = false, startD = Math.hypot(pl.x - K.x, pl.y - K.y);
    for (let i = 0; i < 60; i++) { step(1); if (K.state === 'rattle') rattled = true; if (K.state === 'hop' && rattled) hopped = true; if (hopped && K.state === 'idle') break; }
    out.kRattle = rattled; out.kHop = hopped; out.kCloser = Math.hypot(pl.x - K.x, pl.y - K.y) < startD - 20; out.kOneShot = (hit(K, 5), K.dead || K.hp <= 0);

    // Bone Mason: marks the floor, then builds a wall of bones between you and it; walls stop shots and fall when it dies
    clear(); pl.x = c.x + 130; pl.y = c.y; const Ma = spawn('bonemason', -110, 0); const Fr = spawn('gravedigger', -120, 30); Fr.cd = 99; Ma.cd = 0.01;
    let marked = false; for (let i = 0; i < 120; i++) { step(1); if (Ma.state === 'mark' && w.telegraphs.length >= 2) marked = true; if (Ma.state === 'strike') break; }
    const walls = (Ma.data.walls || []).slice();
    out.masonMarks = marked; out.masonWalls = walls.length;
    out.wallsBetween = walls.every(([cc, rr]) => { const p = w.room.cellCenter(cc, rr); return p.x > Ma.x && p.x < pl.x; });
    out.wallsBlock = walls.length > 0 && walls.every(([cc, rr]) => w.obstacleBlocksShot(cc, rr));
    w.killEnemy(Ma); step(2);
    out.wallsFall = walls.every(([cc, rr]) => w.room.at(cc, rr) === 0);

    // Charnel Heap: rears (a ring shows) before it slams; the slam hits inside the ring; slumped it takes more; it sheds hands
    clear(); pl.x = c.x + 30; pl.y = c.y; const H = spawn('charnel', 0, 0); H.cd = 0.01; H.hp = H.maxHp = 1000;
    hurts = 0; let reared = false, ringShown = false;
    for (let i = 0; i < 90; i++) { step(1); if (H.state === 'rear') { reared = true; if (w.telegraphs.some((t) => t.r >= 30)) ringShown = true; } if (H.state === 'slump') break; }
    out.heapRear = reared && ringShown; out.heapSlamHit = hurts > 0;
    const slumpDmg = hit(H, 10); for (let i = 0; i < 80 && H.state !== 'idle'; i++) step(1); const normalDmg = hit(H, 10);
    out.heapSlump = slumpDmg; out.heapNormal = normalDmg;
    H.hp = H.maxHp * 0.7; hit(H, H.maxHp * 0.1); const hands1 = w.enemies.filter((e) => e.def.id === 'knuckles' && !e.dead).length;
    hit(H, H.maxHp * 0.3); const hands2 = w.enemies.filter((e) => e.def.id === 'knuckles' && !e.dead).length;
    out.heapSheds = [hands1, hands2];

    // Votives: flare before they dart, and only one of a flock darts at a time
    clear(); pl.x = c.x + 70; pl.y = c.y; const V = [spawn('votive', -40, -10), spawn('votive', -40, 10), spawn('votive', -50, 0)]; V.forEach((v) => (v.cd = 0.01));
    let flared = false, dartAfterFlare = false, maxBusy = 0;
    for (let i = 0; i < 120; i++) { step(1); const busy = V.filter((v) => v.state === 'flare' || v.state === 'dart').length; maxBusy = Math.max(maxBusy, busy); if (V.some((v) => v.state === 'flare')) flared = true; if (flared && V.some((v) => v.state === 'dart')) dartAfterFlare = true; }
    out.votiveFlare = flared && dartAfterFlare; out.votiveOneAtATime = maxBusy <= 1;

    // Cantor: sings a halo onto the others; a halo stops one hit then breaks; its death takes the halos away
    clear(); pl.x = c.x + 150; pl.y = c.y; const Ca = spawn('cantor', -60, 0); const A1 = spawn('valvehead', -20, -20), A2 = spawn('valvehead', -20, 20); A1.hp = A1.maxHp = A2.hp = A2.maxHp = 1e5; Ca.cd = 0.01;
    let sang = false; for (let i = 0; i < 120; i++) { step(1); if (Ca.state === 'sing') sang = true; if (sang && Ca.state === 'idle') break; }
    out.cantorSang = sang; out.halos = [!!A1.data.halo, !!A2.data.halo];
    out.haloStops = hit(A1, 10); out.haloBreaks = !A1.data.halo && hit(A1, 10) === 10;
    w.killEnemy(Ca); out.halosFade = !A2.data.halo;

    // Verger: raises its staff with the arc on the floor before it sweeps; the sweep hits in front, not behind
    clear(); pl.x = c.x + 30; pl.y = c.y; const Vg = spawn('verger', 0, 0); Vg.cd = 0.01; hurts = 0;
    let arcShown = false; for (let i = 0; i < 90; i++) { step(1); if (Vg.state === 'raise' && Vg.data.sweep) arcShown = true; if (Vg.state === 'recover') break; }
    out.vergerArc = arcShown; out.vergerHitFront = hurts > 0;
    // behind it as it swings: safe
    for (let i = 0; i < 120 && Vg.state !== 'idle'; i++) step(1);
    pl.x = c.x + 30; pl.y = c.y; Vg.x = c.x; Vg.y = c.y; Vg.cd = 0.01; hurts = 0;
    for (let i = 0; i < 90; i++) { step(1); if (Vg.state === 'raise' && Vg.st < 0.05) { pl.x = Vg.x - 30; pl.y = Vg.y; } if (Vg.state === 'recover') break; }
    out.vergerSafeBehind = hurts === 0;

    // The Blank: shivers, then the floor goes blank: your shots vanish in it and you wade; its death wipes the floor
    clear(); pl.x = c.x + 60; pl.y = c.y; const B = spawn('blank', 0, 0); B.cd = 0.01;
    let shivered = false; for (let i = 0; i < 60; i++) { step(1); if (B.state === 'shiver') shivered = true; if (shivered && B.state === 'idle') break; }
    const P = B.data.patches[0];
    out.blankShiver = shivered; out.blankPatch = !!P;
    step(20);
    pl.x = P.x; pl.y = P.y; step(2); out.blankWade = pl.mire > 0;
    pl.x = c.x + 100; pl.y = c.y + 80;
    const s1 = fire(P.x - 60, P.y, 0, 200); step(30); out.blankErases = !!s1 && !s1.active;
    w.killEnemy(B); out.blankWiped = !(B.data.patches || []).length;

    // The Faceless: barely hurt until its face shows; the face screams a ring
    clear(); pl.x = c.x + 100; pl.y = c.y; const F = spawn('faceless', 0, 0); F.hp = F.maxHp = 1e5; F.cd = 99;
    out.facelessBlank = hit(F, 10); F.cd = 0.01;
    let rang = false; const n0 = w.proj.count(); for (let i = 0; i < 50; i++) { step(1); if (w.proj.count() >= n0 + 8) rang = true; if (F.state === 'face' && F.st > 0.95) break; }
    out.facelessRing = rang; out.facelessFace = hit(F, 10);

    // The Flicker: jerks a linked creature out of the way of your shot, but not itself
    clear(); pl.x = c.x - 120; pl.y = c.y; const Fl = spawn('flicker', 40, -30); const T = spawn('valvehead', 20, 0); T.hp = T.maxHp = 1e5; T.cd = 99;
    step(5);
    out.flickerLinks = (Fl.data.links || []).includes(T);
    const tx0 = T.x, ty0 = T.y;
    fire(T.x - 40, T.y - T.hitY * 0.5 + 6, 0); step(12);
    out.flickerJerks = Math.hypot(T.x - tx0, T.y - ty0) > 10;
    Fl.freeze = 10; const fh = Fl.hp; fire(Fl.x - 40, Fl.y - Fl.hitY - Fl.z + 6, 0); step(15);
    out.flickerSelf = Fl.hp < fh || Fl.dead;

    w.hurtPlayer = realHurt;
    clear(); pl.x = c.x; pl.y = c.y + 80; pl.iframes = 1e9;
    for (const [id, dx, dy] of [['knuckles', -80, -40], ['knuckles', -70, -30], ['bonemason', 80, -50], ['charnel', -40, 20], ['votive', 60, 10], ['votive', 70, 0], ['cantor', 100, -10], ['verger', 0, -30], ['blank', -100, 0], ['faceless', 40, -60], ['flicker', 20, -20], ['gravedigger', -20, -60]]) spawn(id, dx, dy);
    const t0 = performance.now(); step(600); out.msPerStep = +((performance.now() - t0) / 600).toFixed(3);
    return out;
  })()`);
  let fails = 0;
  const ok = (c: boolean, m: string) => { console.log(c ? '  ok  ' : '  FAIL', m); if (!c) fails++; };
  ok(r.kRattle && r.kHop, 'Knucklebones rattles before it hops');
  ok(r.kCloser, 'and the hop carries it toward you');
  ok(r.kOneShot, 'one shot breaks it');
  ok(r.masonMarks, 'Bone Mason marks the floor first');
  ok(r.masonWalls >= 2, `then raises a wall (${r.masonWalls} cells)`);
  ok(r.wallsBetween, 'between itself and you');
  ok(r.wallsBlock, 'the wall stops shots');
  ok(r.wallsFall, 'and falls when the Mason dies');
  ok(r.heapRear, 'Charnel Heap rears, with its reach ringed on the floor');
  ok(r.heapSlamHit, 'the slam hits you inside the ring');
  ok(r.heapSlump === 15 && r.heapNormal === 10, `slumped it takes half again (${r.heapSlump} vs ${r.heapNormal})`);
  ok(r.heapSheds[0] >= 1 && r.heapSheds[1] >= 2, `it sheds a crawling hand at 2/3 and 1/3 health (${r.heapSheds})`);
  ok(r.votiveFlare, 'a Votive flares before it darts');
  ok(r.votiveOneAtATime, 'and only one of a flock darts at a time');
  ok(r.cantorSang && r.halos[0] && r.halos[1], 'the Cantor sings a halo onto the creatures near it');
  ok(r.haloStops === 0, `a halo stops one hit (${r.haloStops})`);
  ok(r.haloBreaks, 'then breaks');
  ok(r.halosFade, "the Cantor's death takes its halos away");
  ok(r.vergerArc, 'the Verger shows the arc of its sweep first');
  ok(r.vergerHitFront, 'the sweep hits you in front of it');
  ok(r.vergerSafeBehind, 'but not behind it');
  ok(r.blankShiver && r.blankPatch, 'the Blank shivers, then the floor goes blank');
  ok(r.blankWade, 'you wade slowly through a blank patch');
  ok(r.blankErases, 'your shots vanish in it');
  ok(r.blankWiped, 'and its death wipes the floor clean');
  ok(r.facelessBlank === 4.5, `the Faceless barely takes a shot (${r.facelessBlank})`);
  ok(r.facelessRing, 'its face screams a ring of shots');
  ok(r.facelessFace === 17.5, `while the face shows it takes nearly double (${r.facelessFace})`);
  ok(r.flickerLinks, 'the Flicker threads static to a creature near it');
  ok(r.flickerJerks, 'and jerks it out of the way of your shot');
  ok(r.flickerSelf, 'but it cannot save itself');
  ok(r.msPerStep < 4, `a crowded room steps in ${r.msPerStep} ms`);
  ok(errors.length === 0, 'no page errors ' + errors.slice(0, 3).join('; '));
  await browser.close();
  if (fails) { console.log(fails + ' late-floor checks failed'); process.exit(1); }
  console.log('all late-floor checks passed');
})();
