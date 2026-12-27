// Builds a work, runs it the way its test.mjs says and tells what happened: mistakes, errors, variables,
// where every object is. The pictures the test takes (t.shot) come out as one sheet, out/<name>.png.
//   node tools/check.mjs works/<name> [--fast] [--frames 180] [--seed 1] [--all]
// --fast: without the pictures. --all: every value, also when the test passes. Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import zlib from 'node:zlib';
import { buildWork, report } from './build.mjs';
import { checkCredit, ROOT } from './credit.mjs';
import { readEnt } from './runner/ent.js';
import { Run } from './run.mjs';
import { openBrowser } from './browser.mjs';
import { serve } from './preview.mjs';
export { Run } from './run.mjs';
export { KEYS, keyCode } from './builtins.mjs';

/** What t.solve() of a test finds: looked for here, only repeated in the browser and in the real Entry. -> its plays, or null */
export async function plays(built, testFile, { seed = 1 } = {}) {
    if (!testFile || !/\.solve\s*\(/.test(fs.readFileSync(testFile, 'utf8'))) return null;
    const keep = path.join(ROOT, 'out', '.cache', built.id + '-plays.json');
    let known = [];
    try { known = JSON.parse(fs.readFileSync(keep, 'utf8')); } catch { /* the first time */ }
    const run = new Run(await loadEnt(built.file), { seed, tessvm: !!built.work.options?.tessvm, plays: known });
    const { log } = console;
    console.log = () => {};
    try { await (await import(url.pathToFileURL(testFile).href)).default(run); } catch { /* told when the test runs */ } finally { console.log = log; }
    fs.mkdirSync(path.dirname(keep), { recursive: true });
    fs.writeFileSync(keep, JSON.stringify(run.solved));
    return run.solved;
}

export async function loadEnt(file) {
    return (await readEnt(new Uint8Array(fs.readFileSync(file)), (b) => new Uint8Array(zlib.gunzipSync(b)))).project;
}

/** Runs the test in the browser and saves the sheet. -> what runTest in sheet.html gives, or { why } */
async function withPictures(built, testFile, { frames, seed, all, quiet, plays }) {
    const { browser, why } = await openBrowser();
    if (!browser) return { why };
    const { server, base } = await serve(0, { '/work.ent': built.file, ...(testFile ? { '/test.mjs': testFile } : {}) });
    try {
        const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
        page.on('console', (m) => { if (m.text().includes('[test]')) console.log(m.text()); });
        const problems = [];
        page.on('pageerror', (e) => problems.push(e.message));
        await page.goto(base + '/sheet.html');
        await page.waitForFunction(() => window.runTest, null, { timeout: 15000 });
        const r = await page.evaluate((o) => window.runTest(o), { test: !!testFile, frames, seed, all, quiet, plays, tessvm: !!built.work.options?.tessvm });
        if (r.shots) {
            r.picture = path.join(ROOT, 'out', built.id + '.png');
            await page.locator('#sheet').screenshot({ path: r.picture });
        }
        return r;
    } catch (e) { return { why: e.message.split('\n')[0] }; } finally { await browser.close(); server.close(); }
}

if (process.argv[1] && import.meta.url === url.pathToFileURL(path.resolve(process.argv[1])).href) {
    checkCredit();
    const args = process.argv.slice(2);
    const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
    const target = args.find((a, i) => !a.startsWith('--') && !['--frames', '--seed'].includes(args[i - 1]));
    let built;
    try { built = await buildWork(target); } catch (e) { report(e); }
    for (const w of built.warnings) console.log('주의: ' + w);
    console.log(`빌드: ${path.relative(process.cwd(), built.file)} (블록 ${built.stats.blocks}, 변수 ${built.stats.variables}, 리스트 ${built.stats.lists}, 함수 ${built.stats.functions}, ${(built.stats.bytes / 1024).toFixed(1)} KB)`);
    const file = path.join(built.dir, 'test.mjs');
    const testFile = fs.existsSync(file) ? file : null;
    const o = { frames: Number(opt('frames', 180)), seed: Number(opt('seed', 1)), all: args.includes('--all'), quiet: built.quiet };
    o.plays = await plays(built, testFile, o) ?? undefined;
    let r = args.includes('--fast') ? { why: '' } : await withPictures(built, testFile, o);
    if (r.why !== undefined) {
        if (r.why) console.log(`그림 없이 확인합니다: ${r.why}`);
        let run;
        try { run = new Run(await loadEnt(built.file), { seed: o.seed, tessvm: !!built.work.options?.tessvm, plays: o.plays, searching: !o.plays }); } catch (e) { console.error('실행 준비 실패: ' + (e.stack || e.message)); process.exit(1); }
        let testError = null;
        if (testFile) { try { await (await import(url.pathToFileURL(testFile).href)).default(run); } catch (e) { testError = e.stack || e.message; } } else run.frames(o.frames);
        r = { summary: run.summary(o), unknown: [...new Set(run.vm.unknown.map(([t]) => t))], errors: run.errors, failed: run.failed, hints: run.hints, testError };
    }
    // a passed test needs no list of values
    const good = testFile && !r.unknown.length && !r.errors.length && !r.testError && !r.failed.length;
    console.log(good && !o.all ? r.summary.split(/\n(?=변수: |리스트 |오브젝트 \()/)[0] : r.summary);
    let bad = false;
    const tell = (title, list) => { if (list.length) { bad = true; console.log(title); for (const x of list) console.log('  ' + x); } };
    tell('실행기가 모르는 블록:', r.unknown);
    tell('작품 오류 (엔트리에서는 작품이 멈춥니다):', r.errors);
    tell('시험이 중단됨:', r.testError ? [r.testError.replaceAll(/http:\/\/127\.0\.0\.1:\d+\//g, '')] : []);
    tell('시험 실패:', r.failed);
    if (r.hints.length) console.log('볼 것 (틀린 것은 아닐 수 있음):\n  ' + r.hints.join('\n  '));
    if (args.includes('--fast')) console.log('그림은 찍지 않았습니다 (--fast): out 의 그림은 예전 것입니다');
    if (r.picture) console.log(`그림 ${r.shots}장: ${path.relative(process.cwd(), r.picture)}`);
    console.log(bad ? '결과: 실패' : '결과: 통과' + (testFile ? '' : ' (오류 없이 돌았습니다. 동작까지 확인하려면 test.mjs 를 씁니다)'));
    process.exit(bad ? 1 : 0);
}
