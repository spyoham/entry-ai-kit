// tools/views.mjs: the pictures of a model from all round. Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';
import zlib from 'node:zlib';
import { model, views } from '../kit.mjs';
import { buildWork } from '../build.mjs';
import { Run, loadEnt } from '../check.mjs';
import { ROOT } from '../credit.mjs';

/** a PNG of pngFile with a table of colours -> (x, y) => [r, g, b, a] */
function read(buf) {
    const part = (t) => { const i = buf.indexOf(t); return buf.subarray(i + 4, i + 4 + buf.readUInt32BE(i - 4)); };
    const w = buf.readUInt32BE(16), raw = zlib.inflateSync(part('IDAT')), rgb = part('PLTE'), alpha = part('tRNS');
    return (x, y) => { const k = raw[y * (w + 1) + 1 + x]; return [rgb[k * 3], rgb[k * 3 + 1], rgb[k * 3 + 2], alpha[k]]; };
}
export async function checkViews() {
    const bad = [];
    const expect = (cond, what) => { if (!cond) bad.push(what); };
    const red = (c) => c[3] > 200 && c[0] > 2 * c[1], S = 60;
    /** the middle of the red mark on a white ball, or null */
    const mark = (png) => { const at = read(png.buf); let n = 0, sx = 0, sy = 0; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (red(at(x, y))) { n++; sx += x; sy += y; } return n > 5 ? [sx / n - S / 2, S / 2 - sy / n] : null; };
    // the mark is on the front (z) side
    const ball = model.sphere(1, '#ffffff').skin((x, y, z) => (z > 0.93 ? '#ff0000' : null));
    const p = views(ball, { size: S, turns: 8, tilts: 3, low: -40, high: 40 });
    expect(p.length === 24 && new Set(p.map((q) => q.name)).size === 24, `그림 ${p.length}장`);
    const at = read(p[8].buf);
    let covered = 0;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) covered += at(x, y)[3] / 255;
    expect(Math.abs(covered / (S * S) - Math.PI / 4) < 0.08, `공이 그림의 ${(covered / S / S).toFixed(2)}를 덮음`);
    expect(at(1, 1)[3] === 0 && at(20, 16)[0] > at(42, 46)[0] + 60, '빛이 왼쪽 위에서 옴');
    const [front, right, low, high] = [p[8], p[9], p[0], p[16]].map(mark);
    expect(front && Math.hypot(...front) < 1.5, `앞의 점이 가운데에: ${front}`);
    expect(right && right[0] > 12 && Math.abs(right[1]) < 2, `45도 돌면 점이 오른쪽으로: ${right}`);
    expect(low && low[1] < -12 && high && high[1] > 12, `기울이면 점이 아래위로: ${low} / ${high}`);
    expect(!mark(p[12]), '뒤로 돌면 점이 안 보임');
    // a mark keeps its place on a model that is moved after it was painted, and x is to the right seen from behind the model
    const moved = views(ball.turn(90).scale(2).at(5, 1, 0), { size: S, turns: 4, tilts: 1, tilt: 0 });
    expect(!mark(moved[0]) || Math.abs(mark(moved[0])[0]) > 20, '돌린 모델의 점');
    expect(mark(moved[1]) && Math.hypot(...mark(moved[1])) < 1.5, `돌리고 옮긴 모델의 점: ${mark(moved[1])}`);

    // turnTo picks the picture, whatever comes before the views
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'entry-ai-kit-'));
    fs.writeFileSync(path.join(dir, 'main.js'), "let yaw = 0;\nlet tilt = 0;\non('start', 'b', function () { for (;;) { drag(); yaw += DRAG_X; tilt += DRAG_Y; turnTo('b', yaw, tilt); } });\non('start', 'a', function () { turnTo('a', 91, 0); });\n");
    fs.writeFileSync(path.join(dir, 'work.mjs'), `import { sprite, model, views, pic } from ${JSON.stringify(url.pathToFileURL(path.join(ROOT, 'tools/kit.mjs')).href)};
const m = model.box(1, 1, 1, '#f00');
export default { name: 'x', sources: ['main.js'], objects: [sprite('a', { pictures: views(m, { size: 20, turns: 4 }) }), sprite('b', { pictures: [pic.circle(9, '#fff'), ...views(m, { size: 20, turns: 8, tilts: 3, low: -40, high: 40 })] })] };\n`);
    const run = new Run(await loadEnt((await buildWork(dir, { out: path.join(dir, 'x.ent') })).file));
    const shows = (yaw, tilt, want) => { run.set('yaw', yaw); run.set('tilt', tilt); run.frames(1); const got = run.object('b').costume; if (got !== `view_${want}`) bad.push(`turnTo(${yaw}, ${tilt}): ${got} (view_${want} 이어야 함)`); };
    run.frames(1);
    expect(run.object('a').costume === 'view_2', `turnTo('a', 91): ${run.object('a').costume}`);
    shows(0, 0, 9); shows(-45, 0, 16); shows(800, 0, 11); shows(23, 99, 18); shows(0, -99, 1); shows(-1, 19, 9);
    run.set('yaw', 0); run.set('tilt', 0);
    run.drag(0, 0, 30, -20, 10);
    run.frames(3);
    expect(run.get('yaw') === 30 && run.get('tilt') === -20, `끈 만큼: ${run.get('yaw')}, ${run.get('tilt')}`);
    expect(!run.errors.length, run.errors[0]);
    fs.rmSync(dir, { recursive: true, force: true });
    return [['views: 모델을 돌려 가며 그린 그림과 그 그림을 고르는 turnTo, drag', bad.join('\n     ')]];
}
