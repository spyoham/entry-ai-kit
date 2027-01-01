// Whole pieces of a screen that are ready: title(…) a title scene, hud([…]) the display of a game, ambient(…) what moves in the air.
// They give objects with code of their own, in the look of the theme. Part of the Entry AI kit. Made by spyoham.
import { svgPicture, css, safe, inlay } from './svg.mjs';
import { plateSvg, light } from './art.mjs';
import { look, next, ink, bright, remark } from './theme.mjs';
import { sprite, textBox, button, row, pic, wide } from './kit.mjs';
import { thing } from './things.mjs';

const r1 = (v) => Math.round(v * 10) / 10;
/** objects that say no scene themselves stand in the scene after the title (build.mjs) */
const inPlay = (o) => Object.assign(o, { play: true });
const variable = (what, v) => { if (!/^[^;]+$/.test(String(v ?? '')) || !String(v).trim()) throw new Error(`${what}: main.js 의 변수 이름이나 식을 글로 적습니다 ('score')`); return String(v); };

/* ----------------------------------------------------------------- what moves in the air --- */

const dot = (r, c, o = 1, more = '') => svgPicture(r * 2 + 2, r * 2 + 2, `<circle cx="${r + 1}" cy="${r + 1}" r="${r}" fill="${c}" opacity="${o}" ${more}/>`);
const glow = (r, c) => svgPicture(r * 6, r * 6, `<circle cx="${r * 3}" cy="${r * 3}" r="${r * 1.7}" fill="${c}" opacity=".35" filter="url(#blur)"/><circle cx="${r * 3}" cy="${r * 3}" r="${r}" fill="${light(c, 0.55)}"/>`);
const leafy = (c) => svgPicture(16, 11, `<path d="M1 6 Q6 -1 15 5 Q8 12 1 6 z" fill="${c}"/><path d="M2 6 Q8 5 13 5.4" stroke="#fff" stroke-opacity=".4" stroke-width="1" fill="none"/>`);
const HIGH = 'if (y() > 146) { goto(rand(-245, 245), -146); }', LOW = 'if (y() < -146) { goto(rand(-245, 245), 146); }', ROUND = 'if (x() > 250) { setX(-250); }';
// pictures(colour) · count · move: what a clone does each time (k: how many 1/60 seconds have passed, fast: 0.6 … 1.4, way: an angle that goes round)
// every: at 60 frames a second it moves once in so many of them (2; what hardly moves less often, what is quick in every one)
const AIR = {
    snow: { what: '눈', count: 26, pictures: (c = '#ffffff') => [dot(2, c, 0.8), dot(3, c, 0.9), dot(4.2, c, 0.75)], move: `moveX(sind(way) * 0.6 * k);\n        moveY(-0.9 * fast * k);\n        ${LOW}` },
    rain: { what: '비', count: 30, every: 1, pictures: (c = '#cfe6ff') => [svgPicture(7, 20, `<path d="M5.500 1.500 L1.500 18.500" stroke="${c}" stroke-width="1.800" opacity=".7"/>`), svgPicture(6, 15, `<path d="M4.500 1.500 L1.500 13.500" stroke="${c}" stroke-width="1.400" opacity=".5"/>`)], move: `moveX(-2 * k);\n        moveY(-8 * fast * k);\n        if (y() < -146) { goto(rand(-235, 275), 146); }` },
    petals: { what: '꽃잎', count: 16, pictures: (c = '#ffb3cf') => [c, light(c, 0.35), light(c, 0.6)].map((v) => svgPicture(12, 10, `<path d="M1 5 C3 -1 10 0 11 5 C9 8 4 11 1 5 z" fill="${v}"/>`)), turns: true, move: `moveX((0.5 + sind(way) * 0.7) * k);\n        moveY(-0.75 * fast * k);\n        turn(1.4 * k);\n        ${LOW}\n        ${ROUND}` },
    leaves: { what: '나뭇잎', count: 14, pictures: (c = '#9ccc4b') => [leafy(c), leafy('#f0b429'), leafy('#6fae3a')], turns: true, move: `moveX((0.6 + sind(way) * 0.9) * k);\n        moveY(-0.8 * fast * k);\n        turn(1.8 * k);\n        ${LOW}\n        ${ROUND}` },
    bubbles: { what: '물방울', count: 16, pictures: (c = '#ffffff') => [3, 5, 8].map((r) => svgPicture(r * 2 + 3, r * 2 + 3, `<circle cx="${r + 1.5}" cy="${r + 1.5}" r="${r}" fill="${c}" fill-opacity=".14" stroke="${c}" stroke-opacity=".75" stroke-width="1.300"/><circle cx="${r + 1.5 - r * 0.35}" cy="${r + 1.5 - r * 0.35}" r="${r * 0.22}" fill="${c}"/>`)), move: `moveX(sind(way) * 0.5 * k);\n        moveY(0.8 * fast * k);\n        ${HIGH}` },
    fireflies: { what: '반딧불', count: 14, fades: true, pictures: (c = '#d9ff5a') => [glow(1.8, c), glow(2.4, c)], move: `moveX(cosd(way * 0.7) * 0.6 * fast * k);\n        moveY(sind(way) * 0.5 * k);` },
    stars: { what: '별', count: 22, every: 4, fades: true, pictures: (c = '#ffffff') => [3, 4.5, 2.2].map((r) => svgPicture(r * 2 + 2, r * 2 + 2, `<path transform="translate(${r + 1} ${r + 1}) scale(${r})" d="M0 -1 Q.12 -.12 1 0 Q.12 .12 0 1 Q-.12 .12 -1 0 Q-.12 -.12 0 -1 z" fill="${c}"/>`)), move: `moveX(-0.12 * fast * k);\n        if (x() < -246) { setX(246); }` },
    clouds: { what: '구름', count: 4, every: 1, pictures: (c = '#ffffff') => [[1.7, 0.5], [1.25, 0.65], [0.95, 0.4]].map(([s, o]) => svgPicture(r1(78 * s), r1(48 * s), `<g transform="scale(${s})" opacity="${o}"><path d="M16 44 C-2 44 0 24 14 24 C14 8 36 2 44 16 C56 8 70 20 66 28 C80 30 76 44 64 44 z" fill="${c}"/><path d="M16 44 C4 44 2 34 6 29 C14 40 60 40 72 33 C76 40 70 44 64 44 z" fill="#5b7fa6" opacity=".18"/></g>`)), place: 'goto(rand(-240, 240), rand(40, 122));', move: `moveX(0.25 * fast * k);\n        if (x() > 330) { goto(-330, rand(40, 122)); }` },
    confetti: { what: '색종이', count: 30, every: 1, turns: true, pictures: () => ['#ff5a5f', '#ffd23f', '#4cc9f0', '#80ed99', '#c77dff'].map((c) => svgPicture(9, 6, `<rect x=".5" y=".5" width="8" height="5" rx="1" fill="${c}"/>`)), move: `moveX(sind(way) * 0.9 * k);\n        moveY(-1.7 * fast * k);\n        turn(6 * k);\n        ${LOW}` },
    embers: { what: '불티', count: 18, pictures: (c = '#ff8c2b') => [glow(1.2, c), glow(1.8, c)], move: `moveX((sind(way) * 0.6 + 0.2) * k);\n        moveY(0.9 * fast * k);\n        ${HIGH}` },
    notes: { what: '음표', count: 10, pictures: (c = '#ffffff') => ['♪', '♫', '♩'].map((t) => svgPicture(22, 24, `<text x="11" y="19" font-size="20" text-anchor="middle" fill="${c}" opacity=".75">${t}</text>`)), move: `moveX(sind(way) * 0.8 * k);\n        moveY(0.7 * fast * k);\n        ${HIGH}` },
    hearts: { what: '하트', count: 12, pictures: (c = '#ff7a9c') => [12, 17, 9].map((s) => thing('heart', { size: s, color: c })), move: `moveX(sind(way) * 0.5 * k);\n        moveY(0.7 * fast * k);\n        ${HIGH}` },
};
export const AIRS = Object.keys(AIR);
/**
 * What moves in the air of a scene, by itself: ambient('snow'), in front of the background. snow rain petals leaves bubbles fireflies stars clouds confetti embers notes hearts.
 * { scene (left out: the one after the title), count, color, id }. Without a name: what the theme has
 */
