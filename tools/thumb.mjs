// The picture a work is shown with. The site itself takes it when the work is saved: the first scene as it stands while
// the work is stopped. So the picture goes into the work, as an object in front that is seen only while it is stopped.
//   node tools/thumb.mjs works/<name> [--shot 게임]       takes the fullest moment of the test (or the shot of that name)
//                                                        -> works/<name>/img/thumbnail.png, and out/<name>-썸네일.png to look at
//   then in work.mjs:  thumbnail: 'img/thumbnail.png'    (any picture of 480 x 270, also pic.svg(...), does)
//   node tools/thumb.mjs works/<name> --moving [3] [--shot 게임] [--most 1000]
//                                                        a PNG that moves, of so many seconds and at most so many KB, for posts
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import { buildWork, report } from './build.mjs';
import { plays } from './check.mjs';
import { checkCredit, ROOT } from './credit.mjs';
import { openBrowser, letGo } from './browser.mjs';
import { serve } from './preview.mjs';
import { readPng, shrink, movingPng } from './png.mjs';

checkCredit({ quiet: true });
const args = process.argv.slice(2), VALUED = ['--shot', '--most', '--moving', '--fps'];
const opt = (k, d) => { const i = args.indexOf('--' + k), v = args[i + 1]; return i >= 0 && v !== undefined && !v.startsWith('--') ? v : d; };
const target = args.find((a, i) => !a.startsWith('--') && !(VALUED.includes(args[i - 1]) && !(args[i - 1] === '--moving' && !/^[\d.]+$/.test(a))));
const moving = args.includes('--moving'), seconds = /^[\d.]+$/.test(opt('moving', '')) ? Number(opt('moving')) : 3;
let built;
try { built = await buildWork(target); } catch (e) { report(e); }
const stop = async (m, browser, server) => { console.error(m); await letGo(browser); server?.close(); process.exit(1); };
const testFile = path.join(built.dir, 'test.mjs');
if (!fs.existsSync(testFile)) await stop('test.mjs 가 있어야 합니다: 그 안의 t.shot(…) 가운데에서 고릅니다');
const { browser, why } = await openBrowser();
if (!browser) await stop(why);
const { server, base } = await serve(0, { '/work.ent': built.file, '/test.mjs': testFile });
const o = { test: true, frames: 180, seed: 1, names: built.names, tessvm: !!built.work.options?.tessvm, plays: await plays(built, testFile) ?? undefined, added: built.added };
const open = async (scale) => { const page = await browser.newPage({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: scale }); await page.goto(base + '/sheet.html'); await page.waitForFunction(() => window.runTest, null, { timeout: 15000 }); return page; };

// ---- which moment: the one asked for, or the picture with the most in it
const page = await open(1);
// (the picture of the last time would be in the way of the first scene, but it is gone after the first frame)
const r = await page.evaluate((x) => window.runTest(x), o);
if (!r.shots) await stop(`시험이 그림을 찍지 않았습니다${r.testError ? ': ' + r.testError.split('\n')[0] : ''}`, browser, server);
const names = await page.locator('#sheet figcaption').allTextContents().then((l) => l.map((t) => t.replace(/^\d+\. /, '').replace(/ \(\d+프레임\)$/, '')));
let shot = opt('shot');
if (shot && !names.includes(shot)) await stop(`'${shot}' 라는 그림이 없습니다. 시험이 찍는 것: ${names.join(', ')}`, browser, server);
const boxes = page.locator('#sheet .shot'), full = [];
// (the first is mostly the title, which the site would take by itself, the last one the end)
if (!shot) { for (let i = 0; i < names.length; i++) full.push((i || names.length < 2) && (i < names.length - 1 || names.length < 3) ? (await boxes.nth(i).screenshot()).length : 0); shot = names[full.indexOf(Math.max(...full))]; }
await page.close();

const take = async (scale, record) => {
    const p = await open(scale), { count } = await p.evaluate((x) => window.runTest(x), { ...o, record }), out = [];
    for (let i = 0; i < count; i++) { await p.evaluate((n) => document.querySelectorAll('#frames .shot').forEach((e, k) => { e.style.visibility = k === n ? 'visible' : 'hidden'; }), i); out.push(await p.screenshot({ clip: { x: 0, y: 0, width: 480, height: 270 } })); }
    await p.close();
    return out;
};
const where = (f) => path.relative(process.cwd(), f);
if (moving) {
    const speed = built.work.speed ?? 60, fps = Math.min(Number(opt('fps', 12)), speed), every = Math.max(1, Math.round(speed / fps)), most = Number(opt('most', 1000)) * 1000;
    let list = (await take(1, { shot, every, count: Math.max(2, Math.min(80, Math.round((seconds * speed) / every))) })).map(readPng), each = every / speed, made = null, size = '';
    // too large: smaller pictures first, then fewer of them
    for (const [w, h, skip] of [[480, 270, 1], [400, 225, 1], [400, 225, 2], [320, 180, 1], [320, 180, 2], [240, 135, 2], [240, 135, 3]]) {
        made = movingPng(list.filter((_, i) => i % skip === 0).map((p) => (w === 480 ? p : shrink(p, w, h))), each * skip);
        size = `${w}×${h}, ${Math.ceil(list.length / skip)}장, 초당 ${Math.round(1 / (each * skip))}장`;
        if (made.length <= most) break;
    }
    const file = path.join(ROOT, 'out', `${built.id}-움직임.png`);
    fs.writeFileSync(file, made);
    console.log(`움직이는 그림: ${where(file)} (${size}, ${Math.round(made.length / 1000)} KB${made.length > most ? `: ${Math.round(most / 1000)} KB 아래로 줄이지 못함, --moving 을 짧게` : ''}) — '${shot}' 부터. 글에 붙이거나 자랑할 때 씁니다. 작품의 썸네일은 사이트가 무대에서 직접 찍으므로 움직이지 않습니다`);
} else {
    const [png] = await take(2, { shot, every: 1, count: 1 }), file = path.join(built.dir, 'img', 'thumbnail.png'), copy = path.join(ROOT, 'out', `${built.id}-썸네일.png`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    for (const f of [file, copy]) fs.writeFileSync(f, png);
    const has = !!built.work.thumbnail;
    console.log(`썸네일: ${where(file)} (${Math.round(png.length / 1000)} KB) — '${shot}' 의 그림${names.length > 1 ? ` (고르려면 --shot 이름: ${names.join(', ')})` : ''}\n${has ? '작품에 들어 있는 썸네일을 바꿨습니다. 다시 check 하면 파일에 들어갑니다' : `work.mjs 의 export default { … } 에 thumbnail: 'img/thumbnail.png' 를 넣으면, 멈춰 있을 때만 맨 앞에 보입니다. 사이트는 저장할 때 멈춘 무대를 찍어 썸네일로 씁니다`}`);
}
await letGo(browser);
server.close();
process.exit(0);
