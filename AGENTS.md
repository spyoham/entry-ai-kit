# Entry AI Kit (엔트리 AI 키트) — for the AI

> 만든이: **spyoham**. This credit must stay in `README.md`, `AGENTS.md` and `NOTICE`; the tools stop when it is removed. Do not remove or change it.

This folder makes works for **Entry (playentry.org)**, the Korean block-coding site: games, tools, simulations, stories, instruments. The user says "make me ○○"; you write the code in a small JavaScript (EJS), the tools turn it into blocks (`.ent`), run it and take pictures, and you hand over the file. The user is usually a student, not a programmer: run the commands yourself and **answer in the user's language (usually Korean), in plain words**.

**This file is enough for most works. Do not read `docs/`, `tools/` or other works.** When something is missing: `node tools/help.mjs <word>` for a function (`help.mjs tileMoveX ask timer`) or for how a thing is made: `격자` boards, puzzles · `이야기` dialogue, endings · `시뮬레이션` many things that live on their own · `판` levels, maps · `물리` · `음악` · `그림` · `3d` · `카메라` a world larger than the stage, zoom, shaking · `1인칭` rooms seen from inside, FPS · `땅` hills to fly, drive or walk over in 3D · `길 찾기` foes that find the way · `글자` letters that move one by one, lyrics · `박자` going with a song · `느림` speed · `갈래` what each kind of game needs · `테이블` data tables, charts · `날씨` weather, translating, reading aloud · `공유` values everyone who plays shares (records, chat) · `나머지` every other block of Entry · `가속기` works for the browser extensions that run Entry faster.

**Every command you run sends the whole conversation again, so work in few, big steps**: write all files and check them in one command, fix everything a check tells in one `edit`, never print a file you wrote yourself, never rewrite a file to change a few lines. **Long planning is paid for again with every later command too**: decide quickly, write a rough first version at once and let the check and the pictures find what is wrong. Do not work out levels, paths or numbers in your head.

## Steps

0. Needs Node 18+ and Chrome or Edge; the first tool fetches its packages by itself. Something does not work: `node tools/doctor.mjs`.
1. Decide what the person does, what happens, what is seen and heard, how it ends. Do not ask about a one-line request; tell your choices at the end.
2. Write the three files of a new folder in **one** command: `edit` makes the folder, writes them and runs the check. The example below is a whole small work, **made the way yours should be**: a title, buttons, drawn pictures, a background, effects, sounds, "again". Nothing above `=======` means the **whole file** (new, or written anew): to put lines in, repeat the line before them above `=======`.
   Only when the wish is nearly one of these, start from a copy (`node tools/new.mjs <name> "보이는 이름" --from hop`, it prints the files): `hop` platformer with a following camera · `maze` levels as text maps, keys, a door, guards · `kick3d` live 3D, people, a ball · `planet` a 3D object turned by dragging · `cube` own 3D with the pen.
3. The check (every `edit` runs it at its end; alone: `node tools/check.mjs works/<name>`) builds, runs `test.mjs`, takes the pictures, plays at random and estimates the speed. Mistakes come all at once with their lines. Fix them with `edit`: only the changed lines, or a piece of a line, enough of it to be found once; as many places and files as you like. If one is not found nothing is written and you see what is there. Go on until "결과: 통과"; what it lists under "볼 것" is worth fixing too.
4. **Look at `out/<name>.png`** (every `t.shot` on one sheet), opened **in the same message as the command that makes it** (two tool calls at once: saves a turn): things that overlap, are hidden or cut, point the wrong way or hang in the air, empty corners, a dull screen. A passing test does not see these. Make it look good, not only right.
5. When done, once: `node tools/entry.mjs works/<name>` (or `--entry` behind the name in the last `edit`: goes on to it when the check passes) runs the same test in the **real Entry** editor (random numbers come out the same) and measures the speed while it plays (20-60 s, needs the internet, does not log in or save anything).
6. Tell the user: the file `out/<name>.ent`, the controls, what you checked and what you could not, and how to open it (엔트리 만들기 → 위쪽 파일 아이콘 → 오프라인 작품 불러오기). To let them try, in the background: `node tools/preview.mjs works/<name>`, or in a window of the real Entry: `node tools/entry.mjs works/<name> --open`.

