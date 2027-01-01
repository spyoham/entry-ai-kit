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
    끌기: { objects: ["sprite('news', { x: -90, y: 60, pictures: [pic.circle(40, '#fff')] })", "sprite('cola', { y: 60, pictures: [pic.circle(40, '#f00')] })", "sprite('peel', { x: 90, y: 60, pictures: [pic.circle(40, '#ff0')] })", back()], test: (t, same) => {
        t.frames(3).mouseDown(-95, 64).frames(2).mouse(20, 0).frames(4);
        same([t.object('news').x, t.object('news').y, t.object('cola').y, t.get('placed')], [25, -4, 60, 0], '끄는 동안 잡은 데 그대로 따라옴');
        t.mouse(600, 0).frames(4);
        same(t.object('news').x, 230, '무대 밖으로 나가지 않음');
        t.mouse(-130, -75).frames(4).mouseUp().frames(40);
        same([t.object('news').visible, t.get('placed')], [false, 1], '알맞은 곳에 놓음');
        t.drag(0, 60, -140, -80).frames(40);
        same([t.object('cola').x, t.object('cola').y, t.object('cola').visible, t.get('placed')], [0, 60, true, 1], '틀린 곳에 놓으면 제자리로');
        t.drag(90, 60, 140, -80).frames(40).drag(0, 60, 0, -80).frames(40);
        same([t.get('placed'), t.object('cola').visible, t.object('peel').visible], [3, false, false], '셋 다');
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
    번지기: { objects: [dot('ink'), back()], test: (t, same) => {
        t.frames(3);
        const n = (v) => t.list('G').filter((x) => x === v).length, trees = n(1);
        for (const from of [320, 540, 620, 870]) { const i = t.list('G').findIndex((v, k) => v === 1 && k > from); t.click((i % 50) * 10 - 245, (Math.floor(i / 50) - 1) * 10 - 115); }
        same(n(2), 4, '누른 칸 넷에 불');
        t.frames(50);
        same([t.list('NEXT').length, n(1) < trees, n(2) > 1], [n(2), true, true], '타는 칸만 목록에 ' + [t.list('NEXT').length, n(2), n(1), trees]);
        same(t.list('G').every((v, k) => v === 0 || (k >= 50 && k < 1250 && k % 50 !== 0 && k % 50 !== 49)), true, '둘레는 늘 빈 칸');
        for (let k = 0; k < 40 && n(2); k++) t.frames(60);
        same([n(2), t.list('NEXT').length, t.list('ROW').reduce((a, b) => a + b)], [0, 0, 0], '다 타면 볼 것도 그릴 것도 없음');
    } },
    쏘기: { objects: ["sprite('hero', { y: -100, pictures: [pic.circle(30, '#0ff')] })", dot('shot'), dot('foe'), "sprite('boss', { visible: false, pictures: [pic.circle(90, '#f0f', { name: '보통' }), pic.circle(90, '#f00', { name: '화남' })] })", dot('fire'), "hud([{ bar: 'bossHp', max: 30, label: '보스', when: 'bossHp > 0' }], { y: 86 })", back()], test: (t, same) => {
        // goes after the nearest foe and shoots, like a person
        const aim = (id) => { const h = t.object('hero'), all = id === 'boss' ? [t.object('boss')] : t.object('foe').clones; const s = all.slice().sort((a, b) => a.y - b.y)[0]; const keys = ['space']; if (s && Math.abs(s.x - h.x) > 8) keys.push(s.x < h.x ? 'left' : 'right'); t.hold(...keys).frames(1); };
        for (let i = 0; i < 470; i++) aim('foe');
        same(t.get('score') >= 60, true, '적을 쓰러뜨림 ' + t.get('score'));
        same([t.object('hud1').visible, t.object('hud1_plate').visible], [false, false], '보스 전에는 막대가 없음');
        for (let i = 0; i < 500 && t.get('bossHp') === 0; i++) aim('foe');
        same([t.get('bossHp'), Math.max(...t.list('FOE_HP'))], [30, 30], '보스의 힘');
        t.set('lives', 99);
        for (let i = 0; i < 40; i++) aim('boss');
        same([t.object('hud1').visible, t.object('hud1_plate').visible], [true, true], '보스의 막대');
        for (let i = 0; i < 1500 && t.get('bossHp') > 0; i++) aim('boss');
        const was = t.get('score');
        t.hold().frames(90);
        same([t.get('bossHp'), t.object('boss').visible, t.object('hud1_plate').visible, t.get('score') - was], [0, false, false, 300], '보스를 쓰러뜨림');
        same([t.get('lives') < 99, t.list('FOE_HP').every((v) => v === -1)], [true, true], '맞은 목숨, 빈 자리 ' + t.get('lives') + ' ' + t.list('FOE_HP'));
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
    글자: { test: (t, same) => {
        t.seconds(1.4);
        same([t.object('title').clones.length, t.object('word').clones.length], [4, 4], '첫 줄');
        t.seconds(0.9);
        same(t.object('word').clones.map((c) => [c.costume, Math.round(c.size)]).length, 4, '둘째 줄');
        t.seconds(2);
        same([t.object('title').clones.length, t.object('word').clones.length], [4, 0], '모두 나감');
    } },
    박자: { objects: [dot('note'), back()], test: (t, same) => {
        t.seconds(1.48).press('d', 3).seconds(0.45).press('f', 3);
        same([t.get('combo'), t.get('score') >= 150, t.list('DONE').slice(0, 2)], [2, true, [1, 1]], '때맞춰 누름');
        t.seconds(2.5);
        same([t.get('combo'), t.list('DONE').slice(2), t.get('judge')], [0, [2, 2, 2, 2], '놓침'], '놓침');
    } },
    카메라: { objects: [dot('hero', ', visible: true'), dot('tree'), "...[1, 2].map((n) => sprite('hill' + n, { pictures: [pic.rect(484, 200, '#345')] }))", back()], test: (t, same) => {
        t.press('right', 400);
        same([t.get('hx'), Math.round(t.get('CAM_X')), Math.round(t.object('hero').x)], [1600, 660, 940], '따라가다 끝에서 멈춤');
        t.set('hx', 0).frames(90).hold('z').frames(40);
        same([t.get('CAM_ZOOM'), Math.round(t.object('hero').size / 10)], [2, 8], '확대');
        const [a, b] = ['hill1', 'hill2'].map((n) => t.object(n).x);
        same(Math.abs(Math.abs(a - b) - 480) < 0.01, true, '이어지는 배경');
        const was = t.get('CAM_X');
        t.press('space', 2).frames(2);
        same(Math.abs(t.get('CAM_X') - was) > 0.1, true, '흔들림');
        t.hold('z').frames(60);
        same(Math.abs(t.get('CAM_X') - was) < 0.5, true, '잦아듦 ' + (t.get('CAM_X') - was));
    } },
    '1인칭': { test: (t, same) => {
        t.frames(3).press('up', 200);
        same([t.get('px'), t.get('py') < 1.3 && t.get('py') > 1.1], [1.5, true], '아래 벽까지 걸음 ' + t.get('py'));
        t.set('look', 0).frames(4);
        same(t.object('room_things').clones.filter((c) => c.visible).length, 1, '보이는 유령');
        t.press('space', 2).frames(3).press('space', 2).frames(3);
        same([t.list('HP'), t.get('alive')], [[2, 0], 1], '두 번 맞힘');
        t.set('px', 6.5).set('py', 1.5).set('look', 90).frames(3).press('e', 3);
        same(t.list('TILES')[2 * 10 + 6], 0, '문이 열림');
        t.set('px', 1.5).set('py', 1.5).set('look', 0).set('HP', [2, 2]).set('GX', [6, 3.5]).set('GY', [1.5, 1.6]).frames(3);
        const seen = t.vm.displayList.filter((e) => e.isClone && e.visible).map((e) => e.scaleX);      // (the last one stands in front)
        same([seen.length, seen[1] > seen[0]], [2, true], '가까운 것이 앞에 ' + seen);
    } },
    땅: { test: (t, same) => {
        t.frames(10);
        const w = (k) => t.get(k);
        for (let n = 0; n < 420 && !w('got'); n += 3) {              // a pilot who flies to the nearest balloon
            const G = ['GX', 'GY', 'GZ'].map((k) => t.list(k)), i = G[0].map((g, k) => [Math.hypot(g - w('px'), G[2][k] - w('pz')), k]).sort((a, b) => a[0] - b[0])[0][1];
            const turn = ((((Math.atan2(G[0][i] - w('px'), G[2][i] - w('pz')) * 180) / Math.PI - w('yaw')) % 360) + 540) % 360 - 180, h = G[1][i] - w('py');
            t.hold(...(turn > 6 ? ['right'] : turn < -6 ? ['left'] : []), ...(h > 0.7 ? ['up'] : h < -0.7 ? ['down'] : [])).frames(3);
        }
        same([w('got'), t.object('hud').text, w('py') > 1.5], [1, '풍선 1 / 6', true], '풍선까지 날아감');
        t.hold('down').frames(120);
        same(w('py') < 8 && w('py') > 1.4, true, '땅에 부딪히지 않음 ' + w('py'));
        same(t.object('pen').fills > 30, true, '그려진 땅 ' + t.object('pen').fills);
    } },
    '길 찾기': { test: (t, same) => {
        t.frames(5);
        same(t.get('left') > 20, true, '먼 길 ' + t.get('left'));
        let n = 0;
        while (!t.get('caught') && n < 900) { t.frames(5); n += 5; }
        same([t.get('caught'), n > 200], [1, true], '찾아옴 ' + n);
    } },
};

export async function checkRecipes() {
    const text = fs.readFileSync(path.join(ROOT, 'docs/09-만드는-법.md'), 'utf8').replace(/\r\n/g, '\n');
    const bad = [];
    let ran = 0, main = '', whole = '';                     // main: the last code for main.js, on which a table of numbers is tried
    for (const section of text.split(/^(?=## )/m).slice(1)) {
        const word = section.match(/^## ([^:]+)/)[1];
        for (const [, kind, code] of section.matchAll(/```js ?(\w*)\n([\s\S]*?)```/g)) {
            const same = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${word}, ${what}: ${JSON.stringify(got)} (바란 것 ${JSON.stringify(want)})`); };
            const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'entry-ai-kit-'));
            try {
                if (kind === 'test') { new Function('t', code); ran++; continue; }
                if (kind === 'whole') { whole = code; continue; }          // work.mjs, all of it: for the piece of main.js after it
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
                if (whole) { fs.writeFileSync(path.join(dir, 'work.mjs'), whole.replace("'../../tools/kit.mjs'", JSON.stringify(KIT))); whole = ''; }
                else fs.writeFileSync(path.join(dir, 'work.mjs'), `import { sprite, textBox, pic, notes, hud } from ${JSON.stringify(KIT)};\nexport default { name: 'x', scenes: ${JSON.stringify(o.scenes ?? ['장면 1'])}, people: ${JSON.stringify(o.people ?? {})}, objects: [${o.objects.join(', ')}] };\n`);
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
