// A look at every floor in play (npm run dev first): for each floor, enters the first two combat
// rooms and screenshots them a moment after the enemies wake, then the boss room.
//   npx tsx tests/tools/floorlook.ts <outDir> [floors=7] [char=marcus]
import { chromium } from 'playwright-core';
import * as fs from 'fs';
import { CHROME } from '../browser';
const [out = 'test-output/floorlook', nF = '7', char = 'marcus'] = process.argv.slice(2);
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ executablePath: CHROME, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  const errs: string[] = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(process.env.BASE_URL || 'http://localhost:5173/'); await p.waitForTimeout(2500);
  await p.evaluate(`(() => { const g = window.__bomDebug.game; g.menus.stack = []; g.newRun('${char}', 'LOOK'); })()`);
  await p.waitForTimeout(3500);
  for (let f = 0; f < +nF; f++) {
    const rooms: { i: number; type: string }[] = await p.evaluate(`window.__bomDebug.world.floor.rooms.map((r, i) => ({ i, type: r.type }))`);
    const name = await p.evaluate(`window.__bomDebug.world.floor.theme.name`);
    const combat = rooms.filter((r) => r.type === 'normal').slice(0, 2);
    for (const [k, r] of combat.entries()) {
      await p.evaluate(`(() => { const d = window.__bomDebug; d.goto(${r.i}); d.god(); })()`);
      await p.waitForTimeout(1600);
      await p.screenshot({ path: `${out}/f${f}_room${k}.png` });
    }
    const boss = rooms.find((r) => r.type === 'boss');
    if (boss) { await p.evaluate(`(() => { const d = window.__bomDebug; d.goto(${boss.i}); d.god(); })()`); await p.waitForTimeout(4500); await p.screenshot({ path: `${out}/f${f}_boss.png` }); }
    console.log(f, name);
    if (f < +nF - 1) { await p.evaluate(`(() => { const d = window.__bomDebug; d.killAll(); d.nextFloor(); })()`); await p.waitForTimeout(3000); }
  }
  console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
  await b.close();
})();
