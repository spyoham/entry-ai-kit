// What a work's work.mjs is written with: objects, text boxes, pictures, sounds.
// Described in docs/03-작품-구성.md.
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { colour, mix } from './colour.mjs';
import { pngFile } from './png.mjs';
import { svgPicture, DENSITY, css } from './svg.mjs';
import { buttonPictures, panel, plateSvg, textPicture, person, bubble } from './art.mjs';
import { scenery } from './scenery.mjs';
import { thing } from './things.mjs';
import { animal } from './animals.mjs';
import { theme, look, plateFor, bright, ink, remark } from './theme.mjs';
import { wide, atWords } from './lines.mjs';
export { wide };
export { title, hud, ambient } from './screens.mjs';
export { model, packModels } from './model.mjs';
export { views, noise3 } from './views.mjs';
export { colour, mix, theme };

/* ------------------------------------------------------------------ PNG --- */

/** rgba: w * h * 4 bytes -> PNG file bytes */
export const encodePng = (w, h, rgba) => pngFile(w, h, rgba);
export function pngSize(buf) {
    if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG file');
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

/** a picture from its pixels. w, h: in pixels; density: pixels for one stage unit */
const pixels = (name, w, h, rgba, density) => ({ name, w, h, rgba, density, get buf() { const buf = encodePng(w, h, rgba); Object.defineProperty(this, 'buf', { value: buf, enumerable: true, writable: true }); return buf; } });
/** every pixel twice, so that it goes together with finer pictures */
function doubled(p) {
    if (p.density === DENSITY) return p;
    const out = new Uint32Array(p.w * p.h * 4), from = new Uint32Array(p.rgba.buffer, p.rgba.byteOffset, p.w * p.h), w2 = p.w * 2;
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) { const c = from[y * p.w + x], o = y * 2 * w2 + x * 2; out[o] = out[o + 1] = out[o + w2] = out[o + w2 + 1] = c; }
    return pixels(p.name, w2, p.h * 2, new Uint8Array(out.buffer), DENSITY);
}
// a picture from a function of the point: f(x, y) -> a colour or null. Two pixels for one stage unit, and edges
// are smoothed by asking 2 x 2 points a pixel. Not smooth: f is asked once a unit, with whole numbers.
function painted(name, w, h, f, smooth = true) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    const d = smooth ? DENSITY : 1, n = smooth ? 2 : 1;
    w *= d; h *= d;
    const rgba = new Uint8Array(w * h * 4);
    let last = null, q = null;          // (most points have the colour of the one before)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let r = 0, g = 0, b = 0, a = 0;
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
            const c = n === 1 ? f(x, y) : f((x + (i + 0.5) / n) / d, (y + (j + 0.5) / n) / d);
            if (!c) continue;
            if (c !== last || typeof c !== 'string') { last = c; q = colour(c); }
            r += q[0] * q[3]; g += q[1] * q[3]; b += q[2] * q[3]; a += q[3];
        }
        const o = (y * w + x) * 4;
        if (a > 0) { rgba[o] = Math.round(r / a); rgba[o + 1] = Math.round(g / a); rgba[o + 2] = Math.round(b / a); rgba[o + 3] = Math.round(a / (n * n)); }
    }
    return doubled(pixels(name, w, h, rgba, d));
}
/** the pixels of a picture made here (for pic.layers) */
const inside = (p) => { if (!p.rgba) throw new Error(`pic.layers: '${p.name}' 는 겹칠 수 없는 그림입니다 (${p.svg ? 'pic.svg 는 그 안에 함께 그립니다' : 'pic.file'})`); return doubled(p); };

