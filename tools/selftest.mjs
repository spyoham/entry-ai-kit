// The kit checks itself: the language test against the values real Entry gave, random programs and the
// parts against JavaScript, the messages a mistake gets, and every work under works/.
//   node tools/selftest.mjs            (its parts side by side)
//   node tools/selftest.mjs --part 2   (one of them)
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';
import { spawn } from 'node:child_process';
import { buildWork, BuildError } from './build.mjs';
import { Run, loadEnt } from './check.mjs';
import { checkCredit, ROOT } from './credit.mjs';
import { fuzz } from './selftest/fuzz.mjs';
import { checkParts } from './selftest/parts.mjs';
import { mistakes, warnings } from './selftest/mistakes.mjs';
import { checkEdit } from './selftest/edit.mjs';
import { checkViews } from './selftest/views.mjs';
import { checkGuide } from './selftest/guide.mjs';
import { checkSolve } from './selftest/solve.mjs';
import { checkRecipes } from './selftest/recipes.mjs';
import { checkHints } from './selftest/hints.mjs';
import { checkImport } from './selftest/import.mjs';
import { checkKeep } from './selftest/keep.mjs';
import { checkPublish } from './selftest/publish.mjs';
import { checkRef } from './selftest/ref.mjs';
import { checkRooms } from './selftest/rooms.mjs';
import { checkLand } from './selftest/land.mjs';
import { checkScreens } from './selftest/screens.mjs';
import { checkSteps } from './selftest/steps.mjs';
import { SHAPES } from './blocks.mjs';