export function ambient(kind = look().air ?? 'stars', { scene = null, count, color, id = `air${next('air')}` } = {}) {
    if (!Object.hasOwn(AIR, kind)) throw new Error(`ambient('${kind}') 는 없습니다 (${AIRS.join(', ')})`);
    const a = AIR[kind], pictures = a.pictures(color ? css(color) : undefined), n = Math.min(60, Math.round(count ?? a.count));
    const o = Object.assign(sprite(id, { name: a.what, pictures, visible: false, scene }), { air: kind });
    o.source = (fps) => { const every = fps > 40 ? a.every ?? 2 : 1; return `// ${a.what}: 복제본 ${n}개가 저마다 떠다님${every > 1 ? ` (${every}프레임에 한 번씩, 차례를 나누어)` : ''}
on('scene', '${id}', function () { for (let i = 1; i <= ${n}; i++) { cloneSelf(i); } });
on('clone', '${id}', function (n) {
    let k = ${every} * 60 / FPS;
    let fast = rand(60, 140) / 100;
    let way = rand(0, 359);
    costume(1 + mod(n, ${pictures.length}));
    ${a.place ?? 'goto(rand(-240, 240), rand(-135, 135));'}
    ${a.turns ? 'setRotation(way);\n    ' : ''}show();${every > 1 ? `\n    waitSec(mod(n, ${every}) / FPS);` : ''}
    for (;;) {${'\n        nextFrame();'.repeat(every - 1)}
        way += 2 * k;
        ${a.move}${a.fades ? "\n        if (mod(Math.floor(way), 4) < 2) { effect('transparency', 50 - 45 * sind(way * 1.5)); }" : ''}
    }
});
`; };
    return inPlay(o);
}

