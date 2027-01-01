// theme, title, hud, ambient and the drawings with a name: every one of them can be made, and wrong use is told.
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';
import { ROOT } from '../credit.mjs';
import { buildWork, BuildError } from '../build.mjs';
import { loadEnt, Run } from '../check.mjs';
import { pic, row, button } from '../kit.mjs';
import { THEMES, theme, forget, look, bright, ink, remarks } from '../theme.mjs';
import { KINDS as SCENES } from '../scenery.mjs';
import { THING_NAMES } from '../things.mjs';
import { ANIMALS } from '../animals.mjs';
import { AIRS, title, hud } from '../screens.mjs';
import { TILE_KINDS, drawTiles, tileOf, groundOf } from '../tiles.mjs';
import { livelyHints } from '../lively.mjs';

const light = (c) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(c.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [light(a), light(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

export async function checkScreens() {
    const out = [], bad = [];
    // ---- every drawing comes out as a picture of the size it says, and no two are the same
    const drawn = new Map();
    const look1 = (what, p) => { if (!p?.svg || !(p.w > 0 && p.h > 0) || /NaN|undefined/.test(p.svg)) bad.push(`${what}: ${JSON.stringify(p)?.slice(0, 200)}`); else if (drawn.has(p.svg)) bad.push(`${what}: ${drawn.get(p.svg)} 와 같은 그림`); else drawn.set(p.svg, what); };
    for (const k of THING_NAMES) look1(`thing ${k}`, pic.thing(k));
    for (const k of ANIMALS) for (const pose of ['stand', 'walk1', 'walk2', 'jump', 'sit', 'sleep']) look1(`animal ${k} ${pose}`, pic.animal(k, { pose }));
    for (const k of ANIMALS) { const box = new Set(['stand', 'walk1', 'walk2', 'jump', 'sit', 'sleep'].map((pose) => { const p = pic.animal(k, { pose }); return `${p.w}x${p.h}`; })); if (box.size > 1) bad.push(`animal ${k}: 자세마다 크기가 다름 ${[...box]}`); }
    for (const k of SCENES) for (const time of ['day', 'night']) { const p = pic.scene(k, { time }); if (p.w !== 480 || p.h !== 270 || /NaN|undefined/.test(p.svg)) bad.push(`scene ${k} ${time}`); }
    // (squares of a map: each kind alone, in a row, over and beside others; a colour of one's own; the ground of every theme)
    for (const k of TILE_KINDS) for (const color of [undefined, '#5a7f4a']) { const tiles = { '#': tileOf(color ? { kind: k, color } : k, '#'), B: tileOf('stone', 'B') }, rows = ['#.##.', '..##B', 'BB#BB']; look1(`tile ${k} ${color ?? ''}`, drawTiles({ at: (c, r) => rows[r]?.[c] ?? '.', tiles, floor: k === 'wall' ? '#5d5470' : null, c0: 0, r0: 0, w: 5, h: 3, S: 24 })); }
    for (const t of Object.keys(THEMES)) if (!TILE_KINDS.includes(groundOf(t))) bad.push(`주제 ${t} 의 땅 ${groundOf(t)}`);
    for (const [f, a] of [[(k) => tileOf(k, '#'), 'gras'], [pic.thing, 'aple'], [pic.animal, 'dogg'], [pic.scene, 'hill']]) { let told = ''; try { f(a); } catch (e) { told = e.message; } if (!/없습니다/.test(told)) bad.push(`없는 이름 ${a}: ${told || '그냥 넘어감'}`); }
    out.push([`이름으로 부르는 그림 ${drawn.size}가지(지도의 칸 ${TILE_KINDS.length}가지까지)와 배경 ${SCENES.length}곳`, bad.splice(0).join('\n     ')]);
    // ---- the letters of every theme can be read on its plates and buttons
    for (const name of Object.keys(THEMES)) {
        theme(name);
        const l = look();
        for (const [what, c] of [['plate', l.plate], ['panel', l.panel]]) if (contrast(ink(c), c) < 4) bad.push(`${name}: ${what} ${c} 위의 글 ${ink(c)} 의 대비 ${contrast(ink(c), c).toFixed(1)}`);
        forget();
    }
    let told = '';
    try { theme('바다'); } catch (e) { told = e.message; }
    if (!/ocean/.test(told)) bad.push(`없는 주제: ${told || '그냥 넘어감'}`);
    forget();
    for (const [f, want] of [
        [() => hud([{ label: '아주 긴 이름의 점수 '.repeat(5), value: 'a' }]), /무대\(468\)를 넘습니다/], [() => row([1, 2].map((n) => button('b' + n, { text: 'a', width: 300 }))), /무대\(480\)를 넘습니다/],
        [() => hud({ value: 'score' }), /배열/], [() => hud([{ value: 3 }]) && hud([{ value: '' }]), /변수 이름/], [() => title('제목', { air: 'dust' }), /ambient\('dust'\)/],
    ]) { let said = ''; try { f(); } catch (e) { said = e.message; } if (!want.test(said)) bad.push(`${want}: ${said || '그냥 넘어감'}`); }
    // ---- what does not fit: shorter bars, a second line, two rows
    remarks();
    const spots = (list) => [...new Set(list.flat(Infinity).filter((o) => !/_plate$/.test(o.id)).map((o) => Math.round(o.entity.y / 10) * 10))].join(' '), inside = (list) => list.flat(Infinity).every((o) => Math.abs(o.entity.x) < 236);
    const four = ['a', 'b', 'c', 'd'], long = (more) => hud(four.map((v) => ({ ...more, label: '아주 긴 이름의 점수', value: v }))), buttons = (n, width, y) => row(Array.from({ length: n }, (_, i) => button('b' + i, { text: '가', width })), { y });
    for (const [what, make, want] of [['막대 넷', () => hud(four.map((v) => ({ bar: v, label: '배고픔' }))), '120 0'], ['긴 이름 넷', () => long(), '120 90 1'], ['단추 넷', () => buttons(4, 113, -115), '-110 0'], ['단추 다섯', () => buttons(5, 130, -115), '-70 -110 1'], ['위의 단추 다섯', () => buttons(5, 130, 100), '100 50 1']]) {
        const list = make(), is = `${spots(list)} ${remarks().length}`;
        if (is !== want || !inside(list)) bad.push(`${what}: ${is} (바란 것 ${want})${inside(list) ? '' : ', 무대 밖'}`);
    }
    out.push([`주제 ${Object.keys(THEMES).length}가지의 글이 읽히고, 들어가지 않는 것은 줄을 나누고, 잘못 쓴 것을 알림`, bad.splice(0).join('\n     ')]);
    // ---- the work that uses it all, and one of a single scene without the veil
    const dir = path.join(ROOT, 'tools/selftest/screens'), b = await buildWork(dir, { out: path.join(os.tmpdir(), 'entry-ai-kit-screens.ent') }), run = new Run(await loadEnt(b.file), { names: b.names });
    (await import(url.pathToFileURL(path.join(dir, 'test.mjs')).href)).default(run);
    bad.push(...run.failed, ...run.errors, ...run.missing, ...run.stale);
    const small = fs.mkdtempSync(path.join(os.tmpdir(), 'entry-ai-kit-'));
    try {
        const kit = url.pathToFileURL(path.join(ROOT, 'tools/kit.mjs')).href;
        const build = async (work, main, host) => { fs.writeFileSync(path.join(small, 'work.mjs'), `import { sprite, pic, ambient, title, button, hud } from ${JSON.stringify(kit)};\nexport default ${work};\n`); fs.writeFileSync(path.join(small, 'main.js'), main); const r = await buildWork(small, { out: path.join(small, 'x.ent') }); return Object.assign(new Run(await loadEnt(r.file), { names: r.names, host, watch: r.watch }), { told: r.warnings, notes: r.notes.map((n) => n.text), dull: function () { return livelyHints(r.watch, [this.lively.told]); } }); };
        const code = `let left = 1, n = 0;\non('scene', 'a', function () { left = 1; n = 0; while (left > 0) { left -= 1 / FPS; nextFrame(); } waitUntil(key('space')); scene('장면 1'); });\non('scene', 'b', function () { while (left > 0) { n += 1; waitSec(0.2); } });\n`;
        const one = await build(`{ name: 'x', objects: [sprite('a', { pictures: [pic.circle(20, '#fff')] }), sprite('b', { pictures: [pic.circle(20, '#000')] })] }`, code);
        one.frames(100).press('space', 2).frames(100);
        if (one.get('n') < 4 || one.stale.length) bad.push(`장면이 하나인 작품을 다시 열기: 둘째 판에 ${one.get('n')}번, ${one.stale}`);
        // (b stands in front of a and reads what a has not set yet: it begins a frame later; where that does not help, the hint)
        const turned = "{ name: 'x', objects: [sprite('b', { pictures: [pic.circle(20, '#fff')] }), sprite('a', { pictures: [pic.circle(20, '#000')] })] }";
        const late = await build(turned, code);
        late.frames(100).press('space', 2).frames(100);
        if (late.get('n') < 4 || late.stale.length) bad.push(`앞에 있는 오브젝트가 먼저 묻는 작품: 둘째 판에 ${late.get('n')}번, ${late.stale}`);
        // (the title begins with a key too, after it was let go; code of one's own at a button of the first scene runs when the work starts)
        const keys = await build("{ name: 'x', scenes: ['제목', '게임'], objects: [title('가나'), button('b', { text: '가', y: -100, scene: '제목' }), sprite('a', { scene: '게임', pictures: [pic.circle(20, '#fff')] })] }", `let n = 0, seen = 0;\non('scene', 'b', function () { seen += 1; });\non('scene', 'a', function () { n += 1; waitSec(1); scene('제목'); });\n`);
        const began = []; keys.keyDown('space').frames(20); began.push(keys.get('n')); keys.keyUp('space').frames(5).press('space', 3).frames(20); began.push(keys.get('n')); keys.frames(90).press('enter', 3).frames(20); began.push(keys.get('n'), keys.get('seen'));
        if (began.join() !== '0,1,2,2') bad.push(`제목에서 키로 시작하기: ${began} (바란 것 0,1,2,2)`);
        // (a display that says no scene goes where its numbers change: not where a game is only made ready)
        const stands = async (scenes, items, main) => {
            const r = await build(`{ name: 'x', scenes: ${JSON.stringify(scenes)}, objects: [${scenes[0] === '제목' ? "title('가나'), " : ''}${scenes.map((c, i) => `sprite('s${i}', { scene: '${c}', pictures: [pic.circle(20, '#fff')] })`)}, hud([${items}])] }`, 'let n = 0;\nfunction more() { n += 1; }\n' + main), t = r.vm.targets.find((x) => /^hud\d+$/.test(x.id));
            return `${r.vm.scenes.find((x) => x.id === t.sceneId).name} ${r.notes.filter((w) => /hud 는 그 값/.test(w)).length}`;
        };
        const N = "{ label: '수', value: 'n' }", MORE = "', function () { more(); });\n", where = [
            await stands(['제목', '고르기', '놀이'], N, "on('scene', 's1', function () { n = 0; });\non('scene', 's2" + MORE), await stands(['제목', '놀이', '끝'], N, "on('scene', 's1" + MORE), await stands(['놀이', '끝'], N, "on('scene', 's0" + MORE),
            await stands(['제목', '고르기', '놀이'], N, "on('scene', 's1', function () { n = 5; });\n"), await stands(['제목', '고르기', '놀이'], "{ label: '시간', value: 'Math.floor(timer())' }", "on('scene', 's2', function () { timerReset(); });\n")];
        if (where.join(' · ') !== '놀이 1 · 놀이 0 · 놀이 1 · 고르기 0 · 놀이 1') bad.push(`장면을 적지 않은 hud 의 자리: ${where.join(' · ')}`);
        const two = await build(turned, code.replace('{ left = 1; n = 0;', '{ nextFrame(); nextFrame(); left = 1; n = 0;'));
        two.frames(100).press('space', 2).frames(100);
        if (two.stale.length !== 1 || !/on\('scene', 'b'/.test(two.stale[0])) bad.push(`둘째 판에 곧바로 끝나는 코드를 알리지 않음: ${two.stale}`);
        // music: again and again, another song at once, none in a scene that asks for none, on without a break into a scene that asks for the same
        const heard = [], host = { playBgm: (s) => heard.push(`${run2.frame} ${s.name}`), stopBgm: () => heard.push(`${run2.frame} -`) };
        let run2 = { frame: 0 };
        run2 = await build(`{ name: 'x', scenes: ['가', '나', '다'], objects: ['가', '나', '다'].map((scene, i) => sprite('abc'[i], { scene, pictures: [pic.circle(20, '#fff')] })) }`, `on(['start', 'scene'], ['a', 'b'], function () { bgm('battle'); });
on('msg:boss', 'a', function () { bgm('bgm_spooky'); });
on('key:s', 'a', function () { broadcast('boss'); });
on('key:n', ['a', 'b'], function () { nextScene(); });`, host);
        run2.frames(1500).press('s', 2).frames(60).press('n', 2).frames(100).press('n', 2).frames(100);
        // (the song is 11.71 s long: 703 frames)
        const want = [[3, 'battle'], [707, 'battle'], [1411, 'battle'], [1504, 'bgm_spooky'], [1566, 'battle'], [1667, '-']];
        if (heard.length !== want.length || want.some(([at, name], i) => heard[i].split(' ')[1] !== name || Math.abs(parseInt(heard[i]) - at) > 6)) bad.push(`bgm: ${heard.join(' · ')}`);
        heard.length = 0;
        run2 = await build(`{ name: 'x', scenes: ['가', '나'], objects: [sprite('a', { scene: '가', pictures: [pic.circle(20, '#fff')] }), sprite('b', { scene: '나', pictures: [pic.circle(20, '#fff')] })] }`, `on('scene', ['a', 'b'], function () { bgm('battle'); });
on('key:n', 'a', function () { nextScene(); });`, host);
        run2.frames(300).press('n', 2).frames(1000);
        if (heard.length !== 2 || Math.abs(parseInt(heard[1]) - 705) > 70 || heard.some((h) => !/battle/.test(h))) bad.push(`이어지는 음악: ${heard.join(' · ')}`);
        // a game that is empty and always the same, one with enough to see, a calm work with a small hero, with a large one alone, with things around it
        const game = (every, news) => build(`{ name: 'x', scenes: ['가', '나'], objects: [sprite('b', { scene: '가', pictures: [pic.circle(20, '#fff')] }), sprite('hero', { scene: '나', y: -90, pictures: [pic.circle(40, '#fff')] }), sprite('rock', { scene: '나', visible: false, pictures: [pic.circle(30, '#f00', { name: '돌' }), pic.circle(30, '#0f0', { name: '별' })] })] }`, `let t = 0;
on('scene', 'b', function () { waitSec(0.1); scene('나'); });
on('scene', 'hero', function () { t = 0; while (t < 30) { t += 1 / FPS; setX(100 * sind(t * 90)); nextFrame(); } ending('끝', '끝'); });
on('scene', 'rock', function () { for (;;) { cloneSelf(${news ? "t > 12 ? '별' : '돌'" : "'돌'"}); waitSec(${every}); } });
on('clone', 'rock', function (k) { costume(k); goto(rand(-200, 200), 150); show(); while (y() > -130) { moveY(-2); nextFrame(); } deleteClone(); });`);
        const pet = (size, around = 0) => build(`{ name: 'x', objects: [sprite('pet', { pictures: [pic.circle(${size}, '#fff')] }), ...Array.from({ length: ${around} }, (_, i) => sprite('thing' + i, { x: 70 * i - 200, y: -80, pictures: [pic.circle(40, '#f80')] })), sprite('back', { pictures: [pic.rect(480, 270, '#224466')] })] }`, `let n = 0;\non('objectClick', 'pet', function () { n += 1; bop(); });\n`);
        const dull = async (work) => { const run = await work; return run.frames(1700).dull().map((h) => (/비어 보임/.test(h) ? '빔' : /새로 나오는 것이 없음/.test(h) ? '같음' : /pet 하나인데 작음/.test(h) ? '작음' : /pet 하나: 둘레에/.test(h) ? '혼자' : h)).join(' '); };
        const said = [await dull(game(2, false)), await dull(game(0.25, true)), await dull(pet(50)), await dull(pet(120)), await dull(pet(120, 3))];
        if (JSON.stringify(said) !== JSON.stringify(['빔 같음', '', '작음', '혼자', ''])) bad.push(`밋밋한 것을 알리기: ${JSON.stringify(said)}`);
        const tune = await build(`{ name: 'x', scenes: ['가', '나'], objects: [sprite('a', { scene: '가', pictures: [pic.circle(20, '#fff')] }), sprite('b', { scene: '나', pictures: [pic.circle(20, '#fff')] })] }`, `on('scene', 'b', function () { for (;;) { soundWait('bgm_happy'); } });
on('key:n', 'a', function () { nextScene(); });`);
        if (!tune.told.some((w) => /bgm\('happy'\)/.test(w))) bad.push(`soundWait 로 되풀이하는 음악을 알리지 않음: ${tune.told}`);
        // clones that all go to one place: told that they lie in a heap, and not with keepApart(…); what comes in a heap is meant so
        const flock = (more, from = 'rand(-220, 220), rand(-110, 110)') => build(`{ name: 'x', objects: [sprite('mob', { visible: false, pictures: [pic.rect(50, 30, '#fff')] }), sprite('back', { pictures: [pic.rect(480, 270, '#224466')] })] }`, `on('start', 'mob', function () { for (let i = 1; i <= 8; i++) { cloneSelf(i); } });
on('clone', 'mob', function (i) { goto(${from}); show(); for (;;) { let d = dist(x(), y(), 0, 0); if (d > 4) { moveX(-x() / d * 1.6); moveY(-y() / d * 1.6); } ${more} } });`);
        const flocks = [];
        for (const a of [[''], ['keepApart(40);'], ['', '100 + i * 5, 60']]) { const run = await flock(...a), h = run.frames(900).dull().filter((t) => /mob 의 복제본이 한 덩어리로 겹침.*keepApart\(30\)/.test(t)).length, c = run.object('mob').clones; flocks.push(h, Math.min(...c.flatMap((p, i) => c.slice(0, i).map((q) => Math.hypot(p.x - q.x, p.y - q.y)))) > 25); if (run.errors.length) bad.push(run.errors[0]); }
        if (flocks.join() !== '1,false,0,true,0,false') bad.push(`한곳으로 모이는 복제본: ${flocks} (바란 것 1,false,0,true,0,false)`);
        // heroes at the right look to the left, but not when there are letters on them
        const title2 = await build("{ name: 'x', scenes: ['제목', '게임'], objects: [title('가나', { heroes: [pic.thing('bird'), pic.svg(40, 40, '<rect width=\"40\" height=\"40\" fill=\"#fff\"/><text x=\"20\" y=\"28\">5</text>'), pic.thing('bat'), pic.thing('fish')] }), sprite('a', { scene: '게임', pictures: [pic.circle(20, '#fff')] })] }", 'let n = 0;\n'), ways = [1, 2, 3, 4].map((i) => 'title_hero' + i).map((id) => title2.frames(3).object(id)).map((o) => [Math.sign(o.x), o.direction > 180]);
        if (ways.some(([side, left], i) => left !== (side > 0 && i !== 1))) bad.push(`제목 주인공이 보는 쪽: ${JSON.stringify(ways)}`);
        // a press goes through what an effect holds over an object, also to something without a press of its own, and not beside it
        const under = await build(`{ name: 'x', objects: [sprite('pet', { pictures: [pic.circle(80, '#fff')] }), sprite('back', { pictures: [pic.rect(480, 270, '#224466')] })] }`, `let n = 0, wide = 0;\non('objectClick', 'pet', function () { n += 1; popup('쓰다듬었어요 쓰다듬었어요', x(), y() - 20); burst(x(), y(), 'heart', 20); wide += 1; });\n`);
        under.frames(5).click('pet').frames(8).click('pet').frames(8).click(0, 0).frames(8);
        const pressed = under.get('n');
        under.click(90, 0).frames(3);
        if (pressed !== 3 || under.get('n') !== 3 || under.failed.length) bad.push(`떠 있는 글 아래의 것을 누르기: ${pressed}, 옆을 누르면 ${under.get('n')} (바란 것 3, 3) ${under.failed}`);
        for (const kind of AIRS) { const run = await build(`{ name: 'x', speed: 30, objects: [ambient('${kind}'), sprite('a', { pictures: [pic.rect(480, 270, '#224466')] })] }`, 'let n = 0;\non(\'start\', \'a\', function () { n = 1; });\n'); run.frames(400); const c = run.object('air1').clones; if (run.errors.length || !c.length || c.some((k) => Math.abs(k.x) > 330 || Math.abs(k.y) > 200)) bad.push(`ambient ${kind}: ${run.errors[0] ?? c.length + '개, 무대를 벗어남'}`); }
    } catch (e) { bad.push(e instanceof BuildError ? e.message : e.stack); } finally { fs.rmSync(small, { recursive: true, force: true }); }
    out.push(['제목, 점수판, 떠다니는 것, 막, 띠, 별, 날아가는 것, 지도의 칸, 음악, 다시 여는 장면, 밋밋한 작품을 알리기', bad.join('\n     ')]);
    return out;
}