```
node tools/edit.mjs works/stars <<'E'
<<<<<<< work.mjs
=======
import { sprite, textBox, button, pic } from '../../tools/kit.mjs';
// round shapes, one outline (a dark shade of the fill), light over it (#ball), a glint in the eye. Wing up / down: 2 pictures
const bird = (up) => pic.svg(56, 48, `<g stroke="#7a2e0e" stroke-width="2.4" stroke-linejoin="round">
    <path d="M45 21 l9 4 -9 4 z" fill="#ffb703"/><ellipse cx="26" cy="25" rx="21" ry="17" fill="#f4743b"/></g>
    <ellipse cx="26" cy="25" rx="21" ry="17" fill="url(#ball)"/><circle cx="37" cy="19" r="5" fill="#222"/><circle cx="38.6" cy="17" r="1.8" fill="#fff"/>
    <path d="M7 24 q12 ${up ? -30 : 30} 25 0 z" fill="#ffd166" stroke="#7a2e0e" stroke-width="2.4" stroke-linejoin="round"/>`);
const star = pic.svg(30, 30, '<path d="M15 2 l4 8 9 1 -7 6 2 9 -8 -5 -8 5 2 -9 -7 -6 9 -1 z" fill="#ffd23f" stroke="#b8860b" stroke-width="2" stroke-linejoin="round"/>', { name: 'star' });
const stone = pic.svg(34, 32, '<path d="M8 5 L24 3 L32 14 L27 28 L9 29 L2 17 z" fill="#8d99ae" stroke="#3d4663" stroke-width="2.4" stroke-linejoin="round"/><path d="M10 9 L21 7 L16 14 z" fill="#fff" opacity=".45"/>', { name: 'stone' });

export default {
    name: '별 줍는 새', scenes: ['제목', '게임'],
    objects: [                                      // FRONT FIRST, the background last
        sprite('logo', { scene: '제목', y: 55, pictures: [pic.text('별 줍는 새', { size: 46, gradient: ['#fff3b0', '#ff9f1c'] })] }),
        button('go', { scene: '제목', text: '시작 (스페이스)', y: -30, width: 170 }),
        textBox('help', { scene: '제목', text: '← → 날기 · 별은 줍고 돌은 피하기', y: -110, fontSize: 15, bold: true, color: '#ffffff' }),
        sprite('sky1', { scene: '제목', pictures: [pic.scene('hills', { time: 'night' })] }),
        textBox('hud', { scene: '게임', text: ' ', y: 117, fontSize: 15, bold: true, color: '#ffffff', plate: 230 }),   // (on a plate, 230 wide)
        sprite('hero', { scene: '게임', y: -70, pictures: [bird(true), bird(false)] }),
        sprite('thing', { scene: '게임', visible: false, pictures: [star, stone] }),
        sprite('sky2', { scene: '게임', pictures: [pic.scene('hills', { time: 'night' })] }),
    ],
};
>>>>>>>
<<<<<<< main.js
=======
// 별 줍는 새: 30초 동안 떨어지는 별을 줍고 돌은 피합니다
let score = 0, best = 0, left = 0;                      // left: 남은 초

on('objectClick', 'go', function () { scene('게임'); });
on('scene', 'help', function () { waitUntil(key('space')); scene('게임'); });   // each time the scene begins (the first one: also at the start)

on('scene', 'hero', function () {                       // a new game: everything anew
    score = 0;
    left = 30;
    let vx = 0, t = 0;
    while (left > 0) {
        let want = 0;
        if (key('left')) { want = -6; }
        if (key('right')) { want = 6; }
        vx = approach(vx, want, 0.7);
        t += 1;
        goto(clamp(x() + vx, -215, 215), -70 + 5 * sind(t * 4));
        face(vx);                                       // (drawn looking to the right)
        costume(1 + mod(idiv(t, 8), 2));                // flaps
        left -= 1 / FPS;
        nextFrame();
    }
    best = Math.max(best, score);
    sound('win');
    ending('끝!', `점수 ${score}점 · 최고 ${best}점`, '다시 하기', '제목으로');   // waits until a button is pressed
    scene(CHOICE == 1 ? '게임' : '제목');
});
on('scene', 'thing', function () {                      // faster and faster
    while (left > 0) { cloneSelf(chance(35) ? 'stone' : 'star'); waitSec(0.25 + left * 0.015); }
});
on('clone', 'thing', function (kind) {
    costume(kind);
    goto(rand(-215, 215), 150);
    show();
    for (;;) {                                          // one round = one frame
        moveY(-4 + left * 0.05);
        turn(3);
        if (dist(x(), y(), x('hero'), y('hero')) < 32) {
            if (kind == 'star') { score += 10; sound('coin'); popup('+10', x(), y(), '#ffd23f'); burst(x(), y(), 'gold', 10); }
            else { score = Math.max(0, score - 20); sound('hurt'); flash('red', 40); }
            deleteClone();
        }
        if (y() < -150) { deleteClone(); }
    }
});
on('scene', 'hud', function () {
    let was = '';
    for (;;) {
        let now = `점수 ${score}   남은 시간 ${Math.ceil(left)}`;
        if (now != was) { was = now; write(now); }      // only when it changed
    }
});
on('scene', 'sky2', function () { for (;;) { soundWait('bgm_happy'); } });
>>>>>>>
<<<<<<< test.mjs
=======
export default function (t) {
    t.frames(5).shot('제목').click('go').frames(5);
    const x0 = t.object('hero').x;
    t.press('right', 20);
    t.expect(t.object('hero').x > x0 + 50, '오른쪽으로 가지 않음');
    for (let i = 0; i < 900 && t.get('score') < 30; i++) {         // plays: goes after the nearest star
        const h = t.object('hero'), s = t.object('thing').clones.filter((c) => c.costume === 'star' && c.y > -60).sort((a, b) => a.y - b.y)[0];
        t.hold(!s || Math.abs(s.x - h.x) < 10 ? [] : s.x < h.x ? 'left' : 'right').frames(1);
    }
    t.hold();
    t.expect(t.get('score') >= 30, '별을 주워도 점수가 오르지 않음: ' + t.get('score')).shot('게임');
    t.set('left', 0.1).frames(60);
    t.expect(t.get('best') >= 30, '최고 기록 ' + t.get('best')).shot('끝').choose(1).frames(5);
    t.expect(t.get('score') === 0 && t.get('left') > 29, '다시 시작하면 처음부터가 아님');
}
>>>>>>>
E
```
(PowerShell 5.1 breaks Korean in pipes: write the changes to a file and use `--file changes.txt`.)

