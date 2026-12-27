// The kit checks itself: the language test against the values real Entry gave, random programs and the
// parts against JavaScript, the messages a mistake gets, and every work under works/.
//   node tools/selftest.mjs
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';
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

checkCredit();
let bad = 0;
const ok = (cond, what) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`); if (!cond) bad++; };

// ---- 1. the language, against real Entry
{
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
{
    const r = fuzz({ programs: 120, seed: 1 });
    ok(r.failures.length === 0, `무작위 프로그램 ${r.ran}개가 자바스크립트와 같음` + (r.failures.length ? `: ${r.failures[0].why}\n${r.failures[0].src}` : ''));
}

// ---- 3. the parts, against JavaScript
for (const [name, problem] of await checkParts()) ok(!problem, name + (problem ? ': ' + problem : ''));

// ---- waiting takes the seconds asked for, whatever the speed of the work
{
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

// ---- values for clones, in real Entry too (node tools/entry.mjs tools/selftest/clones)
{
    const dir = path.join(ROOT, 'tools/selftest/clones');
    const run = new Run(await loadEnt((await buildWork(dir, { out: path.join(os.tmpdir(), 'entry-ai-kit-clones.ent') })).file));
    (await import(url.pathToFileURL(path.join(dir, 'test.mjs')).href)).default(run);
    ok(!run.failed.length && !run.errors.length, '복제본에 넘긴 값이 제자리에 감' + [...run.failed, ...run.errors].map((x) => '\n     ' + x).join(''));
}

// ---- changes to files, pictures of models, and what AGENTS.md says
for (const check of [checkEdit, checkViews, checkGuide, checkSolve]) for (const [name, problem] of await check()) ok(!problem, name + (problem ? ': ' + problem : ''));

// ---- 4. mistakes are told with their place
{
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
    fs.rmSync(dir, { recursive: true, force: true });
}

// ---- 5. the works
for (const id of fs.readdirSync(path.join(ROOT, 'works')).sort()) {
    const dir = path.join(ROOT, 'works', id);
    if (!fs.existsSync(path.join(dir, 'work.mjs'))) continue;
    try {
        const b = await buildWork(dir);
        const run = new Run(await loadEnt(b.file));
        const test = path.join(dir, 'test.mjs');
        if (fs.existsSync(test)) { const log = console.log; console.log = () => {}; try { await (await import(url.pathToFileURL(test).href)).default(run); } finally { console.log = log; } } else run.frames(180);
        const problems = [...run.errors, ...run.failed, ...new Set(run.vm.unknown.map(([t]) => '모르는 블록 ' + t))];
        ok(problems.length === 0, `works/${id} (블록 ${b.stats.blocks}, ${run.frame}프레임)` + (problems.length ? ': ' + problems.join(' | ') : ''));
    } catch (e) { ok(false, `works/${id}: ${e.message}`); }
}
console.log(bad ? `\n실패 ${bad}건` : '\n모두 통과');
process.exit(bad ? 1 : 0);
