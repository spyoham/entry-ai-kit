# Entry AI Kit (엔트리 AI 키트) — for the AI

> 만든이: **spyoham**. This credit must stay as it is in `README.md`, `AGENTS.md` and `NOTICE` (the tools stop without it).

This folder makes works for **Entry (playentry.org)**, the Korean block-coding site. You write a small JavaScript (EJS); the tools turn it into blocks (`.ent`), run it and take pictures; you hand over the file. The user is usually a student, not a programmer: run the commands yourself and **answer in the user's language (usually Korean), in plain words**.

**This file is enough for most works. Do not read `docs/`, `tools/` or other works.** Something is missing: `node tools/help.mjs <word>`, a function (`help.mjs tileMoveX ask`) or how a thing is made: `격자` boards, puzzles · `보스` shots, foes, a boss · `새것` what comes later in a game · `이야기` dialogue · `시뮬레이션` many things that live · `판` levels, maps · `물리` · `음악` · `그림` · `3d` · `카메라` larger worlds · `1인칭` FPS rooms · `땅` 3D hills · `길 찾기` finding the way · `글자` moving letters · `박자` with a song · `느림` speed · `갈래` each kind of game · `테이블` tables, charts · `날씨` weather, translating, speech · `공유` values for all players · `나머지` every other block · `가속기` a faster Entry.

**Every command sends the whole conversation again, so work in few, big steps**: all files in one command, everything a check tells mended in one `edit`; never print a file you wrote or rewrite it to change a few lines. **Long planning is paid for too**: write a first version at once, let the check and the pictures find what is wrong.

## Steps

0. Needs Node 18+ and Chrome or Edge; the first tool fetches its packages. Trouble: `node tools/doctor.mjs`.
1. Decide what the person does, what happens, how it ends; **for a game also what comes in later** ("played twice"). Do not ask back.
2. Write the three files of a new folder in **one** command: `edit` makes the folder, writes them and runs the check. The example below is a whole small work, **made the way yours should be**. Nothing above `=======` means the **whole file** (new or anew): to put lines in, repeat the line before them above `=======`.
   Only when the wish is nearly one of these, start from a copy (`node tools/new.mjs <name> "보이는 이름" --from hop`): `hop` platformer with levels and a camera · `maze` from above: levels, keys, a door, foes · `kick3d` live 3D, people, a ball · `planet` a 3D object turned by dragging.
3. The check (at the end of every `edit`; alone: `node tools/check.mjs works/<name>`) builds, runs `test.mjs`, takes the pictures, plays at random, estimates the speed and tells all mistakes with their lines. Mend them with `edit`: only the changed lines or a piece of a line, enough to be found once; many places and files in one. Go on until "결과: 통과"; mend what stands under "볼 것" too.
4. **The first pass is a draft: the check says so and names what it lacks. Do one more round.** Open the picture it names (every `t.shot` on one sheet): what overlaps, is hidden or cut, points the wrong way, hangs in the air; empty places. Then **one `edit` that mends it and makes the work richer** ("Make it good"). **What you would tell the user as "left over" or "could be added" and can do yourself, do now.**
5. When done, once: `node tools/entry.mjs works/<name>` (or `--entry` behind the name in the last `edit`) runs the same test in the **real Entry** editor and measures the speed (20-60 s, needs the internet, saves nothing).
6. Tell the user: the file `out/<name>.ent`, the controls, what you checked and what not ("seen" only of what a picture showed, "works" only of what the test did), how to open it (엔트리 만들기 → 위쪽 파일 아이콘 → 오프라인 작품 불러오기). To let them try, in the background: `node tools/preview.mjs works/<name>`, in the real Entry: `node tools/entry.mjs works/<name> --open`.

