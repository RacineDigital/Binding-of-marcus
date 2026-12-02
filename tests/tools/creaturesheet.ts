// Contact sheet of painted creature sprites (npm run dev first): every animation of each creature, at 4x.
//   npx tsx tests/tools/creaturesheet.ts <out.png> id,id,...
import { chromium } from 'playwright-core';
import * as fs from 'fs';
import { CHROME } from '../browser';
const [out = 'test-output/creatures.png', ids = ''] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ executablePath: CHROME, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage();
  const errs: string[] = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(process.env.BASE_URL || 'http://localhost:5173/'); await p.waitForTimeout(2000);
  const url: string = await p.evaluate(`(async () => {
    const { getEnemy } = await import('/src/enemies/registry.ts'); const { getSprites } = await import('/src/enemies/enemy.ts');
    const ids = ${JSON.stringify(ids)}.split(',').filter(Boolean), S = 4, rows = [];
    for (const id of ids) { const d = getEnemy(id); if (!d) continue; for (const [anim, fr] of Object.entries(getSprites(d))) rows.push([id + ':' + anim, fr]); }
    const H = rows.reduce((h, [, fr]) => h + Math.max(...fr.map((s) => s.h * s.scale)) * S + 18, 10);
    const W = Math.max(...rows.map(([, fr]) => fr.reduce((w, s) => w + s.w * s.scale * S + 8, 150)));
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
    x.fillStyle = '#3a3238'; x.fillRect(0, 0, W, H); let y = 8;
    for (const [label, fr] of rows) {
      const h = Math.max(...fr.map((s) => s.h * s.scale)) * S;
      x.fillStyle = '#d8ccc0'; x.font = '13px sans-serif'; x.fillText(label, 6, y + 14);
      let xx = 150; for (const s of fr) { x.drawImage(s.canvas, xx, y + h - s.h * s.scale * S, s.w * s.scale * S, s.h * s.scale * S); xx += s.w * s.scale * S + 8; }
      y += h + 18;
    }
    return c.toDataURL(); })()`);
  fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
  console.log('saved', out, errs.length ? 'ERRORS ' + errs.join(' | ') : '');
  await b.close();
})();
