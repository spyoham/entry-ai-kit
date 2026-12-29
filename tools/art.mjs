// Drawings that are ready to use, all in one style: buttons, panels, titles, people, backgrounds.
// They are SVG texts (tools/svg.mjs draws them). Part of the Entry AI kit. Made by spyoham.
import { colour, mix } from './colour.mjs';
import { svgPicture, css, safe } from './svg.mjs';

const dark = (c, t = 0.3) => css(mix(c, '#101020', t)), light = (c, t = 0.3) => css(mix(c, '#ffffff', t));
/** how bright a colour looks, 0..1 */
export const bright = (c) => { const [r, g, b] = colour(c); return (r * 0.299 + g * 0.587 + b * 0.114) / 255; };
/** white or dark, whichever is read better on c */
export const ink = (c) => (bright(c) > 0.62 ? '#22263a' : '#ffffff');
const round = (v) => Math.round(v * 10) / 10;

/* ------------------------------------------------------------ buttons, panels, titles --- */

/** The three pictures of a button: as it is, with the mouse on it, pressed. */
export function buttonPictures(text, { width = 130, height = 40, color = '#4f80ff', textColor = ink(color), fontSize = Math.round(height * 0.45), radius = Math.min(12, height * 0.32), chosen = false, name: after = '' } = {}) {
    const face = (name, c, down, ring) => svgPicture(width, height, `
<rect x="1" y="4" width="${width - 2}" height="${height - 5}" rx="${radius}" fill="${dark(color, 0.45)}"/>
<g transform="translate(0 ${down})"><rect x="1" y="1" width="${width - 2}" height="${height - 6}" rx="${radius}" fill="${css(c)}"/><rect x="1" y="1" width="${width - 2}" height="${height - 6}" rx="${radius}" fill="url(#top)"/>
${ring ? `<rect x="1.8" y="1.8" width="${width - 3.6}" height="${height - 7.6}" rx="${radius - 1}" fill="none" stroke="#1d2233" stroke-width="3.6"/><rect x="2" y="2" width="${width - 4}" height="${height - 8}" rx="${radius - 1}" fill="none" stroke="#fff" stroke-width="2.6"/>` : `<rect x="2" y="2" width="${width - 4}" height="${height - 8}" rx="${radius - 1}" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="1.4"/>`}
<text x="${width / 2}" y="${round(1 + (height - 6) / 2 + fontSize * 0.36)}" font-size="${fontSize}" font-weight="800" text-anchor="middle" fill="${css(textColor)}" data-fit="${width - 16}">${safe(text)}</text></g>`, { name: name + after });
    return [face('보통', color, 0), face('올림', mix(color, '#ffffff', 0.18), 0), face('누름', mix(color, '#101020', 0.12), 3), ...(chosen ? [face('고름', mix(color, '#ffffff', 0.1), 1, true)] : [])];
}

/** A rounded plate with a soft shadow, for texts to stand on. title: a band with this text along the top */
export function panel(w, h, { color = '#ffffff', border = mix(color, bright(color) > 0.5 ? '#101020' : '#ffffff', 0.18), radius = 12, title = '', titleColor = '#4f80ff', name = title ? 'panel_title' : 'panel' } = {}) {
    const band = title ? Math.min(34, h * 0.3) : 0;
    return svgPicture(w, h, `<g filter="url(#shadow)"><rect x="4" y="2" width="${w - 8}" height="${h - 9}" rx="${radius}" fill="${css(color)}"/></g>
${title ? `<path d="M4 ${2 + band} V${2 + radius} a${radius} ${radius} 0 0 1 ${radius} ${-radius} H${w - 4 - radius} a${radius} ${radius} 0 0 1 ${radius} ${radius} V${2 + band} z" fill="${css(titleColor)}"/>
<text x="${w / 2}" y="${round(2 + band / 2 + band * 0.18)}" font-size="${round(band * 0.52)}" font-weight="800" text-anchor="middle" fill="${ink(titleColor)}" data-fit="${w - 30}">${safe(title)}</text>` : ''}
<rect x="4" y="2" width="${w - 8}" height="${h - 9}" rx="${radius}" fill="none" stroke="${css(border)}" stroke-width="2"/>`, { name });
}

