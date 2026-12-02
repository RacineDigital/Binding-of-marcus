// Touch play in a real browser (npm run dev first), on an emulated phone held sideways: the first touch
// brings up the on-screen controls; the left stick walks, the right stick fires, the buttons drop a
// bomb, pause and resume; the menus take taps (a tap clicks, Back goes back); a key press hands control
// back to the keyboard; holding the phone upright pauses and asks for it to be turned.
//   npx tsx tests/touch.ts
import { chromium, Page, CDPSession } from 'playwright-core';
import * as os from 'os';
import * as path from 'path';
import { CHROME } from './browser';

const base = process.env.BASE_URL || 'http://localhost:5173/';
const SHOTS = process.env.SHOTS || os.tmpdir();
const D = 'window.__bomDebug';
let failures = 0;
const ok = (cond: unknown, msg: string) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) failures++; };
const ev = <T>(p: Page, js: string): Promise<T> => p.evaluate(js) as Promise<T>;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Pt = { x: number; y: number; id: number };
/** Raw multi-touch through the DevTools protocol, so the page sees real touch pointers (two at once if needed). */
async function touch(cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', pts: Pt[]): Promise<void> {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : pts.map((p) => ({ x: p.x, y: p.y, id: p.id, radiusX: 4, radiusY: 4, force: 1 })) });
}
async function tap(cdp: CDPSession, x: number, y: number): Promise<void> {
  await touch(cdp, 'touchStart', [{ x, y, id: 1 }]); await sleep(60); await touch(cdp, 'touchEnd', []); await sleep(120);
}
/** Where an on-screen button is (its centre), or null if it isn't showing. */
async function button(p: Page, id: string): Promise<{ x: number; y: number } | null> {
  return ev(p, `(() => { const b = document.querySelector('#touch .btn[data-id="${id}"]'); if (!b || b.style.display === 'none') return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
}

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(`try { localStorage.clear(); localStorage.setItem('lm-touch-hint', ''); } catch (e) {}`);
  await page.goto(base); await sleep(3000);
  const cdp = await ctx.newCDPSession(page);

  console.log('waking up');
  ok(await ev(p(), `getComputedStyle(document.getElementById('touch')).display === 'none'`), 'no touch controls before the screen is touched');
  await tap(cdp, 422, 200);
  ok(await ev(p(), `${D}.game.input.usingTouch`), 'the first touch switches touch controls on');
  ok(await ev(p(), `getComputedStyle(document.getElementById('touch')).display === 'block'`), 'the touch layer is showing');
  // the intro (a fresh save) goes on with a tap
  for (let i = 0; i < 3 && await ev(p(), `${D}.game.scene === 'menu' && !${D}.game.save.data.introSeen`); i++) await tap(cdp, 422, 200);
  ok(await ev(p(), `${D}.game.save.data.introSeen`), 'a tap moves the intro on');
  ok(await ev(p(), `(() => { const h = document.querySelector('#touch .hint'); return !!h && getComputedStyle(h).display !== 'none'; })()`), 'Safari on an iPhone suggests adding the game to the home screen');
  await page.screenshot({ path: path.join(SHOTS, 'touch-title.png') });

  console.log('playing');
  await ev(p(), `(() => { const g = ${D}.game; g.menus.stack = []; g.newRun('marcus', 'TOUCH'); })()`);
  await sleep(3500);
  await ev(p(), `${D}.god()`);
  ok(await ev(p(), `${D}.game.touch.mode === 'play'`), 'in a run the layer is in play mode');
  const bombBtn = await button(page, 'bomb'), pauseBtn = await button(page, 'pause'), mapBtn = await button(page, 'map');
  ok(bombBtn && pauseBtn && mapBtn, 'the bomb, pause and map buttons are up');
  ok(!(await button(page, 'consumable')) && !(await button(page, 'swap')), 'no page or swap button while there is nothing to use');
  ok(!(await button(page, 'back')), 'no Back button in play');
  // left stick: drag right from a point on the left of the screen
  const x0: number = await ev(p(), `${D}.world.player.x`);
  await touch(cdp, 'touchStart', [{ x: 160, y: 250, id: 1 }]); await sleep(50);
  for (let k = 1; k <= 6; k++) { await touch(cdp, 'touchMove', [{ x: 160 + k * 12, y: 250, id: 1 }]); await sleep(30); }
  await sleep(500);
  const moving: { x: number; y: number } = await ev(p(), `${D}.game.input.moveVector()`);
  await touch(cdp, 'touchEnd', []); await sleep(200);
  const x1: number = await ev(p(), `${D}.world.player.x`);
  ok(moving.x > 0.9 && Math.abs(moving.y) < 0.1, `the left stick reads as a full push right (${moving.x.toFixed(2)}, ${moving.y.toFixed(2)})`);
  ok(x1 - x0 > 20, `Marcus walked right (${(x1 - x0).toFixed(0)} px)`);
  ok(await ev(p(), `(() => { const v = ${D}.game.input.moveVector(); return v.x === 0 && v.y === 0; })()`), 'letting go stops');
  // both sticks at once: walk up while firing left
  await ev(p(), `${D}.world.proj.clear()`);
  await touch(cdp, 'touchStart', [{ x: 160, y: 250, id: 1 }, { x: 620, y: 220, id: 2 }]); await sleep(50);
  for (let k = 1; k <= 5; k++) { await touch(cdp, 'touchMove', [{ x: 160, y: 250 - k * 10, id: 1 }, { x: 620 - k * 12, y: 220, id: 2 }]); await sleep(30); }
  await sleep(400);
  const aim: { x: number; y: number } | null = await ev(p(), `${D}.game.input.aimVector()`);
  const shots: number = await ev(p(), `${D}.world.proj.count()`);
  const both: { x: number; y: number } = await ev(p(), `${D}.game.input.moveVector()`);
  await touch(cdp, 'touchEnd', []); await sleep(200);
  ok(!!aim && aim.x < -0.95, `the right stick aims left (${aim ? aim.x.toFixed(2) : 'none'})`);
  ok(shots > 0, `holding the right stick fires (${shots} shots in the air)`);
  ok(both.y < -0.9, 'the left stick keeps working while the right one fires');
  ok(await ev(p(), `${D}.game.input.aimVector() === null`), 'letting go of the right stick stops firing');
  // bomb button
  await ev(p(), `${D}.world.player.bombs = 2`); await sleep(100);
  const nb: number = await ev(p(), `${D}.world.bombs.length`);
  const bb = (await button(page, 'bomb'))!;
  await tap(cdp, bb.x, bb.y);
  ok(await ev(p(), `${D}.world.bombs.length`) as number > nb, 'the Bomb button drops a bomb');
  ok(await ev(p(), `${D}.world.player.bombs === 1`), 'and spends one');
  // pages show the page button; two show swap too
  await ev(p(), `(() => { const pl = ${D}.world.player; pl.consumableSlots = 2; pl.consumables = [{ kind: 'sweet', id: 'red' }, { kind: 'sweet', id: 'blue' }]; })()`); await sleep(150);
  ok(!!(await button(page, 'consumable')) && !!(await button(page, 'swap')), 'holding two pocket items shows Page and Swap');
  const sw = (await button(page, 'swap'))!;
  const first: string = await ev(p(), `${D}.world.player.consumables[0].id`);
  await tap(cdp, sw.x, sw.y);
  ok(await ev(p(), `${D}.world.player.consumables[0].id`) !== first, 'Swap turns the pocket');
  // the map shows while the button is held
  const mb = (await button(page, 'map'))!;
  await touch(cdp, 'touchStart', [{ x: mb.x, y: mb.y, id: 1 }]); await sleep(150);
  ok(await ev(p(), `${D}.world.hud.fullMap`), 'holding Map shows the map');
  await touch(cdp, 'touchEnd', []); await sleep(150);
  ok(!(await ev(p(), `${D}.world.hud.fullMap`)), 'letting go of Map hides it');
  await page.screenshot({ path: path.join(SHOTS, 'touch-play.png') });

  console.log('pausing and the menus');
  await tap(cdp, pauseBtn!.x, pauseBtn!.y);
  ok(await ev(p(), `${D}.game.paused`), 'the pause button pauses');
  ok(await ev(p(), `${D}.game.touch.mode === 'menu'`), 'paused, the layer is in menu mode');
  ok(!!(await button(page, 'back')), 'a Back button is up');
  await page.screenshot({ path: path.join(SHOTS, 'touch-pause.png') });
  // tap the pause menu's "Options" row (third item, at y = 82 + 2*19 in the 480x270 game)
  const at = async (gx: number, gy: number) => ev<{ x: number; y: number }>(page, `(() => { const r = ${D}.game.gameRect(); return { x: r.x + ${gx} * r.w / 480, y: r.y + ${gy} * r.h / 270 }; })()`);
  const opt = await at(100, 82 + 2 * 19 - 3);
  await tap(cdp, opt.x, opt.y); await sleep(200);
  ok(await ev(p(), `${D}.game.menus.stack.length === 1`), 'a tap on Options opens Options');
  // a drag scrolls Options
  await touch(cdp, 'touchStart', [{ x: 422, y: 300, id: 1 }]); await sleep(40);
  for (let k = 1; k <= 8; k++) { await touch(cdp, 'touchMove', [{ x: 422, y: 300 - k * 20, id: 1 }]); await sleep(25); }
  await touch(cdp, 'touchEnd', []); await sleep(200);
  ok(!(await ev(p(), `${D}.game.menus.stack.length === 0`)), 'dragging scrolls without leaving Options');
  const back = (await button(page, 'back'))!;
  await tap(cdp, back.x, back.y); await sleep(200);
  ok(await ev(p(), `${D}.game.menus.stack.length === 0 && ${D}.game.paused`), 'Back leaves Options for the pause menu');
  await tap(cdp, back.x, back.y); await sleep(250);
  ok(!(await ev(p(), `${D}.game.paused`)), 'Back on the pause menu resumes');
  // the confirm dialog takes taps (No, then the dialog closes without restarting)
  await tap(cdp, pauseBtn!.x, pauseBtn!.y); await sleep(250);
  const restart = await at(100, 82 + 3 * 19 - 3);
  await tap(cdp, restart.x, restart.y); await sleep(200);
  ok(await ev(p(), `${D}.game.menus.stack.length === 1`), 'Restart asks first');
  const no = await at(280, 161);
  const seed: string = await ev(p(), `${D}.world.run.seed`);
  await tap(cdp, no.x, no.y); await sleep(250);
  ok(await ev(p(), `${D}.game.menus.stack.length === 0 && ${D}.game.paused && ${D}.world.run.seed === ${JSON.stringify(seed)}`), 'tapping No keeps the run');
  await tap(cdp, back.x, back.y); await sleep(250);

  console.log('handing over');
  await page.keyboard.press('KeyD'); await sleep(150);
  ok(!(await ev(p(), `${D}.game.input.usingTouch`)), 'a key press hands control back to the keyboard');
  ok(await ev(p(), `getComputedStyle(document.getElementById('touch')).display === 'none'`), 'and the touch layer goes');
  await tap(cdp, 300, 200);
  ok(await ev(p(), `${D}.game.input.usingTouch`), 'touching the screen brings it back');

  console.log('held upright');
  await page.setViewportSize({ width: 390, height: 844 }); await sleep(500);
  ok(await ev(p(), `${D}.game.paused`), 'turning the phone upright pauses the run');
  ok(await ev(p(), `getComputedStyle(document.querySelector('#touch .rotate')).display !== 'none'`), 'and asks for it to be turned sideways');
  await page.screenshot({ path: path.join(SHOTS, 'touch-portrait.png') });
  await page.setViewportSize({ width: 844, height: 390 }); await sleep(400);
  ok(await ev(p(), `getComputedStyle(document.querySelector('#touch .rotate')).display === 'none'`), 'sideways again, the request goes away');

  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  console.log(failures ? `${failures} touch checks FAILED` : 'all touch checks passed');
  await browser.close();
  process.exit(failures ? 1 : 0);
  function p(): Page { return page; }
})();
