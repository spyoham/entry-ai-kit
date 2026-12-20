// The kit checks itself: the language test against the values real Entry gave, the messages a
// mistake gets, and every work under works/.
//   node tools/selftest.mjs
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';
import { buildWork, BuildError } from './build.mjs';
import { Run, loadEnt } from './check.mjs';
import { checkCredit, ROOT } from './credit.mjs';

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

// ---- 2. mistakes are told with their place
{
    fs.mkdirSync(path.join(ROOT, 'out'), { recursive: true });
    const dir = fs.mkdtempSync(path.join(ROOT, 'out', '.selftest-'));
    const kit = url.pathToFileURL(path.join(ROOT, 'tools/kit.mjs')).href;
    const work = `import { sprite } from ${JSON.stringify(kit)};\nexport default { name: 'x', sources: ['main.js'], objects: [sprite('a')] };\n`;
    const cases = [
        ['문법 오류', 'let x = 0;\non("start", "a", function () {\n  x = = 1;\n});\n', /main\.js:3/],
        ['모르는 함수', 'on("start", "a", function () {\n  jump(3);\n});\n', /main\.js:2 unknown function jump/],
        ['모르는 변수', 'on("start", "a", function () {\n  nope = 1;\n});\n', /main\.js:2 unknown variable nope/],
        ['모르는 오브젝트', 'on("start", "b", function () {\n});\n', /main\.js:1 unknown object 'b'/],
        ['함수 가운데의 return', 'function f(a) {\n  if (a > 1) { return 1; }\n  return 2;\n}\n', /main\.js:2 return only allowed/],
        ['값 함수를 문장으로', 'function f(a) {\n  return a;\n}\non("start", "a", function () {\n  f(1);\n});\n', /main\.js:5 value function used as a statement/],
    ];
    for (const [name, src, want] of cases) {
        fs.writeFileSync(path.join(dir, 'work.mjs'), work);
        fs.writeFileSync(path.join(dir, 'main.js'), src);
        let msg = '(빌드가 됨)';
        try { await buildWork(dir, { out: path.join(dir, 'x.ent') }); } catch (e) { msg = e instanceof BuildError ? e.message : 'not a BuildError: ' + e.stack; }
        ok(want.test(msg), `${name} → ${msg.split('\n')[0]}`);
    }
    // an error while the work runs: reading past the end of a list
    fs.writeFileSync(path.join(dir, 'main.js'), 'let L = [];\nlet v = 0;\non("start", "a", function () {\n  v = L[3];\n});\n');
    const b = await buildWork(dir, { out: path.join(dir, 'x.ent') });
    const run = new Run(await loadEnt(b.file));
    run.frames(3);
    ok(run.errors.length === 1 && !run.running, `리스트 범위 밖 읽기는 작품을 멈춤 → ${run.errors[0]}`);
    fs.rmSync(dir, { recursive: true, force: true });
}

// ---- 3. the works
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
