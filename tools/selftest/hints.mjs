// check.mjs names what is poor though nothing is wrong: tools/selftest/hints/ is full of it. Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';
import { spawn } from 'node:child_process';
import { ROOT } from '../credit.mjs';
import { buildWork } from '../build.mjs';
import { lacks, draftNote, stillDraft, untold } from '../draft.mjs';
import { keep, passes } from '../history.mjs';
import { Run, loadEnt, digits, seenFile, strange } from '../check.mjs';
import { livelyHints } from '../lively.mjs';
import { verdict } from '../cost.mjs';
import { unlike } from '../tiny.js';

const WANT = [[/under: .*보이지 않음/, '가려진 글'], [/pale: .*읽기 어려움/, '배경에 묻힌 글'], [/오브젝트 back, lost: /, '배경 뒤의 오브젝트'], [/한 가지 색이라 밋밋함 \(mover\)/, '밋밋한 화면'],
    [/upper: 높이 \d+ 인 판 upper_plate 의 위쪽에만/, '판 위쪽에 몰린 글 (여러 줄 상자)'], [/high: 높이 \d+ 인 판 tall 의 위쪽에만/, '판 위쪽에 몰린 글'],
    [/banded: 글이 판 board 의 제목 띠에 걸침/, '판의 제목 띠에 걸친 글'], [/highest: 글이 그 판 highest_plate 보다 높음/, '판보다 높은 글'],
    [/line: 글 뒤에 ball /, '글 뒤에 걸친 것'], [/판 sign: giant /, '판을 가린 것'], [/score: asker 의 말풍선에 가려짐/, '말풍선에 가려진 글'], [/foot: ask 를 하는 동안/, '입력 칸에 가려진 글'],
    [/letter: asker 의 말풍선에 가려짐/, '말풍선에 가려진 복제본의 글'], [/wider: 글이 그 판 wider_plate 보다 넓음 \(글 \d+, 판 90/, '판보다 넓은 글'], [/글상자 covered: 글자가 앞에 있는 lidded 에 가려짐/, '단추에 가려진 글자'], [/서로 겹침: beside 와 lidded \(가로 \d+, 세로 \d+/, '겹친 단추'], [/단추나 글의 판이 무대 밖으로 잘림: .*cutoff 왼쪽으로 \d+만큼 \(x 를 -18\d 이상으로\), 그림/, '무대 밖으로 잘린 단추'], [/무대 밖으로 잘림: .*edge 아래로 \d+만큼 \(y 를 -11\d 이상으로\), 그림/, '무대 밖으로 잘린 판'],
    [/글상자 twice[12]와 twice[12]의 글이 겹침/, '겹친 글'], [/누를 것끼리 처음부터 겹쳐 있음: (cup 와 hat|hat 와 cup) \(가로 1\d, 세로 3\d, 그림 "둘째"\) —/, '처음부터 겹쳐 있는 누를 것'],
    [/글상자 beyond: 글이 무대 밖으로 나감, 오른쪽으로 \d+만큼 \(x 를 1\d\d 이하로\)/, '무대 밖으로 나간 글과 옮길 자리'],
    [/글상자 ruled: 글자가 wall 그림에 그려진 선\(y -8\d\)에 걸침 \(그림 "셋째"\): 글을 (위|아래)쪽으로 \d+ 옮기거나/, '그려진 테두리에 걸친 글'], [/글상자 poking: 글자가 wall 그림에 그려진 선\(x 1[78]\d\)에 걸침/, '그려진 테두리 밖으로 나간 글']];
const ALWAYS = [[/훨씬 커져서 흐리고 옆의 것을 덮음: swollen \(그린 크기 12, 지금 24: 2\.0배\)/, '그린 것보다 훨씬 커진 그림'], [/오브젝트 brush: 이어진 굵은 선\(굵기 9\)이 \d+곳에서 끊겨/, '끊긴 굵은 선'], [/오브젝트 leaf: stretchH 로 늘였다가 .* 높이가 처음의 \d+ %/, '되풀이할수록 어긋나는 늘이기'],
    [/배경 'back' 이\(가\) .* 맨 뒤로 옮겨/, '모두를 가리는 배경'], [/끝의 nextFrame\(\) 은 빼고/, '두 프레임에 한 바퀴'], [/한 번도 돌지 않은 코드: on\('msg:마지막 판', 'good'\)/, '돌지 않는 코드'], [/한 번도 지나가지 않은 곳[^\n]*\n {4}main\.js:\d+ {2}nine = Math\.min\(nine, 5\);\n(?! {4}main)/, '아무도 지나가지 않은 if (바깥 것 하나만)'], [/판 'cover' 이\(가\) 'found' 을\(를\) 늘 가리게 되어/, '글을 가리는 판']];

const check = (...more) => new Promise((done) => {
    const p = spawn(process.execPath, [path.join(ROOT, 'tools/check.mjs'), path.join(ROOT, 'tools/selftest/hints'), ...more], { cwd: ROOT });
    let all = '';
    p.stdout.on('data', (d) => { all += d; });
    p.stderr.on('data', (d) => { all += d; });
    p.on('close', () => done(all));
});

/** what a first version lacks: named for a bare game, nothing for the example; told once */
async function checkDraft() {
    const bad = [], small = fs.mkdtempSync(path.join(os.tmpdir(), 'entry-ai-kit-')), id = '.selftest-draft-' + process.pid, dir = path.join(ROOT, 'out', id), is = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what}: ${JSON.stringify(got)} (바란 것 ${JSON.stringify(want)})`); };
    try {
        fs.writeFileSync(path.join(small, 'work.mjs'), `import { sprite, pic } from ${JSON.stringify(url.pathToFileURL(path.join(ROOT, 'tools/kit.mjs')).href)};\nexport default { name: 'x', objects: [sprite('a', { pictures: [pic.circle(40, '#fff')] })] };\n`);
        fs.writeFileSync(path.join(small, 'main.js'), "let score = 0;\non('start', 'a', function () {\n    waitSec(1);\n    banner(`${score}단계`, score > 3 ? '보스가 나와요' : '더 빨라져요!');\n    ending('끝', '점수');\n});\n");
        const b = await buildWork(small, { out: path.join(small, 'x.ent') }), what = lacks(b);
        is(what.map((t) => t.match(/^main\.js:4 '더 빨라져요!'|음악|최고 기록|얼마나 잘했는지|제목 장면|눈에 안 띔|한 벌의 모습/)?.[0]), ["main.js:4 '더 빨라져요!'", '음악', '최고 기록', '얼마나 잘했는지', '제목 장면', '눈에 안 띔', '한 벌의 모습'], '빠진 것');
        is([draftNote(b, 0, true).split('\n').length, draftNote(b, 1, true), draftNote(b, 1, true, 60), draftNote(b, 1, true, 3).split('.')[0], draftNote(b, 2, true, 3)], [8, null, null, '아직 초안과 거의 같습니다 (처음 통과한 뒤 3줄 바뀜)', null], '처음 통과했을 때, 거의 그대로면 한 번 더');
        for (const w of ['stars', 'hop', 'maze', 'kick3d', 'planet']) is(lacks(await buildWork(path.join(ROOT, 'works', w), { out: path.join(small, 'y.ent') })), [], `works/${w}`);
        const put = (t) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'main.js'), t); }, state = [];
        const more = Array.from({ length: 20 }, (_, i) => `줄 ${i}`).join('\n');
        for (const [t, end] of [['a', '실패'], ['b', '통과'], ['c', ''], ['d', '통과'], [more, '통과']]) { put(t); keep(dir, { end }); const p = passes(dir); state.push([!!stillDraft({ dir, themed: false, work: { objects: [] } }), p.count, p.changed]); }
        is(state, [[false, 0, 0], [true, 1, 0], [false, 1, 2], [true, 2, 2], [false, 3, 0]], '처음 통과한 것과 거의 같은지');
    } finally { for (const d of [small, dir, path.join(ROOT, '.history', id)]) fs.rmSync(d, { recursive: true, force: true }); }
    return ['처음 통과한 작품이 초안임을, 무엇이 빠졌는지와 함께 한 번 알림', bad.join('\n     ')];
}

/** a small work of these two files -> what buildWork gives */
async function small(objects, code, then) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'entry-ai-kit-'));
    try {
        fs.writeFileSync(path.join(dir, 'work.mjs'), `import { sprite, slider, button, textBox, pic, ambient, graph, hud } from ${JSON.stringify(url.pathToFileURL(path.join(ROOT, 'tools/kit.mjs')).href)};\nexport default { name: 'x', objects: [${objects}] };\n`);
        fs.writeFileSync(path.join(dir, 'main.js'), code);
        return await then(await buildWork(dir, { out: path.join(dir, 'x.ent') }));
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
/** what is told about works with little to do, two suns, and the line on which a work stops */
async function checkTold() {
    const bad = [], is = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what}: ${JSON.stringify(got)} (바란 것 ${JSON.stringify(want)})`); };
    const todo = (b) => lacks(b).map((t) => t.match(/^해 볼 것이 (없음|\d가지뿐임)/)?.[1]).filter(Boolean), A = "sprite('a', { pictures: [pic.circle(40, '#f00')] })", TURNS = "let v = 1;\non('start', 'a', function () { for (;;) { turn(v); } });\n";
    await small(A, TURNS, (b) => is(todo(b), ['없음'], '보기만 하는 작품'));
    await small(`slider('fast', { value: 'v', min: 0, max: 9 }), button('back', {}), ${A}`, TURNS + "on('objectClick', 'back', function () { v = 1; });\n", (b) => is(todo(b), ['2가지뿐임'], '해 볼 것 둘'));
    await small(`slider('fast', { value: 'v', min: 0, max: 9 }), button('back', {}), ${A}`, TURNS + "on('objectClick', ['back', 'a'], function () { v = 1; });\n", (b) => is(todo(b), [], '해 볼 것 셋'));
    // a game against time in which nothing special comes, a lesson that always says the same, a story without choices
    const lack = (b, re) => lacks(b).map((t) => t.match(re)?.[0]).filter(Boolean), GAME = "let left = 9, score = 0;\non('start', 'a', function () {\n    while (left > 0) { left -= 1 / FPS; if (key('a')) { score += 1; } nextFrame(); }\n    ending('끝', '점수');\n});\n";
    const poor = /^(처음부터 끝까지 똑같음|잠깐 세지는 물건이 없음|잇따라 잘해도 똑같이 받음)/;
    await small(A, GAME, (b) => is(lack(b, poor), ['처음부터 끝까지 똑같음', '잠깐 세지는 물건이 없음', '잇따라 잘해도 똑같이 받음'], '밋밋한 놀이'));
    await small(A, GAME.replace('score = 0', 'score = 0, combo = 0, shield = 0').replace('score += 1;', "score += combo; shield = 5; banner('방패!', '5초 동안'); } if (shield > 0) { shield = Math.max(0, shield - 1 / FPS);"), (b) => is(lack(b, poor), [], '새것이 있는 놀이'));
    const LONG = "textBox('why', { text: '물이 끓으면 물속에서 수증기 방울이 생겨 위로 올라갑니다', lineBreak: true, width: 200, height: 60 }), ", same = /^(설명 'why' 이\(가\) 늘 같은 글임|일어나는 일에 소리가 없음)/;
    await small(LONG + A, TURNS, (b) => is(lack(b, same), ["설명 'why' 이(가) 늘 같은 글임", '일어나는 일에 소리가 없음'], '설명이 그대로인 작품'));
    await small(LONG + A, TURNS + "on('key:a', 'why', function () { write('불을 끄니 방울이 사라졌어요'); sound('splash'); });\n", (b) => is(lack(b, same), [], '설명이 바뀌는 작품'));
    await small(A, "on('start', 'a', function () { " + "talk('나', '그래'); ".repeat(6) + '});\n', (b) => is(lack(b, /^(고를 것이 없음|표정이 바뀌지 않음|배경이 하나뿐임|분위기가 바뀌어도)/), ['고를 것이 없음', '표정이 바뀌지 않음', '배경이 하나뿐임', '분위기가 바뀌어도'], '밋밋한 이야기'));
    // (a scene begins with the foremost object: one that asks too early waits for a frame)
    await small("sprite('front', { pictures: [pic.circle(20, '#0f0')] }), " + A, "let left = 0, ran = 0, L = [];\non('start', 'front', function () { hide(); while (left > 0 && L.length > 0) { ran += 1; nextFrame(); } });\non('start', 'a', function () { left = 5; L = [1]; });\n", async (b) => {
        const run = new Run(await loadEnt(b.file), { names: b.names }).frames(20);
        is([run.get('ran') > 10, b.notes.map((n) => n.text).filter((w) => /main\.js:2 장면이 시작되면 .*'front' 은\(는\) left, L .*'a' 이/.test(w)).length], [true, 1], '장면이 시작될 때 너무 일찍 묻는 코드');
    });
    // (lines are broken at the spaces, and a test reads the text as it was written)
    await small("textBox('t', { text: '가나다 라마바사 아자차카타파하', lineBreak: true, width: 90, height: 60, fontSize: 14 })", "on('key:a', 't', function () { write('하나둘셋 넷다섯여섯 일곱여덟'); });\n", async (b) => {
        const run = new Run(await loadEnt(b.file), { names: b.names }), box = b.project.objects[0].entity.text;
        run.press('a', 3);
        is([box, run.object('t').text, run.vm.targetById.get('t').entity.text], ['가나다\n라마바사\n아자차카타파하', '하나둘셋 넷다섯여섯 일곱여덟', '하나둘셋\n넷다섯여섯\n일곱여덟'], '띄어 쓴 곳에서 바뀌는 줄');
    });
    const sky = (more) => `sprite('sun', { pictures: [pic.thing('sun')] }), ${A}, sprite('sky', { pictures: [pic.scene('hills'${more})] })`, two = (b) => b.warnings.filter((w) => /해나 달이 이미 있어 'sun'/.test(w)).length;
    await small(sky(''), TURNS, (b) => is(two(b), 1, '해가 둘'));
    await small(sky(', { sun: false }'), TURNS, (b) => is(two(b), 0, '하늘의 해를 뺌'));
    // (the block round a body stands on the line of its "if", not on the last one inside)
    await small(A, "let L = [1, 2], n = 0;\non('start', 'a', function () {\n    waitSec(0.1);\n    n = 5;\n    if (L[n] > 2) {\n        n = 1;\n        n = 2;\n    } else {\n        n = 3;\n    }\n});\n", async (b) => {
        const run = new Run(await loadEnt(b.file), { trace: true, names: b.names }).frames(20);
        is(run.explained(b).map((e) => e.split('\n').at(-1).trim()), ['main.js:5  if (L[n] > 2) {'], '작품이 멈춘 줄');
    });
    // a button for whose letters there is no room, a graph without room for its lines
    await small("button('b', { text: '아주 아주 길게 쓴 단추의 글', width: 60 }), graph('g', { title: '긴 제목이 있는 그래프', lines: [{ value: 'n', name: '이름이 긴 값' }, { value: 'n', name: '또 하나' }], width: 150, height: 80 }), " + A, "let n = 1;\n", (b) => is([b.warnings.filter((w) => /button\('b'\): .*글자가 너무 작아집니다 \(\d\)\. width 를 \d+ 으로/.test(w)).length, b.warnings.filter((w) => /graph\('g'\): 높이가 80 이면/.test(w)).length, b.project.objects.some((o) => o.id === 'g_half')], [1, 1, false], '좁은 단추와 낮은 그래프'));
    return ['밋밋한 놀이·수업·이야기, 해 볼 것이 적은 작품, 둘로 보이는 해, 너무 일찍 묻는 코드, 멈춘 줄을 바로 알림', bad.join('\n     ')];
}