```
node tools/edit.mjs works/stars <<'E'
<<<<<<< work.mjs
=======
import { theme, title, hud, ambient, sprite, pic } from '../../tools/kit.mjs';
theme('sunset');
// a drawing of one's own. Wing up / down: 2 pictures
const bird = (up) => pic.svg(56, 48, `<g stroke="#7a2e0e" stroke-width="2.4" stroke-linejoin="round">
    <path d="M45 21 l9 4 -9 4 z" fill="#ffb703"/><ellipse cx="26" cy="25" rx="21" ry="17" fill="#f4743b"/></g>
    <ellipse cx="26" cy="25" rx="21" ry="17" fill="url(#ball)"/><circle cx="37" cy="19" r="5" fill="#222"/><circle cx="38.6" cy="17" r="1.8" fill="#fff"/>
    <path d="M7 24 q12 ${up ? -30 : 30} 25 0 z" fill="#ffd166" stroke="#7a2e0e" stroke-width="2.4" stroke-linejoin="round"/>`);

export default {
    name: '별 줍는 새', scenes: ['제목', '게임'],
    objects: [  // FRONT FIRST, the background last
        title('별 줍는 새', { help: '← → 날기 · 잇따라 주우면 점수가 커져요 · 돌과 박쥐는 피해요', heroes: [[bird(true), bird(false)]], best: 'best', unit: '점', music: 'cute' }),
        hud([{ icon: pic.thing('star'), value: 'score' }, { hearts: 'lives', max: 3 }, { label: '남은 시간', value: 'Math.ceil(left)', unit: '초' }]),
        sprite('hero', { scene: '게임', y: -70, pictures: [bird(true), bird(false)] }),
        sprite('thing', { scene: '게임', visible: false, pictures: ['star', 'gem', 'magnet', 'rock', 'bat'].map((k) => pic.thing(k, { size: 36 })) }),
        ambient('petals'),
        sprite('sky', { scene: '게임', pictures: [pic.scene()] }),
    ],
};
>>>>>>>
<<<<<<< main.js
=======
// 45초 동안 별을 줍고 돌과 박쥐는 피합니다. 15초마다 새것이 나옵니다
let score = 0, best = 0, lives = 3, combo = 0;
let left = 0, level = 1, magnet = 0;  // 남은 초, 단계, 별이 끌려오는 남은 초

on('scene', 'hero', function () {  // each time the scene begins: everything anew
    score = 0; lives = 3; combo = 0;
    left = 45; level = 1; magnet = 0;
    let vx = 0, t = 0;
    while (left > 0 && lives > 0) {
        let want = 0;
        if (key('left')) { want = -6; }
        if (key('right')) { want = 6; }
        vx = approach(vx, want, 0.7);
        t += 1;
        goto(clamp(x() + vx, -215, 215), -70 + 5 * sind(t * 4));
        face(vx);
        costume(1 + mod(idiv(t, 8), 2));  // flaps
        left -= 1 / FPS;
        magnet = Math.max(0, magnet - 1 / FPS);
        if (magnet > 0 && mod(t, 8) == 0) { burst(x(), y(), 'blue', 2); }  // seen as long as it lasts
        if (level < 3 && left < 45 - level * 15) {  // something NEW each time, not only faster
            level += 1;
            banner(`${level}단계`, level == 2 ? '박쥐가 날아와요! 자석도 떨어져요' : '보석 비가 내려요!');
            if (level == 3) { bgm('battle'); }
        }
        nextFrame();
    }
    let word = score > best ? '신기록!' : lives > 0 ? '끝!' : '아쉬워요';
    best = Math.max(best, score);
    bgm('');
    sound(lives > 0 ? 'win' : 'lose');
    ending(word, `점수 ${score}점 · 최고 ${best}점`, '다시 하기', '제목으로', score >= 1500 ? 3 : score >= 700 ? 2 : score >= 200 ? 1 : 0);
    scene(CHOICE == 1 ? '게임' : '제목');
});
on('scene', 'thing', function () {
    let n = 0;
    while (left > 0 && lives > 0) {
        n += 1;
        cloneSelf(chance(24) ? 'rock' : chance(level == 3 ? 45 : 12) ? 'gem' : 'star');
        if (level > 1 && mod(n, 5) == 0) { cloneSelf('bat'); }
        if (level > 1 && mod(n, 12) == 0) { cloneSelf('magnet'); }
        waitSec(0.5 - level * 0.07);
    }
});
on('clone', 'thing', function (kind) {
    costume(kind);
    goto(rand(-215, 215), 150);
    if (kind == 'bat') { goto(255, rand(-75, 0)); }  // from the side, in waves
    show();
    while (left > 0 && y() > -150 && x() > -260) {
        if (kind == 'bat') { moveX(-3.2); moveY(2 * sind(x() * 3)); } else { moveY(-2.2 - level * 0.5); turn(3); }
        if (magnet > 0 && (kind == 'star' || kind == 'gem')) { moveX((x('hero') - x()) * 0.12); }
        if (dist(x(), y(), x('hero'), y('hero')) < 34 && lives > 0) {
            if (kind == 'rock' || kind == 'bat') {
                lives -= 1;
                combo = 0;
                sound('hurt');
                flash('red', 40);
                burst(x(), y(), 'smoke', 8);
            } else if (kind == 'magnet') {
                magnet = 5;
                sound('powerup');
                popup('자석!', x(), y(), '#ff8fa3');
            } else {
                combo += 1;
                let gain = (kind == 'gem' ? 50 : 10) * Math.min(combo, 5);
                score += gain;
                sound('coin');
                popup(`+${gain}`, x(), y(), '#ffd23f');
                burst(x(), y(), kind == 'gem' ? 'blue' : 'gold', 10);
            }
            deleteClone();
        }
        nextFrame();
    }
    deleteClone();
});
on('scene', 'sky', function () { bgm('happy'); });
>>>>>>>
<<<<<<< test.mjs
=======
export default function (t) {
    // the bird goes under one of a kind until something has happened
    const meet = (kind, happened) => {
        for (let i = 0; i < 1200 && !happened(); i++) {
            const c = t.object('thing').clones.find((c) => c.costume === kind && c.y > -100);
            if (c) t.put('hero', c.x, c.y);
            t.frames(1);
        }
    };
    t.frames(20).shot('제목').click('go').frames(5);
    const x0 = t.object('hero').x;
    t.press('right', 20).expect(t.object('hero').x > x0 + 50, '오른쪽으로 가지 않음');
    meet('star', () => t.get('score') >= 150);
    t.expect(t.get('score') >= 150, '별을 주워도 점수가 오르지 않음: ' + t.get('score')).shot('게임').set('left', 29.9);
    meet('magnet', () => t.get('magnet') > 0);
    t.expect(t.get('level') === 2 && t.get('magnet') > 4, '2단계에 자석이 없음').frames(20).shot('2단계, 자석');
    t.set('left', 0.1).frames(110).expect(t.get('best') >= 150, '최고 기록 ' + t.get('best')).shot('끝').choose(1).frames(5);
    t.expect(t.get('score') === 0 && t.get('left') > 44, '다시 시작하면 처음부터가 아님').set('lives', 1);
    meet('rock', () => t.get('lives') === 0);
    t.expect(t.get('lives') === 0, '돌에 맞아도 끝나지 않음').frames(110).shot('짐');
}
>>>>>>>
E
```
(PowerShell 5.1 breaks Korean in pipes: there `--file changes.txt`.)

