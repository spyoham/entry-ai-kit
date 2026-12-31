// Reads a picture, a video or music that the work should follow: what is seen when, where on the stage, in which colours,
// how fast the music goes. Only for what the person made or may use; of others' works take the idea, not the pictures.
//   node tools/ref.mjs clip.mp4                       twelve moments on one sheet, the cuts, the beat, the colours
//     --at 1,2.5,4  or  --from 2 --until 4 --step 0.25    these moments      --grid   with the stage's coordinates
//   node tools/ref.mjs song.mp3 [--save works/<name>]     the beat; --save: into data/beats.json of the work
//   node tools/ref.mjs clip.mp4 --crop x,y,w,h [--at 2] [--key '#00ff00'] [--out works/<name>/img/a.png]
//                                                     cuts a part out (x, y: its middle on the stage), --key: this colour becomes clear
//   node tools/ref.mjs clip.mp4 --beside works/<name> [--offset 0]
//                                                     the pictures of the work's test next to the source at the same second
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import { checkCredit, ROOT } from './credit.mjs';
import { openBrowser, letGo } from './browser.mjs';
import { serve } from './preview.mjs';
import { colour } from './colour.mjs';

/** the colours of a picture, with the part each takes: near ones count as one */
export function mainColours(rgba, most = 8) {
    const count = new Map();
    for (let i = 0; i < rgba.length; i += 4) { const k = ((rgba[i] >> 4) << 8) | ((rgba[i + 1] >> 4) << 4) | (rgba[i + 2] >> 4), c = count.get(k) ?? [0, 0, 0, 0]; c[0] += rgba[i]; c[1] += rgba[i + 1]; c[2] += rgba[i + 2]; c[3]++; count.set(k, c); }
    const all = [...count.values()].map(([r, g, b, n]) => ({ c: [r / n, g / n, b / n], n })).sort((a, b) => b.n - a.n), out = [];
    for (const x of all) { const near = out.find((o) => Math.hypot(...o.c.map((v, i) => v - x.c[i])) < 42); if (near) near.n += x.n; else if (out.length < 24) out.push(x); }
    const total = rgba.length / 4;
    return out.sort((a, b) => b.n - a.n).slice(0, most).filter((o) => o.n / total > 0.004).map((o) => [`#${o.c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`, o.n / total]);
}