/** Large letters as a picture: a title, a word that jumps, a sign. \n makes lines. gradient: [upper colour, lower colour] */
export function textPicture(text, { size = 40, color = '#ffffff', gradient = null, outline = '#22263a', outlineWidth = size * 0.16, shadow = true, bold = true, name = String(text).replace(/\s+/g, ' ').slice(0, 20) } = {}) {
    const lines = String(text).split('\n').map((l, i) => `<tspan x="0" y="${round(i * size * 1.2)}">${safe(l) || ' '}</tspan>`).join('');
    const paint = `font-size="${size}" font-weight="${bold ? 900 : 500}" text-anchor="middle"`;
    return svgPicture(0, 0, `${gradient ? `<defs><linearGradient id="letters" x2="0" y2="1"><stop offset=".15" stop-color="${css(gradient[0])}"/><stop offset=".95" stop-color="${css(gradient[1])}"/></linearGradient></defs>` : ''}
<g>${shadow && outline ? `<text ${paint} fill="${css(outline)}" stroke="${css(outline)}" stroke-width="${outlineWidth}" opacity=".45" transform="translate(0 ${round(size * 0.07)})">${lines}</text>` : ''}
<text ${paint} fill="${gradient ? 'url(#letters)' : css(color)}" ${outline ? `stroke="${css(outline)}" stroke-width="${outlineWidth}" paint-order="stroke"` : ''}>${lines}</text></g>`, { name, fit: Math.ceil(outline ? outlineWidth : 2) + 1 });
}

/* ------------------------------------------------------------------------- people --- */

