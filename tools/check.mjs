// Builds a work, runs it the way its test.mjs says and tells what happened: mistakes, errors, variables,
// where every object is. The pictures the test takes (t.shot) come out as one sheet, out/<name>.png.
// Then it is played at random for a while (tools/wild.mjs): nothing a player does may stop it.
//   node tools/check.mjs works/<name> [--entry] [--fast] [--frames 180] [--seed 1] [--all] [--test works/<name>/tune.mjs]
// --entry: when it passes, on to tools/entry.mjs. --fast: without the pictures and the random play. --all: every value, also when
// the test passes. --test: that file in place of test.mjs (to try many numbers and see a table).
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { buildWork, report, workDir } from './build.mjs';
import { checkCredit, ROOT } from './credit.mjs';
import { readEnt } from './runner/ent.js';
import { Run } from './run.mjs';
import { openBrowser, letGo } from './browser.mjs';
import { serve } from './preview.mjs';
import { wild } from './wild.mjs';
import { livelyHints } from './lively.mjs';
import { draftNote, untold } from './draft.mjs';
import { SHAPES } from './blocks.mjs';
import { withCounter } from './cost.mjs';
import { keep, once, passes } from './history.mjs';
export { Run } from './run.mjs';
export { KEYS, keyCode } from './builtins.mjs';

