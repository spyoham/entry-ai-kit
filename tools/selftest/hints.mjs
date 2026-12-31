// check.mjs names what is poor though nothing is wrong: tools/selftest/hints/ is full of it. Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';
import { spawn } from 'node:child_process';
import { ROOT } from '../credit.mjs';
import { buildWork } from '../build.mjs';
import { lacks, draftNote, stillDraft } from '../draft.mjs';
import { keep, passes } from '../history.mjs';
import { Run, loadEnt } from '../check.mjs';

const WANT = [[/under: .*보이지 않음/, '가려진 글'], [/pale: .*읽기 어려움/, '배경에 묻힌 글'], [/오브젝트 back, lost: /, '배경 뒤의 오브젝트'], [/한 가지 색이라 밋밋함 \(mover\)/, '밋밋한 화면'],
    [/upper: 높이 \d+ 인 판 upper_plate 의 위쪽에만/, '판 위쪽에 몰린 글 (여러 줄 상자)'], [/high: 높이 \d+ 인 판 tall 의 위쪽에만/, '판 위쪽에 몰린 글'],
    [/banded: 글이 판 board 의 제목 띠에 걸침/, '판의 제목 띠에 걸친 글'], [/highest: 글이 그 판 highest_plate 보다 높음/, '판보다 높은 글'],
    [/line: 글 뒤에 ball /, '글 뒤에 걸친 것'], [/판 sign: giant /, '판을 가린 것'], [/score: asker 의 말풍선에 가려짐/, '말풍선에 가려진 글'], [/foot: ask 를 하는 동안/, '입력 칸에 가려진 글'],
    [/letter: asker 의 말풍선에 가려짐/, '말풍선에 가려진 복제본의 글'], [/wider: 글이 그 판 wider_plate 보다 넓음 \(글 \d+, 판 90/, '판보다 넓은 글'], [/글상자 covered: 글자가 앞에 있는 lidded 에 가려짐/, '단추에 가려진 글자'], [/서로 겹침: beside 와 lidded \(가로 \d+, 세로 \d+/, '겹친 단추'], [/단추나 글의 판이 무대 밖으로 잘림: .*cutoff 왼쪽으로 \d+만큼 \(x 를 -18\d 이상으로\), 그림/, '무대 밖으로 잘린 단추'], [/무대 밖으로 잘림: .*edge 아래로 \d+만큼 \(y 를 -11\d 이상으로\), 그림/, '무대 밖으로 잘린 판'],
    [/글상자 beyond: 글이 무대 밖으로 나감, 오른쪽으로 \d+만큼 \(x 를 1\d\d 이하로\)/, '무대 밖으로 나간 글과 옮길 자리']];
const ALWAYS = [[/오브젝트 brush: 이어진 굵은 선\(굵기 9\)이 \d+곳에서 끊겨/, '끊긴 굵은 선'], [/오브젝트 leaf: stretchH 로 늘였다가 .* 높이가 처음의 \d+ %/, '되풀이할수록 어긋나는 늘이기'],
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
        fs.writeFileSync(path.join(dir, 'work.mjs'), `import { sprite, slider, button, textBox, pic } from ${JSON.stringify(url.pathToFileURL(path.join(ROOT, 'tools/kit.mjs')).href)};\nexport default { name: 'x', objects: [${objects}] };\n`);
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
        is([run.get('ran') > 10, b.warnings.filter((w) => /main\.js:2 장면이 시작되면 .*'front' 은\(는\) left, L .*'a' 이/.test(w)).length], [true, 1], '장면이 시작될 때 너무 일찍 묻는 코드');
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
    return ['밋밋한 놀이·수업·이야기, 해 볼 것이 적은 작품, 둘로 보이는 해, 너무 일찍 묻는 코드, 멈춘 줄을 바로 알림', bad.join('\n     ')];
}

export async function checkHints() {
    const text = await check('--again'), again = await check();
    const blind = text.includes('그림 없이 확인합니다');
    const missed = [...(blind ? [] : WANT), ...ALWAYS].filter(([r]) => !r.test(text)).map(([, what]) => what);
    const extra = /(good|fine|found|titled): |판 (plate|cover|named)\b/.test(text) ? ['잘 보이는 글을 탓함'] : [];
    return [[`"볼 것"이 흠을 모두 짚음${blind ? ' (브라우저가 없어 그림은 빼고)' : ''}`, missed.length || extra.length || !text.includes('결과: 통과') ? [...missed.map((m) => m + ' 을 놓침'), ...extra].join(', ') + '\n' + text : ''],
        ['바뀐 것이 없으면 다시 확인하지 않음', /방금 확인한 그대로/.test(again) && again.includes('결과: 통과') ? '' : again], await checkDraft(), await checkTold()];
}