const FACES = {
    calm: { mouth: 'M-5 9 q5 2.5 10 0' }, smile: { mouth: 'M-7 7.5 q7 8 14 0', cheeks: 1 }, laugh: { mouth: 'M-8 7 h16 q-1 10 -8 10 q-7 0 -8 -10 z', open: 1, cheeks: 1, eyes: 'arc' },
    sad: { mouth: 'M-6 11.5 q6 -6 12 0', brow: 8, tear: 1 }, angry: { mouth: 'M-6 11 q6 -4 12 0', brow: -11 }, surprised: { mouth: 'M0 7 a4 5 0 1 0 .1 0 z', open: 1, eyes: 'wide', high: 1 },
    wink: { mouth: 'M-6 8 q7 7 13 -1', cheeks: 1, eyes: 'wink' }, sleep: { mouth: 'M-3 10 q3 2 6 0', eyes: 'shut' }, worried: { mouth: 'M-6 11 q3 -4 6 -1 q3 3 6 -1', brow: 9 },
};
const HAIR = {
    short: ['', 'M-22 -4 C-24 -26 24 -26 22 -4 C16 -9 12 -13 8 -14 C2 -8 -12 -7 -22 -4 z'],
    spiky: ['', 'M-23 -2 L-26 -13 L-18 -14 L-19 -25 L-9 -20 L-4 -30 L4 -21 L14 -27 L15 -17 L25 -16 L22 -2 C14 -12 -10 -12 -23 -2 z'],
    bob: ['M-25 14 C-30 -30 30 -30 25 14 C18 18 -18 18 -25 14 z', 'M-22 0 C-22 -25 22 -25 22 0 C18 -8 10 -12 2 -12 C-6 -12 -16 -8 -22 0 z'],
    long: ['M-24 36 C-30 -34 30 -34 24 36 C14 42 -14 42 -24 36 z', 'M-22 2 C-23 -25 23 -25 22 2 C18 -9 8 -13 -3 -14 C-8 -8 -16 -4 -22 2 z'],
    tail: ['M8 -20 C34 -30 40 0 28 18 C28 2 22 -8 8 -12 z', 'M-22 -2 C-23 -26 23 -26 22 -2 C15 -10 6 -13 -2 -13 C-10 -12 -17 -8 -22 -2 z'],
    curly: ['M-26 4 a8 8 0 0 1 0 -14 a9 9 0 0 1 9 -13 a10 10 0 0 1 17 -4 a10 10 0 0 1 17 4 a9 9 0 0 1 9 13 a8 8 0 0 1 0 14 z', 'M-21 -4 C-16 -22 16 -22 21 -4 C17 -4 15 -10 11 -9 C7 -13 2 -8 -2 -12 C-7 -8 -11 -12 -14 -7 C-17 -8 -19 -4 -21 -4 z'],
    none: ['', ''],
};
const HATS = {
    cap: (c) => `<path d="M-23 -8 C-22 -30 20 -30 22 -9 L36 -5 Q36 -1 30 -2 L-22 -5 z" fill="${css(c)}" stroke="${dark(c, 0.45)}" stroke-width="1.6"/>`,
    crown: () => '<path d="M-17 -14 L-20 -32 L-9 -23 L0 -35 L9 -23 L20 -32 L17 -14 z" fill="#ffd23f" stroke="#a06a00" stroke-width="1.6"/><circle cy="-20" r="2.4" fill="#e63946"/>',
    straw: (c) => `<ellipse cy="-12" rx="33" ry="7" fill="${css(c)}" stroke="${dark(c, 0.4)}" stroke-width="1.6"/><path d="M-17 -13 C-16 -34 16 -34 17 -13 z" fill="${light(c, 0.15)}" stroke="${dark(c, 0.4)}" stroke-width="1.6"/>`,
    wizard: (c) => `<ellipse cy="-13" rx="30" ry="6" fill="${dark(c, 0.15)}"/><path d="M-19 -14 L4 -50 L20 -14 z" fill="${css(c)}" stroke="${dark(c, 0.45)}" stroke-width="1.6"/><path d="M-17 -17 h35 l-2 -5 h-30 z" fill="#ffd23f"/>`,
    helmet: (c) => `<path d="M-24 2 C-27 -30 27 -30 24 2 L18 2 C16 -10 -16 -10 -18 2 z" fill="${css(c)}" stroke="${dark(c, 0.45)}" stroke-width="1.6"/><path d="M0 -24 v10" stroke="#fff" stroke-opacity=".5" stroke-width="3"/>`,
};
const POSES = { stand: [0, 0, 8, 8], walk1: [7, -7, 26, -14], walk2: [-7, 7, -14, 26], cheer: [0, 0, 150, 150], point: [0, 0, 8, 92], hold: [0, 0, 62, 62] };

/**
 * A person. size: the height on the stage. view: 'full', or 'bust' (head and shoulders, for a dialogue).
 * face: calm smile laugh sad angry surprised wink sleep worried · hair: short spiky bob long tail curly none · hat: cap crown straw wizard helmet
 * pose: stand walk1 walk2 cheer point hold (looks to the right with side: true)
 */