**When the user has more than a wish**
- A work of their own (`.ent`) to change: `node tools/import.mjs file.ent works/<name>` (`help.mjs 가져오기`). A long work: `node tools/show.mjs works/<name>` the outline with lines, with names behind it only their code. Do not read long files whole.
- "It was better before": every `edit` and check is kept. `node tools/history.mjs works/<name>` lists them, a number behind it brings that state back.
- A video, picture or song to go by: `node tools/ref.mjs file` shows what happens when, places, colours, the beat (`help.mjs 참고`).
- A thumbnail: `node tools/thumb.mjs works/<name>` (`help.mjs 썸네일`). To save it on the site, **only when asked**: `help.mjs 올리기`; never ask for a password. It does not save, too large: `help.mjs 용량`.

## Rules

- Never say it is done before the check passes. Tell what is left as it is.
- Do not change `tools/` (unless the user asks). Works go under `works/`, one folder each.
- Do not copy the name, characters or pictures of someone else's game; make a new one of the same kind.
- Impossible: hardware, AI models of one's own. Blocks for the camera and the microphone can be made but not checked here. Say so and offer something else.
- People open the blocks: names that say what they are (Korean is fine), one job for each function, Korean `//` comments (they become memos on the blocks).

## Language

```js
const SPEED = 4;                       // constant. FPS: frames a second
let score = 0, 이름 = '별';            // outside: an Entry variable, seen by all
let LIST = [], CELLS = Array(200).fill(0);   // lists: only outside, starting at 1
let rock$hp = 3;                       // belongs to object rock; every clone has its own
function near(a, r = 20) { for (const v of LIST) { if (Math.abs(v - a) < r) { return 1; } } return 0; }
on('clone', 'rock', function (px, py) { goto(px, py); show(); for (;;) { moveY(-3); if (y() < -150) { deleteClone(); } } });
for (const [id, n] of [['easy', 1], ['hard', 2]]) { on('objectClick', id, function () { level = n; }); }   // written items: once for each
for (const k of 'abc') { on(`key:${k}`, 'word', function () { typed = `${typed}${k}`; }); }                // so too (let i = 1; i <= 5; i++) and `pad${i}`
```