/** what is told about the beat */
export function tellBeats(b) {
    if (!b) return ['소리: 없음'];
    const out = [];
    if (!b.bpm) return [`소리 ${b.seconds.toFixed(1)}초: 박자를 찾지 못했습니다`];
    const { gap, first } = b, offs = b.beats.map((t) => { const k = Math.round((t - first) / gap); return Math.abs(t - first - k * gap); }).sort((x, y) => x - y), off = offs[Math.floor(offs.length * 0.9)], even = off < Math.max(0.05, gap * 0.1);
    out.push(`빠르기: 1분에 ${b.bpm}박 (${b.bpm < 100 ? `두 배인 ${Math.round(b.bpm * 20) / 10}` : `절반인 ${Math.round(b.bpm * 5) / 10}`}로 느껴질 수도 있음)${b.sure < 0.3 ? ' — 박자가 뚜렷하지 않아 틀릴 수 있음' : ''}`);
    out.push(even ? `첫 박 ${first.toFixed(3)}초, 그 뒤 ${gap.toFixed(4)}초마다 (${b.beats.length}박, 거의 모두 ${Math.max(1, Math.round(off * 1000))} ms 안) → k번째 박은 ${first.toFixed(3)} + k * ${gap.toFixed(4)}` : `박이 고르지 않음: 때를 리스트로 씁니다 (--save). 처음 몇 박: ${b.beats.slice(0, 10).join(' ')} …`);
    if (b.strong.length) out.push(`크게 들어오는 소리 ${b.strong.length}번: ${b.strong.slice(0, 24).map((t) => t.toFixed(2)).join(' ')}${b.strong.length > 24 ? ' …' : ''}`);
    out.push(`1초마다의 크기 (0~9): ${b.loud.join('')}`);
    return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.join(ROOT, 'tools', 'ref.mjs')) {
    checkCredit({ quiet: true });
    const args = process.argv.slice(2), VALUED = ['at', 'from', 'until', 'step', 'crop', 'key', 'near', 'out', 'save', 'beside', 'offset'].map((k) => '--' + k);
    const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : d; }, num = (k, d) => { const v = Number(opt(k, d)); if (!Number.isFinite(v)) stop(`--${k} 뒤에는 수를 적습니다`); return v; };
    const stop = (m) => { console.error(m); process.exit(1); };
    const file = args.find((a, i) => !a.startsWith('--') && !VALUED.includes(args[i - 1]));
    if (!file) stop('쓰는 법: node tools/ref.mjs 파일(mp4 webm mov / png jpg gif svg / mp3 wav ogg m4a) [--at 1,2 | --from 0 --until 5 --step 0.5] [--grid] [--crop x,y,w,h] [--beside works/<이름>]');
    if (/^https?:/.test(file)) stop('주소는 받지 않습니다: 컴퓨터에 있는 파일을 적습니다');
    if (!fs.existsSync(file)) stop(`${file}: 그런 파일이 없습니다`);
    const type = /\.(png|jpe?g|gif|svg|webp|bmp)$/i.test(file) ? 'picture' : /\.(mp4|webm|mov|m4v|mkv|ogv)$/i.test(file) ? 'video' : /\.(mp3|wav|ogg|m4a|aac|flac|opus)$/i.test(file) ? 'music' : null;
    if (!type) stop(`${path.extname(file)}: 모르는 파일입니다`);
    const { browser, why } = await openBrowser();
    if (!browser) stop(why);
    const name = path.basename(file).replace(/\.\w+$/, '').replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 40), served = `/ref${path.extname(file).toLowerCase()}`, { server, base } = await serve(0, { [served]: path.resolve(file) });
    const page = await browser.newPage({ viewport: { width: 1500, height: 900 } }), end = async (code = 0) => { await letGo(browser); server.close(); process.exit(code); }, where = (f) => path.relative(process.cwd(), f);
    try {
        await page.goto(base + '/ref.html');
        await page.waitForFunction(() => window.ref, null, { timeout: 15000 });
        const m = await page.evaluate(([a, t]) => window.ref.open(a, t), [served, type]);
        const time = (v) => Math.min(Math.max(0, v), Math.max(0, (m.length ?? 0) - 0.02));
        if (opt('crop')) {
            const box = opt('crop').split(',').map(Number);
            if (box.length !== 4 || box.some((v) => !Number.isFinite(v)) || box[2] <= 0 || box[3] <= 0) { console.error('--crop 가운데x,가운데y,너비,높이 (무대 좌표)'); await end(1); }
            const r = await page.evaluate(([t, b, k, n]) => window.ref.crop(t, b, k, n), [time(num('at', 0)), box, opt('key') ? colour(opt('key')).slice(0, 3) : null, num('near', 40)]), out = path.resolve(opt('out', path.join(ROOT, 'out', `ref-${name}-조각.png`)));
            fs.mkdirSync(path.dirname(out), { recursive: true });
            fs.writeFileSync(out, Buffer.from(r.png, 'base64'));
            console.log(`${where(out)} (${r.w}×${r.h}픽셀, 무대에서 ${box[2]}×${box[3]}) → sprite('…', { pictures: [pic.file('img/${path.basename(out)}')], x: ${box[0]}, y: ${box[1]}, scale: ${Math.round(1000 / r.k) / 1000} })`);
            await end();
        }
        if (type !== 'picture') console.log(`${path.basename(file)}: ${m.length.toFixed(2)}초${type === 'video' ? `, ${m.W}×${m.H}` : ''}${m.sound ? '' : ', 소리 없음'}`); else console.log(`${path.basename(file)}: ${m.W}×${m.H}`);
        if (type !== 'picture' && m.sound) {
            const b = await page.evaluate(() => window.ref.beats());
            for (const l of tellBeats(b)) console.log(l);
            if (opt('save') && b?.beats.length) {
                const f = path.join(path.resolve(opt('save')), 'data', 'beats.json');
                fs.mkdirSync(path.dirname(f), { recursive: true });
                fs.writeFileSync(f, JSON.stringify({ BEATS: b.beats, STRONG: b.strong }));
                console.log(`${where(f)}: BEATS ${b.beats.length}개, STRONG ${b.strong.length}개 → work.mjs 에 import fs from 'node:fs'; 와 data: JSON.parse(fs.readFileSync(new URL('data/beats.json', import.meta.url)))`);
            }
        }
        if (type === 'music') await end();

        // ---- the moments that are shown
        const list = opt('at') ? opt('at').split(',').map(Number).filter(Number.isFinite) : [];
        if (!list.length && type === 'video') { const from = num('from', 0), until = num('until', m.length), step = num('step', (until - from) / 12); for (let t = from + (opt('step') ? 0 : step / 2); t < until - 1e-6 && list.length < 60; t += step) list.push(t); }
        if (type === 'picture') list.splice(0, 60, 0);
        let beside = null;
        if (opt('beside')) {
            const { buildWork } = await import('./build.mjs'), { plays } = await import('./check.mjs'), built = await buildWork(opt('beside')), testFile = path.join(built.dir, 'test.mjs');
            const { server: s2, base: b2 } = await serve(0, { '/work.ent': built.file, '/test.mjs': testFile }), p2 = await browser.newPage({ viewport: { width: 1500, height: 900 } });
            await p2.goto(b2 + '/sheet.html');
            await p2.waitForFunction(() => window.runTest, null, { timeout: 15000 });
            await p2.evaluate((o) => window.runTest(o), { test: true, frames: 180, seed: 1, names: built.names, tessvm: !!built.work.options?.tessvm, plays: await plays(built, testFile) ?? undefined, added: built.added });
            const shots = p2.locator('#sheet .shot'), says = await p2.locator('#sheet figcaption').allTextContents();
            beside = [];
            list.length = 0;
            for (let i = 0; i < says.length; i++) { const f = Number(/(\d+)프레임\)?$/.exec(says[i])?.[1] ?? 0), t = f / (built.work.speed ?? 60); list.push(time(t + num('offset', 0))); beside.push({ name: `${t.toFixed(2)}초 작품: ${says[i].replace(/^\d+\. /, '')}`, image: `data:image/png;base64,${(await shots.nth(i).screenshot()).toString('base64')}` }); }
            await p2.close(); s2.close();
        }
        if (type === 'video') {
            const step = Math.max(0.1, m.length / 900), c = await page.evaluate((s) => window.ref.cuts(s), step);
            console.log(`장면이 바뀌는 때: ${c.cuts.length ? c.cuts.map((t) => t.toFixed(1)).join(' ') + '초' : '없음'}`);
            console.log(`1초마다 움직이는 정도: ${c.move.slice(0, 120).join(' ')}`);
        }
        const mid = list[Math.floor(list.length / 2)] ?? 0, px = Buffer.from(await page.evaluate((t) => window.ref.pixels(t), time(mid)), 'base64');
        console.log(`색${type === 'video' ? ` (${mid.toFixed(2)}초)` : ''}: ${mainColours(px).map(([c, part]) => `${c} ${Math.max(1, Math.round(part * 100))}%`).join(' · ')}`);
        await page.evaluate(([t, o]) => window.ref.sheet(t, o), [list.map(time), { grid: args.includes('--grid'), beside }]);
        const picture = path.join(ROOT, 'out', `ref-${name}${beside ? '-견줌' : ''}.png`);
        fs.mkdirSync(path.dirname(picture), { recursive: true });
        await page.locator('#sheet').screenshot({ path: picture });
        console.log(`그림 ${list.length}장${beside ? ' (왼쪽 원본, 오른쪽 작품)' : ''}: ${where(picture)}`);
        await end();
    } catch (e) { console.error(`읽지 못했습니다: ${e.message.split('\n')[0]}`); await end(1); }
}
