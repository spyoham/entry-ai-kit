// The states of a work that are kept (history.mjs), and the outline of a work (show.mjs). Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import { keep, restore, compare, difference } from '../history.mjs';
import { outline, detail, partsOf } from '../show.mjs';
import { ROOT } from '../credit.mjs';

export function checkKeep() {
    const out = [];
    // ---- history: what is kept comes back byte for byte
    const id = '.selftest-keep-' + process.pid, dir = path.join(ROOT, 'out', id), home = path.join(ROOT, '.history', id);
    const put = (files) => { for (const [f, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); } }, has = (f) => (fs.existsSync(path.join(dir, f)) ? fs.readFileSync(path.join(dir, f), 'latin1') : null);
    const wrong = [], is = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) wrong.push(`${what}: ${JSON.stringify(got)} (바라던 것 ${JSON.stringify(want)})`); };
    try {
        put({ 'main.js': 'a\nb\nc\n', 'work.mjs': 'x\r\ny\r\n', 'img/p.png': Buffer.from([0, 255, 13, 10, 7]) });
        is(keep(dir, { end: '통과' }), 1, '첫 상태');
        is(keep(dir), 1, '바뀐 것이 없으면 새로 남기지 않음');
        put({ 'main.js': 'a\nB\nc\nd\n', 'data/new.csv': '1,2\n' });
        is(keep(dir, { end: '실패' }), 2, '둘째 상태');
        is(compare(dir, 1), ['data/new.csv: 그때는 없었음', 'main.js (- 1번, + 지금)', '-   2  b', '+   2  B', '+   4  d'], '견주기');
        put({ 'main.js': '손으로 고침\n' });
        is(restore(dir, 1).sort(), ['data/new.csv (지움)', 'main.js'], '되돌린 파일');
        is([has('main.js'), has('work.mjs'), has('img/p.png'), has('data/new.csv')], ['a\nb\nc\n', 'x\r\ny\r\n', '\x00\xff\r\n\x07', null], '되돌린 내용');
        is(restore(dir, 3, ['main.js']), ['main.js'], '손으로 고친 것도 남아 있음');
        is([Buffer.from(has('main.js'), 'latin1').toString(), has('data/new.csv')], ['손으로 고침\n', null], '한 파일만 되돌림');
        let said = '';
        try { restore(dir, 99); } catch (e) { said = e.message; }
        is(/99번은 없습니다/.test(said), true, '없는 번호');
        for (let i = 0; i < 90; i++) { put({ 'main.js': `${i}\n` }); keep(dir); }
        const log = JSON.parse(fs.readFileSync(path.join(home, 'log.json'), 'utf8')), used = new Set(log.flatMap((x) => Object.values(x.files)));
        is([log.length, log.some((x) => x.n === 1), fs.readdirSync(path.join(home, 'files')).every((f) => used.has(f))], [80, true, true], '오래된 것부터 지움 (통과한 것은 나중에)');
    } finally { for (const d of [dir, home]) fs.rmSync(d, { recursive: true, force: true }); }
    // (the lines of a difference put into the old text give the new one)
    let seed = 5;
    const next = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
    for (let k = 0; k < 200; k++) {
        const a = Array.from({ length: next(12) }, () => 'abcd'[next(4)]), b = Array.from({ length: next(12) }, () => 'abcd'[next(4)]), d = difference(a, b);
        const gone = new Set(d.filter((x) => x[0] === '-').map((x) => x[1])), kept = a.filter((_, i) => !gone.has(i + 1)), added = new Map(d.filter((x) => x[0] === '+').map((x) => [x[1], x[2]]));
        const made = []; for (let i = 1; made.length < b.length; i++) made.push(added.has(i) ? added.get(i) : kept.shift());
        if (made.join() !== b.join() || kept.length) { wrong.push(`줄 견주기: ${a.join('')} → ${b.join('')}`); break; }
    }
    out.push(['되돌리기: 남긴 상태가 그대로 돌아오고, 손으로 고친 것도 잃지 않음', wrong.join('\n     ')]);

    // ---- the outline
    const src = "// 처음\nlet score = 0, best = 0;   // 점수\nlet L = [1, 2];\nconst N = 3;\n\n// 튀어 오르기\nfunction jump(h, again = 0) {\n    score += h;\n    broadcast('점프');\n}\nfunction unused() { return 1; }\non('scene', 'hero', function () { jump(3); L.push(1); });\nfor (const id of ['a', 'b']) { on('objectClick', id, function () { score = 0; }); }\n";
    const w = { title: '시험', scenes: ['장면 1'], notes: [], sources: [{ file: 'main.js', text: src }], objects: ['hero', 'a', 'b'].map((i) => ({ id: i, name: i, scene: '장면 1', pictures: ['p'], sounds: [], entity: {} })) }, items = partsOf('main.js', src), bad = [];
    const eq = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what}: ${JSON.stringify(got)} (바라던 것 ${JSON.stringify(want)})`); };
    eq(items.map((i) => [i.kind, i.name, i.from, i.to]), [['variable', 'score', 2, 2], ['variable', 'best', 2, 2], ['list', 'L', 3, 3], ['const', 'N', 4, 4], ['function', 'jump', 7, 10], ['function', 'unused', 11, 11], ['script', '', 12, 12], ['script', '', 13, 13]], '이루는 것');
    eq([items[4].note, [...items[4].sends], [...items[4].writes], [...items[6].writes], [...items[7].objects]], ['튀어 오르기', ['점프'], ['score'], ['L'], ['a', 'b']], '하는 일');
    const text = outline(w).join('\n');
    for (const want of [/7-10 {2}jump\(h, again = 0\) {2}\/\/ 튀어 오르기/, /unused\(\) \[부르는 곳 없음\]/, /b: 모양 1 · 스크립트 13째 줄/, /변수: score = 0, best = 0/]) if (!want.test(text)) bad.push(`개요에 ${want} 가 없음\n${text}`);
    if (!/12 {2}on\('scene', 'hero'/.test(detail(w, 'hero').join('\n')) || !/부르는 곳 \(1줄\)/.test(detail(w, 'jump').join('\n')) || detail(w, 'score').length !== 4 || !/없습니다\. 비슷한 것: score/.test(detail(w, 'scor2').join('\n'))) bad.push(`자세히: ${detail(w, 'score').join(' / ')} ${detail(w, 'scor2').join(' / ')}`);
    out.push(['작품 훑어보기: 오브젝트, 함수, 스크립트의 줄과 하는 일', bad.join('\n     ')]);
    return out;
}
