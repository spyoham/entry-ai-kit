// What a work needs to be shown: its thumbnail, a picture that moves, its size. Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import zlib from 'node:zlib';
import { buildWork } from '../build.mjs';
import { Run, loadEnt } from '../check.mjs';
import { pngFile, readPng, shrink, movingPng } from '../png.mjs';
import { slim } from '../pack.mjs';
import { sizesOf, codeSize } from '../size.mjs';
import { ROOT } from '../credit.mjs';
import { isSavedName, isSaveFlag, saveCall } from '../runner/save.js';

/** a moving PNG as a browser shows it: every picture whole */
function play(buf) {
    const at = []; for (let i = 8; i < buf.length;) { const n = buf.readUInt32BE(i); at.push([buf.toString('latin1', i + 4, i + 8), buf.subarray(i + 8, i + 8 + n)]); i += 12 + n; }
    const get = (t) => at.find((c) => c[0] === t)[1], w = get('IHDR').readUInt32BE(0), h = get('IHDR').readUInt32BE(4), rgb = get('PLTE'), a = get('tRNS'), out = [], now = new Uint8Array(w * h * 4);
    let f = null;
    for (const [type, d] of at) {
        if (type === 'fcTL') f = { w: d.readUInt32BE(4), h: d.readUInt32BE(8), x: d.readUInt32BE(12), y: d.readUInt32BE(16), time: d.readUInt16BE(20) / d.readUInt16BE(22), over: d[25] };
        if (type !== 'IDAT' && type !== 'fdAT') continue;
        const raw = zlib.inflateSync(type === 'IDAT' ? d : d.subarray(4));
        for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) { const c = raw[y * (f.w + 1) + 1 + x], i = ((y + f.y) * w + x + f.x) * 4; if (!(f.over && a[c] === 0)) now.set([rgb[c * 3], rgb[c * 3 + 1], rgb[c * 3 + 2], a[c]], i); }
        out.push({ rgba: Uint8Array.from(now), time: f.time });
    }
    return { n: get('acTL').readUInt32BE(0), list: out };
}