const PARTS = 8;
const only = process.argv.includes('--part') ? Number(process.argv[process.argv.indexOf('--part') + 1]) : 0;
checkCredit({ quiet: only > 0 });
if (!only) {
    const all = await Promise.all(Array.from({ length: PARTS }, (_, i) => new Promise((done) => {
        const p = spawn(process.execPath, [url.fileURLToPath(import.meta.url), '--part', String(i + 1)]);
        let text = '';
        p.stdout.on('data', (d) => { text += d; });
        p.stderr.on('data', (d) => { text += d; });
        p.on('close', (code) => done({ text, code }));
    })));
    for (const r of all) process.stdout.write(r.text);
    const wrong = all.reduce((n, r) => n + (r.text.match(/^FAIL/gm)?.length ?? 0) + (r.code && !/^FAIL/m.test(r.text) ? 1 : 0), 0);
    console.log(wrong ? `\n실패 ${wrong}건` : '\n모두 통과');
    process.exit(wrong ? 1 : 0);
}
const part = (n) => only === n;
let bad = 0;
const ok = (cond, what) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`); if (!cond) bad++; };

// ---- 1. the language, against real Entry
if (part(1)) {
    const b = await buildWork(path.join(ROOT, 'tools/selftest/blocks'), { out: path.join(os.tmpdir(), 'entry-ai-kit-selftest.ent') });
    const run = new Run(await loadEnt(b.file));
    run.frames(120);
    const want = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/selftest/expected.json'), 'utf8'));
    const diff = [];
    // Entry writes a number as the shortest text that gives it back; so does String()
    for (const [k, v] of Object.entries(want)) {
        const got = Array.isArray(v) ? run.list(k).map(String) : String(run.get(k));
        if (JSON.stringify(got) !== JSON.stringify(v)) diff.push(`${k}: ${JSON.stringify(got)} (엔트리: ${JSON.stringify(v)})`);
    }
    ok(run.errors.length === 0 && run.get('done') === 1, '언어 시험이 끝까지 돎' + (run.errors.length ? ': ' + run.errors[0] : ''));
    ok(diff.length === 0, `값 ${Object.keys(want).length}개가 실제 엔트리와 같음` + (diff.length ? '\n     ' + diff.join('\n     ') : ''));
}

// ---- 2. what the compiler rebuilds (return, continue, switch, && that guards ...), against JavaScript
if (part(5)) {
    const r = fuzz({ programs: 120, seed: 1 });
    ok(r.failures.length === 0, `무작위 프로그램 ${r.ran}개가 자바스크립트와 같음` + (r.failures.length ? `: ${r.failures[0].why}\n${r.failures[0].src}` : ''));
    const l = fuzz({ programs: 200, seed: 3, loops: true });
    ok(l.failures.length === 0, `무작위 반복 ${l.ran}개가 자바스크립트와 같음 ("n번 반복하기"로 바뀌는 것과 그대로 두는 것)` + (l.failures.length ? `: ${l.failures[0].why}\n${l.failures[0].src}` : ''));
}

// ---- 3. the parts, against JavaScript
if (part(2)) for (const [name, problem] of await checkParts()) ok(!problem, name + (problem ? ': ' + problem : ''));

// ---- waiting takes the seconds asked for, whatever the speed of the work
if (part(1)) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'entry-ai-kit-'));
    const kit = url.pathToFileURL(path.join(ROOT, 'tools/kit.mjs')).href;
    fs.writeFileSync(path.join(dir, 'main.js'), "let a = 0;\nlet b = 0;\nlet s = 0.5;\non('start', 'o', function () { waitSec(0.5); a = 1; waitSec(s); b = 1; });\n");
    fs.writeFileSync(path.join(dir, 'work.mjs'), `import { sprite } from ${JSON.stringify(kit)};\nexport default { name: 'x', sources: ['main.js'], speed: 30, objects: [sprite('o')] };\n`);
    const run = new Run(await loadEnt((await buildWork(dir, { out: path.join(dir, 'x.ent') })).file));
    const at = {};
    for (let i = 1; i <= 60; i++) { run.frames(1); for (const k of ['a', 'b']) if (run.get(k) && !at[k]) at[k] = i; }
    ok(Math.abs(at.a - 15) <= 2 && Math.abs(at.b - 30) <= 3, `속도 30에서 0.5초 기다리기가 15프레임 (${at.a}, ${at.b})`);
    fs.rmSync(dir, { recursive: true, force: true });
}

// ---- small works that run in real Entry too (node tools/entry.mjs tools/selftest/clones)
for (const [n, id, what] of [[3, 'more', '테이블, 서버에 묻는 블록, 보이는 이름, 이름 없는 블록과 나머지 함수'], [1, 'clones', '복제본에 넘긴 값이 제자리에 감'], [1, 'lists', '리스트를 통째로 다루기, 펼쳐 쓰는 반복, 빈 글로 시작하는 변수'], [7, 'extras', '단추, 밀대, 효과, 말 상자, 저절로 들어가는 소리'], [7, 'names', '계산한 이름의 키, 오브젝트, 장면, 신호, 소리'], [7, 'typing', '묻고 답하기, 엔트리와 같은 차례의 무작위 수'], [7, 'outer', '바깥 반복과 이어 붙인 이름, 첫 장면의 시작']]) {
    if (!part(n)) continue;
    const dir = path.join(ROOT, 'tools/selftest', id);
    const b = await buildWork(dir, { out: path.join(os.tmpdir(), `entry-ai-kit-${id}.ent`) }), run = new Run(await loadEnt(b.file), { names: b.names });
    (await import(url.pathToFileURL(path.join(dir, 'test.mjs')).href)).default(run);
    ok(!run.failed.length && !run.errors.length && !run.missing.length, what + [...run.failed, ...run.errors, ...run.missing].map((x) => '\n     ' + x).join(''));
}

// ---- changes to files, pictures of models, and what AGENTS.md says
for (const check of { 2: [checkEdit, checkGuide, checkSteps], 3: [checkSolve, checkRef, checkRooms, checkLand], 4: [checkHints, checkKeep, checkPublish], 5: [checkViews], 7: [checkRecipes], 6: [checkScreens], 8: [checkImport] }[only] ?? []) for (const [name, problem] of await check()) ok(!problem, name + (problem ? ': ' + problem : ''));

// ---- 4. mistakes are told with their place
if (part(6)) {
    fs.mkdirSync(path.join(ROOT, 'out'), { recursive: true });
    const dir = fs.mkdtempSync(path.join(ROOT, 'out', '.selftest-'));
    const kit = url.pathToFileURL(path.join(ROOT, 'tools/kit.mjs')).href;
    const work = `import { sprite, textBox, sfx } from ${JSON.stringify(kit)};\nexport default { name: 'x', sources: ['main.js'], objects: [sprite('a', { sounds: [sfx('coin')] }), textBox('t', { text: '' })] };\n`;
    fs.writeFileSync(path.join(dir, 'work.mjs'), work);
    const wrong = [];
    for (const [name, src, ...wants] of [...mistakes, ...warnings]) {
        fs.writeFileSync(path.join(dir, 'main.js'), src);
        const isWarning = warnings.some((w) => w[0] === name);
        let msg = '(빌드가 됨)';
        try { const r = await buildWork(dir, { out: path.join(dir, 'x.ent') }); if (isWarning) msg = r.warnings.join('\n') || '(주의가 없음)'; } catch (e) { msg = e instanceof BuildError ? e.message : 'not a BuildError: ' + e.stack; }
        for (const want of wants) if (!want.test(msg)) wrong.push(`${name}: ${want} 가 없음 → ${msg}`);
    }
    ok(!wrong.length, `실수 ${mistakes.length}가지와 주의 ${warnings.length}가지를 줄 번호와 함께 알림` + wrong.map((w) => '\n     ' + w).join(''));
    // an error while the work runs: reading past the end of a list
    fs.writeFileSync(path.join(dir, 'main.js'), 'let L = [];\nlet v = 0;\non("start", "a", function () {\n  v = L[3];\n});\n');
    const b = await buildWork(dir, { out: path.join(dir, 'x.ent') });
    const run = new Run(await loadEnt(b.file));
    run.frames(3);
    ok(run.errors.length === 1 && !run.running, `리스트 범위 밖 읽기는 작품을 멈춤 → ${run.errors[0]}`);
    // a sound the object does not have: Entry says nothing at all, the check does
    fs.writeFileSync(path.join(dir, 'main.js'), 'let n = 3;\non("start", "a", function () {\n  sound(`박수${n * 2}`);\n});\n');
    const quiet = new Run(await loadEnt((await buildWork(dir, { out: path.join(dir, 'x.ent') })).file));
    quiet.frames(3);
    ok(quiet.missing.length === 1 && /박수6/.test(quiet.missing[0]), `없는 소리를 내면 알림 → ${quiet.missing[0]}`);
    // names in Korean, for objects too
    fs.writeFileSync(path.join(dir, 'work.mjs'), work.replace("sprite('a',", "sprite('작은_새',"));
    fs.writeFileSync(path.join(dir, 'main.js'), 'let 점수 = 0;\nlet 작은_새$체력 = 3;\non("start", "작은_새", function () {\n  작은_새$체력 -= 1;\n  점수 = x("작은_새") + 작은_새$체력;\n});\n');
    const named = new Run(await loadEnt((await buildWork(dir, { out: path.join(dir, 'x.ent') })).file));
    named.frames(3);
    ok(named.get('점수') === 2 && !named.errors.length, '한글로 지은 오브젝트 id 와 변수');
    fs.rmSync(dir, { recursive: true, force: true });
}

// ---- 5. the works
for (const [i, id] of fs.readdirSync(path.join(ROOT, 'works')).sort().entries()) {
    if (!part([1, 2, 4, 5, 6][i % 5])) continue;
    const dir = path.join(ROOT, 'works', id);
    if (!fs.existsSync(path.join(dir, 'work.mjs'))) continue;
    try {
        const b = await buildWork(dir);
        const run = new Run(await loadEnt(b.file));
        const test = path.join(dir, 'test.mjs');
        if (fs.existsSync(test)) { const log = console.log; console.log = () => {}; try { await (await import(url.pathToFileURL(test).href)).default(run); } finally { console.log = log; } } else run.frames(180);
        const problems = [...run.errors, ...run.failed, ...new Set(run.vm.unknown.filter(([t]) => !SHAPES[t]?.group).map(([t]) => '모르는 블록 ' + t))];
        ok(problems.length === 0, `works/${id} (블록 ${b.stats.blocks}, ${run.frame}프레임)` + (problems.length ? ': ' + problems.join(' | ') : ''));
    } catch (e) { ok(false, `works/${id}: ${e.message}`); }
}
process.exit(bad ? 1 : 0);