export function person({ size = 90, view = 'full', face = 'smile', hair = 'short', hairColor = '#4a2f1b', skin = '#ffd9b3', shirt = '#4f80ff', pants = '#3a4163', shoes = '#2b2d42', hat = null, hatColor = '#e63946', pose = 'stand', side = false, blink = false, name = `${pose === 'stand' ? '' : pose + ' '}${face}` } = {}) {
    const pick = (table, k, what) => { if (!Object.hasOwn(table, k)) throw new Error(`pic.person: ${what} '${k}' 는 없습니다 (${Object.keys(table).join(', ')})`); return table[k]; };
    const f = pick(FACES, face, 'face'), [back, front] = pick(HAIR, hair, 'hair'), line = dark(skin, 0.55), hairLine = dark(hairColor, 0.4), look = side ? 5 : 0;
    const eye = (x, kind) => (kind === 'arc' ? `<path d="M${x - 3.5} 1.5 q3.5 -5 7 0" fill="none" stroke="#22263a" stroke-width="2"/>` : kind === 'shut' ? `<path d="M${x - 3.5} 0 q3.5 4 7 0" fill="none" stroke="#22263a" stroke-width="2"/>`
        : `<ellipse cx="${x}" cy="0" rx="${kind === 'wide' ? 3.6 : 3}" ry="${kind === 'wide' ? 5 : 4}" fill="#22263a"/><circle cx="${x + 1}" cy="-1.6" r="1.2" fill="#fff"/>`);
    const eyes = blink ? 'shut' : f.eyes;
    const brow = f.brow ?? 0, by = f.high ? -9.5 : -7;
    const head = `<g>${back ? `<path d="${back}" fill="${dark(hairColor, 0.18)}"/>` : ''}
<circle cx="-21.5" cy="2" r="4" fill="${css(skin)}" stroke="${line}" stroke-width="1.4"/><circle cx="21.5" cy="2" r="4" fill="${css(skin)}" stroke="${line}" stroke-width="1.4"/>
<path d="M-21 -2 C-21 -26 21 -26 21 -2 C21 14 11 21 0 21 C-11 21 -21 14 -21 -2 z" fill="${css(skin)}" stroke="${line}" stroke-width="1.6"/>
<g transform="translate(${look} 1)">${f.cheeks ? '<ellipse cx="-12" cy="6" rx="4" ry="2.4" fill="#ff6b6b" opacity=".35"/><ellipse cx="12" cy="6" rx="4" ry="2.4" fill="#ff6b6b" opacity=".35"/>' : ''}
${eye(-8, eyes)}${eye(8, eyes === 'wink' ? 'arc' : eyes)}
<g stroke="${hairLine}" stroke-width="2" fill="none"><path d="M-12 ${by} l8 0" transform="rotate(${-brow} -8 ${by})"/><path d="M4 ${by} l8 0" transform="rotate(${brow} 8 ${by})"/></g>
<path d="${f.mouth}" fill="${f.open ? '#7a2230' : 'none'}" stroke="#7a2230" stroke-width="1.8"/>${f.tear ? '<path d="M12 6 q-3.4 6 0 7 q3.4 -1 0 -7 z" fill="#5cc8ff"/>' : ''}</g>
${front ? `<path d="${front}" fill="${css(hairColor)}" stroke="${hairLine}" stroke-width="1.4"/>` : ''}${hat ? pick(HATS, hat, 'hat')(hatColor) : ''}</g>`;
    const shirtLine = dark(shirt, 0.45), above = Math.max({ crown: 16, wizard: 32, straw: 15, cap: 9, helmet: 8 }[hat] ?? 0, { spiky: 11, curly: 8 }[hair] ?? 5);
    if (view === 'bust') {
        const w = round(size * 1.05), over = Math.max(0, above * 1.32 - 9);
        return svgPicture(w, round(size * (1 + over / 100)), `<g transform="scale(${size / 100}) translate(52.5 ${over})"><path d="M-38 104 C-38 76 -20 70 0 70 C20 70 38 76 38 104 z" fill="${css(shirt)}" stroke="${shirtLine}" stroke-width="1.8"/><path d="M-38 104 C-38 76 -20 70 0 70 C20 70 38 76 38 104 z" fill="url(#top)" opacity=".6"/>
<path d="M-8 60 h16 v12 q-8 8 -16 0 z" fill="${css(mix(skin, '#a05030', 0.18))}"/><g transform="translate(0 40) scale(1.32)">${head}</g></g>`, { name });
    }
    const [a, b, left, right] = pick(POSES, pose, 'pose');
    const leg = (x, d) => `<g transform="rotate(${-d * 3} ${x} 66)"><rect x="${x - 4.5}" y="62" width="9" height="24" rx="4" fill="${css(pants)}" stroke="${dark(pants, 0.45)}" stroke-width="1.4"/><path d="M${x - 5} 85 h${side ? 12 : 10} q2 7 -3 7 h-7 q-3 -1 0 -7 z" fill="${css(shoes)}"/></g>`;
    const arm = (x, turn, s) => `<g transform="rotate(${s * turn} ${x} 47)"><rect x="${x - 4}" y="44" width="8" height="19" rx="4" fill="${light(shirt, 0.08)}" stroke="${shirtLine}" stroke-width="1.4"/><circle cx="${x}" cy="65" r="4.2" fill="${css(skin)}" stroke="${line}" stroke-width="1.2"/></g>`;
    const k = size / 100;
    const over = Math.max(0, above - 1);
    return svgPicture(round(84 * k), round(size * (1 + over / 100)), `<g transform="scale(${k}) translate(42 ${4 + over})"><ellipse cy="93" rx="20" ry="3" fill="#000" opacity=".22"/>${leg(-6, a)}${leg(6, b)}
${arm(side ? -8 : -15, left, 1)}<path d="M-14 48 Q-14 41 -6 41 H6 Q14 41 14 48 V64 Q14 70 8 70 H-8 Q-14 70 -14 64 z" fill="${css(shirt)}" stroke="${shirtLine}" stroke-width="1.6"/><path d="M-14 48 Q-14 41 -6 41 H6 Q14 41 14 48 V64 Q14 70 8 70 H-8 Q-14 70 -14 64 z" fill="url(#top)" opacity=".5"/>${arm(side ? 6 : 15, right, -1)}
<g transform="translate(0 23)">${head}</g></g>`, { name });
}

