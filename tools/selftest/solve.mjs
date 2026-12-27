// t.solve of a test, and starting a work over. Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';
import { buildWork } from '../build.mjs';
import { Run, loadEnt } from '../check.mjs';
import { ROOT } from '../credit.mjs';

// a ball that jumps by itself has to get onto a step: h high (it jumps 91), over a hole
const GAME = `let x0 = -200;
let y0 = 0;
let v = 0;
let won = 0;
let lost = 0;
on('start', 'ball', function () {
    for (;;) {
        if (key('right')) { x0 += 3; }
        if (key('left')) { x0 -= 3; }
        x0 = clamp(x0, -230, 230);
        v -= 0.35;
        let floor = x0 < -40 ? -100 : (x0 > 20 ? -100 + STEP : -999);
        if (y0 >= floor && y0 + v < floor) { y0 = floor; v = 8; } else { y0 += v; }
        if (y0 < -140) { lost = 1; }
        if (x0 > 100 && y0 >= -100 + STEP) { won = 1; }
        goto(x0, y0);
    }
});
`;
export async function checkSolve() {
    const out = [];
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'entry-ai-kit-solve-'));
    const kit = url.pathToFileURL(path.join(ROOT, 'tools/kit.mjs')).href;
    const make = async (step) => {
        fs.writeFileSync(path.join(dir, 'main.js'), GAME);
        const work = path.join(dir, `w${step}`);
        fs.mkdirSync(work, { recursive: true });
        fs.writeFileSync(path.join(work, 'main.js'), GAME);
        fs.writeFileSync(path.join(work, 'work.mjs'), `import { sprite, pic } from ${JSON.stringify(kit)};\nexport default { name: 'x', consts: { STEP: ${step} }, objects: [sprite('ball', { pictures: [pic.circle(20, '#f00')] })] };\n`);
        return loadEnt((await buildWork(work, { out: path.join(work, 'x.ent') })).file);
    };
    const ask = (t) => ({ keys: ['left', 'right'], goal: () => t.get('won') === 1, lost: () => t.get('lost') === 1, who: 'ball', patience: 8 });
    const bad = [];
    const low = await make(60), high = await make(130);
    const a = new Run(low);
    a.frames(5);
    if (!a.solve(ask(a)) || a.get('won') !== 1 || a.get('lost') !== 0) bad.push(`할 수 있는 일을 못 함: ${a.solved[0].note}`);
    // the same play again, without looking for it: in the browser and in the real Entry
    const b = new Run(low, { plays: a.solved, searching: false });
    b.frames(5);
    if (!b.solve(ask(b)) || b.get('x0') !== a.get('x0') || b.get('y0') !== a.get('y0') || b.frame !== a.frame) bad.push(`찾은 것을 그대로 되풀이하지 못함 (${b.get('x0')}, ${a.get('x0')})`);
    const c = new Run(high);
    c.frames(5);
    const began = performance.now();
    if (c.solve(ask(c)) || c.get('won') !== 0) bad.push('할 수 없는 일을 했다고 함');
    if (!/더 갈 곳이 없음/.test(c.solved[0].note) || performance.now() - began > 7000) bad.push(`할 수 없는 일을 알아채지 못함: ${c.solved[0].note} (${Math.round(performance.now() - began)} ms)`);
    if (!c.hints.some((h) => h.startsWith('1번째 t.solve'))) bad.push('볼 것에 나오지 않음');
    fs.rmSync(dir, { recursive: true, force: true });
    out.push(['solve: 할 수 있는 것은 해 내고 할 수 없는 것은 알림', bad.join('\n     ')]);

    // a work started over and played the same way is in the same state
    const differ = [];
    for (const id of ['dodge', 'hop', 'kick3d', 'planet']) {
        const work = path.join(ROOT, 'works', id);
        if (!fs.existsSync(path.join(work, 'test.mjs'))) continue;
        const t = new Run(await loadEnt((await buildWork(work, { out: path.join(os.tmpdir(), `entry-ai-kit-${id}.ent`) })).file), { searching: false });
        await (await import(url.pathToFileURL(path.join(work, 'test.mjs')).href)).default(t);
        const state = () => t.summary({ all: true }).split('\n').filter((l) => !/^실제 엔트리|많이 쓰는 곳/.test(l)).join('\n');
        const one = state();
        t.back([], [[]]);
        const two = state();
        if (one !== two) { const [p, q] = [one.split('\n'), two.split('\n')]; const i = p.findIndex((l, k) => l !== q[k]); differ.push(`${id}: ${p[i]} / ${q[i]}`); }
    }
    out.push(['처음부터 다시 돌리면 같은 상태가 됨', differ.join('\n     ')]);
    return out;
}
