// Runs a work in the real Entry: opens the editor of playentry.org without logging in, loads the work
// there, runs its test.mjs with a clock that counts frames, then does the heaviest part of the test once more
// in real time and measures the speed. Nothing is saved or sent: requests that would change something are stopped.
//   node tools/entry.mjs works/<name> [--seconds 4] [--test works/<name>/other.mjs]
//   node tools/entry.mjs works/<name> --no-test [--keys right,space]     lets it run by itself, with these keys held
//   node tools/entry.mjs works/<name> --open       opens it in a window for the person to play and to look at the blocks
// Writes out/<name>-엔트리.png (the pictures the test takes, and the blocks). Needs the internet.
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';
import zlib from 'node:zlib';
import { buildWork, report } from './build.mjs';
import { plays, seenFile, strange } from './check.mjs';
import { unlike } from './tiny.js';
import { checkCredit, ROOT } from './credit.mjs';
import { readEnt, findAsset } from './runner/ent.js';
import { openBrowser, letGo, awake } from './browser.mjs';
import { keyCode } from './builtins.mjs';
import { stillDraft } from './draft.mjs';
import { verdict } from './cost.mjs';
import { once } from './history.mjs';

const EDITOR = 'https://playentry.org/ws/new';
const HERE = 'https://playentry.org/__kit/';        // answered from this computer
const TYPES = { png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', mp3: 'audio/mpeg', wav: 'audio/wav', mjs: 'text/javascript', js: 'text/javascript' };
const TOOLS = path.join(ROOT, 'tools');

/** how much of this computer OTHER programs take: const done = await load(); … ; await done() -> { cores, of, busy }. null when it cannot be told */
async function others(browser) {
    const cdp = await browser.newBrowserCDPSession().catch(() => null);
    const now = async () => {
        const [busy, idle] = os.cpus().reduce(([a, b], { times: t }) => [a + t.user + t.nice + t.sys + t.irq, b + t.idle], [0, 0]), me = process.cpuUsage();
        const own = (await cdp.send('SystemInfo.getProcessInfo')).processInfo.reduce((a, p) => a + p.cpuTime * 1000, (me.user + me.system) / 1000);
        return { busy, all: busy + idle, own };
    };
    return async () => {
        const a = cdp && await now().catch(() => null);
        return async () => {
            const b = a && await now().catch(() => null), of = os.cpus().length;
            if (!b || b.all <= a.all) return null;
            const time = (b.all - a.all) / of, own = (b.own - a.own) / time, cores = Math.max(0, (b.busy - a.busy) / time - own);
            return { cores, own, of, busy: cores > Math.min(4, of * 0.25) };
        };
    };
}

checkCredit();
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
let built;
try { built = await buildWork(args.find((a, i) => !a.startsWith('--') && !['--seconds', '--keys', '--test'].includes(args[i - 1]))); } catch (e) { report(e); }
strange(args, ['--open', '--no-test', '--keys', '--seconds', '--test']);
const { project, files } = await readEnt(new Uint8Array(fs.readFileSync(built.file)), (b) => new Uint8Array(zlib.gunzipSync(b)));
const testFile = path.resolve(opt('test', path.join(built.dir, 'test.mjs')));
const open = args.includes('--open'), hasTest = fs.existsSync(testFile) && !args.includes('--no-test');

// the pictures and sounds of the work get addresses that are answered from the .ent
const assets = new Map();
for (const o of project.objects) for (const [list, kind] of [[o.sprite.pictures, 'image'], [o.sprite.sounds, 'sound']]) for (const a of list) {
    const hit = findAsset(files, a, kind);
    if (!hit) continue;
    const ext = hit.path.match(/\.(\w+)$/)?.[1].toLowerCase() ?? 'png';
    const name = `asset/${assets.size}.${ext}`;
    assets.set(name, { body: Buffer.from(hit.bytes), contentType: TYPES[ext] });
    a.fileurl = a.thumbUrl = HERE + name;
}

const { browser, why } = await openBrowser(open ? ['--start-maximized'] : [], open);
if (!browser) { console.error(why); process.exit(2); }
let code = 0;
try {
    const context = await browser.newContext({ viewport: open ? null : { width: 1500, height: 900 }, bypassCSP: true, locale: 'ko-KR' });
    const page = await context.newPage();
    await page.route('**/*', (route) => {
        const q = route.request();
        const u = new URL(q.url());
        if (u.href.startsWith(HERE)) {
            const name = decodeURIComponent(u.href.slice(HERE.length).split('?')[0]);
            if (assets.has(name)) return route.fulfill(assets.get(name));
            const file = name === 'test.mjs' ? testFile : path.resolve(TOOLS, name);
            if (name !== 'test.mjs' && !file.startsWith(TOOLS + path.sep)) return route.abort();
            return fs.existsSync(file) ? route.fulfill({ body: fs.readFileSync(file), contentType: TYPES.mjs }) : route.fulfill({ status: 404, body: '' });
        }
        // reading only: no saving, no counting
        if (q.method() !== 'GET' && !(u.pathname.startsWith('/graphql') && !/"query"\s*:\s*"\s*mutation/i.test(q.postData() ?? ''))) return route.abort();
        return route.continue();
    });
    await page.addInitScript(clock);
    if (process.stdout.isTTY || open) console.log('엔트리 만들기 화면을 엽니다 (로그인하지 않고, 저장하지 않음)…');
    await page.goto(EDITOR, { waitUntil: 'domcontentloaded', timeout: 60000 });
    const ready = open ? null : awake(browser);
    await page.waitForFunction(() => typeof Entry !== 'undefined' && Entry.variableContainer && Entry.playground?.object && Entry.isLoadProject === true, null, { timeout: 90000 });
    await page.waitForTimeout(1500);

    const loaded = await page.evaluate(async ({ project, here, open }) => {
        const { load } = await import(here + 'entry-page.js');
        return load(project, open);
    }, { project, here: HERE, open });
    for (const w of loaded.problems) console.log('  ' + w);
    if (loaded.problems.length) code = 1;
    if (open) {
        await page.locator('.tooltipGuide .close').click({ timeout: 2000 }).catch(() => {});      // (what the site shows somebody new)
        console.log('창에서 시작하기를 누르면 됩니다. 창을 닫으면 끝납니다. 여기서는 저장되지 않습니다(저장: 파일을 만들기 화면에서 열거나 node tools/help.mjs 올리기)');
        await new Promise((r) => { page.on('close', r); browser.on('disconnected', r); });
        await letGo(browser);
        process.exit(code);
    }

    const shots = [];
    let busy = null, played = null, around = null;
    const load = await others(browser), pause = (ms) => new Promise((r) => { setTimeout(r, ms); });
    let seen = null;
    try { seen = JSON.parse(fs.readFileSync(seenFile(built.id), 'utf8')); } catch { /* no check with pictures yet */ }
    const seconds = Number(opt('seconds', 4));
    await ready;
    if (hasTest) {
        // (how fast this computer is at its best: entry-page.js)
        const paceFile = path.join(ROOT, 'out', '.cache', 'pace.json');
        let known = null;
        try { known = JSON.parse(fs.readFileSync(paceFile, 'utf8')).ms; } catch { /* the first time */ }
        const r = await page.evaluate(async ({ here, seed, names, plays, known }) => { const m = await import(here + 'entry-page.js'); m.fullPace(known); return m.test(here + 'test.mjs', { seed, names, plays }); }, { here: HERE, seed: 1, names: built.names, plays: await plays(built, testFile) ?? [], known });
        shots.push(...r.shots);
        for (const l of r.logs) console.log('  [test] ' + l);
        const tell = (title, list) => { if (list.length) { code = 1; console.log(title); for (const x of list) console.log('  ' + x); } };
        tell('실제 엔트리에서 난 오류:', r.errors);
        tell('시험이 중단됨:', r.testError ? [r.testError] : []);
        tell('실제 엔트리에서 시험 실패:', r.failed);
        console.log(`시험: 실제 엔트리에서 ${r.frame}프레임`);
        busy = r.heaviest;
        if (busy) {
            const measure = async () => { const done = await load(), p = await page.evaluate(async ({ here, seconds }) => (await import(here + 'entry-page.js')).replay(seconds), { here: HERE, seconds }); return [p, await done()]; };
            if (!r.errors.length && !r.testError) [played, around] = await measure();
            // the computer was slow all the time, and the work too: once more when it has calmed down
            if (played?.slow > 1 && played.fps < played.want * 0.95) {
                for (let i = 0; i < (around?.busy ? 20 : 3); i++) { const done = await load(); await pause(1000); if (!(await done())?.busy) break; }
                const [p, a] = await measure();
                if (p && (p.slow < played.slow || p.fps > played.fps)) [played, around] = [p, a];
            }
            if (played) { fs.mkdirSync(path.dirname(paceFile), { recursive: true }); fs.writeFileSync(paceFile, JSON.stringify({ ms: played.full })); }
            if (process.env.ENTRY_AI_KIT_DEBUG) console.log('재기: ' + JSON.stringify({ ...played, around }));
            const one = (v) => v.toFixed(1), limit = 1000 / r.want, say = (ms) => verdict(ms, r.want, { here: '이 컴퓨터' });
            // (Entry's own code suffers less from a slow core than bare arithmetic)
            const usual = (ms) => ms / played.slow ** 0.8, where = played && `시험의 가장 붐비는 ${played.seconds.toFixed(0)}초${r.scenes.length > 1 ? `(장면 ${played.scene})` : ''}`;
            if (played && (played.slow === 1 || played.fps >= played.want * 0.85)) console.log(`속도: ${where}에 초당 ${played.fps.toFixed(0)}프레임 (작품 속도 ${played.want}). 한 프레임의 계산과 그리기 ${one(usual(played.tick + played.draw))} ms, 가장 무거운 1초 ${one(usual(played.worst))} ms (한도 ${limit.toFixed(0)}) → ${say(usual(played.worst))}`);
            else if (played) console.log(`속도: ${around?.busy ? `다른 프로그램이 이 컴퓨터를 많이 쓰고 있어(코어 ${around.of}개 가운데 ${Math.round(around.cores)}개)` : `이 컴퓨터가 지금 평소의 ${Math.round(100 / played.slow)}% 빠르기로만 돌아`} 제대로 잴 수 없었습니다. ${where}에 나온 값은 초당 ${played.fps.toFixed(0)}프레임이지만 평소 빠르기라면 ${Math.min(played.want, 1000 / usual(played.tick + played.draw)).toFixed(0)}프레임쯤입니다 (작품 속도 ${played.want}). 나온 값 때문에 작품의 속도나 개수를 줄이지 않습니다`);
            else console.log(`한 프레임의 계산: ${r.scenes.map((x) => `${r.scenes.length > 1 ? `${x.name} ` : ''}${one(x.usual)} ms`).join(' · ')}, 가장 무거운 1초 ${one(busy.tick)} + 그리기 ${one(busy.draw)} ms (한도 ${limit.toFixed(0)}) → ${say(busy.tick + busy.draw)}`);
            if (played) tell('실제 시간으로 돌릴 때 난 오류:', played.errors);
        }
    }
    // without a test (or when its play cannot be had again): as it runs by itself, which is only its first screen
    const s = await page.evaluate(async ({ here, seconds, keys }) => (await import(here + 'entry-page.js')).speed(seconds, keys), { here: HERE, seconds: played ? 1 : seconds, keys: (opt('keys', '') || '').split(',').filter(Boolean).map(keyCode) });
    if (!played) shots.push(...s.shots);
    if (s.errors.length) { code = 1; console.log('실제 엔트리에서 난 오류:'); for (const e of s.errors) console.log('  ' + e); }
    if (!played) console.log(`속도${opt('keys') ? '' : ' (첫 화면을 아무것도 누르지 않고 돌린 것: 하는 동안의 속도가 아님)'}: 초당 ${s.fps.toFixed(0)}프레임 (작품 속도 ${s.want}), 계산 한 프레임에 평균 ${s.tick.toFixed(1)} ms / 최대 ${s.worst.toFixed(1)} ms, 그리기 ${s.draw.toFixed(1)} ms (이 컴퓨터에서, ${seconds}초 동안)`);
    if (!played && s.fps < s.want * 0.85) console.log(s.tick + s.draw < 600 / s.want ? '(계산과 그리기는 한도 안입니다. 이 컴퓨터가 지금 다른 일로 바빠서 느리게 나온 것이니 작품을 고칠 것은 없습니다)' : '주의: 실제 엔트리에서는 느립니다 (node tools/help.mjs 느림)');

    // the blocks as a person sees them
    const blocks = [];
    for (const id of await page.evaluate(async (here) => (await import(here + 'entry-page.js')).busiest(2), HERE)) {
        const clip = await page.evaluate(async ({ here, id }) => (await import(here + 'entry-page.js')).showCode(id), { here: HERE, id });
        await page.waitForTimeout(500);
        blocks.push({ name: '블록: ' + id, image: 'data:image/png;base64,' + (await page.screenshot({ clip })).toString('base64') });
    }
    const sheet = await context.newPage();
    await sheet.setContent(`<body style="margin:0;background:#2a2f3a;color:#fff;font:13px 'Malgun Gothic',sans-serif"><div id="s" style="display:inline-grid;grid-template-columns:repeat(6,236px);gap:8px;padding:8px"></div></body>`);
    await sheet.evaluate(async ({ shots, blocks }) => {
        const s = document.getElementById('s');
        for (const x of [...shots, ...blocks]) {
            const wide = blocks.includes(x);
            const f = document.createElement('div');
            f.style.gridColumn = wide ? 'span 3' : 'span 2';
            f.append(Object.assign(document.createElement('div'), { textContent: x.name }));
            const img = Object.assign(new Image(), { src: x.image });
            img.style.cssText = `display:block;width:${wide ? 724 : 480}px`;
            f.append(img);
            s.append(f);
            await img.decode();
        }
    }, { shots: shots.slice(0, 9), blocks });
    const picture = path.join(ROOT, 'out', built.id + '-엔트리.png');
    await sheet.locator('#s').screenshot({ path: picture });
    // does it look as in the check?
    const tests = played || busy ? shots.slice(0, 9) : [];
    let same = '';
    if (seen?.shots?.length && tests.length === seen.shots.length) {
        const looks = await page.evaluate(async ({ here, images }) => { const { tiny } = await import(here + 'tiny.js'); return Promise.all(images.map(tiny)); }, { here: HERE, images: tests.map((x) => x.image) });
        const off = looks.map((l, i) => [i, unlike(l, seen.shots[i].look)]).filter(([i, share]) => share > (seen.shots[i].covered ? 0.25 : 0.025));
        if (process.env.ENTRY_AI_KIT_DEBUG) console.log(looks.map((l, i) => `${seen.shots[i].name} ${(unlike(l, seen.shots[i].look) * 100).toFixed(1)}%${seen.shots[i].covered ? ' (덮임)' : ''}`).join(' · '));
        same = off.length ? ` — check 의 그림과 다르게 보이는 것: ${off.map(([i]) => `${i + 1}. ${seen.shots[i].name}`).join(', ')}. 열어서 견줍니다` : ' (모두 check 의 그림과 같음: 열어 보지 않아도 됩니다)';
    }
    console.log(`그림: ${path.relative(process.cwd(), picture).replaceAll('\\', '/')}${same}`);
    console.log(code ? '결과: 실패' : '결과: 통과 (실제 엔트리)');
    if (!code && stillDraft(built)) console.log('아직 처음 통과한 그대로인 초안입니다: check 가 적어 준 한 번의 손보기(빈 곳, 나중에 나오는 새것, 스스로 적은 "남은 문제")를 하고 끝냅니다');
    else if (!code && once(built.dir, 'left')) console.log("보고하기 전에: '남은 문제'나 '더하면 좋을 것'으로 적으려는 것 가운데 스스로 고칠 수 있는 것(겹침, 작은 글, 빠진 것)은 지금 edit 하나로 고칩니다. 없으면 그대로 보고합니다");
} catch (e) {
    code = 2;
    console.error('실제 엔트리에서 확인하지 못했습니다: ' + String(e.message).split('\n')[0]);
} finally { await letGo(browser); }
process.exit(code);

/** In the page, before anything else: clocks that can be held and moved on by hand. */
function clock() {
    const real = { setTimeout, clearTimeout, setInterval, clearInterval, Date, now: performance.now.bind(performance), raf: window.requestAnimationFrame.bind(window), caf: window.cancelAnimationFrame.bind(window) };
    const k = { held: false, time: 0, base: 0, perf: 0, list: [], id: 1e8, real };
    window.__clock = k;
    // what Entry asks its server for the weather, translations …: entry-page.js answers
    const get = window.fetch.bind(window);
    window.fetch = (u, o) => window.__answers?.(String(u)) ?? get(u, o);
    const add = (fn, ms, every, rest) => { const t = { id: ++k.id, at: k.time + Math.max(0, Number(ms) || 0), every: every ? Math.max(1, Number(ms) || 1) : 0, fn: () => fn(...rest) }; k.list.push(t); return t.id; };
    const drop = (id) => { k.list = k.list.filter((t) => t.id !== id); };
    window.setTimeout = (fn, ms, ...rest) => (k.held && typeof fn === 'function' ? add(fn, ms, false, rest) : real.setTimeout.call(window, fn, ms, ...rest));
    window.setInterval = (fn, ms, ...rest) => (k.held && typeof fn === 'function' ? add(fn, ms, true, rest) : real.setInterval.call(window, fn, ms, ...rest));
    window.clearTimeout = window.clearInterval = (id) => { if (id > 1e8) drop(id); else real.clearTimeout.call(window, id); };
    window.requestAnimationFrame = (fn) => (k.held ? add(() => fn(performance.now()), 1, false, []) : real.raf(fn));
    window.cancelAnimationFrame = (id) => { if (id > 1e8) drop(id); else real.caf(id); };
    performance.now = () => (k.held ? k.perf + k.time : real.now());
    window.Date = class extends real.Date {
        constructor(...a) { if (a.length) super(...a); else super(k.held ? k.base + k.time : real.Date.now()); }
        static now() { return k.held ? k.base + k.time : real.Date.now(); }
    };
    k.hold = () => { k.base = real.Date.now(); k.perf = real.now(); k.time = 0; k.list = []; k.held = true; };
    /** to the time `to`, with everything that is due on the way */
    k.move = (to) => {
        for (let guard = 0; guard < 20000; guard++) {
            let next = null;
            for (const t of k.list) if (t.at <= to && (!next || t.at < next.at)) next = t;
            if (!next) break;
            k.time = Math.max(k.time, next.at);
            if (next.every) next.at += next.every; else drop(next.id);
            next.fn();
        }
        k.time = to;
    };
    k.release = () => { k.held = false; k.list = []; };
}