/** where things stand, texts in the middle of their plate, pictures that are blown up, keys nobody is told of, the stopwatch, scripts as functions */
async function checkPlaces() {
    const bad = [], is = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what}: ${JSON.stringify(got)} (바란 것 ${JSON.stringify(want)})`); };
    const STILL = "on('objectClick', 'box', function () { bop(); });\n", room = (more, y, x = 60) => `sprite('box', { x: ${x}, y: ${y}, pictures: [pic.thing('box', { size: 40 })] }), sprite('clock', { x: -150, y: 40, pictures: [pic.thing('clock', { size: 50 })] }), sprite('back', { pictures: [pic.scene('room'${more})] })`;
    const about = (b) => b.warnings.map((w) => w.match(/공중에 떠 있음: box \(아래 끝 y -?\d+\)|액자 에 'clock'/)?.[0]).filter(Boolean);
    await small(room('', 0), STILL, (b) => is(about(b), ['공중에 떠 있음: box (아래 끝 y -20)', "액자 에 'clock'"], '뜬 상자와 액자에 걸친 시계'));
    await small(room(', { bare: true }', -62), STILL, (b) => is(about(b), [], '바닥에 선 상자, 빈 벽'));
    await small(room(', { bare: true }', 0), "on('start', 'box', function () { goto(0, -60); });\n", (b) => is(about(b), [], '코드가 옮기는 상자'));
    const box = (more) => `textBox('t', { text: '한 줄', y: 20, lineBreak: true, width: 150, height: 80, fontSize: 15, plate: true })${more}`;
    await small(box(''), "on('key:a', 't', function () { sound('coin'); });\n", (b) => is(b.project.objects[0].entity.y, -7.5, '바뀌지 않는 한 줄은 처음부터 판의 가운데'));
    await small(box(''), "on('key:a', 't', function () { write('이 글은 한 줄에 다 들어가지 않는 꽤 긴 글입니다'); });\non('key:b', 't', function () { write(3 + 4); });\n", async (b) => {
        const run = new Run(await loadEnt(b.file), { names: b.names }), y = () => run.object('t').y, seen = [run.frames(3) && y()];
        seen.push(run.press('a', 3) && y(), run.press('b', 3) && y());
        is(seen, [-7.5, 9.5, -7.5], '한 줄, 세 줄, 다시 한 줄: 늘 판의 가운데');
    });
    for (const [n, want] of [[100, ['a (그린 크기 20, 지금 100: 5.0배)']], [20, []]]) await small("sprite('a', { pictures: [pic.svg(20, 20, '<rect width=\"20\" height=\"20\" fill=\"#f00\"/>')] })", `on('start', 'a', function () { setSize(${n}); });\n`, async (b) => {
        const run = new Run(await loadEnt(b.file), { names: b.names, start: false });
        run.tell = { drawn: b.drawn };
        run.begin();
        run.frames(60);
        is(run.hints.map((h) => h.match(/그린 크기보다 훨씬 커져서 .*?: (.*?\))/)?.[1]).filter(Boolean), want, `setSize(${n})`);
    });
    const A = "sprite('a', { pictures: [pic.circle(40, '#f00')] })", KEYS = "let n = 0;\non('start', 'a', function () { for (;;) { if (key('space') || mouseDown()) { n += 1; } if (key('q')) { n = 0; } } });\n";
    await small(A, KEYS, (b) => is(untold(b).map((t) => t.match(/: (.*?) —/)?.[1]), ['스페이스 (main.js:2), Q (main.js:2)'], '적혀 있지 않은 키'));
    await small(A + ", textBox('how', { text: '클릭: 하나 더, Q 키: 처음부터' })", KEYS, (b) => is(untold(b), [], '적혀 있는 키'));
    await small(A, "let n = 0;\non('start', 'a', function () { timerReset(); waitSec(1); n = timer(); });\n", async (b) => { const run = new Run(await loadEnt(b.file), { names: b.names }).frames(90); is(Math.round(run.get('n')), 1, 'timerReset() 만 불러도 초시계가 감'); });
    await small(A, "let n = 0;\non('start', 'a', function () { waitSec(1); n = timer(); });\n", (b) => is(b.warnings.filter((w) => /timer\(\) 는 timerStart\(\)/.test(w)).length, 1, '시작하지 않은 초시계'));
    await small("ambient('bubbles', { id: 'air' }), sprite('back', { pictures: [pic.scene('sea')] })", "let n = 0;\n", async (b) => { const run = new Run(await loadEnt(b.file), { names: b.names }); let top = -200; for (let i = 0; i < 40; i++) top = Math.max(top, ...run.frames(20).object('air').clones.map((c) => c.y)); is(top < -40 && top > -60, true, `물방울은 물속에만 (${top})`); });
    await small("textBox('how', { text: '끝에서 끝까지 닿는 안내 글 · 방향키: 움직이기 · 스페이스: 뛰기', fontSize: 17, plate: true })", "let n = 0;\n", (b) => { const [t, p] = b.project.objects; is(p.sprite.pictures[0].dimension.width / 2 < 462 && t.entity.fontSize >= 13.6 && t.entity.fontSize < 17, true, `판의 여백 (판 ${p.sprite.pictures[0].dimension.width / 2}, 글 ${t.entity.fontSize})`); });
    // (the parts of the kit bring no warnings of their own, and their labels live in their functions)
    await small("slider('fast', { value: 'n', min: 0, max: 9, label: '빠르기' }), graph('many', { lines: [{ value: 'n', name: '수' }], title: '수', max: 120, width: 125, height: 88 }), hud([{ label: '수', value: 'n' }]), " + A, "let n = 1;\non('objectClick', 'a', function () { n += 1; choose('하나', '둘'); talk('', '그래'); });\non('msg:x', 'a', function () { let was = ''; for (;;) { if (was != n) { was = n; } } });\non('key:q', 'a', function () { broadcast('x'); });\n", async (b) => {
        const run = new Run(await loadEnt(b.file), { names: b.names }).frames(10), said = () => ['fast_label', 'many_high', 'many_half', 'many_low'].map((k) => run.object(k).text), one = said();
        run.set('n', 0).frames(10);
        is([b.warnings, one, said()[0]], [[], ['빠르기 1', '120', '60', '0'], '빠르기 0'], '키트의 부품이 낸 알림, 눈금의 글');
    });
    // (one thing that views turn, in each of two scenes; a list read with + 1)
    await small(A + ", sprite('c', { pictures: [pic.circle(9, '#00f')] })", "const L = ['', '하나', '둘'];\nlet k = 0;\non('start', 'a', function () { for (;;) { drag(); k += DRAG_X; } });\non('objectClick', 'c', function () { dragMe(); say(L[k + 1]); });\n", (b) => is(b.warnings, [], '한 곳에서만 부르는 drag, 일부러 비운 첫 자리'));
    // (Entry cannot tell '741' from 741: a test gets the number, and is told when it asks for the text)
    await small(A, "let CODE = '';\non('start', 'a', function () { CODE = CODE + '7'; CODE = CODE + '41'; });\n", async (b) => {
        const run = new Run(await loadEnt(b.file), { names: b.names }).frames(3), file = path.join(b.dir, 'test.mjs');
        fs.writeFileSync(file, "export default function (t) {\n    t.expect(t.get('CODE') === '741', '비밀번호');\n}\n");
        is([run.get('CODE'), digits(file).map((d) => d.split(' — ')[0])], [741, ["test.mjs:2 t.get('CODE') === '741'"]], '숫자로만 된 글');
    });
    const board = (more, n) => `let N = 0;\non('start', 'a', function () { for (let i = 1; i <= ${n}; i++) { cloneSelf(i); } });\non('clone', 'a', function (i) { goto(mod(i, 20) * 20 - 190, idiv(i, 20) * 20 - 100); ${more} });\n`;
    const EACH = 'for (;;) { let sum = 0; for (let k = 1; k <= 4; k++) { sum += mod(i * k + N, 7); } if (sum > 12 || N > 900) { costume(1); } else { setY(idiv(i, 20) * 20 - 100); } }';
    for (const [code, n, want] of [[EACH, 300, ['a 의 복제본 300개']], [EACH, 60, []], ['waitUntil(N > 100);', 300, []]]) await small(A, board(code, n), async (b) => is(new Run(await loadEnt(b.file), { names: b.names }).frames(90).hints.map((h) => h.match(/^a 의 복제본 \d+개/)?.[0]).filter(Boolean), want, '저마다 매 프레임 일하는 복제본'));
    // (Entry paints a picture with a brightness dot by dot: that is counted, and told where it is much. The transparency costs next to nothing)
    const glow = (what) => `let k = 0;\non('start', 'a', function () { for (let i = 1; i <= 20; i++) { cloneSelf(i); } for (;;) { k += 1; } });\non('clone', 'a', function (i) { goto(i * 20 - 210, 0); for (;;) { effect('${what}', mod(k + i, 50)); } });\n`;
    for (const [what, want] of [['brightness', [true, 1]], ['transparency', [false, 0]]]) await small("sprite('a', { pictures: [pic.circle(120, '#f00')] })", glow(what), async (b) => { const run = new Run(await loadEnt(b.file), { names: b.names }).frames(60); is([run._usual > 8, run.hints.filter((h) => /^a: 색·밝기 효과에 한 프레임 \d+\.\d ms/.test(h)).length], want, '효과의 값: ' + what); });
    is([verdict(5, 60), verdict(12, 60).match(/초당 \d+프레임/)?.[0], verdict(40, 30).match(/^초당 \d+프레임쯤으로 느립니다/)?.[0]], ['괜찮음', '초당 42프레임', '초당 25프레임쯤으로 느립니다'], '빠르기를 말하는 글');
    // (drawn with the pen, and a slider: there is more to see than the one object that is a picture)
    const INK = "sprite('ink', { visible: false, pictures: [pic.circle(9, '#fff')] }), sprite('back', { pictures: [pic.rect(480, 270, '#123')] })", LAMP = "sprite('lamp', { x: 200, y: 90, pictures: [pic.circle(60, '#fd0')] }), ";
    const lines = (n) => `let n = 5;\non('start', 'ink', function () { for (;;) { eraseAll(); for (let i = 1; i <= ${n}; i++) { line(i * 20 - 130, 0, i * 20 - 130, n * 9, '#f00', 6); } } });\n`;
    for (const [what, things, n, want] of [['붓으로 그린 무대', LAMP, 12, 0], ['전등 하나뿐인 무대', LAMP, 1, 1], ['밀대만 있는 무대', "slider('size', { value: 'n', min: 1, max: 9, label: '크기' }), ", 1, 0]]) await small(things + INK, lines(n), async (b) => {
        const run = new Run(await loadEnt(b.file), { names: b.names, watch: b.watch }).frames(900);
        is(livelyHints(b.watch, [run.lively.told]).filter((h) => h.includes('볼 것이 거의')).length, want, what);
    });
    { const log = console.log, said = []; console.log = (t) => said.push(t); try { strange(['works/x', '--all', '--shots'], ['--all', '--fast']); strange(['--fast'], ['--all', '--fast']); } finally { console.log = log; } is(said.map((t) => t.slice(0, 30)), ['주의: --shots 은(는) 없는 선택이라 아무 일도'.slice(0, 30)], '없는 선택'); }
    // (the scripts of a work stay as they are written, unless it wants them as functions)
    for (const [more, want] of [['', [0, 30]], ['], options: { inner: 0 }, uses: [', [1, 30]]]) await small(A + more, "let n = 0;\non('start', 'a', function () { let k = 0; for (let i = 1; i <= 30; i++) { k += 1; n = k; nextFrame(); } });\n", async (b) => { const run = new Run(await loadEnt(b.file), { names: b.names }).frames(40); is([b.stats.functions, run.get('n')], want, '함수로 만든 스크립트' + (more && ' (inner: 0)')); });
    return ['공중에 뜬 물건과 벽에 겹친 물건, 판의 가운데에 오는 글, 너무 커진 그림, 적혀 있지 않은 키, 초시계, 물속의 물방울, 숫자로만 된 글, 바쁜 복제본, 색·밝기 효과의 값, 붓으로 그린 무대, 없는 선택, 함수로 만든 스크립트', bad.join('\n     ')];
}

export async function checkHints() {
    const text = await check('--again'), again = await check();
    const blind = text.includes('그림 없이 확인합니다');
    // the small pictures for entry.mjs: a picture is like itself, and not like another
    if (!blind) { const all = JSON.parse(fs.readFileSync(seenFile('hints'), 'utf8')).shots, a = all[0], b = all.at(-1), far = [unlike(a.look, a.look), unlike(a.look, b.look)]; if (far[0] !== 0 || far[1] < 0.1) return [['그림이 같은지 견주기', far.join()]]; }
    const missed = [...(blind ? [] : WANT), ...ALWAYS].filter(([r]) => !r.test(text)).map(([, what]) => what);
    const extra = /(good|fine|found|titled|lined|floor|shiny|between): |판 (plate|cover|named)\b|near[12]/.test(text) ? ['잘 보이는 글을 탓함'] : [];
    return [[`"볼 것"이 흠을 모두 짚음${blind ? ' (브라우저가 없어 그림은 빼고)' : ''}`, missed.length || extra.length || !text.includes('결과: 통과') ? [...missed.map((m) => m + ' 을 놓침'), ...extra].join(', ') + '\n' + text : ''],
        ['바뀐 것이 없으면 다시 확인하지 않음', /방금 확인한 그대로/.test(again) && again.includes('결과: 통과') ? '' : again], await checkDraft(), await checkTold(), await checkPlaces()];
}