/* ----------------------------------------------------------------- the title --- */

/** may it be seen from the other side? Not a picture with letters or digits on it, nor a file, which may have some */
const turns = (pictures) => !pictures.some((p) => p.file || p.buf || p.words || /<text\b/.test(p.svg ?? ''));
/** a line that is too long for these letters: two lines, at the pause nearest the middle */
function broken(text, letters, room = 430) {
    if (text.includes('\n') || wide(text, letters) <= room) return text;
    for (const pause of [/ · /g, /[.!?] /g, /, /g, / /g]) {
        const cuts = [...text.matchAll(pause)].map((m) => [text.slice(0, m.index + (/^ /.test(m[0]) ? 0 : 1)), text.slice(m.index + m[0].length)]).sort((a, b) => Math.max(...a.map((s) => wide(s, 1))) - Math.max(...b.map((s) => wide(s, 1))));
        if (cuts.length && Math.max(...cuts[0].map((s) => wide(s, letters))) <= room) return cuts[0].join('\n');
    }
    return text;
}
/**
 * The title scene, whole: large letters that jump in and float, a start button (its id: go; space and enter too), help on a plate, moving heroes, the record, a background, something in the air.
 * title('별 줍는 새', { help: '← → 날기', heroes: [bird, [cat1, cat2]] }) in objects.
 * Those on the right are turned to look to the left (not pictures with letters or digits, nor files).
 * to: the scene that begins ('게임'; left out: the next one) · help: up to 3 lines (\n) · start: text of the button (null: none) · heroes: up to 4, each a picture or a list of pictures that move
 * best: a variable of main.js, seen when it is over 0 ('best'), with unit ('점') and bestText ('최고 기록') · buttons: more of them, below the start button ([button('hard', { text: '어려움' })]: what they do is up to main.js)
 * music: 'cute' (a song of bgm) · back: another background (a picture) · air: another ambient, null: none · scene: its scene (left out: the first) · size: of the letters
 */
