// The pieces of code in docs/09-만드는-법.md do what the text says. Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';
import { ROOT } from '../credit.mjs';
import { buildWork } from '../build.mjs';
import { Run, loadEnt } from '../check.mjs';

const KIT = url.pathToFileURL(path.join(ROOT, 'tools/kit.mjs')).href;
const dot = (id, more = '') => `sprite('${id}', { visible: false, pictures: [pic.circle(22, '#f00'), pic.circle(22, '#0f0')]${more} })`;
const back = (more = '') => `sprite('back', { pictures: [pic.rect(480, 270, '#123', { name: '숲' }), pic.rect(480, 270, '#456', { name: '방' })]${more} })`;
/** word in the title -> what the piece needs, and what must be so */
const TRY = {
    격자: { objects: [dot('cell'), back()], test: (t, same) => {
        t.frames(3);
        same(t.object('cell').clones.length, 56, '칸');
        t.click(-105, -12 - 90).frames(3).click(105, -12 + 90).frames(3).click(230, 0).frames(3);
        const cells = t.list('CELLS');
        same([cells[0], cells[55], cells.reduce((a, b) => a + b)], [1, 1, 2], '누른 칸');
        same(t.object('cell').clones[0].costume, 'circle2', '모양');
        same([t.object('cell').clones[9].x, t.object('cell').clones[9].y], [-75, -72], '열째 칸의 자리');
    } },
    이야기: { scenes: ['제목', '이야기', '끝'], people: { 민수: { hair: 'spiky' }, 할머니: { hair: 'bob' } }, objects: [dot('go'), back(", scene: '이야기'"), "textBox('result', { scene: '끝' })"], more: "on('start', 'go', function () { scene('이야기'); });", test: (t, same) => {
        t.next().choose(1).next().choose(1).frames(5);
        same([t.get('ending'), t.object('result').text.split('\n')[0]], ['따뜻한 밤', '따뜻한 밤'], '결말');
        t.restart().next().choose(2).frames(5);
        same(t.get('ending'), '긴 밤', '다른 결말');
    } },
    시뮬레이션: { objects: [dot('car'), back()], test: (t, same) => {
        t.seconds(20);
        const used = t.list('USED').map((u, i) => [u, t.list('PX')[i]]).filter(([u]) => u).map(([, x]) => x).sort((a, b) => a - b);
        same([t.get('count'), t.object('car').clones.length], [used.length, used.length], '수');
        same(used.length > 1 && used.every((x, i) => !i || x - used[i - 1] > 30), true, '겹치지 않음 ' + used.map(Math.round));
        t.set('paused', 1).frames(2);
        const now = t.list('PX');
        t.frames(30);
        same(t.list('PX'), now, '멈춤');
    } },
    물리: { objects: [dot('ball'), back()], test: (t, same) => {
        let high = -999;
        for (let i = 0; i < 20; i++) {
            t.frames(30);
            const x = t.list('BX'), y = t.list('BY');
            if (x.some((v) => Math.abs(v) > 240) || y.some((v) => v < -136 || v > 200)) same([x, y], [], '무대를 벗어남');
            if (i === 1) high = Math.max(...y);
        }
        same(Math.max(...t.list('BY')) < high, true, '가라앉음');
        const x = t.list('BX'), y = t.list('BY');
        let near = 99;
        for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) near = Math.min(near, Math.hypot(x[i] - x[j], y[i] - y[j]));
        same(near > 15, true, '공끼리 파고들지 않음 ' + near);
    } },
    음악: { objects: [dot('again', ', visible: true'), back(", sounds: notes('C4', 'C5')")], test: (t, same) => {
        t.set('rec', 1).press('a', 5).frames(10).press('d', 5).frames(20).set('rec', 0).press('g', 3);
        same(t.list('WHAT'), [1, 3], '녹음');
        t.click('again').frames(3);
        same(t.get('lit'), 1, '다시 듣기의 처음');
        t.frames(30);
        same(t.get('lit'), 3, '다시 듣기의 끝');
    } },
};

export async function checkRecipes() {
    const text = fs.readFileSync(path.join(ROOT, 'docs/09-만드는-법.md'), 'utf8').replace(/\r\n/g, '\n');
    const bad = [];
    let ran = 0, main = '';                     // main: the last code for main.js, on which a table of numbers is tried
    for (const section of text.split(/^(?=## )/m).slice(1)) {
        const word = section.match(/^## ([^:]+)/)[1];
        for (const [, kind, code] of section.matchAll(/```js ?(\w*)\n([\s\S]*?)```/g)) {
            const same = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${word}, ${what}: ${JSON.stringify(got)} (바란 것 ${JSON.stringify(want)})`); };
            const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'entry-ai-kit-'));
            try {
                if (kind === 'test') { new Function('t', code); ran++; continue; }
                if (kind === 'work') {
                    fs.writeFileSync(path.join(dir, 'p.mjs'), `import { pic, mix } from ${JSON.stringify(KIT)};\n${code}`);
                    const { pictures } = await import(url.pathToFileURL(path.join(dir, 'p.mjs')).href);
                    same(pictures.every((p) => p.svg && p.w > 0), true, '그림');
                    ran++;
                    continue;
                }
                const o = TRY[word];
                if (!o) { bad.push(`${word}: 시험이 없음`); continue; }
                if (kind !== 'tune') main = code;
                fs.writeFileSync(path.join(dir, 'main.js'), `${main}\n${o.more ?? ''}\n`);
                fs.writeFileSync(path.join(dir, 'work.mjs'), `import { sprite, textBox, pic, notes } from ${JSON.stringify(KIT)};\nexport default { name: 'x', scenes: ${JSON.stringify(o.scenes ?? ['장면 1'])}, people: ${JSON.stringify(o.people ?? {})}, objects: [${o.objects.join(', ')}] };\n`);
                const built = await buildWork(dir, { out: path.join(dir, 'x.ent') });
                const run = new Run(await loadEnt(built.file), { trace: true });
                if (kind === 'tune') {
                    fs.writeFileSync(path.join(dir, 'tune.mjs'), code);
                    const { log } = console, table = [];
                    console.log = (...x) => table.push(x.join(' '));
                    try { (await import(url.pathToFileURL(path.join(dir, 'tune.mjs')).href)).default(run); } finally { console.log = log; }
                    same([table.length, new Set(table.map((l) => l.replace(/.*\): /, ''))).size > 2, table.every((l) => !/NaN|undefined/.test(l))], [6, true, true], '수 맞추는 표 ' + table);
                } else o.test(run, same);
                same([built.warnings, run.explained(built), run.failed], [[], [], []], '알림과 오류');
                ran++;
            } catch (e) { bad.push(`${word}: ${e.stack ?? e.message}`); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
        }
    }
    return [[`만드는 법의 코드 ${ran}개가 적힌 대로 됨`, bad.join('\n     ')]];
}