/** What t.solve() of a test finds: looked for here, only repeated in the browser and in the real Entry. -> its plays, or null */
export async function plays(built, testFile, { seed = 1 } = {}) {
    if (!testFile || !/\.solve\s*\(/.test(fs.readFileSync(testFile, 'utf8'))) return null;
    const keep = path.join(ROOT, 'out', '.cache', built.id + '-plays.json');
    let known = [];
    try { known = JSON.parse(fs.readFileSync(keep, 'utf8')); } catch { /* the first time */ }
    const run = new Run(await loadEnt(built.file), { seed, tessvm: !!built.work.options?.tessvm, names: built.names, plays: known });
    const { log } = console;
    console.log = () => {};
    try { await (await import(url.pathToFileURL(testFile).href)).default(run); } catch { /* told when the test runs */ } finally { console.log = log; }
    fs.mkdirSync(path.dirname(keep), { recursive: true });
    fs.writeFileSync(keep, JSON.stringify(run.solved));
    return run.solved;
}

/** what the last check of a work saw: its pictures, very small, and what a frame takes */
export const seenFile = (id) => path.join(ROOT, 'out', '.cache', id + '-seen.json');

/** The test once more, slower: the errors with the line they are on. */
async function lines(built, testFile, o) {
    const run = new Run(await loadEnt(built.file), { seed: o.seed, tessvm: !!built.work.options?.tessvm, names: built.names, plays: o.plays, searching: !o.plays, trace: true });
    const { log } = console;
    console.log = () => {};
    try { if (testFile) await (await import(url.pathToFileURL(testFile).href)).default(run); else run.frames(o.frames); } catch { /* told already */ } finally { console.log = log; }
    return run.explained(built);
}

/** what ran neither in the test nor in the random play */
function unused(built, r, w) {
    const helped = new Set(built.work.objects.filter((o) => o.source).map((o) => o.id));      // (a button has scripts of its own)
    const own = (n) => !helped.has(n.match(/, '([^']+)'\)$/)?.[1]) && !built.quiet.includes(n) && !built.quiet.includes(n.replace(/^.*, '|'\)$/g, '')) && !built.added.includes(n.replace(/^.*, '|'\)$/g, ''));
    // (a script without blocks to run; a scene that does not come again)
    const never = r.all.filter((n) => !r.ran.includes(n) && !w.ran.has(n) && own(n) && !n.startsWith('on(…') && !(n.startsWith("on('scene'") && r.all.includes(n.replace("'scene'", "'start'"))));
    return never.length ? [`한 번도 돌지 않은 코드: ${never.slice(0, 8).join(' · ')}${never.length > 8 ? ` … (${never.length}곳)` : ''} (부르는 곳이 있으면 test.mjs 가 거기까지 가게 합니다)`] : [];
}
/** ifs whose inside was entered neither in the test nor in the random play: a mistake in there is found by nobody */
function untried(built, r, w) {
    if (built.work.asIs) return [];
    const { forks, names } = withCounter(built.project), ran = new Set([...r.entered, ...w.entered]), begun = new Set([...r.ran, ...w.ran]), places = new Map();
    // (code written once for several objects, for (const [id, n] of …) on(…): it is enough that one of them passed through it)
    const nth = new Map(), same = forks.map((f) => { const lines = `${built.lineOf(f.at)} ${built.lineOf(f.block)}`, at = `${f.owner} ${lines}`, n = nth.get(at) ?? 0; nth.set(at, n + 1); return `${lines} ${n}`; });
    const passed = new Set(same.filter((_, i) => ran.has(forks[i].block)));
    for (const [i, f] of forks.entries()) {
        // (of ifs in each other the outer one is told)
        if (!built.ifs.has(f.at) || passed.has(same[i]) || !begun.has(names[f.owner]) || (f.up >= 0 && !ran.has(forks[f.up].block))) continue;
        const [place, text] = (built.lineOf(f.block) ?? '').split(/ {2}(.*)/);
        if (/^(main|[\w-]+)\.js:/.test(place) && /\b(if|else|switch|case|default)\b/.test(built.lineOf(f.at) ?? '')) places.set(place, text);
    }
    const list = [...places].map(([place, text]) => `${place}  ${text}`);
    return list.length ? [`한 번도 지나가지 않은 곳 (틀려 있어도 모름): test.mjs 가 한 번은 지나가게 합니다. t.set('lives', 1) 로 값을, t.put('hero', x, y) 로 자리를 바꾸면 빠름:\n    ${list.slice(0, 6).join('\n    ')}${list.length > 6 ? `\n    … (${list.length}곳)` : ''}`] : [];
}
/** a work that makes no sound at all */
const silent = (built) => (built.stats.blocks > 60 && !built.project.objects.some((o) => o.sprite.sounds.length) ? ["소리가 하나도 없음: 누를 때, 맞을 때, 끝날 때 sound('click') sound('coin') sound('win') … (적기만 하면 들어감)"] : []);

export async function loadEnt(file) {
    return (await readEnt(new Uint8Array(fs.readFileSync(file)), (b) => new Uint8Array(zlib.gunzipSync(b)))).project;
}

/** Runs the test in the browser and saves the sheet. -> what runTest in sheet.html gives, or { why } */
async function withPictures(built, testFile, o) {
    const { browser, why } = await openBrowser();
    if (!browser) return { why };
    const { server, base } = await serve(0, { '/work.ent': built.file, ...(testFile ? { '/test.mjs': testFile } : {}) });
    const problems = [];
    try {
        const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
        page.on('console', (m) => { if (m.text().includes('[test]')) console.log(m.text()); });
        page.on('pageerror', (e) => problems.push(e.message));
        await page.goto(base + '/sheet.html');
        await page.waitForFunction(() => window.runTest, null, { timeout: 15000 });
        const r = await page.evaluate((o) => window.runTest(o), { ...o, test: !!testFile, names: built.names, watch: built.watch, tessvm: !!built.work.options?.tessvm });
        if (r.shots) {
            r.picture = path.join(ROOT, 'out', built.id + '.png');
            await page.locator('#sheet').screenshot({ path: r.picture });
            // (for entry.mjs: does the real Entry show the same?)
            fs.mkdirSync(path.join(ROOT, 'out', '.cache'), { recursive: true });
            fs.writeFileSync(seenFile(built.id), JSON.stringify({ shots: r.tiny, usual: r.usual }));
        }
        return r;
    } catch (e) { return { why: [...problems, e.message.split('\n')[0]].join(' / ') }; } finally { await letGo(browser); server.close(); }
}

/** t.get('CODE') === '741' in a test: never true, as Entry cannot tell '741' from 741 */
export const digits = (file) => fs.readFileSync(file, 'utf8').split('\n').flatMap((l, i) => { const m = /t\.get\([^()]*\)\s*[!=]==\s*(['"`])(-?\d+(?:\.\d+)?)\1/.exec(l); return m ? [`${path.basename(file)}:${i + 1} ${m[0]} — 숫자로만 된 글은 숫자로 돌아옵니다: ${m[0].slice(0, m[0].lastIndexOf(m[1] + m[2]))}${m[2]}`] : []; });

/** an option that a tool does not know does nothing: told */
export function strange(args, known) {
    const l = args.filter((a) => a.startsWith('--') && !known.includes(a));
    if (l.length) console.log(`주의: ${l.join(' ')} 은(는) 없는 선택이라 아무 일도 하지 않습니다 (있는 것: ${known.join(' ')})`);
}

/** a sign for everything a check depends on: the files of the work, the kit, the options */
function signOf(dir, args) {
    const h = createHash('sha1').update(JSON.stringify(args));
    const walk = (d, text) => { for (const f of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { const p = path.join(d, f.name); if (f.isDirectory()) { if (f.name !== 'selftest') walk(p, text); } else { h.update(p); if (text) h.update(fs.readFileSync(p)); else { const s = fs.statSync(p); h.update(`${s.size} ${s.mtimeMs}`); } } } };
    walk(dir, true);
    walk(path.join(ROOT, 'tools'), false);
    return h.digest('hex');
}

if (process.argv[1] && import.meta.url === url.pathToFileURL(path.resolve(process.argv[1])).href) {
    checkCredit();
    const args = process.argv.slice(2);
    const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
    const target = args.find((a, i) => !a.startsWith('--') && !['--frames', '--seed', '--test'].includes(args[i - 1]));
    // the same work once more (edit.mjs has checked it): what it said then
    strange(args, ['--entry', '--all', '--fast', '--again', '--seed', '--frames', '--test']);
    const last = path.join(ROOT, 'out', '.cache', 'checked.json'), asked = args.filter((a) => a !== '--again' && a !== '--entry');
    // (--entry: when it has passed, the same in the real Entry)
    const finish = (code) => process.exit(code || !args.includes('--entry') ? code : spawnSync(process.execPath, [path.join(ROOT, 'tools', 'entry.mjs'), target, ...(args.includes('--test') ? ['--test', opt('test')] : [])], { stdio: 'inherit', env: { ...process.env, ENTRY_AI_KIT_SAID: '1' } }).status ?? 1);
    let sign = null;
    if (target && fs.existsSync(path.join(target, 'work.mjs'))) {
        sign = signOf(path.resolve(target), asked);
        try { const k = JSON.parse(fs.readFileSync(last, 'utf8')); if (k.sign === sign && k.files.every((f) => fs.existsSync(f)) && !args.includes('--again')) { console.log(`방금 확인한 그대로입니다 (edit 는 고친 뒤 확인까지 합니다${k.bad ? ': 실패한 까닭은 그때 나온 글에 있습니다' : ''}. 다시 하려면 --again)\n${k.end}`); finish(k.bad ? 1 : 0); } } catch { /* nothing was checked yet */ }
    }
    let built;
    // (every state that was checked can be brought back: tools/history.mjs)
    const remember = (dir, end) => { const r = path.relative(path.join(ROOT, 'works'), dir); if (r && !r.startsWith('..') && !path.isAbsolute(r)) keep(dir, { end }); };
    try { built = await buildWork(target); } catch (e) { try { remember(workDir(target), '실패'); } catch { /* no such work */ } report(e); }
    // (the same about several things: once, with their names)
    const alike = new Map();
    for (const w of built.warnings) { const k = w.replace(/'[^']*'|"[^"]*"/g, '·'); alike.set(k, [...alike.get(k) ?? [], w]); }
    for (const [first, ...more] of alike.values()) console.log(`주의: ${first}${more.length ? ` (같은 것 ${more.length}개 더: ${more.map((w) => w.match(/'[^']*'|"[^"]*"/)?.[0]).join(', ')})` : ''}`);
    const inside = path.relative(path.join(ROOT, 'works'), built.dir), ours = inside && !inside.startsWith('..') && !path.isAbsolute(inside);
    // (what the build has put right by itself: told once)
    for (const n of built.notes) if (args.includes('--all') || !ours || once(built.dir, 'note-' + n.kind)) console.log('알림: ' + n.text);
    console.log(`빌드: ${path.relative(process.cwd(), built.file).replaceAll('\\', '/')} (블록 ${built.stats.blocks}${args.includes('--all') ? `, 변수 ${built.stats.variables}, 리스트 ${built.stats.lists}, 함수 ${built.stats.functions}` : ''}, ${Math.ceil(built.stats.bytes / 1024)} KB)`);
    const file = path.resolve(opt('test', path.join(built.dir, 'test.mjs')));
    const testFile = fs.existsSync(file) ? file : null;
    if (!testFile && args.includes('--test')) { console.error(`--test 의 파일이 없습니다: ${file}`); process.exit(1); }
    const o = { frames: Number(opt('frames', 180)), seed: Number(opt('seed', 1)), all: args.includes('--all'), quiet: built.quiet, added: built.added, ready: built.ready, drawn: built.drawn, own: built.own };
    o.plays = await plays(built, testFile, o) ?? undefined;
    let r = args.includes('--fast') ? { why: '' } : await withPictures(built, testFile, o);
    if (r.why !== undefined) {
        if (r.why) console.log(`그림 없이 확인합니다: ${r.why}`);
        let run;
        try { run = new Run(await loadEnt(built.file), { seed: o.seed, tessvm: !!built.work.options?.tessvm, names: built.names, watch: built.watch, plays: o.plays, searching: !o.plays }); } catch (e) { console.error('실행 준비 실패: ' + (e.stack || e.message)); process.exit(1); }
        run.tell = o;
        let testError = null;
        if (testFile) { try { await (await import(url.pathToFileURL(testFile).href)).default(run); } catch (e) { testError = e.stack || e.message; } } else run.frames(o.frames);
        r = { summary: run.summary(o), unknown: [...new Set(run.vm.unknown.map(([t]) => t))], errors: run.errors, failed: run.failed, missing: run.missing, lively: run.lively?.told, hints: run.hints, testError, ran: run.ran, all: run.costOf.map((c) => c.name), entered: run.entered };
    }
    if (r.errors.length) { const told = await lines(built, testFile, o); if (told.length) r.errors = told; }
    const w = args.includes('--fast') || r.errors.length ? null : await wild(built, () => loadEnt(built.file));
    // the camera and the microphone: nothing to run them with here
    const blind = r.unknown.filter((t) => SHAPES[t]?.group);
    r.unknown = r.unknown.filter((t) => !blind.includes(t));
    if (blind.length) r.hints.push(`여기서는 돌려 볼 수 없는 블록 (카메라, 마이크): ${blind.join(', ')} — 엔트리에서 사람이 직접 해 보게 알려 줍니다`);
    // a passed test needs no list of values
    const good = testFile && !r.unknown.length && !r.errors.length && !r.testError && !r.failed.length && !r.missing.length;
    console.log(good && !o.all ? r.summary.split(/\n(?=장면: |변수: |리스트 |오브젝트 \()/)[0] : r.summary);
    let bad = false;
    const tell = (title, list) => { if (list.length) { bad = true; console.log(title); for (const x of new Set(list)) { const n = list.filter((y) => y === x).length; console.log('  ' + x + (n > 1 ? ` (${n}번)` : '')); } } };
    tell('실행기가 모르는 블록:', r.unknown);
    tell('작품 오류 (엔트리에서는 작품이 멈춥니다):', r.errors);
    tell('시험이 중단됨:', r.testError ? [r.testError.replaceAll(/http:\/\/127\.0\.0\.1:\d+\//g, '')] : []);
    tell('시험 실패:', r.failed);
    if (r.failed.length) for (const t of digits(testFile)) console.log('  ' + t);
    tell("없는 소리를 냄 (엔트리에서는 아무 소리도 안 납니다): 이름을 고치거나 work.mjs 에서 그 오브젝트에 sounds: notes('C4', 'B5') 처럼 줍니다", r.missing);
    if (w && r.missing.length) w.problems = w.problems.filter((p) => !p.startsWith('없는 소리'));
    if (w) { if (w.problems.length) tell('마구 눌러 보다가 멈춤 (사람이 해도 이렇게 될 수 있습니다):', w.problems); else console.log(`마구 눌러 보기 (${w.seconds}초씩 ${w.plays}번): 멈추지 않음`); r.hints.push(...w.hints.filter((h) => !r.hints.includes(h)), ...unused(built, r, w), ...untried(built, r, w), ...silent(built), ...untold(built)); }
    // (a list written as in other languages, with a place 0 that is not used)
    if (r.failed.length || r.testError) for (const v of built.project.variables) if (v.variableType === 'list' && v.array.length > 2 && ['0', ''].includes(String(v.array[0].data)) && v.array.slice(1).every((x) => !['0', ''].includes(String(x.data))) && !built.quiet.includes(built.names[v.id] ?? v.name)) { const n = built.names[v.id] ?? v.name; r.hints.unshift(`리스트 ${n}: 첫 항목이 ${JSON.stringify(v.array[0].data)} 입니다. 리스트는 1번부터라 ${n}[1] 이 그것입니다: 0번 칸으로 넣은 것이면 지웁니다`); }
    if (built.watch) r.hints.push(...livelyHints(built.watch, [r.lively, ...(w?.lively ?? [])]));
    if (r.hints.length) console.log('볼 것 (틀린 것은 아닐 수 있음):\n  ' + r.hints.join('\n  '));
    if (args.includes('--fast')) console.log('그림은 찍지 않았습니다 (--fast): out 의 그림은 예전 것입니다');
    // (the whole path: what opens a picture wants it so)
    if (r.picture) console.log(`그림 ${r.shots}장: ${r.picture.replaceAll('\\', '/')}`);
    const end = bad ? '결과: 실패' : '결과: 통과' + (testFile ? '' : ' (오류 없이 돌았습니다. 동작까지 확인하려면 test.mjs 를 씁니다)');
    console.log(end);
    const note = bad || args.includes('--fast') || !ours ? null : (({ count, changed }) => draftNote(built, count, !!r.picture, changed))(passes(built.dir));
    if (note) console.log(note);
    remember(built.dir, bad ? '실패' : '통과');
    if (sign) { fs.mkdirSync(path.dirname(last), { recursive: true }); fs.writeFileSync(last, JSON.stringify({ sign, bad, end, files: [built.file, r.picture].filter(Boolean) })); }
    finish(bad ? 1 : 0);
}