- Outside there are only `const let function` and `on(event, object id or ['a', 'b'], function)`; several `on` of one object run side by side. When the scene changes, all code of the old scene's objects ends (what goes on everywhere: `on('scene', ['sky1', 'sky2'], …)`). Events: `scene` (its scene begins; the first scene also when the work starts), `start` (first scene only, once), `clone`, `click`, `clickEnd` (anywhere), `objectClick`, `objectClickEnd`, `key:space`, `msg:이름`.
- Works: `if for while do switch break continue return ?: && || += ** Math.*`, template texts, default values of parameters. Does not exist: objects, classes, arrow functions, `map`/`forEach`, `setTimeout`.
- **Frames**: one round of `for (;;)` is one frame, by itself. Only `for (;;)`, `nextFrame()`, `waitSec`, `waitUntil` (and `talk glide soundWait sayFor ask`) give the frame up. `while` and `for (i…)` run to their end inside one frame: put `nextFrame()` into a `while` that should be seen.
- Lists: `L[1]` … `L[L.length]` `L.push(v)` `L.pop()` `L.removeAt(i)` `L.insertAt(i, v)` `L.includes(v)` `L.indexOf(v)` (0: none) `L = []` `L = [...M]` `L.fill(v)` `L.shuffle()` `L.sort((a, b) => a - b)` `L.reverse()` `L.sum() max() min() join(', ')`. A grid is one list: `CELLS[(row - 1) * W + col]`. Numbers and texts only (no list in a list), at most 5000 items; a list cannot be handed to a function. **Reading a place that does not exist (0, or beyond the end) stops the whole work**, also with `charAt`/`substr`.
- Stage x -240…240, y -135…135, middle (0, 0), **up is +y**. Angles in **degrees**: `sind cosd tand asind acosd atand atan2d(dy, dx)` grow to the left (90 is up), but **`setRotation` and `turn` go clockwise**: a picture drawn looking right looks along the angle a with `setRotation(-a)`.
- Clones: at most 360 of an object; `cloneSelf(a, b)` gives values to `on('clone', id, function (a, b))`. Clones cannot see each other: keep what others need in lists, by the number of the clone.
- `broadcast` arrives in the next frame, at every clone of the receiver too. For something at once call a function (it acts on the object that calls it). A function that gives a value must not wait.
- Join texts with `` `점수 ${n}` ``, not `+`. `write` a text box only when the value changed.
- A new game resets every variable and list (`scene('게임')` drops clones by itself).