/* -------------------------------------------------------------------- backgrounds --- */

const SKY = { day: ['#4ea8f5', '#bfe6ff', '#eef9ff'], sunset: ['#3f2a72', '#e0637a', '#ffcf8a'], night: ['#080c24', '#1a2354', '#34407e'], dawn: ['#5b6fb5', '#f3a6b0', '#ffe9c7'] };
const TINT = { day: ['#ffffff', 0], sunset: ['#5a2a5e', 0.42], night: ['#0a1030', 0.66], dawn: ['#8a6a9a', 0.25] };
/** the same background for the same seed */
function dice(seed) { let s = (seed * 2654435761) >>> 0; return (a = 1, b = null) => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); const r = ((t ^ (t >>> 14)) >>> 0) / 4294967296; return b === null ? r * a : a + r * (b - a); }; }

/**
 * A background. kind: hills forest city sea desert snow cave room pattern · time: day sunset night dawn (outdoors) · seed: another one of the kind
 * ground: how high the ground is, from the lower edge (stage units) · color: for pattern and room
 */
export function scenery(kind = 'hills', { w = 480, h = 270, time = 'day', seed = 1, ground = 60, color = null, name = kind } = {}) {
    if (!Object.hasOwn(SKY, time)) throw new Error(`pic.scene: time '${time}' 은 없습니다 (${Object.keys(SKY).join(', ')})`);
    const r = dice(seed + kind.length * 31), [tint, much] = TINT[time], c = (v, k = 1) => css(mix(v, tint, much * k)), y0 = h - ground, horizon = mix(SKY[time][2], SKY[time][1], 0.35), far = (v, d) => css(mix(mix(v, tint, much), horizon, d));
    const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
    const wave = (y, up, step, fill, extra = '') => { let d = `M0 ${h} V${round(y)}`; for (let x = 0; x < w; x += step) d += ` Q${round(x + step / 2)} ${round(y - up * r(0.3, 1.7))} ${round(Math.min(w, x + step))} ${round(y + up * r(-0.25, 0.25))}`; return `<path d="${d} V${h} z" fill="${fill}" ${extra}/>`; };
    const cloud = (x, y, s, o) => `<g transform="translate(${round(x)} ${round(y)}) scale(${round(s)})" fill="${c('#ffffff', 0.7)}" opacity="${o}"><ellipse rx="30" ry="10"/><circle cx="-12" cy="-7" r="11"/><circle cx="5" cy="-11" r="14"/><circle cx="19" cy="-5" r="9"/></g>`;
    const sky = () => `<defs><linearGradient id="sky" x2="0" y2="1">${SKY[time].map((s, i) => `<stop offset="${[0, 0.62, 1][i]}" stop-color="${s}"/>`).join('')}</linearGradient></defs><rect width="${w}" height="${h}" fill="url(#sky)"/>
${time === 'night' ? many(46, () => `<circle cx="${round(r(w))}" cy="${round(r(h * 0.6))}" r="${round(r(0.5, 1.3))}" fill="#fff" opacity="${round(r(0.35, 1))}"/>`) + `<circle cx="${w * 0.82}" cy="44" r="17" fill="#fdf6d8"/><circle cx="${w * 0.82 - 8}" cy="39" r="15" fill="${mix(SKY.night[0], SKY.night[1], 0.35) && css(mix(SKY.night[0], SKY.night[1], 0.35))}"/>`
        : `<circle cx="${w * 0.8}" cy="${time === 'day' ? 46 : y0 - 26}" r="${time === 'day' ? 20 : 26}" fill="${time === 'day' ? '#fff3b8' : '#ffe3a0'}" filter="url(#glow)"/>`}
${many(4, (i) => cloud((i + r(0.2, 0.8)) * (w / 4), r(26, 92), r(0.6, 1.25), time === 'night' ? 0.12 : round(r(0.6, 0.92))))}`;
    const pine = (x, y, s, fill) => `<path transform="translate(${round(x)} ${round(y)}) scale(${round(s)})" d="M0 -46 L11 -26 H5 L15 -11 H8 L18 4 H-18 L-8 -11 H-15 L-5 -26 H-11 z M-2.5 4 h5 v7 h-5 z" fill="${fill}"/>`;
    const tree = (x, y, s, d) => `<g transform="translate(${round(x)} ${round(y)}) scale(${round(s)})"><path d="M-3 0 L-2 -22 H2 L3 0 z" fill="${far('#7a4f2f', d)}"/><circle cy="-32" r="14" fill="${far('#3f9e4d', d)}"/><circle cx="-10" cy="-25" r="9.5" fill="${far('#3f9e4d', d)}"/><circle cx="10" cy="-25" r="9.5" fill="${far('#378c45', d)}"/><circle cx="-4" cy="-36" r="6" fill="${far('#6cc46c', d)}" opacity=".7"/></g>`;
    const grass = (y, a, b) => `<path d="M0 ${y} H${w} V${h} H0 z" fill="${c(a)}"/><rect y="${y}" width="${w}" height="5" fill="${c(b)}"/>${many(34, () => { const x = r(w), t = y + r(12, Math.max(14, h - y - 4)); return `<path d="M${round(x)} ${round(t)} l2 -6 l2 6 l2 -5 l1.5 5" fill="none" stroke="${c(b)}" stroke-width="1.3" opacity=".7"/>`; })}`;
    const kinds = {
        // nothing in front: for works that draw their own ground
        sky: () => sky() + wave(h - 34, 24, 150, far('#8fcfa8', 0.62)) + wave(h - 10, 18, 110, far('#6fbf86', 0.48)),
        hills: () => sky() + wave(y0 - 34, 34, 130, far('#7cc49a', 0.45)) + wave(y0 - 10, 22, 100, far('#58b368', 0.2)) + many(5, () => tree(r(20, w - 20), y0 + 1, r(0.8, 1.25), 0.08)) + grass(y0, '#4aa656', '#7ed07a'),
        forest: () => sky() + many(15, (i) => pine((i + r(0.2, 0.8)) * (w / 15), y0 - 4, r(1.7, 2.6), far('#2f7d5a', 0.6))) + many(12, (i) => pine((i + r(0.1, 0.9)) * (w / 12), y0 + 2, r(1.9, 2.7), far('#25694a', 0.3))) + many(6, (i) => pine((i + r(0.1, 0.9)) * (w / 6), y0 + 5, r(2, 2.9), far('#1d5a3e', 0.05))) + grass(y0, '#2f7a45', '#55a85c'),
        city: () => {
            const row = (d, low, high, wide) => { let out = '', x = -r(10); while (x < w) { const bw = r(wide * 0.7, wide * 1.3), bh = r(low, high), top = y0 - bh; out += `<rect x="${round(x)}" y="${round(top)}" width="${round(bw)}" height="${round(bh + 4)}" fill="${far(['#6d7fa8', '#8a7fa8', '#6f93a8'][Math.floor(r(3))], d)}"/>`; if (d < 0.5) for (let wy = top + 7; wy < y0 - 8; wy += 10) for (let wx = x + 5; wx < x + bw - 7; wx += 9) out += `<rect x="${round(wx)}" y="${round(wy)}" width="4.5" height="5.5" fill="${time === 'day' ? '#dff1ff' : '#ffe08a'}" opacity="${r() < (time === 'day' ? 0.8 : 0.55) ? 0.85 : 0.14}"/>`; x += bw + r(1, 5); } return out; };
            return sky() + row(0.62, 60, 150, 34) + row(0.22, 34, 108, 44) + `<rect y="${y0}" width="${w}" height="${ground}" fill="${c('#4a5066')}"/><rect y="${y0}" width="${w}" height="7" fill="${c('#a9b0c2')}"/>${many(9, (i) => `<rect x="${i * 56 + 10}" y="${round(y0 + ground * 0.55)}" width="28" height="3.4" rx="1" fill="${c('#f4f1de')}" opacity=".8"/>`)}`;
        },
        sea: () => `${sky()}<path d="M${w * 0.1} ${y0 - 34} q30 -26 62 -4 q22 -10 44 4 z" fill="${far('#4f9d69', 0.4)}"/><rect y="${y0 - 34}" width="${w}" height="${ground + 34}" fill="${c('#2f8fd0')}"/>${many(4, (i) => wave(y0 - 20 + i * ((ground + 10) / 4), 5, 46 + i * 8, c(['#3a9ddb', '#2f8fd0', '#2580bf', '#1f70aa'][i])))}${many(22, () => `<path d="M${round(r(w))} ${round(r(y0 - 24, h - 6))} q6 -3 12 0" stroke="#fff" stroke-width="1.4" fill="none" opacity=".45"/>`)}`,
        desert: () => sky() + wave(y0 - 30, 26, 160, far('#e9b872', 0.45)) + wave(y0 - 8, 16, 120, far('#dfa458', 0.15)) + many(4, () => `<path transform="translate(${round(r(20, w - 20))} ${y0 + 3}) scale(${round(r(0.8, 1.4))})" d="M-4 0 V-34 a4 4 0 0 1 8 0 V0 z M4 -14 h7 a3 3 0 0 0 3 -3 v-8 M-4 -10 h-6 a3 3 0 0 1 -3 -3 v-7" fill="${c('#4f9d69')}" stroke="${c('#4f9d69')}" stroke-width="5"/>`) + wave(y0 + 4, 5, 90, c('#d08f3f')),
        snow: () => sky() + wave(y0 - 34, 36, 140, far('#c9dcf0', 0.3)) + many(9, (i) => pine((i + r(0.1, 0.9)) * (w / 9), y0 + 1, r(1.2, 2.1), far('#4b8074', 0.25))) + wave(y0 - 2, 7, 110, c('#f4f9ff')) + many(60, () => `<circle cx="${round(r(w))}" cy="${round(r(h))}" r="${round(r(0.8, 2.2))}" fill="#fff" opacity="${round(r(0.4, 0.95))}"/>`),
        cave: () => `<defs><radialGradient id="deep"><stop offset="0" stop-color="#5a4a78"/><stop offset="1" stop-color="#15111f"/></radialGradient></defs><rect width="${w}" height="${h}" fill="url(#deep)"/>${many(11, (i) => { const x = (i + r(0.1, 0.9)) * (w / 11), l = r(22, 78); return `<path d="M${round(x - 15)} -2 L${round(x)} ${round(l)} L${round(x + 15)} -2 z" fill="#2a2238"/>`; })}${many(8, () => { const x = r(w), y = r(70, y0 - 12); return `<path d="M${round(x)} ${round(y)} l4 -9 l4 9 l-4 7 z" fill="#7de2d1" opacity=".6" filter="url(#glow)"/>`; })}${wave(y0, 6, 60, '#3a2f4c')}<rect y="${y0 + 10}" width="${w}" height="${ground}" fill="#2d243c"/>`,
        room: () => { const wall = color ?? '#f3dcc0', wood = '#b77b4b'; return `<rect width="${w}" height="${h}" fill="${css(wall)}"/>${many(12, (i) => `<rect x="${i * 40}" width="20" height="${y0}" fill="#fff" opacity=".13"/>`)}<rect y="${y0 - 9}" width="${w}" height="9" fill="${light(wall, 0.45)}"/>
<g transform="translate(${w * 0.68} 34)"><rect x="-5" y="-5" width="112" height="86" rx="4" fill="#fff"/><rect width="102" height="76" fill="${SKY[time][1]}"/><circle cx="76" cy="20" r="10" fill="${time === 'night' ? '#fdf6d8' : '#fff3b8'}"/><path d="M0 60 q26 -22 52 -4 q26 -16 50 2 v18 h-102 z" fill="${c('#58b368')}"/><path d="M51 0 V76 M0 38 H102" stroke="#fff" stroke-width="4"/></g>
<g transform="translate(${w * 0.13} 46)"><rect width="66" height="50" rx="3" fill="${wood}"/><rect x="5" y="5" width="56" height="40" fill="#bfe3f5"/><path d="M5 45 l18 -20 l13 12 l9 -8 l16 16 z" fill="#6aa86f"/></g>
<rect y="${y0}" width="${w}" height="${ground}" fill="${wood}"/>${many(4, (i) => `<path d="M0 ${round(y0 + (i * ground) / 4)} H${w}" stroke="${dark(wood, 0.3)}" stroke-width="1.4"/>${many(5, (k) => `<path d="M${round(k * 100 + (i % 2) * 50)} ${round(y0 + (i * ground) / 4)} v${ground / 4}" stroke="${dark(wood, 0.3)}" stroke-width="1.2"/>`)}`)}`; },
        pattern: () => { const p = color ?? '#2a3166'; return `<defs><radialGradient id="mid" cx=".5" cy=".4" r=".85"><stop offset="0" stop-color="${light(p, 0.14)}"/><stop offset="1" stop-color="${dark(p, 0.34)}"/></radialGradient><pattern id="dots" width="36" height="36" patternUnits="userSpaceOnUse" patternTransform="rotate(${[0, 45, 30][seed % 3]})">${['<circle cx="18" cy="18" r="6"/>', '<rect width="18" height="36"/>', '<path d="M18 8 l10 10 l-10 10 l-10 -10 z"/>'][seed % 3]}</pattern></defs><rect width="${w}" height="${h}" fill="url(#mid)"/><rect width="${w}" height="${h}" fill="url(#dots)" style="fill:url(#dots)" opacity=".05"/>`.replace('<pattern id="dots"', '<pattern id="dots" fill="#fff"'); },
    };
    if (!Object.hasOwn(kinds, kind)) throw new Error(`pic.scene: '${kind}' 는 없습니다 (${Object.keys(kinds).join(', ')})`);
    return svgPicture(w, h, kinds[kind](), { name });
}
