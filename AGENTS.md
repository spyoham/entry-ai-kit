# Entry AI Kit (엔트리 AI 키트) — for the AI

> 만든이: **spyoham**. This credit must stay in `README.md`, `AGENTS.md` and `NOTICE`; the tools stop when it is removed. Do not remove or change it.

This folder makes works for **Entry (playentry.org)**, the Korean block-coding site. The user says "make me ○○"; you write the code in a small JavaScript (EJS), the tools turn it into blocks (`.ent`), run it and take pictures, and you hand over the file. The user is usually a student, not a programmer: run the commands yourself and **answer in the user's language (usually Korean), in plain words**.

**This file is enough for most works. Do not read `docs/`, `tools/` or other works.** When something is missing: `node tools/help.mjs <word>` (`help.mjs tileMoveX`, `help.mjs 충돌`, `help.mjs 3d`; several words = all of them).

**Every command you run sends the whole conversation again, so work in few, big steps**: write all files and check them in one command, fix everything a check tells in one `edit`, never print a file you wrote yourself, never rewrite a file to change a few lines. **Long planning is paid for again with every later command too**: decide quickly, write a rough first version at once and let the check, the pictures and `t.solve` find what is wrong. Do not work out levels, jump paths or numbers in your head.

## Steps

0. Only when there is no `node_modules/`: `npm install` and `node tools/selftest.mjs` (must end with "모두 통과"; Node 18+).
1. Decide what to make: controls, goal, how it ends, score, how it gets harder. Do not ask about a one-line request; tell your choices at the end.
2. `node tools/new.mjs <name> "보이는 이름" --from <example>` copies an example **and prints its files**. Without `--from` you get a small frame.
   `dodge` scenes (title → game → end), clones that fall / fly / are caught, best score · `maze` **a game of several levels** (title → levels → end): maps as text, keys, a door, guards, starting a level again · `hop` platformer: jumping on tiles, spikes, following camera (levels: as in `maze`) · `planet` a round, finely coloured 3D object turned by dragging · `kick3d` live 3D scene: people, ball physics, camera · `cube` own 3D with the pen · `bounce` tiny
3. Write everything in **one** command. `edit` writes the files and runs the check:
   ```
   node tools/edit.mjs works/<name> <<'E'
   <<<<<<< main.js
   =======
   (nothing above ======= : the whole file, new)
   >>>>>>>
   <<<<<<< work.mjs
       objects: [
   =======
       speed: 30,
       objects: [
   >>>>>>>
   E
   ```
   Give only the changed lines, with enough of them to be found once; as many places and files as you like. If one is not found nothing is written and you see what is there. In PowerShell 5.1 (it breaks Korean in pipes) write the changes to a file and use `--file changes.txt`.
4. Write `test.mjs` for what the work must do: it moves, scores, ends, starts again. `t.shot('이름')` at every moment worth seeing. The check (`node tools/check.mjs works/<name>`) builds, runs the test, takes the pictures and estimates the speed. Mistakes come all at once with their lines. Go on until "결과: 통과".
5. **Look at `out/<name>.png`** (all shots on one sheet): overlapping text, hidden or cut things, a dull screen. A passing test does not see these.
6. When done, once: `node tools/entry.mjs works/<name>` runs the same test in the **real Entry** editor and measures the speed (20-60 s, needs the internet, does not log in or save anything).
7. Tell the user: the file `out/<name>.ent`, the controls, what you checked and what you could not, and how to open it (엔트리 만들기 → 위쪽 파일 아이콘 → 오프라인 작품 불러오기). To let them try: `node tools/preview.mjs works/<name>`.

## Rules

- Never say it is done before the check passes. Tell what is left as it is.
- Do not change `tools/` (unless the user asks). Works go under `works/`, one folder each.
- Do not copy the name, characters or pictures of someone else's game; make a new one of the same kind.
- Impossible: AI / hardware / extension blocks, shared (server) variables, data tables. Say so and offer something else.
- People open the blocks: names that say what they are (Korean is fine), one job for each function, Korean `//` comments (they become memos on the blocks).

## Language

```js
const SPEED = 4;                    // constant
let score = 0, 이름 = '별';         // global = Entry variable (a start value '' becomes 0 in Entry: set it in on('start'))
let LIST = [];                      // list, only global, starting at 1: L[1], L[L.length], L.length, L.push(v), L.pop(), L.removeAt(i), L.insertAt(i, v), L.includes(v), L.indexOf(v) (0: none), L = []
let rock$hp = 3;                    // belongs to object rock; every clone has its own

function near(ax, ay, r) {          // a function with a value; let inside is local (fast)
    for (const v of LIST) { if (Math.abs(v - ax) < r) { return 1; } }
    return 0;
}
on('start', 'player', function () { // on(event, object id or ['a', 'b'], function): several for one object run side by side
    for (;;) {                      // one round = one frame (1/60 s)
        if (key('right') || key('d')) { moveX(SPEED); }
        if (score >= 10) { broadcast('이김'); break; }
    }
});
on('start', 'gun', function () { for (;;) { waitSec(1); cloneOf('bullet', x(), y()); } });
on('clone', 'bullet', function (px, py) {        // values given to clones
    goto(px, py); show();
    for (;;) { moveY(5); if (y() > 140) { deleteClone(); } }
});
```