// covers: a picture that hides everything behind its whole width and height (a background: see backgroundsBehind in scan.mjs)
const solid = (c) => /^#([\da-f]{3}|[\da-f]{6})$/i.test(String(c));
function filled(w, h, markup) {
    const first = String(markup).replace(/<!--.*?-->/gs, '').replace(/^\s*<defs>.*?<\/defs>/s, '').match(/^\s*<rect\b([^>]*)>/)?.[1];
    if (!first || /opacity|transform|filter|\sr[xy]=/.test(first)) return false;
    const of = (k) => first.match(new RegExp(`(?:^|\\s)${k}\\s*=\\s*(["'])(.*?)\\1`))?.[2], long = (v, all) => v === '100%' || Number(v) >= all;
    const fill = of('fill') ?? '';
    return Number(of('x') ?? 0) <= 0 && Number(of('y') ?? 0) <= 0 && long(of('width'), w) && long(of('height'), h) && (solid(fill) || (/^url\(#(?!ball|top)/.test(fill) && !/stop-opacity/.test(markup)));
}

/** Pictures. Every one takes a last { name } (the name `costume('name')` finds it by). */
export const pic = {
    /** a picture file (png, jpg, svg) of the work's folder */
    file: (file, { name, w, h } = {}) => ({ own: true, name: name ?? String(file).replace(/^.*[\\/]/, '').replace(/\.(png|jpe?g|svg|gif|bmp)$/i, ''), file, ...(w && h ? { w, h } : {}) }),
    /** one transparent pixel: for an object that only draws with the pen */
    blank: ({ name = 'blank' } = {}) => ({ name, buf: encodePng(1, 1, new Uint8Array(4)), w: 1, h: 1, density: 1 }),
    /**
     * A drawing written as SVG, w x h stage units (0, 0 upper left): pic.svg(60, 60, `<circle cx="30" cy="30" r="26" fill="#e63946"/>`).
     * Ready to use in it: fill="url(#ball)" (light and shade over a round thing: draw it once more on top), "url(#top)" (over a flat thing),
     * filter="url(#shadow)", "url(#glow)", "url(#blur)". <text data-fit="80"> is never wider than 80.
     */
    svg: (w, h, markup, { name = 'svg' } = {}) => Object.assign(svgPicture(w, h, markup, { name }), { covers: filled(w, h, markup), own: true }),
    /** large letters as a picture (a title, a sign): { size, color, gradient: [upper, lower], outline, outlineWidth, shadow, bold }. \n makes lines */
    text: (text, options) => Object.assign(textPicture(text, options), { words: true, about: [wide(text, options?.size ?? 40) + 12, String(text).split('\n').length * (options?.size ?? 40) * 1.2] }),
    /** a plate for texts to stand on, in the look of the theme: { color, border, radius, title, titleColor } */
    panel: (w, h, options) => Object.assign(panel(w, h, options), { plate: true }),
    /** a speech bubble with a picture or a short text in it, what someone wants or thinks: pic.bubble(pic.thing('apple', { size: 40 })), { tail: 'left' 'right' 'down' 'none', color, fontSize } */
    bubble: (inside, options) => bubble(inside, options),
    /**
     * a person: { size (height), view: 'full' 'bust', face, hair, hairColor, skin, shirt, pants, shoes, hat, hatColor, pose, side: true (looks right), blink: true (eyes shut) }.
     * face: calm smile laugh sad angry surprised wink sleep worried. hair: short spiky bob long tail curly none. hat: cap crown straw wizard helmet. pose: stand walk1 walk2 cheer point hold
     */
    person: (options) => person(options),
    /** a drawing that is ready: pic.thing('apple', { size: 48 }), { color } in another colour, { step: 2 } the second picture of what moves (names: node tools/help.mjs thing) */
    thing: (kind, options) => thing(kind, options),
    /** an animal: cat dog rabbit bear panda fox pig mouse hamster lion tiger cow sheep monkey koala elephant frog chick duck penguin owl, { size: 70, pose: 'stand walk1 walk2 jump sit sleep', face (as people have), view: 'full' 'face', color }. It looks to the right */
    animal: (kind, options) => animal(kind, options),
    /** a background, without a name the one of the theme: hills forest city sea beach desert snow jungle farm volcano cave castle graveyard room classroom kitchen stage stadium underwater space moon candy sky pattern table paper neon, { time: 'day' 'sunset' 'night' 'dawn', ground: height of the ground, seed, color (pattern, room) } */
    scene: (kind, options) => { const given = typeof kind === 'string', [own, more] = look().back; return Object.assign(scenery(given ? kind : own, { ...(given ? {} : more), ...(given ? options : kind) }), { covers: true }); },
    rect: (w, h, fill, { name = 'rect', radius = 0, border = null, borderWidth = 2 } = {}) => painted(name, w, h, (x, y) => {
        const dx = Math.max(radius - x, x - (w - radius), 0), dy = Math.max(radius - y, y - (h - radius), 0);
        const d = Math.hypot(dx, dy);
        if (d > radius && radius > 0) return null;
        if (border && (x < borderWidth || y < borderWidth || x > w - borderWidth || y > h - borderWidth || (radius > 0 && d > radius - borderWidth))) return border;
        return fill;
    }),
    circle: (diameter, fill, { name = 'circle', border = null, borderWidth = 2 } = {}) => painted(name, diameter, diameter, (x, y) => {
        const d = Math.hypot(x - diameter / 2, y - diameter / 2);
        if (d > diameter / 2) return null;
        return border && d > diameter / 2 - borderWidth ? border : fill;
    }),
    ellipse: (w, h, fill, { name = 'ellipse' } = {}) => painted(name, w, h, (x, y) => (((x - w / 2) / (w / 2)) ** 2 + ((y - h / 2) / (h / 2)) ** 2 <= 1 ? fill : null)),
    /** points: [[x, y], ...] inside w x h (y grows downward) */
    polygon: (w, h, points, fill, { name = 'polygon' } = {}) => painted(name, w, h, (x, y) => {
        let inside = false;
        for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
            const [xi, yi] = points[i], [xj, yj] = points[j];
            if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
        }
        return inside ? fill : null;
    }),
    ring: (diameter, fill, { name = 'ring', width = 4 } = {}) => painted(name, diameter, diameter, (x, y) => { const d = Math.hypot(x - diameter / 2, y - diameter / 2); return d <= diameter / 2 && d >= diameter / 2 - width ? fill : null; }),
    /** a star with n points */
    star: (diameter, fill, { name = 'star', points = 5, inner = 0.45 } = {}) => {
        const r = diameter / 2;
        const p = Array.from({ length: points * 2 }, (_, k) => { const a = (k / points) * Math.PI - Math.PI / 2, l = k % 2 ? r * inner : r; return [r + Math.cos(a) * l, r + Math.sin(a) * l]; });
        return pic.polygon(diameter, diameter, p, fill, { name });
    },
    /** colours from the top to the bottom (across: from left to right); two or more */
    gradient: (w, h, colours, { name = 'gradient', across = false, radius = 0 } = {}) => painted(name, w, h, (x, y) => {
        const dx = Math.max(radius - x, x - (w - radius), 0), dy = Math.max(radius - y, y - (h - radius), 0);
        if (radius > 0 && Math.hypot(dx, dy) > radius) return null;
        const t = Math.min(0.99999, Math.max(0, across ? x / w : y / h)) * (colours.length - 1);
        return mix(colours[Math.floor(t)], colours[Math.floor(t) + 1], t - Math.floor(t));
    }, radius > 0),
    /** pictures laid over each other: [[picture, x, y], ...], x and y where its upper left corner goes; the first is the lowest */
    layers: (w, h, list, { name = 'layers' } = {}) => {
        w = Math.round(w) * DENSITY; h = Math.round(h) * DENSITY;
        const out = new Uint8Array(w * h * 4);
        for (const [p, px = 0, py = 0] of list) {
            const { rgba, w: pw, h: ph } = inside(p), left = Math.round(px * DENSITY), up = Math.round(py * DENSITY);
            for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
                const tx = left + x, ty = up + y;
                if (tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
                const a = (y * pw + x) * 4, b = (ty * w + tx) * 4;
                const sa = rgba[a + 3] / 255, da = out[b + 3] / 255, oa = sa + da * (1 - sa);
                if (oa <= 0) continue;
                for (let k = 0; k < 3; k++) out[b + k] = Math.round((rgba[a + k] * sa + out[b + k] * da * (1 - sa)) / oa);
                out[b + 3] = Math.round(oa * 255);
            }
        }
        return Object.assign(pixels(name, w, h, out, DENSITY), { own: true });
    },
    /** f(x, y) -> a colour or null, for every pixel (x, y whole numbers from 0); { smooth: true } asks 9 points inside each pixel instead */
    paint: (w, h, f, { name = 'paint', smooth = false } = {}) => Object.assign(painted(name, w, h, f, smooth), { own: true }),
    /**
     * Pixel art from rows of characters: rows ['.##.', '#..#'], palette { '#': '#ff0000' } ('.' and ' ' are
     * transparent), each character `scale` pixels wide.
     */
    rows: (rows, palette, { name = 'rows', scale = 1 } = {}) => {
        const h = rows.length, w = Math.max(...rows.map((r) => [...r].length));
        const cells = rows.map((r) => [...r]);
        return painted(name, w * scale, h * scale, (x, y) => {
            const ch = cells[Math.floor(y / scale)][Math.floor(x / scale)];
            if (ch === undefined || ch === '.' || ch === ' ') return null;
            if (!(ch in palette)) throw new Error(`pic.rows: no colour for '${ch}'`);
            return palette[ch];
        }, false);
    },
};

/** A sound file (wav or mp3) of the work's folder. `sound('name')` plays it. */
export const sound = (file, { name, duration } = {}) => ({ name: name ?? String(file).replace(/^.*[\\/]/, '').replace(/\.\w+$/, ''), file, duration });

/* -------------------------------------------------------------- objects --- */

/**
 * An object with pictures. x, y: stage coordinates (the middle is 0, 0; x -240..240, y -135..135, y grows upward).
 * scale 1 shows the picture at its pixel size. rotateMethod: 'free' | 'vertical' (flips left / right) | 'none'.
 * selected: which picture is seen first (from 1); lock: cannot be moved in the editor. entity: values as Entry keeps them, over all the others (tools/import.mjs).
 */
export function sprite(id, { name = id, pictures = [pic.blank()], sounds = [], x = 0, y = 0, scale = 1, scaleX = scale, scaleY = scale,
    rotation = 0, direction = 90, visible = true, scene = null, rotateMethod = 'free', selected = 1, lock = false, entity = {} } = {}) {
    pictures = [pictures].flat(Infinity);         // (one picture, or lists in the list, are fine)
    const wrong = pictures.findIndex((p) => !p || typeof p !== 'object' || !(p.svg || p.file || p.rgba || p.buf));
    if (wrong >= 0) throw new Error(`sprite('${id}'): pictures 의 ${wrong + 1}번째가 그림이 아닙니다 (pic.thing('star'), pic.svg(…) 처럼 pic 이 준 것을 넣습니다)`);
    return { kind: 'sprite', id, name, pictures, sounds, scene, rotateMethod, selected, lock, entity: { x, y, scaleX, scaleY, rotation, direction, visible, ...entity } };
}

/**
 * A button with its text on it: gets lighter under the mouse, goes down when pressed, clicks. In the code:
 * on('objectClick', 'id', function () { ... }). { text, x, y, width, height, color, textColor, fontSize, scene, visible, sound: false }
 */
export function button(id, { text = '확인', name = [text].flat()[0], state = null, chosen = null, x = 0, y = 0, width, height, color, textColor, fontSize, radius, scale = 1, visible = true, scene = null, sound: noise = 'click', sounds = [] } = {}) {
    const given = Object.fromEntries(Object.entries({ width, height, color, textColor, fontSize, radius }).filter(([, v]) => v !== undefined));
    const texts = [text].flat(), each = chosen ? 4 : 3, size = fontSize ?? Math.round((height ?? 40) * 0.45);
    // (letters that do not fit get smaller: how small?)
    const long = texts.reduce((a, t) => (wide(t, size) > wide(a, size) ? t : a), ''), room = (width ?? 130) - 16, need = wide(long, size);
    if (need > room && (size * room) / need < 9) remark(`button('${id}'): "${long}" 이(가) 단추에 들어가느라 글자가 너무 작아집니다 (${Math.floor((size * room) / need)}). width 를 ${Math.ceil((need * Math.min(size, 12)) / size / 10) * 10 + 20} 으로 하거나 글을 줄입니다`);
    const o = sprite(id, { name, pictures: texts.flatMap((t, i) => buttonPictures(t, { ...given, chosen: !!chosen, name: texts.length > 1 ? String(i + 1) : '' })), sounds: [...(noise ? [sfx(noise)] : []), ...sounds], x, y, scale, visible, scene, rotateMethod: 'none' });
    o.source = `let ${id}$look = 1;
// 단추 "${String(texts[0]).replace(/\s+/g, ' ')}": 마우스를 올리면 밝게, 누르면 들어가게
on(['start', 'scene'], '${id}', function () {
    for (;;) {
        let look = touching('mouse') ? (mouseDown() ? 3 : 2) : 1;
${chosen ? `        if (look < 3 && (${chosen})) { look = 4; }\n` : ''}${state ? `        look += (clamp(${state}, 1, ${texts.length}) - 1) * ${each};\n` : ''}        if (look != ${id}$look) { ${id}$look = look; costume(look); }
    }
});
${noise ? `on('objectClick', '${id}', function () { sound('${noise}'); });\n` : ''}`;
    return o;
}

/**
 * A slider that sets a variable of main.js while the work runs: slider('fast', { value: 'SPEED', min: 1, max: 10, step: 1, label: '속도', x, y, width, color, scene }).
 * It begins where the variable is. Gives three objects (put them into objects as they come).
 */
export function slider(id, options = {}) {
    return movable(sliderAt(id, options), (dx, dy) => slider(id, { ...options, x: (options.x ?? 0) + dx, y: (options.y ?? 0) + dy }));
}
function sliderAt(id, { value, min = 0, max = 10, step = 1, label = value, x = 0, y = 0, width = 120, color = look().main, plate = look().plate, textColor = ink(plate || '#000000'), scene = null, visible = true } = {}) {
    if (!value) throw new Error(`slider('${id}', { value: 'SPEED', min, max }): value 는 main.js 의 변수 이름입니다`);
    const c = css(color), knob = sprite(id, { name: `${label} 손잡이`, x, y, scene, visible, rotateMethod: 'none', pictures: [svgPicture(20, 20, `<g filter="url(#shadow)"><circle cx="10" cy="9" r="7.5" fill="#fff" stroke="${c}" stroke-width="3"/></g>`)] });
    // (the plate is 48 high, its middle 7 over the rail)
    const W = width + 40, rail = `<rect x="15" y="27" width="${width + 10}" height="8" rx="4" fill="${bright(plate || '#000000') > 0.5 ? '#22263a' : '#ffffff'}" opacity=".22"/><rect x="16.5" y="28.5" width="${width + 7}" height="5" rx="2.5" fill="${c}"/>`;
    const track = sprite(id + '_track', { name: `${label} 밀대`, x, y: y + 7, scene, visible, pictures: [svgPicture(W, 48, (plate ? plateSvg(W, 48, { color: plate, tape: false, radius: 12 }) : '') + rail, { name: 'slider' })] });
    const words = textBox(id + '_label', { name: `${label} 글`, text: label, x, y: y + 18, fontSize: 12, bold: true, color: textColor, scene, visible });
    knob.source = `let ${id}$drag = 0;
// 밀대: ${value} 를 ${min} 에서 ${max} 까지
on(['start', 'scene'], '${id}', function () {
    let held = 0;
    for (;;) {
        let down = mouseDown();
        if (down && held == 0 && Math.abs(mouseX() - ${x}) < ${width / 2 + 14} && Math.abs(mouseY() - ${y}) < 14) { ${id}$drag = 1; }
        if (!down) { ${id}$drag = 0; }
        if (${id}$drag == 1) { ${value} = ${min} + Math.round(clamp((mouseX() - ${x - width / 2}) / ${width}, 0, 1) * ${(max - min) / step}) * ${step}; }
        setX(${x - width / 2} + (clamp(${value}, ${min}, ${max}) - ${min}) * ${width / (max - min)});
        held = down;
    }
});
on(['start', 'scene'], '${id}_label', function () { let was = '?'; for (;;) { if (${value} != was) { was = ${value}; write(\`${label} \${was}\`); } } });
`;
    words.ready = track.ready = true;
    return [knob, words, track];
}

/**
 * A graph of variables of main.js over time, drawn by itself: graph('chart', { lines: [{ value: 'count', name: '수', color: '#e76f51' }], title: '수의 변화', x, y, width, height, max: 50, every: 0.5, keep: 60, when: 'paused == 0', scene }).
 * Axis with numbers, the name of each line. max: the top at first (doubles when a value goes over it), min: the bottom; a point every `every` seconds while `when` is true, the last `keep` of them are seen.
 * per: 'throws' instead of every: a point whenever that variable grows (a throw, a turn): the whole history is seen, and it begins anew when the variable goes back.
 * xName: what stands under the axis. Gives several objects.
 */
export function graph(id, options = {}) {
    return movable(graphAt(id, options), (dx, dy) => graph(id, { ...options, x: (options.x ?? 0) + dx, y: (options.y ?? 0) + dy }));
}
function graphAt(id, { lines = [], title = '', x = 0, y = 0, width = 200, height = 150, min = 0, max = 10, every = 0.5, per = '', keep = 60, when = '', xName = per ? '' : '시간', color = look().panel, scene = null } = {}) {
    if (!lines.length || lines.some((l) => !l?.value)) throw new Error(`graph('${id}', { lines: [{ value: 'count', name: '수', color: '#e76f51' }] }): value 는 main.js 의 변수 이름(또는 식)입니다`);
    if (!(max > min)) throw new Error(`graph('${id}'): max 는 min 보다 커야 합니다`);
    const words = bright(color) > 0.5 ? '#33302c' : '#ffffff', faint = bright(color) > 0.5 ? '#55504a' : '#d5d9ee', own = bright(color) > 0.5 ? ['#e76f51', '#2a9d8f', '#4f80ff', '#9b5de5', '#b8860b'] : ['#ff9f6b', '#5fe0c8', '#8db4ff', '#d3a4ff', '#ffd23f'], r1 = (v) => Math.round(v * 10) / 10;
    const all = lines.map((l, i) => ({ name: String(l.value), ...l, color: css(l.color ?? own[i % own.length]), list: `${id}_${i + 1}` }));
    // the head: the title, then the names (on a row of their own when they do not fit beside it)
    const names = all.reduce((w, l) => w + 24 + wide(l.name, 12), 0), beside = 24 + (title ? wide(title, 13) + 12 : 0) + names <= width;
    const left = 14 + wide(String(Math.round(max * 2)), 11), right = width - 14, top = beside || !title ? 32 : 47, bottom = height - (xName ? 23 : 19);
    let at = beside && title ? width - 10 - names : 12;
    const row = beside || !title ? 18 : 34, safe = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const plate = svgPicture(width, height, `${plateSvg(width, height, { color, tape: false, ...(['wood', 'stone', 'pixel'].includes(look().style) ? { style: 'gloss', radius: look().style === 'wood' ? 6 : 2, border: look().accent } : {}) })}
${title ? `<text x="12" y="18" font-size="13" font-weight="800" fill="${words}">${safe(title)}</text>` : ''}
${all.map((l) => { const s = `<path d="M${r1(at)} ${row - 4} h12" stroke="${l.color}" stroke-width="3.4" stroke-linecap="round"/><text x="${r1(at + 16)}" y="${row}" font-size="12" font-weight="700" fill="${words}">${safe(l.name)}</text>`; at += 24 + wide(l.name, 12); return s; }).join('')}
${[0, 1, 2, 3, 4].map((k) => `<path d="M${r1(left)} ${r1(top + ((bottom - top) * k) / 4)} H${right}" stroke="${words}" stroke-opacity="${k === 4 ? 0.75 : 0.16}" stroke-width="${k === 4 ? 1.6 : 1}"/>`).join('')}
<path d="M${r1(left)} ${top} V${bottom}" stroke="${words}" stroke-opacity=".75" stroke-width="1.6"/>
${xName ? `<text x="${right}" y="${height - 11.5}" font-size="9.5" text-anchor="end" fill="${faint}">${safe(xName)} →</text>` : ''}`, { name: 'graph' });
    const tall = bottom - top, half = tall >= 27;
    if (tall < 20) remark(`graph('${id}'): 높이가 ${height} 이면 선을 그릴 곳이 ${Math.max(0, Math.round(tall))} 뿐입니다. height 를 ${Math.ceil((height + 50 - tall) / 10) * 10} 으로 합니다`);
    const X = x - width / 2, Y = y + height / 2, last = (l) => `${l}[${l}.length]`;
    const step = Math.round((right - left) / (keep - 1) * 100) / 100, high = (v) => `${r1(Y - bottom)} + (clamp(${v}, ${min}, ${id}_top) - ${min}) * high`;
    const anew = `${all.map((l) => `${l.list} = [];`).join(' ')} ${id}_top = ${max};${per ? ` ${id}_step = 1; ${id}_n = 0;` : ''} eraseAll();`;
    const push = (gap) => `${all.map((l) => `${gap}${l.list}.push(${l.value});`).join('\n')}
${per ? `${gap}// 가득 차면 하나 걸러 하나씩 지우고 두 배 드물게 적음: 처음부터 지금까지 다 보이게
${gap}if (${all[0].list}.length > ${keep}) { for (let i = ${Math.floor((keep + 1) / 2) * 2}; i > 0; i -= 2) { ${all.map((l) => `${l.list}.removeAt(i);`).join(' ')} } ${id}_step *= 2; }`
        : all.map((l) => `${gap}if (${l.list}.length > ${keep}) { ${l.list}.removeAt(1); }`).join('\n')}`;
    const taller = (gap, of) => `${gap}while (${all.map((l) => `${of(l)} > ${id}_top`).join(' || ')}) { ${id}_top = ${min} + (${id}_top - ${min}) * 2; }`;
    const pen = sprite(id, { name: `${title || '그래프'} 선`, scene });
    pen.source = `let ${all.map((l) => `${l.list} = []`).join(', ')}, ${id}_top = ${max}${per ? `, ${id}_step = 1, ${id}_n = 0` : ''};
// 그래프의 선: ${per ? '처음부터 지금까지' : `지난 ${keep}번`}의 값을 왼쪽부터 이음
function ${id}_draw() {
    let high = ${tall} / (${id}_top - ${min});
    eraseAll();
${all.map((l) => `    goto(${r1(X + left)}, ${high(`${l.list}[1]`)});
    penColor('${l.color}');
    penSize(2.5);
    penDown();
    for (let i = 2; i <= ${l.list}.length; i++) { goto(${r1(X + left)} + (i - 1) * ${step}, ${high(`${l.list}[i]`)}); }${per ? `
    goto(Math.min(${r1(X + left)} + (${id}_n - 1) / ${id}_step * ${step}, ${r1(X + right)}), ${high(l.value)});` : ''}
    penUp();`).join('\n')}
}
${per ? `// 그래프: ${per} 이(가) 늘 때마다 ${all.map((l) => l.value).join(', ')} 의 값을 적음. 줄어들면(다시 시작) 새로 그림
on(['start', 'scene'], '${id}', function () {
    ${anew}
    let was = ${per};
    for (;;) {
        if (${per} < was) { ${anew} }
        else if (${per} > was${when ? ` && (${when})` : ''}) {
            ${id}_n += 1;
            if (mod(${id}_n - 1, ${id}_step) == 0) {
${push('                ')}
            }
${taller('            ', (l) => l.value)}
            ${id}_draw();
        }
        was = ${per};
    }
});` : `// 그래프: ${every}초마다 ${all.map((l) => l.value).join(', ')} 의 값을 적음
on(['start', 'scene'], '${id}', function () {
    ${anew}
    for (;;) {
        waitSec(${every});
        if (${when || 'true'}) {
${push('            ')}
${taller('            ', (l) => last(l.list))}
            ${id}_draw();
        }
    }
});`}
on(['start', 'scene'], '${id}_high', function () { let was = '?'; for (;;) { if (${id}_top != was) { was = ${id}_top; write(was < 10000 ? was : \`\${Math.round(was / 1000) / 10}만\`); } } });
${half ? `on(['start', 'scene'], '${id}_half', function () { let was = '?'; for (;;) { if (${id}_top != was) { was = ${id}_top; let middle = (was + ${min}) / 2; write(middle < 10000 ? middle : \`\${Math.round(middle / 1000) / 10}만\`); } } });
` : ''}`;
    const number = (part, text, py) => textBox(id + part, { name: `${title || '그래프'} 눈금`, text: String(text), x: r1(X + left - 5), y: r1(Y - py), fontSize: 11, align: 'right', color: faint, scene });
    return [number('_high', max, top), ...(half ? [number('_half', (max + min) / 2, (top + bottom) / 2)] : []), number('_low', min, bottom), pen, sprite(id + '_plate', { name: `${title || '그래프'} 판`, x, y, scene, pictures: [plate] })];
}

const movable = (things, moved) => Object.defineProperty(things, 'moved', { value: moved });
/** the left, right, lower and upper edge of an object, or of several */
function edges(o) {
    // (a pen has no size: the plate of a graph says it)
    if (Array.isArray(o)) { const seen = o.filter((v) => v.pictures?.[0]?.name !== 'blank'), all = (seen.length ? seen : o).map(edges); return [0, 1, 2, 3].map((k) => Math[k % 2 ? 'max' : 'min'](...all.map((e) => e[k]))); }
    const { x, y, scaleX, scaleY, ...t } = o.entity;
    if (o.kind === 'textBox') {
        const w = t.lineBreak ? t.width : wide(o.text, t.fontSize), left = t.lineBreak || t.textAlign === 0 ? x - w / 2 : t.textAlign === 1 ? x : x - w;
        const line = t.fontSize * 1.2, h = t.lineBreak ? t.height : line * String(o.text).split('\n').length, top = t.lineBreak ? y + h / 2 : y + line / 2;
        return [left, left + w, top - h, top];
    }
    const p = o.pictures[0], [w, h] = (p.about ?? (p.fit === null || p.w > 1 ? [p.w, p.h].map((v) => v / (p.density ?? 1)) : [])).map((v, i) => (v * Math.abs(i ? scaleY : scaleX)) / 2);
    if (!(w > 0)) throw new Error(`row: '${o.id}' 의 크기를 알 수 없습니다 (붓으로 그리는 것이나 pic.file): x, y 를 직접 줍니다`);
    return [x - w, x + w, y - h, y + h];
}
const shifted = (o, dx, dy) => (o.moved ? o.moved(dx, dy) : Array.isArray(o) ? o.map((v) => shifted(v, dx, dy)) : { ...o, entity: { ...o.entity, x: o.entity.x + dx, y: o.entity.y + dy } });
/**
 * Things side by side with equal gaps, the whole with its middle at (x, y): row([button('a', …), button('b', …), slider('c', …)], { y: -115, gap: 10 }). down: true: one below the other.
 * What places the things had themselves does not matter.
 */
export function row(things, { x = 0, y = 0, gap = 10, down = false } = {}) {
    if (!Array.isArray(things) || things.some((o) => !Array.isArray(o) && !o?.entity)) throw new Error("row([button('a', { … }), button('b', { … })], { y: -115, gap: 10 }) 처럼 오브젝트의 배열을 줍니다");
    const all = things.map(edges), long = all.map((e) => (down ? e[3] - e[2] : e[1] - e[0])), room = down ? 270 : 480, bare = long.reduce((a, b) => a + b, 0);
    // too much: smaller gaps, then two rows, the second towards the middle of the stage
    if (things.length > 1 && bare + gap * (things.length - 1) > room - 8) gap = Math.min(gap, Math.max(4, Math.floor((room - 8 - bare) / (things.length - 1))));
    const whole = bare + gap * (things.length - 1);
    if (whole > room && !down && things.length > 2) {
        const sum = (k) => long.slice(0, k).reduce((a, b) => a + b, 0), cut = long.map((_, k) => k).slice(1).sort((a, b) => Math.abs(sum(a) - bare / 2) - Math.abs(sum(b) - bare / 2))[0], step = Math.max(...all.map((e) => e[3] - e[2])) + 8;
        remark(`row: ${things.length}개가 한 줄(480)에 들어가지 않아 두 줄로 놓았습니다 (y ${y < 0 ? `${y + step}, ${y}` : `${y}, ${y - step}`}). 한 줄로 하려면 width 를 줄입니다`);
        return [...row(things.slice(0, cut), { x, y: y < 0 ? y + step : y, gap: 10 }), ...row(things.slice(cut), { x, y: y < 0 ? y : y - step, gap: 10 })];
    }
    if (whole > room) throw new Error(`row: 모두 놓으면 ${down ? '높이' : '너비'}가 ${Math.round(whole)} 이라 무대(${room})를 넘습니다 (${things.map((o) => [o].flat(Infinity)[0].id).join(', ')}): 작게 하거나 gap 을 줄이거나 row 둘로 나눕니다`);
    let at = -whole / 2;
    return things.map((o, i) => {
        const [l, r, b, t] = all[i], middle = at + long[i] / 2, half = (v) => Math.round(v * 2) / 2;
        at += long[i] + gap;
        return shifted(o, half((down ? x : x + middle) - (l + r) / 2), half((down ? y - middle : y) - (b + t) / 2));
    });
}

const ALIGN = { center: 0, left: 1, right: 2 };
/** about how wide a text is on one line */
/**
 * A text box (글상자). width / height: the box in stage units (used when lineBreak is true: the text wraps inside it;
 * without lineBreak the box grows with the text, on one line). `write(text)` changes the text.
 * plate: a plate behind it for a text that is always seen: its width, or { width, height, color, … } (as pic.panel), or true (as wide as the text).
 */
export function textBox(id, { name = id, text = '', x = 0, y = 0, width = 200, height = 30, fontSize = 20, color = null, bgColor = 'transparent',
    align = 'center', lineBreak = false, bold = false, italic = false, underLine = false, strike = false, font = 'Nanum Gothic', visible = true, scene = null, plate = null, sounds = [], rotateMethod = 'free', lock = false, entity = null } = {}) {
    if (text === '' && !entity) text = ' ';          // (Entry shows the name of the object when there is no text)
    if (lineBreak && !entity) text = atWords(text, width, height, fontSize);
    if (!(align in ALIGN)) throw new Error(`textBox ${id}: align is 'left', 'center' or 'right'`);
    // (one line on a plate that would reach from edge to edge of the stage: a little smaller, so that some room is left)
    if (plate && !(plate.width > 0 || plate > 1) && !lineBreak && !entity && wide(text, fontSize) > 424) fontSize = Math.max(fontSize * 0.8, Math.floor((424 / wide(text, fontSize)) * fontSize * 2) / 2);
    const { width: pw, height: ph, ...own } = typeof plate === 'object' ? plate ?? {} : { width: plate === true ? undefined : plate };
    // (on a plate: letters that can be read on it, or a plate on which these letters can be read)
    own.color ??= color ? plateFor(color) : look().plate;
    color ??= plate ? ink(own.color) : '#000000';
    const box = {
        kind: 'textBox', id, name, text, scene, rotateMethod, lock, pictures: [], sounds,
        entity: { x, y, scaleX: 1, scaleY: 1, rotation: 0, direction: 90, colour: color, bgColor, font: `${bold ? 'bold ' : ''}${italic ? 'italic ' : ''}${fontSize}px ${font}`,
            textAlign: ALIGN[align], lineBreak, bold, italic, underLine, strike, fontSize, width, height, visible, ...entity },
    };
    if (!plate) return box;
    if (lineBreak && align === 'center') box.middle = true;         // (placing.mjs)
    if (!visible) throw new Error(`textBox '${id}': plate 는 늘 보이는 글에 붙습니다. 나타났다 사라지는 글의 판은 pic.panel 을 그림으로 가진 sprite 로 따로 둡니다`);
    const lines = String(text).split('\n').length, line = fontSize * 1.2, needs = lineBreak ? width + 24 : String(text).trim() ? Math.ceil(wide(text, fontSize)) + 30 : 0;
    // (never narrower than its text)
    const w = Math.max(pw ?? (needs || 300), Math.min(needs, 476)), h = ph ?? (lineBreak ? height + 20 : Math.ceil(line * lines) + 16);
    // (without lineBreak x is the left end of a text to the left, and y the middle of its first line)
    return [box, sprite(id + '_plate', { name: `${name} 판`, scene, x: lineBreak || align === 'center' ? x : align === 'left' ? x + w / 2 - 14 : x - w / 2 + 14, y: (lineBreak ? y : y - (line * (lines - 1)) / 2) - 2.5, pictures: [pic.panel(w, h, { tape: false, ...own })] })];
}

/* ---------------------------------------------------------------- sounds --- */

const SFX = path.join(path.dirname(url.fileURLToPath(import.meta.url)), 'sfx');
/** A ready-made sound effect of the kit (mp3): sfx('jump') and `sound('jump')` in the code. */
export function sfx(which, { name = which } = {}) {
    const table = JSON.parse(fs.readFileSync(path.join(SFX, 'list.json'), 'utf8'));
    if (!Object.hasOwn(table, which)) throw new Error(`sfx('${which}') 는 없습니다 (${Object.keys(table).join(', ')})`);
    return { name, file: path.join(SFX, which + '.mp3'), duration: table[which][0] };
}

const KEYS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const DRUMS = { kick_drum: 0.35, snare: 0.25, hihat: 0.1, clap: 0.22, tom: 0.35 };
/** The keys of a piano, half tones too: sounds: notes('C4', 'B4') and sound('C4'), sound('C#4') in the code. From C3 to C6 (C4: the middle do). */
export function notes(from = 'C4', to = from) {
    const number = (k) => { const m = String(k).match(/^([A-G]#?)(\d)$/), n = m ? KEYS.indexOf(m[1]) + Number(m[2]) * 12 : -1; if (n < 36 || n > 72) throw new Error(`notes('${k}'): C3 부터 C6 까지, 'C4' 'C#4' 처럼 씁니다`); return n; };
    const a = number(from), b = number(to);
    return Array.from({ length: Math.max(0, b - a) + 1 }, (_, i) => { const k = KEYS[(a + i) % 12], o = Math.floor((a + i) / 12); return { name: k + o, file: path.join(SFX, 'notes', `${k.replace('#', 's')}${o}.mp3`), duration: 1.5 }; });
}
/** the ready-made sound of this name ('coin', 'C4', 'snare'), or null: what sound('coin') gets when no object has it */
export function readySound(name) {
    if (Object.hasOwn(DRUMS, name)) return drums().find((d) => d.name === name);
    if (/^[A-G]#?[3-6]$/.test(name)) { try { return notes(name)[0]; } catch { return null; } }
    return /^\w+$/.test(name) && fs.existsSync(path.join(SFX, name + '.mp3')) ? sfx(name) : null;
}
/** the names of all ready-made sounds */
export const readyNames = () => [...Object.keys(JSON.parse(fs.readFileSync(path.join(SFX, 'list.json'), 'utf8'))), ...notes('C3', 'C6').map((n) => n.name), ...Object.keys(DRUMS)];
/** Drums: sounds: drums() and sound('kick_drum' 'snare' 'hihat' 'clap' 'tom') */
export const drums = () => Object.entries(DRUMS).map(([name, duration]) => ({ name, file: path.join(SFX, 'notes', name + '.mp3'), duration }));

/* ------------------------------------------------------------ tile maps --- */

import { drawTiles, tileOf, groundOf } from './tiles.mjs';
export { letters } from './letters.mjs';
export { rooms } from './rooms.mjs';
export { land } from './land.mjs';

/**
 * A map of squares for side-view or top-view games. rows: texts from the top to the bottom, one letter a square.
 * tiles: { '#': 'grass', '=': 'wood', '^': 'spikes' }: grass dirt sand snow stone brick wood metal ice candy hedge wall (top view) neon cloud crate, not solid: spikes water lava ladder floor; without it '#' is the ground of the theme
 *   floor: '#5d5470' a floor of squares under everything that is no wall (seen from above)
 *   or { kind: 'brick', color: '#5a7', top: '#7c9', solid } to change it, or { art: (x, y, open) => colour }. In main.js tileAt(x, y) == TILE_SPIKES
 * Letters without a tile are empty squares; find(letter) tells where they stand. Use it like this:
 *   const map = tilemap([...]);   uses: [map],   objects: [..., ...map.objects, background]
 * The map follows CAM_X, CAM_Y (the point of the map in the middle of the stage). Functions: tools/parts/tile.js.
 * Several levels: tilemap([[...rows], [...rows]]), the smaller ones filled up with empty squares. The variable STAGE (1, 2 ...)
 * says which one is seen and walked on; find(letter) gives { x, y, stage }, find(letter, 2) those of level 2.
 */
export function tilemap(rows, { size = 24, tiles = { '#': groundOf(look().name) }, floor = null, scene = null, id = 'map', name = '지도' } = {}) {
    tiles = Object.fromEntries(Object.entries(tiles).map(([k, t]) => [k, tileOf(t, k)]));
    const several = Array.isArray(rows[0]), maps = (several ? rows : [rows]).map((m) => m.map((r) => [...r]));
    const nr = Math.max(...maps.map((m) => m.length)), nc = Math.max(...maps.flat().map((r) => r.length));
    for (const m of maps) while (m.length < nr) m.unshift([]);
    const kinds = Object.keys(tiles);
    let cells = maps[0];
    const at = (c, r) => (r < 0 || r >= nr ? undefined : cells[r][c]);       // r from the top
    const grid = [];
    for (cells of maps) for (let r = nr - 1; r >= 0; r--) for (let c = 0; c < nc; c++) grid.push(kinds.indexOf(at(c, r)) + 1);
    if (grid.length > 5000) throw new Error(`tilemap: ${nc} x ${nr}${several ? ` x ${maps.length}판` : ''} = ${grid.length}칸 (5000칸까지)`);
    // (beside the map and under it the ground goes on)
    const seen = (c, r) => (r < 0 ? undefined : cells[Math.min(r, nr - 1)][Math.max(0, Math.min(nc - 1, c))]);
    // pictures of at most 480 x 270 stage units, each an object of its own
    const wide = Math.max(1, Math.floor(480 / size)), high = Math.max(1, Math.floor(270 / size));
    const objects = [], code = [];
    for (const [k, map] of maps.entries()) { cells = map; for (let r0 = 0; r0 < nr; r0 += high) for (let c0 = 0; c0 < nc; c0 += wide) {
        const w = Math.min(wide, nc - c0), h = Math.min(high, nr - r0);
        let any = false;
        for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) if (at(c, r) in tiles) any = true;
        if (!any && !floor) continue;
        const parts = [drawTiles({ at: seen, tiles, floor, c0, r0, w, h, S: size })];
        // (squares somebody draws point by point lie in a picture of their own)
        if (kinds.some((l) => tiles[l].art && map.slice(r0, r0 + h).some((row) => row.slice(c0, c0 + w).includes(l)))) parts.unshift(painted('map', w * size, h * size, (x, y) => {
            const c = c0 + Math.floor(x / size), r = r0 + Math.floor(y / size);
            return tiles[at(c, r)]?.art?.(x % size, y % size, at(c, r - 1) === undefined || !(at(c, r - 1) in tiles)) ?? null;
        }, false));
        const mx = (c0 + w / 2) * size, my = (nr - r0 - h / 2) * size;
        for (const art of parts) {
            const oid = `${id}${objects.length + 1}`;
            objects.push(sprite(oid, { name: `${name} ${objects.length + 1}`, pictures: [art], scene, visible: k === 0 }));
            code.push(`on('${scene === null ? 'start' : 'scene'}', '${oid}', function () {
    for (;;) {
        goto(${mx} - CAM_X, ${my} - CAM_Y);
        if (${several ? `STAGE == ${k + 1} && ` : ''}Math.abs(x()) < ${240 + (w * size) / 2} && Math.abs(y()) < ${135 + (h * size) / 2}) { show(); } else { hide(); }
    }
});`);
        }
    } }
    const spots = (letter, stage = 0) => { const out = []; maps.forEach((m, k) => { if (!stage || stage === k + 1) m.forEach((row, r) => row.forEach((ch, c) => { if (ch === letter) out.push({ x: (c + 0.5) * size, y: (nr - r - 0.5) * size, c, r: nr - 1 - r, stage: k + 1 }); })); }); return out; };
    return {
        objects, find: spots, width: nc * size, height: nr * size,
        consts: { ...Object.fromEntries(kinds.map((l, i) => [`TILE_${tiles[l].kind.toUpperCase()}`, i + 1]).reverse()), TILE_SIZE: size, TILE_COLS: nc, TILE_ROWS: nr, MAP_W: nc * size, MAP_H: nr * size, STAGES: maps.length, ...(several ? {} : { STAGE: 1 }) },
        data: { TILES: grid, TILE_SOLID: [0, ...kinds.map((k) => (tiles[k].solid === false ? 0 : 1))] },
        source: `${several ? 'let STAGE = 1;\n' : ''}let CAM_X = 240;\nlet CAM_Y = 135;\n${code.join('\n')}\n`,
    };
}