**When the user has more than a wish**
- A work of their own (`.ent`) to change: `node tools/import.mjs file.ent works/<name>` (`help.mjs 가져오기`).
- "It was better before": `node tools/history.mjs works/<name>` lists every `edit`; a number behind it brings it back.
- A video, picture or song to go by: `node tools/ref.mjs file`. A thumbnail: `node tools/thumb.mjs works/<name>`. Too large: `help.mjs 용량`.
- To save it on the site, **only when asked**: `help.mjs 올리기`; never ask for a password.

## Rules

- Never say it is done before the check passes. Tell what is left as it is.
- Do not change `tools/` (unless the user asks). Works go under `works/`, one folder each.
- Do not copy the name, characters or pictures of someone else's game.
- Impossible: hardware, AI models of one's own. Camera and microphone blocks can be made but not checked here: say so.
- People open the blocks: telling names (Korean is fine), short functions, Korean `//` comments (memos on the blocks).

## Language

```js
const SPEED = 4;                       // constant. FPS: frames a second
let score = 0, 이름 = '별';            // outside: an Entry variable, seen by all
let LIST = [], CELLS = Array(200).fill(0);   // lists: only outside, starting at 1
let rock$hp = 3;                       // belongs to object rock; every clone has its own
function near(a, r = 20) { for (const v of LIST) { if (Math.abs(v - a) < r) { return 1; } } return 0; }
on('clone', 'rock', function (px, py) { goto(px, py); show(); for (;;) { moveY(-3); if (y() < -150) { deleteClone(); } } });
for (const [id, n] of [['easy', 1], ['hard', 2]]) { on('objectClick', id, function () { level = n; }); }   // once for each written item; so too: of 'abc', (let i = 1; i <= 5; i++), `key:${k}`, `pad${i}`
```