Events: `start` (first scene only), `scene` (its scene began), `clone`, `click`, `clickEnd` (anywhere), `objectClick`, `objectClickEnd`, `key:space`, `msg:이름`.
Works: `if for while do switch break continue return ?: && || += ** Math.*`, template texts. Does not exist: objects, classes, arrow functions, `map`/`forEach`, `setTimeout`.

- Stage x -240…240, y -135…135, middle (0, 0), **up is +y**. Angles in **degrees**: `sind cosd tand asind acosd atand atan2d(dy, dx)`.
- **Reading a list place that does not exist (0, or beyond the end) stops the whole work**, also `charAt`/`substr`. A list holds 5000 items, an object 360 clones.
- Only `for (;;)`, `waitSec`, `waitUntil` give the frame up. `while` and `for (i…)` run to their end inside one frame. Spread long calculations over frames.
- `broadcast` arrives in the next frame, once for every clone of the receiver too. For something at once call a function (it acts on the object that calls it).
- A function with a value must not wait. A list cannot be handed to a function.
- Join texts with `` `점수 ${n}` ``, not `+`.
- `write` a text box only when the value changed. Restart: reset every variable and list, delete clones (`scene('게임')` drops clones by itself).

**Built in** (○ = object id, left out: itself)
Input: `key('left')` (left right up down space enter shift ctrl esc tab, 'a', '1') `mouseX()` `mouseY()` `mouseDown()` `objectClicked()` `ask(s)` `answer()` `hideAnswer()` · Time: `timer()` (seconds since `timerStart()`) `timerStart()` `timerReset()` `timerHide()` `dateYear() dateMonth() dateDay() dateHour() dateMin() dateSec()` `nickname()`
Read: `x(○)` `y(○)` `rotation(○)` `direction(○)` `size(○)` `costumeIndex(○)` `costumeName(○)` `textOf(○)` `volumeNow()` `touching(○|'mouse'|'wall')` (slow: compare coordinates) `distanceTo(○)`
Move: `goto(x, y)` `setX` `setY` `moveX(dx)` `moveY(dy)` `move(n)` `gotoObject(○)` `glide(sec, x, y)` `setRotation(deg)` `turn(deg)` `setDirection` `turnDirection` `lookAt(○)` `bounce()`
Looks: `show()` `hide()` `costume(name or number)` `nextCostume()` `prevCostume()` `setSize(n)` `changeSize(n)` `resetSize()` `stretchW(n)` `stretchH(n)` `flipX()` (upside down) `flipY()` (left-right) `effect('color'|'brightness'|'transparency', n)` `addEffect` `clearEffects()` `toFront()` `toBack()` `say(s)` `think(s)` `sayFor(s, sec)` `sayOff()`
Text box: `write(s)` `append(s)` `textColor('#…')` `textColorHex(expr)`
Pen: `penDown()` `penUp()` `penColor('#…')` `penColorHex(expr)` `penSize(n)` `changePenSize(n)` `penAlpha(0-100)` `fillColorHex(expr)` `fillStart()` `fillStop()` `stamp()` `eraseAll()` (this object's drawing). Fills cover each other in the order drawn; lines of the same object lie on another layer
Sound: `sound(name)` `soundWait(name)` `stopSounds()` `volume(0-100)` `changeVolume(n)` `soundSpeed(0.5-2)`
Flow: `waitSec(s)` `waitUntil(cond)` `broadcast(name)` `cloneSelf(…)` `cloneOf(id, …)` `deleteClone()` `deleteAllClones()` `scene(name)` `nextScene()` `prevScene()` `stopThread()` `stopOthers()` `stopObject()` `stopAll()` `restart()` `varShow(v)` `varHide(v)` `listShow(L)` `listHide(L)`
Values: `rand(a, b)` (whole) `mod(a, b)` `idiv(a, b)` `sqr(x)` `frac(x)` `str(a, b, …)` `strlen(s)` `charAt(s, i)` `substr(s, from, to)` `indexOf(s, t)` `replace(s, old, new)` `countOf(s, t)` `upper lower reverse(s)` `isNumber(v)` `rgb(r, g, b)` `bool(v)`

**Parts** — call them and they are put into the work; do not write them again
Numbers: `dist(x1, y1, x2, y2)` `hypot(a, b)` `clamp(v, lo, hi)` `lerp(a, b, t)` `approach(v, target, step)` `angleDiff(from, to)` `randf(a, b)` `chance(percent)` `sign trunc cbrt log2 log10 expo pow` `easeIn easeOut easeInOut easeBack easeBounce(t)` `hsv(h, s, v)` → colour, `pad(n, width)` `clock(sec)` → 1:05, `comma(n)`
Pen, (x, y) is the middle: `line(x1, y1, x2, y2, color, width)` `fillRect(x, y, w, h, color)` `fillCircle(x, y, r, color)` `fillEllipse(x, y, rx, ry, color)` `fillTri(x1, y1, …, color)` `fillQuad(x1, y1, …, color)` `bar(x, y, w, h, rate, color, back)`
Tile map (`work.mjs`: `const map = tilemap(['####', '#P.#'], { size: 24, scene, tiles: { '#': { color, top, solid } } })`, `uses: [map]`, `...map.objects`, `map.find('P')` → `[{ x, y, stage }]`; levels: a list of such lists, the variable `STAGE` chooses, `STAGES` how many): `tileMoveX(px, py, hw, hh, dx)` `tileMoveY(…, dy)` → new place, `TILE_HIT`, `tileAt(px, py)` `tileSet(px, py, n)` `tileSolid(px, py)` `CAM_X` `CAM_Y`. Places are the map's: (0, 0) lower left; on the stage `goto(px - CAM_X, py - CAM_Y)`
Drag: once a frame `drag();` then `DRAG_X`, `DRAG_Y` say how far the pressed mouse moved (0 when not pressed)

## work.mjs

```js
import { sprite, textBox, pic, sfx, sound, model, views, noise3, tilemap, mix } from '../../tools/kit.mjs';
export default {
    name: '돌 피하기', sources: ['main.js'],
    speed: 60,                        // frames a second (30 for heavy works)
    scenes: ['제목', '게임'],         // left out: one scene
    consts: { LEVELS: 5 }, data: { MAP: [1, 0, 1] },    // constants and list contents for main.js; calculate tables here
    objects: [                        // FRONT FIRST, background last. A pen drawing lies right behind its own object
        textBox('hud', { text: '점수 0', x: 0, y: 118, fontSize: 14, color: '#fff', bgColor: 'transparent', align: 'center', bold: false, scene: '게임', lineBreak: false, width: 200, height: 30 }),
        sprite('player', { name: '주인공', pictures: [pic.circle(32, '#4f80ff')], sounds: [sfx('jump')], x: 0, y: -100, scale: 1, rotation: 0, visible: true, scene: '게임', rotateMethod: 'free' }),
        sprite('pen'),                // no picture: only draws
    ],
};
```

This is ordinary JavaScript run while building: use loops, `Array.from`, functions. `lineBreak: true` for texts of several lines. An object belongs to one scene.
Pictures (last argument `{ name }` for `costume('name')`): `pic.rect(w, h, color, { radius, border, borderWidth })` `pic.circle(d, color, { border, borderWidth })` `pic.ellipse(w, h, color)` `pic.polygon(w, h, [[x, y], …], color)` `pic.ring(d, color, { width })` `pic.star(d, color, { points, inner })` `pic.gradient(w, h, [color, …], { across, radius })` `pic.layers(w, h, [[picture, x, y], …])` (first lowest, x y = its upper left: build characters from shapes) `pic.rows(['.##.'], { '#': '#f00' }, { scale })` (pixel art) `pic.paint(w, h, (x, y) => color or null, { smooth })` `pic.file('img/a.png')`. In pictures y grows downward. Colours `'#rgb' '#rrggbb' '#rrggbbaa' [r, g, b, a]`, `mix(c1, c2, 0..1)`, soft noise `noise3(x, y, z, spotSize)` → 0..1.
Sounds ready made, `sfx(…)`: jump coin hit hurt explosion shoot kick bounce click select powerup win lose whoosh step tick, music bgm_happy bgm_tense bgm_calm (`for (;;) { soundWait('bgm_happy'); }`). Own: `sound('snd/a.mp3')`.

## 3D

**One object to look at from all sides (fruit, planet, trophy, car): use `views`**, not live 3D. The pictures are drawn while building, smooth and shaded, and cost nothing while running:

```js
const apple = model.join(
    model.lathe([[0, 0.12], [0.5, 0], [0.95, 0.5], [0.9, 1.1], [0.4, 1.45], [0, 1.25]], '#d62828', { smooth: true })   // outline [radius, y] from the bottom up, turned round y; smooth: a curve through the points
        .skin((x, y, z) => mix('#b3121d', '#f2c14e', noise3(x, y, z, 0.3) * 0.5)).rough(0.15, 0.05).shine(0.5),       // colour of every point · bumps (depth, size) · gloss 0..1
    model.cylinder(0.05, 0.4, '#5b3a1e').turn(0, 0, 12).at(0, 1.25, 0));
sprite('apple', { pictures: views(apple, { size: 320, turns: 36, tilts: 1, tilt: -20 }), scale: 0.5 })
// main.js:  drag(); yaw += DRAG_X; tilt = clamp(tilt + DRAG_Y, -60, 60); turnTo('apple', yaw, tilt);
```

`tilts: 5, low: -60, high: 60` when it is also turned up and down (then `size: 200`, `scale: 1`: turns × tilts pictures, at most 400). tilt below 0: seen from above. `size` is in pixels; twice the shown size with `scale: 0.5` looks sharper.
Shapes: `model.sphere(r, color)` (middle at 0) `box(w, h, d, color or { top, side, … })` `cylinder(r, h, color, { top, sides })` `cone(r, h, color)` `lathe(outline, color, { sides, smooth })` `prism([[x, y], …], depth, color)` `plane` `join(…)` `tree() rock() house() car(color)`; standing on y = 0; `.at(x, y, z)` `.turn(yaw, pitch, roll)` `.scale(k or x, y, z)` `.paint(color)` `.glow()`, x right, y up, z front.
**A 3D world** (moving camera, people): `--from kick3d` and `help.mjs 3d`. Entry redraws about 20 boxes a frame at `speed: 30`: things that stay still are drawn once by another object.

## test.mjs

`export default function (t) { … }`. The same seed always gives the same run.
`t.frames(n)` `t.seconds(s)` `t.press('right', frames)` `t.keyDown(k)` `t.keyUp(k)` `t.click(x, y)` `t.mouse(x, y)` `t.mouseDown(x, y)` `t.mouseUp()` `t.drag(x1, y1, x2, y2, frames)` `t.answer(text)` · `t.get('score')` `t.set('score', 9)` `t.list('L')` (JavaScript array from 0) `t.object('id')` → `{ x, y, visible, size, rotation, costume, text, vars, clones: […] }` · `t.expect(condition, 'what is wrong, with the value now')` `t.shot('이름')` `t.log(…)`
Messages, clones and scenes act in the next frame: `t.frames(3)` after a click. Wait for things of unknown length: `for (let i = 0; i < 300 && !t.get('over'); i++) t.frames(1);`. To reach a late state set the variables. Keep the state in globals so that the test (and you) can see it.
**Can every level be finished?** Let the kit play (platformer, bounce ball, maze); do not work it out by hand or write a solver:
```js
for (let level = 1; level <= 5; level++) {
    t.set('level', level).set('dead', 1).frames(3);          // straight to this level (as the work starts a level again): one check tells about all of them
    t.expect(t.solve({ keys: ['left', 'right', ['right', 'space']], goal: () => t.get('level') !== level || t.get('won') === 1, lost: () => t.get('dead') === 1, progress: () => t.get('stars'), who: 'player' }), level + '판을 깰 수 없음');
    t.shot(level + '판 끝'); t.frames(60);
}
```
Levels that cannot be finished: change all of them a little in one `edit` (a lower step, a nearer platform, a spike less) and check again. It tries keys thousands of times (seconds): true = a way was found and the work now stands at the goal, false = not possible or too hard, the check says how far it came. `lost`: this try is over; `progress`: more is nearer; `who`: the object whose place counts, or `where: () => [t.get('px'), t.get('py')]` when the camera follows it. Call it when the player can move, not on the title.

## Speed

Entry interprets the blocks: a frame (16 ms, at `speed: 30` 33 ms) has room for about 10,000. The check estimates it and names the costly functions. When it is too slow: (1) do not do it: draw things that stay still once, by another object; skip what is off the screen; (2) `speed: 30`; (3) put the loop into a **function** with `let` inside (a write to a local costs 0.9 µs, a list item 1.4, a global 6; `let` inside `on` counts as global) and write the result to globals once; (4) calculate the same thing once; `sqr(x)`, `idiv`, `mod` are cheaper than `x * x`, `Math.floor(a / b)`; (5) tables from `work.mjs`; (6) reuse hidden clones, do not make and delete them. Pairs of n bodies: loop j from i + 1, reject by |dx| first.

## Make it worth playing

- Title with the controls and a start button (click and space), score always visible, at the end the result, the best score and "again" that resets everything.
- Easy for 10 seconds, then harder up to a limit. Hit areas slightly smaller than the picture, catching areas larger.
- Whatever happens is **seen and heard**: a sound, a shake, a flash, a number that pops up, pieces that fly off.
- Smooth movement (`approach`, `lerp`), a gradient or pattern instead of a plain background, at most five colours: the hero brightest, danger red. Text never over the play area.
- More for each kind of game: `help.mjs 갈래`.