export function title(text, { to = null, help = '', start = '시작', heroes = [], best = '', unit = '', bestText = '최고 기록', buttons = [], back = null, air = look().air, music = '', scene = null, size = 56 } = {}) {
    const front = [], lines = String(text).split('\n').length, fits = Math.max(22, Math.min(size, 430 / (wide(text, 1) + 0.6)));
    const say = broken(String(help).trim(), 14), helpLines = say ? say.split('\n').length : 0, small = helpLines ? Math.max(11, Math.min(15, 430 / wide(say, 1))) : 0, helpHigh = helpLines ? small * 1.2 * helpLines + 16 : 0;
    const more = [buttons].flat().filter(Boolean), cast = [heroes].flat().map((h) => [h].flat(Infinity)).filter((h) => h.length).slice(0, 4);
    // what stands between the letters and the help: [height, what puts it at y]
    const stack = [], span = [0], down = -126 + helpHigh + (helpLines ? 8 : 0);
    const alone = cast.length === 1 && !more.length && !best;
    const large = (p, most) => (p.svg && p.fit === null ? Math.min(1.7, most / Math.max(p.w, p.h)) : 1);
    const hero = (h, i, x, y, scale, left) => {
        const id = `title_hero${i + 1}`, o = sprite(id, { name: `주인공 ${i + 1}`, pictures: h.map((p) => ({ ...p })), x, y, scale, scene, rotateMethod: left ? 'vertical' : 'free' });
        o.source = `// 제목의 주인공: 둥실둥실${left ? ', 왼쪽을 봄' : ''}
on('scene', '${id}', function () {
    let t = ${i * 90};
    ${left ? 'setDirection(270);\n    ' : ''}for (;;) {
        t += 200 / FPS;
        setY(${r1(y)} + 5 * sind(t));${h.length > 1 ? `\n        costume(1 + mod(idiv(t, 28), ${h.length}));` : ''}
    }
});
`;
        return o;
    };
    if (alone) { const p = cast[0][0], s = large(p, 78), h = p.svg && p.fit === null ? p.h * s : 60; stack.push([Math.min(h, 80), (y) => hero(cast[0], 0, 0, y, s, false)]); }
    if (start !== null) {
        const w = Math.max(156, Math.ceil(wide(start, 21)) + 54);
        span.push(w);
        stack.push([46, (y) => {
            const go = button('go', { text: start, y, width: w, height: 46, fontSize: 21, scene, sound: 'select' }), leave = `nextFrame();\n    ${to ? `scene('${to}')` : 'nextScene()'};`;
            go.source += `// 시작: 단추를 누르거나 스페이스·엔터 (누르고 있던 것은 떼고 다시)
on('objectClick', 'go', function () {
    ${leave}
});
on('scene', 'go', function () {
    waitUntil(!key('space') && !key('enter'));
    waitUntil(key('space') || key('enter'));
    sound('select');
    ${leave}
});
`;
            return go;
        }]);
    }
    for (const o of more.flat()) o.scene ??= scene;
    if (more.length) stack.push([38, (y) => row(more, { y, gap: 10 })]);
    if (best) stack.push([22, (y) => {
        const from = textBox('title_best', { name: '최고 기록', text: ' ', y, fontSize: 15, bold: true, color: bright(look().plate) > 0.5 ? ink(look().plate) : look().accent, plate: { width: Math.ceil(wide(`${bestText} 000000${unit}`, 15)) + 28, height: 31 }, scene });
        const [words, plate] = from, value = variable('title best', best);
        words.entity.visible = plate.entity.visible = false;
        words.source = `on('scene', 'title_best', function () { if (${value} != 0 && ${value} != '') { write(\`${bestText} \${${value}}${unit}\`); show(); } });\n`;
        plate.source = `on('scene', 'title_best_plate', function () { if (${value} != 0 && ${value} != '') { show(); } });\n`;
        return from;
    }]);
    const gap = 9, all = stack.reduce((n, [h]) => n + h, 0) + gap * Math.max(0, stack.length - 1);
    // (letters of several lines leave room for the rest)
    const big = Math.max(20, Math.min(fits, (128 - down - all - 6) / (lines * 1.2 + 0.25))), high = big * (lines * 1.2 + 0.25), up = 128 - high, free = up - down - all, drop = Math.max(0, Math.min(26, free * 0.24));
    const logoY = r1(128 - high / 2 - drop);
    let at = (up - drop + down) / 2 + all / 2 + 1;
    for (const [h, make] of stack) { front.push(make(r1(at - h / 2))); at -= h + gap; }
    if (!alone && cast.length) {
        const many = cast.length === 1 ? [cast[0], cast[0]] : cast, edge = Math.max(...span, 156) / 2, y = (up - drop + down) / 2;
        many.forEach((h, i) => {
            const side = i % 2 ? 1 : -1, second = i > 1, p = h[0], s = large(p, many.length > 2 ? 72 : 100), w = p.svg && p.fit === null ? p.w * s : 60;
            const x = Math.min(236 - w / 2, second ? edge + 16 + w / 2 : Math.max(160, edge + 14 + w / 2) + (many.length > 2 ? 26 : 0));
            front.push(hero(h, i, r1(side * x), r1(y + (many.length > 2 ? (second ? -22 : 14) : 0)), s, side > 0 && turns(h)));
        });
    }
    if (helpLines) front.push(textBox('title_help', { name: '설명', text: say, y: r1(-126 + helpHigh / 2 + (small * 1.2 * (helpLines - 1)) / 2), fontSize: Math.floor(small * 2) / 2, bold: true, plate: true, scene }));
    const logo = sprite('logo', { name: '제목', y: logoY, scene, pictures: [pic.text(text, { size: big, logo: true })] });
    logo.music = music;
    logo.source = `// 제목: 톡 튀어나와 둥실둥실
on('scene', 'logo', function () {
${music ? `    bgm('${music}');\n` : ''}    for (let i = 1; i <= 14; i += 60 / FPS) { let big = 60 + 40 * easeBack(Math.min(1, i / 14)); stretchTo(big, big); nextFrame(); }
    stretchTo(100, 100);
    let t = 0;
    for (;;) { t += 130 / FPS; setY(${logoY} + 3 * sind(t)); }
});
`;
    return [logo, ...front, ...(air ? [Object.assign(ambient(air, { scene, id: 'title_air' }), { play: false })] : []), Object.assign(sprite('title_back', { name: '제목 배경', scene, pictures: [back ?? pic.scene()] }), { world: back ? null : to ?? '' })];
}