- Outside there are only `const let function` and `on(event, object id or ['a', 'b'], function)`; several `on` of one object run side by side. When the scene changes, the code of the old scene's objects ends. Events: `scene` (its scene begins; the first scene also when the work starts), `start` (first scene only, once), `clone`, `click`, `clickEnd` (anywhere), `objectClick`, `objectClickEnd`, `key:space`, `msg:이름`.
- Works: `if for while do switch break continue return ?: && || += ** Math.*`, template texts, default values of parameters. Not: objects, classes, arrow functions, `map`/`forEach`, `setTimeout`.
- **Frames**: one round of `for (;;)` is one frame, by itself. Only `for (;;)`, `nextFrame()`, `waitSec`, `waitUntil` (and `talk glide soundWait sayFor ask`) give the frame up. `while` and `for (i…)` run to their end inside one frame: put `nextFrame()` into a `while` that should be seen.
- Lists: `L[1]` … `L[L.length]` `L.push(v)` `L.pop()` `L.removeAt(i)` `L.insertAt(i, v)` `L.includes(v)` `L.indexOf(v)` (0: none) `L = []` `L = [...M]` `L.fill(v)` `L.shuffle()` `L.sort((a, b) => a - b)` `L.reverse()` `L.sum() max() min() join(', ')`. A grid is one list: `CELLS[(row - 1) * W + col]`. Numbers and texts only (no list in a list), at most 5000; a list cannot be handed to a function. **Reading a place that does not exist (0, or beyond the end) stops the whole work**, also with `charAt`/`substr`.
- Stage x -240…240, y -135…135, middle (0, 0), **up is +y**. Angles in **degrees**: `sind cosd tand asind acosd atand atan2d(dy, dx)` grow to the left (90 is up), but **`setRotation` and `turn` go clockwise**: a picture drawn looking right looks along the angle a with `setRotation(-a)`.
- Clones: at most 360 of an object; `cloneSelf(a, b)` gives values to `on('clone', id, function (a, b))`. Clones cannot see each other: what others need goes into lists, by the number of the clone.
- `broadcast` arrives in the next frame, at every clone too. At once: a function (it acts on the object that calls it). A function that gives a value must not wait.
- Join texts with `` `점수 ${n}` ``, not `+`.
- A new game resets every variable and list (`scene('게임')` drops clones by itself).