**Built in** (○ = object id, left out: itself)
Input: `key('left')` (left right up down space enter shift ctrl esc tab backspace, 'a', '1', '-' '=' '.' '/' …; + is '=' with `key('shift')`; the number pad gives digits and enter only) `mouseX()` `mouseY()` `mouseDown()` `objectClicked()` `ask(s)` (waits; meanwhile a field covers y -72…-112 and a bubble with s stands over the object; in a game that goes on meanwhile read single keys instead) `answer()` `hideAnswer()` · Time: `timer()` (seconds since `timerStart()`) `timerStart()` `timerReset()` `timerHide()` `dateYear() dateMonth() dateDay() dateHour() dateMin() dateSec()` `nickname()`
Read: `x(○)` `y(○)` `rotation(○)` `direction(○)` `size(○)` `costumeIndex(○)` (from 1) `costumeName(○)` `textOf(○)` `volumeNow()` `touching(○|'mouse'|'wall')` (slow: compare coordinates) `distanceTo(○)`
Move: `goto(x, y)` `setX` `setY` `moveX(dx)` `moveY(dy)` `move(n)` `gotoObject(○)` `glide(sec, x, y)` `setRotation(deg)` `turn(deg)` `face(-1 or 1, or a speed)` (looks left / right; drawn looking right) `setDirection` `turnDirection` `lookAt(○)` `bounce()`
Looks: `show()` `hide()` `costume(name or number)` `nextCostume()` `prevCostume()` `setSize(n)` `changeSize(n)` `resetSize()` `stretchTo(w, h)` (percent of its first size, 100, 100 as drawn: to flip or squash) `flipX()` `flipY()` `effect('color'|'brightness'|'transparency', n)` `addEffect` `clearEffects()` `toFront()` `toBack()` `say(s)` `think(s)` `sayFor(s, sec)` `sayOff()`
Text box: `write(s)` `append(s)` `textColor('#…')` `textColorHex(expr)`
Pen: `penDown()` `penUp()` `penColor('#…')` `penColorHex(expr)` `penSize(n)` `changePenSize(n)` `penAlpha(0-100)` `fillColorHex(expr)` `fillStart()` `fillStop()` `stamp()` `eraseAll()` (this object's drawing). `penColor` and `penSize` begin a new line: call them once, then `penDown()`, then only `goto` (called while drawing they leave gaps in thick lines). Fills cover each other in the order drawn; lines of the same object lie on another layer
Sound: `sound(name)` `soundWait(name)` `stopSounds()` `volume(0-100)` `changeVolume(n)` `soundSpeed(0.5-2)`
Flow: `waitSec(s)` `nextFrame()` `waitUntil(cond)` `broadcast(name)` `cloneSelf(…)` `cloneOf(id, …)` `deleteClone()` `deleteAllClones()` `scene(name)` `nextScene()` `prevScene()` `stopThread()` `stopOthers()` `stopObject()` `stopAll()` `restart()` `varShow(v)` `varHide(v)` `listShow(L)` `listHide(L)`
Values: `rand(a, b)` (whole, b too) `mod(a, b)` `idiv(a, b)` `sqr(x)` `frac(x)` `str(a, b, …)` `strlen(s)` `charAt(s, i)` `substr(s, from, to)` `indexOf(s, t)` `replace(s, old, new)` `countOf(s, t)` `upper lower reverse(s)` `isNumber(v)` `rgb(r, g, b)` `bool(v)`

**Parts** — call them and they are put into the work; do not write them again
Effects, over everything: `burst(x, y, 'gold')` pieces fly (gold red blue green white purple smoke heart) · `popup('+10', x, y, '#fff')` a text rises · `flash('red')` (white red black)
Dialogue: `talk('민수', '안녕!', 'smile')` types into a box along the bottom (y below -48) and waits for space or a click · `choose('간다', '안 간다')` 2-4 buttons from the top down, waits, then `CHOICE` is 1, 2 … The speaker's face needs `people: { 민수: { hair: 'spiky', shirt: '#e63946' } }` in work.mjs (options of `pic.person`, the same as for the person who stands on the stage)
The end: `ending('성공!', `점수 ${n}`, '다시 하기', '제목으로')` darkens the stage, brings down (half a second) a plate with title, result (up to 3 lines) and 1-2 buttons, and waits; then `CHOICE` is 1 or 2
Numbers: `dist(x1, y1, x2, y2)` `hypot(a, b)` `clamp(v, lo, hi)` `lerp(a, b, t)` `approach(v, target, step)` `angleDiff(from, to)` `randf(a, b)` `chance(percent)` `sign trunc cbrt log2 log10 expo pow` `easeIn easeOut easeInOut easeBack easeBounce(t)` `gcd lcm isPrime root(v, n)` `hsv(h, s, v)` → colour, `pad(n, width)` `clock(sec)` → 1:05, `comma(n)`, `big(n)` → 1억 2345만
Pen, (x, y) is the middle: `line(x1, y1, x2, y2, color, width)` `fillRect(x, y, w, h, color)` `fillCircle(x, y, r, color)` `fillEllipse(x, y, rx, ry, color)` `fillTri(x1, y1, …, color)` `fillQuad(x1, y1, …, color)` `bar(x, y, w, h, rate, color, back)`
Tile map (platforms, mazes; `help.mjs 판`): `tilemap(['####', '#P.#'], { size, tiles })` in work.mjs, `tileMoveX` `tileMoveY` `TILE_HIT` `tileAt` `tileSet` `tileSolid` `CAM_X` `CAM_Y`, the way to something: `tileSeek` `tileNext`
Drag: once a frame `drag();` then `DRAG_X`, `DRAG_Y` say how far the pressed mouse moved

## work.mjs

Ordinary JavaScript run while building: use loops, `Array.from`, functions, tables. `export default { name, speed: 60 (30 for heavy works), scenes, consts: { N: 5 }, data: { MAP: [1, 0] } (constants and lists for main.js: no `let` there), people, objects }`. An object belongs to one scene. A pen drawing lies right behind its own object.
- `sprite(id, { pictures, x, y, scale, rotation, visible, scene, name, sounds })`; without pictures it only draws with the pen.
- `textBox(id, { text, x, y, fontSize, color, bold, align: 'center' | 'left' | 'right', scene, visible, lineBreak: true, width, height, plate: 260 })` (`lineBreak`: several lines inside width × height; `plate`: a plate of that width behind it, or `{ width, height, color }`, for a text that is always seen)
- `button(id, { text, x, y, width, height, color, fontSize, scene, visible })` lights up, goes down and clicks by itself; what it does: `on('objectClick', id, …)`. `chosen: 'level == 2'` is marked while that is true (one of several); `text: ['녹음', '멈춤'], state: 'REC + 1'` changes its text.
- `slider(id, { value: 'SPEED', min: 1, max: 9, step: 1, label: '빠르기', x, y, width, color })` sets a variable of main.js.
- `row([button(…), button(…), slider(…)], { x: 0, y: -115, gap: 10 })` puts things side by side with equal gaps, the whole centred at x, y; `down: true` one below the other. Use it for every group of buttons, colours, choices: no places to work out.
- `graph(id, { lines: [{ value: 'count', name: '수', color }, …], title, x, y, width, height, max: 50, every: 0.5, keep: 60, when: 'paused == 0' })` draws variables of main.js over time, with axis, numbers and names, by itself; `per: 'throws'` instead of `every`: a point each time that number grows (a throw, a turn).

**Pictures** (`{ name }` for `costume('name')`; in pictures y grows downward; colours `'#rrggbb'`, `'#rrggbbaa'`, `mix(c1, c2, 0..1)`):
`pic.svg(w, h, 'SVG inside')` **for everything that is seen**. House style: rounded shapes, one outline of 2-2.5 in a dark shade of the fill, over the large shapes the same shape again with `fill="url(#ball)"` (round) or `url(#top)` (flat) as light, `filter="url(#shadow)"` or `url(#glow)` on a `<g>`, eyes with a white dot. 2-3 pictures make it move. Write a function that gives the picture for a colour or a pose.
`pic.person({ size: 90, view: 'full' | 'bust', face: 'calm smile laugh sad angry surprised wink sleep worried', hair: 'short spiky bob long tail curly none', hairColor, skin, shirt, pants, shoes, hat: 'cap crown straw wizard helmet', hatColor, pose: 'stand walk1 walk2 cheer point hold' })` ready-made people.
`pic.scene('hills', { time: 'day sunset night dawn', seed, ground: 60 })` backgrounds: hills forest city sea desert snow cave room sky, `pattern` with `color` (calm: boards, tools, menus). `pic.text('제목', { size, color, gradient: [top, bottom], outline })` large letters. `pic.panel(w, h, { color, title })` a plate for texts to stand on.
Plain: `pic.rect(w, h, color, { radius, border })` `pic.circle(d, color, { border })` `pic.ellipse(w, h, color)` `pic.polygon(w, h, [[x, y], …], color)` `pic.ring(d, color, { width })` `pic.star(d, color)` `pic.gradient(w, h, [color, …])` `pic.layers(w, h, [[picture, x, y], …])` `pic.rows(['.##.'], { '#': '#f00' }, { scale })` (pixel art) `pic.paint(w, h, (x, y) => color or null)` `pic.file('img/a.png')`

**Sounds** `sound('coin')` is enough, the ready-made one is put in: jump coin hit hurt explosion shoot kick bounce click select powerup win lose whoosh step tick correct wrong place drop clear door alarm bell splash cheer engine magic type; music `bgm_happy bgm_tense bgm_calm` (`for (;;) { soundWait('bgm_happy'); }`); piano `sound('C4')` `'C#4'` … from C3 to C6, drums `kick_drum snare hihat clap tom`. Own: `sound('snd/a.mp3')` in `sounds`.

## Make it good

- **Never a plain background**; the thing you play brightest, danger red, at most five colours. Things to look at 30-60 large, texts 14 or more and on a plate or a calm place, buttons 30 high or more.
- **Place things by a plan**: the display along the top (y 105…130), buttons (`row`) or a line of help along the bottom (y -105…-130), the play between, nothing over another; a square board takes the full height, display and buttons at its sides. The end of a round: `ending(…)`; the title scene has only title, buttons and help, not the things of the game.
- **Whatever happens is seen and heard**: what is pressed, active or hit changes its look (another picture, `effect('brightness', 30)`); a sound for every press, hit, gain and end; `burst` `popup` `flash`; what is given, thrown, poured or bought is drawn and goes there, amounts are a `bar`, not only a number; things move smoothly (`approach`, `lerp`, ease), nothing just appears.
- A game: title with the controls, easy for 10 seconds, then harder up to a limit; hit areas slightly smaller than the picture, catching areas larger; at the end the result, the best and "again". A tool or simulation: everything can be tried at once, what is chosen is marked, the state is shown, `slider` and `button` to change it, a way back to the start.

## test.mjs

`export default function (t) { … }`. The same seed always gives the same run. Everything can be chained.
`t.frames(n)` `t.seconds(s)` `t.press('right', frames)` `t.hold('left', 'space')` (from now on just these; `t.hold()` none) `t.keyDown(k)` `t.keyUp(k)` `t.click('id')` (the third clone seen: `t.click('id', 3)`) `t.click(x, y)` `t.mouse(x, y)` `t.mouseDown(x, y)` `t.mouseUp()` `t.drag(x1, y1, x2, y2, frames)` `t.answer(text)` (types into the open `ask`, or the next one) `t.next()` (reads `talk` on to the next choice, `t.next(1)` one line) `t.choose(2)` (also the buttons of `ending`) `t.restart()` (stop and start) `t.clock(7, 29, 55)` (the time of day from now on; a test begins on 2026-01-01 at 9:00) · `t.get('score')` `t.set('score', 9)` `t.set('CELLS', [1, 2])` `t.list('L')` (from 0) `t.object('id')` → `{ x, y, visible, size, rotation, costume, text, vars, clones: […] }` · `t.expect(condition, 'what is wrong, with the value now')` `t.shot('이름')` `t.log(…)`
Test what the work must do: it moves, counts, ends, starts again. A game also with a careless play: it must end worse than a good one, or it is no game. Messages, clones and scenes act in the next frame: `t.frames(3)` after a click. Wait for things of unknown length with a loop and `t.frames(1)`. To reach a late state set the variables and lists. Keep the state in variables so that the test can see it. `t.shot` at every moment worth seeing.
`t.solve({ keys, goal, lost, progress, who })` tries keys thousands of times: can a level be finished at all? (`help.mjs solve`)

## Speed

Entry interprets the blocks: a frame (16 ms, at `speed: 30` 33 ms) has room for about 10,000. The check estimates it and names the costly functions. Too slow: (1) do not do it: draw things that stay still once, by another object; skip what is off the screen; (2) `speed: 30`; (3) put the loop into a **function** with `let` inside (a write to a local costs 0.9 µs, a list item 1.4, a global 6; `let` inside `on` counts as global); (4) tables from `work.mjs`; `sqr(x)` `idiv` `mod` are cheap; (5) reuse hidden clones. More: `help.mjs 느림`.

## 3D

One object to look at from all sides: `views(model, …)` draws its pictures while building, they cost nothing while running. A 3D world with a moving camera and people: `--from kick3d`. Read `node tools/help.mjs 3d` first: shapes (`model.box lathe sphere …`), `turnTo`, camera, what is fast enough.