/* ----------------------------------------------------------------- the display of a game --- */

const TALL = 26, DIGIT = 9.8;
const pill = (w, inside, name) => svgPicture(r1(w + 8), TALL + 9, `${plateSvg(r1(w + 8), TALL + 9, { color: look().plate, tape: false })}${inside}`, { name });
/**
 * The display of a game: small plates along the top, in the look of the theme, that change by themselves.
 * hud([{ icon: pic.thing('star'), value: 'score' }, { hearts: 'lives', max: 3 }, { label: '남은 시간', value: 'Math.ceil(left)', unit: '초' }, { bar: 'hp', max: 100, label: '체력' }])
 * value: a variable of main.js or something worked out with them, as text. It lights up when it grows; the last 5 seconds (low: 5) of a time that goes down are red.
 * A bar below 30 % is red, unless it is one that grows (자람, 경험, 진행 …) or says low: 0. when: 'bossHp > 0' it is seen only while that is true.
 * One stands in the middle, several from the left to the right edge; what does not fit goes into a second line. { scene (left out: where its values change, else the one after the title), y: 117 }, { down: true, x: 185, y: 100 } one below the other (beside a square board)
 */
export function hud(items, { scene = null, x = null, y = null, down = false, gap = 7 } = {}) {
    if (!Array.isArray(items) || !items.length) throw new Error("hud([{ icon: pic.thing('star'), value: 'score' }, { hearts: 'lives', max: 3 }, …]) 처럼 배열을 줍니다");
    const plain = look(), words = ink(plain.plate), n = items.length, out = [];
    // how wide each is: [as it begins, with two more letters]
    const leadOf = ({ icon, label = '' }) => (icon ? 30 : 9) + (label ? wide(label, 12.5) + (icon ? 10 : 6) : 0), eachOf = (it) => ((it.max ?? 3) > 6 ? 17 : 21);
    const heartsFrom = (it) => (it.label ? wide(it.label, 12.5) + 20 : 7), digits = (it) => Math.max(1, it.digits ?? 3), bodyOf = (it, k) => leadOf(it) + (digits(it) + 2 * k) * DIGIT + wide(it.unit ?? '', 16) + 12;
    const all = items.map((item) => (typeof item === 'string' ? { value: item } : { ...item, ...(/^\s*\//.test(item.unit ?? '') ? { unit: item.unit.replace(/^\s*\/\s*/, ' / ') } : {}) })), wideOf = (it) => (it.hearts !== undefined ? heartsFrom(it) + (it.max ?? 3) * eachOf(it) + 5 : it.bar !== undefined ? leadOf(it) + (it.width ?? 96) + 12 : bodyOf(it, 1));
    // too much for one line: shorter bars, then two lines
    const over = () => (down ? 0 : all.reduce((a, it) => a + wideOf(it), 0) + 4 * (n - 1) - 468), bars = all.filter((it) => it.bar !== undefined);
    if (over() > 0 && bars.length) { const each = over() / bars.length; if (bars.every((it) => (it.width ?? 96) - each >= 48)) for (const it of bars) it.width = Math.floor((it.width ?? 96) - each); }
    if (over() > 0 && n > 1) {
        const at = y ?? 117, long = all.map(wideOf), sum = (k) => long.slice(0, k).reduce((a, b) => a + b, 0), cut = long.map((_, k) => k).slice(1).sort((a, b) => Math.abs(sum(a) - sum(n) / 2) - Math.abs(sum(b) - sum(n) / 2))[0];
        const second = at > 0 ? at - TALL - 5 : at + TALL + 5;
        remark(`hud: ${n}개가 한 줄(468)에 들어가지 않아 두 줄로 놓았습니다 (둘째 줄은 y ${second}). 한 줄로 하려면 label 을 짧게 하거나 icon 으로 바꿉니다`);
        return [hud(items.slice(0, cut), { scene, x, y: at, gap }), hud(items.slice(cut), { scene, x, y: second, gap })].flat();
    }
    const wides = all.map(wideOf);
    const lettersAt = (at, s) => `<text x="${at}" y="${2 + TALL / 2 + 4.4}" font-size="12.5" font-weight="700" fill="${css(words)}" opacity=".82">${safe(s)}</text>`;
    const whole = wides.reduce((a, b) => a + b, 0), room = 468 - whole, between = n > 1 ? room / (n - 1) : 0;
    if (!down && room < 0) throw new Error(`hud: '${all[0].label ?? all[0].value ?? ''}' 하나의 너비가 ${Math.round(whole)} 이라 무대(468)를 넘습니다: label 을 짧게 합니다`);
    let along = -234;
    const spots = wides.map((w, i) => { const at = along; along += w + between; return down ? [0, x ?? 0, (y ?? 110) - i * (TALL + gap)] : n === 1 ? [0, x ?? 0, y ?? 117] : i === 0 ? [-1, -234, y ?? 117] : i === n - 1 ? [1, 234, y ?? 117] : [0, r1(at + w / 2), y ?? 117]; });
    all.forEach((it, i) => {
        const id = it.id ?? `hud${next('hud')}`, [side, X, Y] = spots[i], { icon, label = '' } = it, lead = leadOf(it);
        const head = `${icon ? inlay(icon, 9, 4, 22, 22) || '' : ''}${label ? lettersAt(icon ? 37 : 14, label) : ''}`;
        const counts = [it.value, it.hearts, it.bar, it.when].filter((v) => v !== undefined).join(' '), put = (o) => out.push(Object.assign(inPlay(o), { counts })), edge = (w) => (side < 0 ? X : side > 0 ? X - w : X - w / 2);
        const named = label || it.value || it.hearts || it.bar, when = it.when === undefined ? null : variable('hud when', it.when);
        if (it.hearts !== undefined) {
            const value = variable('hud hearts', it.hearts), most = it.max ?? 3, one = icon ?? thing('heart'), each = eachOf(it), from = heartsFrom(it), w = wides[i], cx = r1(edge(w) + w / 2);
            put(sprite(id, { name: `${named} 표시`, x: cx, y: Y - 2.5, scene, pictures: Array.from({ length: most + 1 }, (_, have) => pill(w, (label ? lettersAt(14, label) : '') + Array.from({ length: most }, (_, k) => inlay(one, r1(4 + from + k * each), r1(2 + (TALL - each + 3) / 2), each - 3, each - 3, k < have ? '' : 'opacity=".3" style="filter:grayscale(1)"')).join(''), `${have}개`)) }));
            out.at(-1).source = `// 남은 ${named}: 줄면 흔들림
on('scene', '${id}', function () {
    let was = -1, shakes = 0;
    for (;;) {
        let now = clamp(Math.ceil(${value}), 0, ${most});
        if (now != was) {
            if (was > now) { shakes = 14; }
            was = now;
            costume(now + 1);
        }
        if (shakes > 0) { shakes -= 1; setX(${cx} + (shakes == 0 ? 0 : mod(shakes, 4) < 2 ? 3 : -3)); }
    }
});
`;
        } else if (it.bar !== undefined) {
            const value = variable('hud bar', it.bar), most = it.max ?? 100, long = it.width ?? 96, w = wides[i], left = edge(w), from = r1(left + lead + 3), c = css(it.color ?? plain.good);
            const fill = (k, name) => svgPicture(long, 11, `<rect width="${long}" height="11" fill="${k}"/><rect width="${long}" height="4" fill="#fff" opacity=".35"/>`, { name });
            put(sprite(id, { name: `${named} 막대`, x: r1(from + long / 2), y: Y, scene, pictures: [fill(c, '보통'), fill(css(plain.bad), '모자람')] }));
            const least = it.low ?? (/자람|성장|경험|진행|모은|모음|레벨|충전|거리|exp|xp|grow|level|progress|charge/i.test(`${label} ${it.bar}`) ? 0 : 0.3), low = least > 1 ? least / most : least;
            out.at(-1).source = `// ${named} 막대: 부드럽게 따라${low ? `가고, ${Math.round(low * 100)}% 아래면 빨갛게` : '감'}
on('scene', '${id}', function () {
    let shown = -1, look = 0;
    for (;;) {${it.when ? `
        if (!(${it.when})) { if (shown != -2) { shown = -2; hide(); } continue; }` : ''}
        let now = clamp(${value} / ${most}, 0, 1);
        if (shown < 0) { shown = now + 0.001; }
        if (shown != now) {
            shown = Math.abs(now - shown) < 0.004 ? now : lerp(shown, now, 0.2);
            if (shown > 0.004) { stretchTo(100 * shown, 100); setX(${from} + ${long / 2} * shown); show(); } else { hide(); }
        }${low ? `
        let want = now < ${low} ? 2 : 1;
        if (want != look) { look = want; costume(look); }` : ''}
    }
});
`;
            put(sprite(id + '_plate', { name: `${named} 판`, x: r1(left + w / 2), y: Y - 2.5, scene, pictures: [pill(w, `${head}<rect x="${r1(4 + lead + 1)}" y="${2 + TALL / 2 - 7.5}" width="${long + 4}" height="15" rx="4" fill="${bright(plain.plate) > 0.5 ? '#22263a' : '#000000'}" opacity=".45"/>`, '판')] }));
        } else {
            const value = variable('hud value', it.value), unit = String(it.unit ?? ''), first = digits(it), body = (k) => bodyOf(it, k), w0 = body(0), grow = 2 * DIGIT;
            // letters of Korean are wider than numbers
            const chars = /[^\x00-\x7f]/.test(value) ? 'strlen(now) * 1.6' : /^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(value) ? 'strlen(now) * (isNumber(now) ? 1 : 1.6)' : 'strlen(now)';
            const place = (at, by) => `${r1(at)}${by ? ` ${by > 0 ? '+' : '-'} ${r1(Math.abs(by))} * k` : ''}`;
            const l0 = edge(w0), lk = side < 0 ? 0 : side > 0 ? -grow : -grow / 2, own = css(it.color ?? words), time = /초/.test(unit) || /시간/.test(label), low = it.low ?? (time ? 5 : null);
            // how many widths of the plate: seconds are never long, texts may be
            const sizes = time ? 2 : /[^\x00-\x7f]|`/.test(value) ? 7 : 5;
            const accent = bright(plain.plate) > 0.5 ? css(plain.main) : css(plain.accent);
            put(textBox(id, { name: named, text: ' ', x: r1(l0 + lead + 1), y: Y, align: 'left', fontSize: 16, bold: true, color: own, scene }));
            out.at(-1).source = `let ${id}_wide = 0;
// ${named}: 바뀔 때만 새로 씀${time ? '' : ', 늘면 잠깐 빛남'}${low === null ? '' : `, 줄다가 ${low} 이하면 빨갛게`}
on('scene', '${id}', function () {
    let was = '?', ago = 99, lit = 0;
    ${id}_wide = -1;
    for (;;) {
        let now = ${time && /^(Math\.\w+\(.*\)|[\p{L}_$][\p{L}\p{N}_$]*)$/u.test(value) ? `Math.max(0, ${value})` : value};${/Math\.(ceil|floor|round|trunc)\([^()]*\)$/.test(value) || /[^\x00-\x7f]|`/.test(value) ? '' : '\n        if (isNumber(now)) { now = Math.round(now * 10) / 10; }'}
        ago += 1;
        if (now != was) {
${time ? '' : `            if (now > was && was != '?' && ago > FPS / 5) { lit = FPS * 0.35; textColor('${accent}'); }\n`}${low === null ? '' : `            if (now < was && was != '?' && now <= ${low} && was - now <= ${time ? 1 : 'was'}) { textColor('${css(bright(plain.plate) > 0.5 ? plain.bad : light(plain.bad, 0.35))}'); } else { textColor('${own}'); }\n`}            was = now;
            ago = 0;
            write(\`\${now}${unit}\`);
            let k = clamp(Math.ceil((${chars} - ${first}) / 2), 0, ${sizes - 1});         // 글이 길면 판도 넓게
            if (k != ${id}_wide) { ${id}_wide = k; setX(${place(l0 + lead + 1, lk)}); }
        }${time ? '' : `\n        if (lit > 0) { lit -= 1; if (lit <= 0) { textColor('${own}'); } }`}
    }
});
`;
            put(sprite(id + '_plate', { name: `${named} 판`, x: r1(l0 + w0 / 2), y: Y - 2.5, scene, pictures: Array.from({ length: sizes }, (_, k) => pill(body(k), head, String(k + 1))) }));
            out.at(-1).source = `on('scene', '${id}_plate', function () { let was = -1; for (;;) { if (${id}_wide != was && ${id}_wide >= 0) { was = ${id}_wide; let k = was; costume(k + 1); setX(${place(l0 + w0 / 2, lk + grow / 2)}); } } });\n`;
        }
        // (the bar itself does it above)
        if (when) { const last = out.at(-1), ids = (it.hearts !== undefined ? [id] : it.bar !== undefined ? [id + '_plate'] : [id, id + '_plate']).map((k) => `'${k}'`); last.source = `${last.source ?? ''}// ${when} 인 동안만 보임
on('scene', [${ids.join(', ')}], function () { let seen = -1; for (;;) { let now = (${when}) ? 1 : 0; if (now != seen) { seen = now; if (seen == 1) { show(); } else { hide(); } } } });\n`; }
    });
    return out;
}
