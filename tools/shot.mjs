// Runs a work in a real browser (the Chrome or Edge already on this computer, without a window)
// and saves a picture of the stage, so that what the work draws can be looked at.
//   node tools/shot.mjs works/<name> [--seconds 3] [--keys right,space] [--click x,y] [--out file.png]
// Needs the optional package playwright-core (npm install).
// Part of the Entry AI kit. Made by spyoham.
import path from 'node:path';
import fs from 'node:fs';
import { buildWork, report } from './build.mjs';
import { serve } from './preview.mjs';
import { checkCredit, ROOT } from './credit.mjs';
import { keyCode } from './check.mjs';

checkCredit();
const args = process.argv.slice(2);
const VALUED = ['--seconds', '--keys', '--click', '--out'];
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const target = args.find((a, i) => !a.startsWith('--') && !VALUED.includes(args[i - 1]));
const seconds = Number(opt('seconds', 3));
let built;
try { built = await buildWork(target); } catch (e) { report(e); }

let chromium;
try { ({ chromium } = await import('playwright-core')); } catch {
    console.error('playwright-core 가 없습니다. `npm install` 을 다시 하거나 `npm install playwright-core` 를 해 주세요. (그림 없이 확인하려면 node tools/check.mjs)');
    process.exit(2);
}
let browser = null;
const tried = [];
for (const channel of ['chrome', 'msedge', 'chromium']) {
    try { browser = await chromium.launch({ channel, headless: true, args: ['--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] }); break; } catch (e) { tried.push(channel); }
}
if (!browser) { console.error(`브라우저를 찾지 못했습니다 (${tried.join(', ')}). Chrome 이나 Edge 를 설치해 주세요.`); process.exit(2); }

const { server, base } = await serve(0);
const page = await browser.newPage({ viewport: { width: 1000, height: 720 } });
const problems = [];
page.on('pageerror', (e) => problems.push('페이지 오류: ' + e.message));
await page.goto(`${base}/preview.html?work=${encodeURIComponent(built.id)}`);
let bad = false;
try {
    await page.waitForFunction(() => window.player && window.player.vm && !document.querySelector('.ea-cover button').hidden, null, { timeout: 60000 });
    await page.click('.ea-cover button');
    const keyName = (k) => ({ 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown', 32: 'Space', 13: 'Enter', 16: 'Shift', 17: 'Control', 18: 'Alt', 27: 'Escape', 9: 'Tab', 8: 'Backspace' }[keyCode(k)] ?? String.fromCharCode(keyCode(k)).toLowerCase());
    const keys = String(opt('keys', '')).split(',').filter(Boolean).map(keyName);
    for (const k of keys) await page.keyboard.down(k);
    if (opt('click')) {
        // stage coordinates -> the page's
        const [sx, sy] = opt('click').split(',').map(Number);
        const box = await page.locator('.ea-player canvas').first().boundingBox();
        await page.mouse.click(box.x + ((sx + 240) / 480) * box.width, box.y + ((135 - sy) / 270) * box.height);
    }
    await page.waitForTimeout(seconds * 1000);
    const after = await page.evaluate(() => ({ frames: window.player.vm.frame, errors: window.player.vm.errors.map((e) => e.message), tps: window.player.stat.tps, ms: window.player.stat.ms }));
    for (const k of keys) await page.keyboard.up(k);
    const out = path.resolve(opt('out', path.join(ROOT, 'out', built.id + '.png')));
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await page.locator('.ea-player canvas').first().screenshot({ path: out });
    console.log(`그림: ${path.relative(process.cwd(), out)}  (${after.frames}프레임, 초당 ${after.tps.toFixed(0)}틱, 프레임당 ${after.ms.toFixed(2)} ms)`);
    if (after.errors.length) { bad = true; console.log('작품 오류: ' + after.errors.join(' | ')); }
} catch (e) {
    bad = true;
    console.log('실패: ' + e.message.split('\n')[0] + ' ' + (await page.textContent('#name').catch(() => '')) + ' ' + (await page.textContent('#fail').catch(() => '')));
}
if (problems.length) { bad = true; console.log(problems.join('\n')); }
await browser.close();
server.close();
process.exit(bad ? 1 : 0);