export async function checkPublish() {
    const out = [], wrong = [];
    // ---- values kept on the computer of whoever plays (docs/06): the names must come through as the extensions look for them
    const keep = fs.mkdtempSync(path.join(ROOT, 'out', 'zz-'));
    try {
        fs.writeFileSync(path.join(keep, 'work.mjs'), `import { sprite } from ${JSON.stringify(url.pathToFileURL(path.join(ROOT, 'tools', 'kit.mjs')).href)};
export default { name: 'zz', names: { best: '@최고 점수', MAP: '@맵', save: '@저장', canSave: '@확장프로그램' }, objects: [sprite('o', {})] };`);
        fs.writeFileSync(path.join(keep, 'main.js'), "let best = 0, canSave = 0;\nlet MAP = [];\nfunction save() { }\non('start', 'o', function () { best = 3 + canSave; MAP.push(best); save(); best += 1; });\n");
        const b = await buildWork(keep, { out: path.join(keep, 'zz.ent') }), run = new Run(await loadEnt(b.file), { names: b.names }), called = JSON.stringify(b.project.objects).match(/func_\w+/)?.[0], label = JSON.stringify(b.project.functions.find((f) => 'func_' + f.id === called) ?? '');
        run.frames(3);
        const kept = b.project.variables.filter((v) => isSavedName(v.name)).map((v) => v.name).sort().join(), said = /@저장/.test(label) && saveCall('@저장') === 'wait' && b.project.variables.some((v) => isSaveFlag(v.name));
        out.push(['저장하는 변수: 이름과 부르는 함수가 확장 프로그램이 찾는 그대로', kept !== '@맵,@최고 점수' ? '간직할 것: ' + kept : !said ? '함수 ' + label.slice(0, 200) : run.get('best') !== 4 ? 'best ' + run.get('best') : null]);
    } catch (e) { out.push(['저장하는 변수', e.message]); } finally { fs.rmSync(keep, { recursive: true, force: true }); }
    // ---- pictures: read as written; moving ones show every picture
    const w = 40, h = 24, pictures = Array.from({ length: 6 }, (_, t) => { const rgba = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const ball = Math.hypot(x - 6 - t * 5, y - 12) < 5; rgba.set(ball ? [250, 80 + t * 10, 20, 255] : [x * 4, y * 8, 120, 255], (y * w + x) * 4); } return { w, h, rgba }; });
    const same = readPng(pngFile(w, h, pictures[0].rgba));
    if (same.w !== w || Buffer.compare(Buffer.from(same.rgba), Buffer.from(pictures[0].rgba))) wrong.push('쓴 PNG 를 다시 읽으면 다름');
    const small = shrink(pictures[0], 20, 12);
    if (small.rgba.length !== 960 || Math.abs(small.rgba[8] - 18) > 1) wrong.push(`줄인 그림의 색 ${small.rgba.slice(8, 12)}`);
    const moving = play(movingPng(pictures, 0.1)), off = moving.list.map((p, t) => { let most = 0; for (let i = 0; i < p.rgba.length; i++) most = Math.max(most, Math.abs(p.rgba[i] - pictures[t].rgba[i])); return most; });
    if (moving.n !== 6 || moving.list.length !== 6 || moving.list[0].time !== 0.1 || Math.max(...off) > 24) wrong.push(`움직이는 PNG: ${moving.list.length}장, 색의 차이 ${off}`);
    out.push(['그림을 읽고 줄이고, 움직이는 PNG 로 만듦', wrong.join('\n     ')]);

    // ---- the thumbnail is there while the work is stopped, and only then
    const dir = path.join(ROOT, 'out', `.selftest-publish-${process.pid}`), bad = [];
    try {
        fs.mkdirSync(path.join(dir, 'img'), { recursive: true });
        fs.writeFileSync(path.join(dir, 'img', 'thumbnail.png'), pngFile(960, 540, new Uint8Array(960 * 540 * 4).fill(200)));
        fs.writeFileSync(path.join(dir, 'work.mjs'), `import { sprite, pic } from ${JSON.stringify(url.pathToFileURL(path.join(ROOT, 'tools/kit.mjs')).href)};\nexport default { name: 'x', thumbnail: 'img/thumbnail.png', scenes: ['가', '나'], objects: [sprite('a', { scene: '가' }), sprite('b', { scene: '나' })] };\n`);
        fs.writeFileSync(path.join(dir, 'main.js'), "let n = 0;\non('start', 'a', function () { for (;;) { n += 1; } });\n");
        const b = await buildWork(dir, { out: path.join(dir, 'x.ent') }), project = await loadEnt(b.file), first = project.objects[0], run = new Run(project);
        if (first.name !== '썸네일 (멈춰 있을 때만 보임)' || first.scene !== project.scenes[0].id || !first.entity.visible || first.entity.scaleX * first.entity.width !== 480) bad.push(`맨 앞의 오브젝트: ${JSON.stringify(first).slice(0, 300)}`);
        run.frames(1);
        if (run.object('thumbnail_').visible || run.get('n') !== 1) bad.push('시작한 뒤에도 보임');
        // ---- what Entry fills in by itself is left out of the file, and counted for the site
        const text = JSON.stringify([[{ id: 'a1', x: 5, y: 0, type: 'move_x', params: [{ id: 'a2', x: 0, y: 0, type: 'number', params: ['3'], statements: [], movable: null, deletable: 1, emphasized: false, readOnly: null, copyable: true, assemble: true, extensions: [] }, null], statements: [], movable: null, deletable: 1, emphasized: false, readOnly: null, copyable: true, assemble: true, extensions: [] }, { type: 'comment', x: 0, y: 0, value: 'ㄱ' }]]);
        const thin = JSON.stringify(slim(JSON.parse(text)));
        if (thin !== '[[{"id":"a1","x":5,"type":"move_x","params":[{"id":"a2","type":"number","params":["3"]},null]},{"type":"comment","x":0,"y":0,"value":"ㄱ"}]]') bad.push(`줄인 블록: ${thin}`);
        const [full, less] = [text, thin].map((t) => codeSize(t));
        if (full.blocks !== 2 || full.bytes !== Buffer.byteLength(JSON.stringify(text)) || Math.abs(less.bytes - full.bytes) > 8) bad.push(`크기: ${JSON.stringify([full, less])}`);
        const s = sizesOf(project, [{ kind: 'sound', name: '소리', bytes: 5e6 }]);
        if (s.count !== b.stats.blocks || s.largest[0][0] !== '소리 소리' || s.all < 5e6) bad.push(`작품의 크기: ${JSON.stringify(s).slice(0, 300)}`);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
    out.push(['썸네일은 멈춰 있을 때만 보이고, 사이트에 저장될 크기를 어림함', bad.join('\n     ')]);
    return out;
}