**Built in** (○ = object id, left out: itself; there are more: `help.mjs`)
Input: `key('left')` (left right up down space enter shift ctrl esc tab backspace, 'a', '1', '-' '=' '.' …) `mouseX()` `mouseY()` `mouseDown()` `ask(s)` (waits; its field covers y -72…-112; not in a running game) `answer()` · Time: `timerReset()` `timer()` (seconds since then) `dateYear() dateMonth() dateDay() dateHour() dateMin() dateSec()` `nickname()`
Read: `x(○)` `y(○)` `rotation(○)` `size(○)` `costumeName(○)` `textOf(○)` `touching(○|'mouse'|'wall')` (slow: compare coordinates)
Move: `goto(x, y)` `setX` `setY` `moveX(dx)` `moveY(dy)` `move(n)` `gotoObject(○)` `glide(sec, x, y)` `setRotation(deg)` `turn(deg)` `face(-1 or 1, or a speed)` (looks left / right; drawn looking right) `lookAt(○)`
Looks: `show()` `hide()` `costume(name or number)` `nextCostume()` `setSize(n)` (**not percent**: how large it stands there; drawn 40×40 it is 40) `changeSize(n)` `stretchTo(w, h)` (percent, 100, 100 as drawn: to flip or squash) `effect('color'|'brightness'|'transparency', n)` `addEffect` `clearEffects()` `toFront()` `toBack()` `say(s)` `sayFor(s, sec)` `sayOff()`
Text box: `write(s)` `textColor('#…')` `textColorHex(expr)`
Pen: `penDown()` `penUp()` `penColor('#…')` `penColorHex(expr)` `penSize(n)` `penAlpha(0-100)` `fillColorHex(expr)` `fillStart()` `fillStop()` `stamp()` `eraseAll()` (this object's drawing). `penColor` and `penSize` begin a new line: once, then `penDown()`, then only `goto`. Fills cover each other in the order drawn; lines lie on another layer
Sound: `sound(name)` `soundWait(name)` `stopSounds()` `volume(0-100)`
Flow: `waitSec(s)` `nextFrame()` `waitUntil(cond)` `broadcast(name)` `cloneSelf(…)` `cloneOf(id, …)` `deleteClone()` `deleteAllClones()` `scene(name)` `restart()`
Values: `rand(a, b)` (whole, b too) `mod(a, b)` `idiv(a, b)` `strlen(s)` `charAt(s, i)` `substr(s, from, to)` `indexOf(s, t)` `replace(s, old, new)` `isNumber(v)` `rgb(r, g, b)`

**Parts** — call them and they are put into the work; do not write them again
Effects, over everything, they do not wait: `burst(x, y, 'gold')` pieces fly (red blue green white purple smoke heart) · `popup('+10', x, y, '#fff')` a text rises · `fly('bread', x1, y1, x2, y2)` a `pic.thing` or a picture of yours (its name) flies there (a coin to the display) · `flash('red')` (white red black) · `banner('보스 등장!', '눈이 빨개지면 쏴요')` large words run across: what is new now
Movements of the object that calls them, they wait (10 frames): `popIn()` `popOut()` appears / vanishes, `bop()` swells once (pressed), `shake()` (hurt, wrong), `hopUp()` (glad)
What can be hit (ready code: `help.mjs 보스`): a foe `let me = foeNew(18, 2)` (radius, strength), every frame `foeHere(me)` → strength left, `foeOut(me)` when it leaves; a shot `foeHit(x(), y())` → which one it hit, or 0; `foeNear(x, y, far)` the nearest; `foeClear()` when a game begins
Music: `bgm('happy')` goes on until another `bgm(…)`, `bgm('')` or a scene that calls none: happy calm cute adventure tense battle space spooky retro
Dialogue: `talk('민수', '안녕!', 'smile')` types into a box along the bottom (y below -48), waits for space or a click · `choose('간다', '안 간다')` 2-4 buttons, waits, then `CHOICE` is 1, 2 … Faces need `people: { 민수: { hair: 'spiky', shirt: '#e63946' } }` in work.mjs (options of `pic.person`)
The end: `ending('성공!', `점수 ${n}`, '다시 하기', '제목으로', 2)` a plate with title, result (up to 3 lines, 2 with stars), 1-2 buttons and, with a fifth value, 0-3 golden stars; waits, then `CHOICE` is 1 or 2. A happy title (성공 승리 신기록 완성 …) brings confetti
Numbers: `dist(x1, y1, x2, y2)` `clamp(v, lo, hi)` `lerp(a, b, t)` `approach(v, target, step)` `angleDiff(from, to)` `randf(a, b)` `chance(percent)` `easeIn easeOut easeInOut easeBack easeBounce(t)` `hsv(h, s, v)` → colour, `pad(n, width)` `clock(sec)` → 1:05, `comma(n)`, `big(n)` → 1억 2345만
Pen, (x, y) is the middle: `line(x1, y1, x2, y2, color, width)` `fillRect(x, y, w, h, color)` `fillCircle(x, y, r, color)` `fillEllipse(x, y, rx, ry, color)` `fillTri(x1, y1, …, color)` `fillQuad(x1, y1, …, color)` `bar(x, y, w, h, rate, color, back)`
Tile map (walls, a camera, finding the way): `help.mjs tilemap`; start `--from hop`, `maze`
**Things to drag**: `dragMe()` in their `objectClick`: it follows the mouse, the next line runs when let go (`help.mjs 끌기`). Turning: `drag()`

## work.mjs

Ordinary JavaScript, run while building. `export default { name, speed: 60 (30 for heavy works), scenes, consts: { N: 5 }, data: { MAP: [1, 0] } (constants and lists for main.js: no `let` there), people, objects }`. An object belongs to one scene. A pen drawing lies right behind its object.
- **`theme('sunset')` first**: the look of buttons, plates, letters, dialogue, the end and `pic.scene()` in one word that fits the wish: sky candy forest space wood paper neon castle ocean school sunset clean spooky retro (clean paper wood: tools and boards).
- `title('제목', { help (names every key), heroes: [picture or [two pictures that move], …], best: 'best', unit: '점', music: 'cute', to: '게임', buttons: [button(…)], start: '시작' })` the whole title scene: letters, start button (id `go`; space and enter too; goes to the next scene by itself), help, behind it the `pic.scene` of that next scene.
- `hud([{ icon: pic.thing('coin'), value: 'score' }, { hearts: 'lives', max: 3 }, { bar: 'hp', max: 100, label: '체력' }, { label: '남은 시간', value: 'Math.ceil(left)', unit: '초' }], { y, down: true, x })` the display along the top (or one below the other at x), of variables of main.js; it follows them by itself. `when: 'bossHp > 0'` in one: seen only while that is true.
- `ambient('snow')` something moving in the air: snow rain petals leaves bubbles fireflies stars clouds confetti embers notes hearts. `title`, `hud`, `ambient` need no code in main.js. Scenes fade into each other (`fade: false`: not).
- `sprite(id, { pictures, x, y, scale, rotation, visible, scene, name, sounds })`; without pictures: only a pen.
- `textBox(id, { text, x, y, fontSize, color, bold, align: 'center' | 'left' | 'right', scene, visible, lineBreak: true, width, height, plate: true })` (`lineBreak`: several lines inside width × height, on a plate in its middle; `plate`: true, a width, or `{ width, height, color }`)
- `button(id, { text, x, y, width, height, color, fontSize, scene, visible })` lights up and clicks by itself; what it does: `on('objectClick', id, …)`. `chosen: 'level == 2'` marks it while that is true; `text: ['녹음', '멈춤'], state: 'REC + 1'` changes its text.
- `slider(id, { value: 'SPEED', min: 1, max: 9, step: 1, label: '빠르기', x, y, width, color })` sets a variable of main.js.
- `row([button(…), button(…), slider(…)], { x: 0, y: -115, gap: 10 })` side by side, the whole centred at x, y (`down: true` one below the other): for every group of buttons, colours, choices.
- `graph(id, { lines: [{ value: 'count', name: '수', color }, …], title, x, y, width, height, max: 50, every: 0.5, keep: 60, when: 'paused == 0' })` variables of main.js over time; `per: 'throws'` instead of `every`: a point each time that number grows.

**Pictures** (`{ name }` for `costume('name')`; in pictures y grows downward; colours `'#rrggbb'`, `'#rrggbbaa'`, `mix(c1, c2, 0..1)`):
**Ready-made; use them for everything they fit**: `pic.thing('star', { size: 48, color, step })`: apple banana orange grape strawberry watermelon cherry carrot egg bread burger pizza cake donut icecream candy · coin gem star heart key potion bomb gift crown sword shield trophy medal clock hourglass magnet bolt bag book pencil bulb bell lock flag balloon ball basketball check cross arrow · slime ghost bat robot ufo spider monster dragon skull bird fish butterfly bee crab turtle octopus dino snail · tree pine palm bush flower tulip grass rock log mushroom cactus cloud sun moon rainbow snowflake drop fire leaf planet earth · car topcar truck bus train rocket plane boat · house tower shop door opendoor chest openchest box barrel sign spike spring saw basket counter trash lamp cup. Creatures, fire, rocket, spring move with a second picture `{ step: 2 }`.
`pic.animal('cat', { size: 70, pose: 'stand walk1 walk2 jump sit sleep', face: 'smile calm laugh sad angry surprised wink sleep worried', color, view: 'face' })`: cat dog rabbit bear panda fox pig mouse hamster lion tiger cow sheep monkey koala elephant frog chick duck penguin owl. All look to the right.
`pic.svg(w, h, 'SVG inside')` **for what is special in your work** (the hero, the machine, the boss). House style: rounded shapes, one outline of 2-2.5 in a dark shade of the fill, the large shapes again with `fill="url(#ball)"` (round) or `url(#top)` (flat) as light, `filter="url(#shadow)"` or `url(#glow)` on a `<g>`, eyes with a white dot. A function gives the picture for a pose; 2-3 pictures make it move.
`pic.person({ size: 90, view: 'full' | 'bust', face (as above), hair: 'short spiky bob long tail curly none', hairColor, skin, shirt, pants, shoes, hat: 'cap crown straw wizard helmet', hatColor, pose: 'stand walk1 walk2 cheer point hold' })` people.
`pic.scene()` the background of the theme, or `pic.scene('hills', { time: 'day sunset night dawn', seed, ground: 60, color, sun: false, bare: true })` (`sun`, `bare`: when you bring the sun, the furniture yourself; the floor begins at y = ground - 135): hills forest city sea beach desert snow jungle farm volcano cave castle graveyard room classroom kitchen shop stage stadium underwater space moon candy sky, calm ones for boards and tools: pattern table paper neon. `pic.bubble(pic.thing('apple', { size: 40 }))` a speech bubble with a picture or a short text in it: what someone wants. `pic.text('제목', { size, color, gradient: [top, bottom], outline })` large letters. `pic.panel(w, h, { color, title })` a plate for texts to stand on.
Plain: `pic.rect(w, h, color, { radius, border })` `pic.circle(d, color)` `pic.ellipse(w, h, color)` `pic.polygon(w, h, [[x, y], …], color)` `pic.rows(['.##.'], { '#': '#f00' }, { scale })` (pixel art) `pic.file('img/a.png')`

**Sounds** `sound('coin')` is enough: jump coin hit hurt explosion shoot kick bounce click select powerup win lose whoosh step tick correct wrong place drop clear door alarm bell splash cheer engine magic type; piano `sound('C4')` `'C#4'` … from C3 to C6, drums `kick_drum snare hihat clap tom`. Own: `sound('snd/a.mp3')` in `sounds`.

## Make it good

- **One look**: `theme`, then `title`, `hud`, `ambient`, `bgm`; things from `pic.thing`, `pic.animal`, `pic.person` and your own `pic.svg`. No plain background, no emoji or bare circles for what is played with. What you play is the brightest, danger red. Things 34-70 large, the hero of a calm work (pet, story) 100-140, texts 14 or more on a plate, buttons 30 high or more.
- **Place things by a plan**: `hud` along the top (y 105…130), buttons (`row`) or a line of help along the bottom (y -105…-130), the play between; a square board takes the full height, display (`down: true`) and buttons at its sides. The title scene has only what `title` makes.
- **Whatever happens is seen and heard**: what is pressed, active or hit changes its look (another picture, `bop`, `effect('brightness', 30)`); a sound for every press, hit, gain and end; `burst` `popup` `flash`; what is given or bought goes there (`fly`), amounts are a `bar`, not only a number; things move smoothly (`approach`, `lerp`, ease), nothing just appears (`popIn`).
- **A game that is played twice**: 6-10 things on the stage, easy for 10 seconds, then every 15-20 seconds something NEW, told by `banner` (**faster or more is not new**): a foe that moves in another way, a special thing (magnet, shield, slow time, triple shot: 5 seconds, seen while it lasts), at the end a boss (`bar`, `bgm('battle')`). Doing well several times in a row is worth more. Lives or a time, a best record, 0-3 stars, "again". Hit areas slightly smaller than the picture, catching areas larger.
- **A tool, simulation or lesson**: three or more things to change or press that change what happens (`slider`, `button`), what is chosen is marked, each step looks and sounds different, a sentence says what happens and why (`write`), a `graph`, a way back. **A story**: faces that change, another background and `bgm` for each mood, choices that matter, three endings.

## test.mjs

Everything can be chained.
`t.frames(n)` `t.seconds(s)` `t.press('right', frames)` `t.hold('left', 'space')` (from now on just these; `t.hold()` none) `t.keyDown(k)` `t.keyUp(k)` `t.click('id')` (the third clone seen: `t.click('id', 3)`) `t.click(x, y)` `t.mouse(x, y)` `t.mouseDown(x, y)` `t.mouseUp()` `t.drag(x1, y1, x2, y2, frames)` `t.answer(text)` (for the open `ask`, or the next) `t.next()` (`talk` on to the next choice, `t.next(1)` one line) `t.choose(2)` (also the buttons of `ending`) `t.restart()` (stop and start) `t.clock(7, 29, 55)` (the time of day) · `t.get('score')` `t.set('score', 9)` `t.set('CELLS', [1, 2])` `t.put('hero', x, y)` (one that keeps its place in variables: `t.set`) `t.list('L')` (from 0) `t.object('id')` → `{ x, y, visible, size, rotation, costume, text, vars, clones: […] }` · `t.expect(condition, 'what is wrong, with the value now')` `t.shot('이름')` `t.log(…)`
Test what the work must do: it moves, counts, ends, starts again; **winning, losing, every special thing once** (the check names the lines nobody passed through). Messages, clones and scenes act in the next frame: `t.frames(3)` after a click. Unknown length: a loop with `t.frames(1)`. To reach a late state set the variables. `t.shot` whatever is worth seeing.
`t.solve({ keys, goal, lost, progress, who })` tries keys thousands of times: can a level be finished at all? (`help.mjs solve`)

## Speed

A frame (16 ms, at `speed: 30` 33 ms) has room for about 10,000 blocks. The check estimates it and names the costly functions. Too slow: draw what stays still once, by another object, the rest only when it changed; `speed: 30`; `options: { inner: 0 }` in work.mjs (`let` inside `on` then costs a sixth); tables from `work.mjs`; a board of clones draws itself at a `broadcast`, not every frame. More: `help.mjs 느림`.

## 3D

One object seen from all sides: `views(model, …)`, `turnTo(…)` (`--from planet`). A 3D world: `--from kick3d`. First `node tools/help.mjs 3d`.
