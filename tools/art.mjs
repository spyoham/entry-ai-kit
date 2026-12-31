// Drawings that are ready to use, all in one style: buttons, panels, titles, people. (Backgrounds: scenery.mjs, things: things.mjs)
// They are SVG texts (tools/svg.mjs draws them). Part of the Entry AI kit. Made by spyoham.
import { mix } from './colour.mjs';
import { svgPicture, css, safe, inlay } from './svg.mjs';
import { wide } from './lines.mjs';
import { look, bright, ink } from './theme.mjs';
export { bright, ink };

export const dark = (c, t = 0.3) => css(mix(c, '#101020', t)), light = (c, t = 0.3) => css(mix(c, '#ffffff', t));
const round = (v) => Math.round(v * 10) / 10;

/* ------------------------------------------------------------ buttons, panels, titles --- */

// The styles of the themes: the outline of a thing w x h at (x, y), and what is drawn on it.
const cut = (x, y, w, h, k) => `M${x + k} ${y} H${x + w - k} L${x + w} ${y + k} V${y + h - k} L${x + w - k} ${y + h} H${x + k} L${x} ${y + h - k} V${y + k} z`;
const steps = (x, y, w, h, k) => `M${x + 2 * k} ${y} H${x + w - 2 * k} v${k} h${k} v${k} h${k} V${y + h - 2 * k} h${-k} v${k} h${-k} v${k} H${x + 2 * k} v${-k} h${-k} v${-k} h${-k} V${y + 2 * k} h${k} v${-k} h${k} z`;
const box = (x, y, w, h, r) => { r = Math.min(r, w / 2, h / 2); return `M${x + r} ${y} H${x + w - r} a${r} ${r} 0 0 1 ${r} ${r} V${y + h - r} a${r} ${r} 0 0 1 ${-r} ${r} H${x + r} a${r} ${r} 0 0 1 ${-r} ${-r} V${y + r} a${r} ${r} 0 0 1 ${r} ${-r} z`; };
/** the corners a style has when nothing else is asked for */
const corner = (style, h) => ({ bubble: Math.min(h / 2, 24), wood: 5, neon: 7, flat: Math.min(9, h * 0.26), paper: 4 }[style] ?? Math.min(12, h * 0.32));
const outline = (style, x, y, w, h, r) => (style === 'stone' ? cut(x, y, w, h, Math.min(9, h * 0.24)) : style === 'pixel' ? steps(x, y, w, h, Math.min(3, h * 0.1)) : box(x, y, w, h, r));
/** the grain and the nails of a plank */
function plank(x, y, w, h, c) {
    const line = dark(c, 0.42), n = Math.max(2, Math.round(h / 13));
    return `${Array.from({ length: n }, (_, i) => { const at = round(y + ((i + 0.6) * h) / n), a = round(w * (0.2 + 0.17 * (i % 3))); return `<path d="M${x + 7} ${at} q${a / 2} ${i % 2 ? 3 : -3} ${a} 0 t${round((w - 14 - a) * 0.6)} 0" fill="none" stroke="${line}" stroke-width="1.1" opacity=".38"/>`; }).join('')}
${h > 24 && w > 50 ? [[x + 7, y + h / 2], [x + w - 7, y + h / 2]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="2" fill="${dark(c, 0.55)}"/><circle cx="${a - 0.5}" cy="${b - 0.6}" r=".7" fill="#fff" opacity=".6"/>`).join('') : ''}`;
}

/** the colour of the letters on a button */
export const onButton = (color = look().main, style = look().style) => (style === 'neon' ? '#ffffff' : style === 'paper' ? '#2b3048' : ink(color));
/** The three pictures of a button: as it is, with the mouse on it, pressed. */
export function buttonPictures(text, { width = 130, height = 40, color = look().main, style = look().style, textColor, fontSize = Math.round(height * 0.45), radius = corner(style, height), chosen = false, name: after = '' } = {}) {
    const w = width, h = height - 6;
    const words = (fill, x = 0, y = 0) => `<text x="${width / 2 + x}" y="${round(1 + (height - 6) / 2 + fontSize * 0.36 + y)}" font-size="${fontSize}" font-weight="800" text-anchor="middle" fill="${css(fill)}" data-fit="${width - 16}">${safe(text)}</text>`;
    const shape = (x, y, a, b, r = radius) => outline(style, x, y, a, b, r);
    const marked = `<path d="${shape(1.8, 1.8, w - 3.6, h - 1.6)}" fill="none" stroke="#1d2233" stroke-width="3.6"/><path d="${shape(2, 2, w - 4, h - 2, radius - 1)}" fill="none" stroke="#fff" stroke-width="2.6"/>`;
    // c: the colour now · down: how far it is pressed · ring: it is the chosen one · state 0 1 2: as it is, lit, pressed
    const made = {
        neon: (c, down, ring, state) => `<g transform="translate(0 ${down / 2})"><path d="${shape(5, 4, w - 10, h - 4)}" fill="${css(mix(color, '#0b0b18', ring ? 0.3 : [0.86, 0.62, 0.4][state]))}" stroke="${css(c)}" stroke-width="2.4" filter="url(#glow)"/>
${ring ? `<path d="${shape(8.5, 7.5, w - 17, h - 11, radius - 2)}" fill="none" stroke="#fff" stroke-width="1.4"/>` : ''}${words(textColor ?? (ring || state ? '#ffffff' : light(color, 0.55)), 0, 1)}</g>`,
        paper: (c, down, ring, state) => { const face = css(mix(color, '#ffffff', ring ? 0.35 : [0.8, 0.62, 0.55][state])), push = state === 2 ? 2.5 : 0; return `<path d="${shape(5, 5, w - 7, h - 1)}" fill="#22263a" opacity=".28"/>
<g transform="translate(${push} ${push})"><path d="${shape(2, 2, w - 7, h - 2)}" fill="${face}"/><g fill="none" stroke="#2b3048"><path d="${shape(2, 2, w - 7, h - 2)}" stroke-width="${ring ? 3 : 1.9}" transform="rotate(-.35 ${w / 2} ${h / 2})"/><path d="${shape(2.6, 2.4, w - 8, h - 3)}" stroke-width="1" opacity=".7" transform="rotate(.4 ${w / 2} ${h / 2})"/></g>${words(textColor ?? '#2b3048', -1.5, 0.5)}</g>`; },
        pixel: (c, down, ring) => `<path d="${shape(1, 1, w - 2, h + 3)}" fill="#14142b"/><g transform="translate(0 ${down ? 2 : 0})"><path d="${steps(4, 4, w - 8, h - 5, 2)}" fill="${css(c)}"/><rect x="8" y="4" width="${w - 16}" height="2.6" fill="#fff" opacity=".5"/><rect x="8" y="${h - 4}" width="${w - 16}" height="3" fill="#000" opacity=".28"/>
${ring ? `<path d="${steps(4.5, 4.5, w - 9, h - 6, 2)}" fill="none" stroke="#fff" stroke-width="2.6"/>` : ''}${words(textColor ?? ink(color))}</g>`,
        wood: (c, down, ring) => `<path d="${shape(1, 4, w - 2, h + 1)}" fill="${dark(color, 0.6)}"/><g transform="translate(0 ${down})"><path d="${shape(1.2, 1.2, w - 2.4, h - 0.4)}" fill="${css(c)}" stroke="${dark(color, 0.55)}" stroke-width="2"/>${plank(1, 1, w - 2, h, color)}<path d="M6 3.4 H${w - 6}" stroke="#fff" stroke-width="1.6" opacity=".35"/>${ring ? marked : ''}${words(textColor ?? ink(color))}</g>`,
        stone: (c, down, ring) => `<path d="${shape(1, 4, w - 2, h + 1)}" fill="${dark(color, 0.65)}"/><g transform="translate(0 ${down})"><path d="${shape(1, 1, w - 2, h)}" fill="${css(c)}"/><path d="${shape(1, 1, w - 2, h)}" fill="url(#top)" opacity=".8"/><path d="${shape(3.6, 3.6, w - 7.2, h - 5.2)}" fill="none" stroke="${css(look().accent)}" stroke-width="1.5" opacity=".85"/><path d="${shape(1.2, 1.2, w - 2.4, h - 0.4)}" fill="none" stroke="${dark(color, 0.6)}" stroke-width="1.8"/>${ring ? marked : ''}${words(textColor ?? ink(color))}</g>`,
        flat: (c, down, ring) => `<path d="${shape(1, 3, w - 2, h + 1)}" fill="${dark(color, 0.32)}"/><g transform="translate(0 ${down ? 2 : 0})"><path d="${shape(1, 1, w - 2, h)}" fill="${css(c)}"/>${ring ? marked : ''}${words(textColor ?? ink(color))}</g>`,
        bubble: (c, down, ring) => `<path d="${shape(1, 4, w - 2, h + 1)}" fill="${dark(color, 0.4)}"/><g transform="translate(0 ${down})"><path d="${shape(1, 1, w - 2, h)}" fill="${css(c)}"/><path d="${shape(1, 1, w - 2, h)}" fill="url(#top)" opacity=".7"/><path d="${box(9, 4, w - 18, h * 0.36, h * 0.18)}" fill="#fff" opacity=".38"/>${ring ? marked : `<path d="${shape(2.2, 2.2, w - 4.4, h - 2.4, radius - 1)}" fill="none" stroke="#fff" stroke-width="2" opacity=".75"/>`}${words(textColor ?? ink(color))}</g>`,
        gloss: (c, down, ring) => `<path d="${shape(1, 4, w - 2, h + 1)}" fill="${dark(color, 0.45)}"/><g transform="translate(0 ${down})"><path d="${shape(1, 1, w - 2, h)}" fill="${css(c)}"/><path d="${shape(1, 1, w - 2, h)}" fill="url(#top)"/>${ring ? marked : `<path d="${shape(2, 2, w - 4, h - 2, radius - 1)}" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="1.4"/>`}${words(textColor ?? ink(color))}</g>`,
    }[style];
    const face = (name, c, down, state, ring) => svgPicture(width, height, made(c, down, ring, state), { name: name + after });
    return [face('보통', color, 0, 0), face('올림', mix(color, '#ffffff', 0.18), 0, 1), face('누름', mix(color, '#101020', 0.12), 3, 2), ...(chosen ? [face('고름', mix(color, '#ffffff', 0.1), 1, 0, true)] : [])];
}

/** what a plate w x h looks like in the style of the theme (a piece of SVG). title: a band with this text along the top */
export function plateSvg(w, h, { color = look().panel, border = null, radius = null, title = '', titleColor = look().main, style = look().style, tape = true, high = null } = {}) {
    const small = h < 52, r = radius ?? (small ? Math.min(corner(style, h), 12) : { bubble: 20, wood: 8, neon: 10, flat: 12, paper: 5 }[style] ?? 12), band = title ? high ?? Math.min(34, h * 0.3) : 0;
    const x = 4, y = 2, a = w - 8, b = h - 9, shape = (d = 0) => outline(style, x + d, y + d, a - 2 * d, b - 2 * d, Math.max(2, r - d)), edge = border ?? mix(color, bright(color) > 0.5 ? '#101020' : '#ffffff', 0.2), clip = `c${Math.round(w)}${Math.round(h)}`;
    const top = title ? `<clipPath id="${clip}"><path d="${shape(style === 'wood' && !small ? 6 : 0)}"/></clipPath><g clip-path="url(#${clip})"><rect x="${x}" y="${y}" width="${a}" height="${band}" fill="${css(titleColor)}"/><rect x="${x}" y="${y + band - 2}" width="${a}" height="2" fill="#000" opacity=".18"/></g>
<text x="${w / 2}" y="${round(y + band / 2 + band * 0.18 + (style === 'wood' ? 2 : 0))}" font-size="${round(band * 0.52)}" font-weight="800" text-anchor="middle" fill="${ink(titleColor)}" data-fit="${w - 30}">${safe(title)}</text>` : '';
    const plain = `<g filter="url(#shadow)"><path d="${shape()}" fill="${css(color)}"/></g>`;
    if (style === 'neon') return `<path d="${shape(2)}" fill="${css(mix(color, color, 1))}" stroke="${css(border ?? look().main)}" stroke-width="${small ? 1.6 : 2.2}" filter="url(#glow)"/>${top}`;
    if (style === 'paper') return `<path d="${outline(style, x + 3, y + 3, a, b, r)}" fill="#22263a" opacity=".24"/><path d="${shape()}" fill="${css(color)}"/>${top}<g fill="none" stroke="${css(border ?? (bright(color) > 0.5 ? '#2b3048' : '#ffffff'))}"><path d="${shape()}" stroke-width="2" transform="rotate(-.2 ${w / 2} ${h / 2})"/><path d="${shape(0.7)}" stroke-width="1" opacity=".6" transform="rotate(.25 ${w / 2} ${h / 2})"/></g>${small || title || !tape ? '' : `<path d="M${w / 2 - 26} -1 l52 3 l-1 11 l-52 -3 z" fill="#ffe28a" opacity=".85"/>`}`;
    if (style === 'pixel') return `<path d="${steps(x, y + 3, a, b, 3)}" fill="#000" opacity=".3"/><path d="${steps(x, y, a, b, 3)}" fill="#14142b"/><path d="${steps(x + 3, y + 3, a - 6, b - 6, small ? 1.5 : 3)}" fill="${css(color)}"/>${title ? `<rect x="${x + 6}" y="${y + 6}" width="${a - 12}" height="${band - 4}" fill="${css(titleColor)}"/>${top.replace(/^.*\n/s, '')}` : ''}${small ? '' : `<path d="${steps(x + 5.5, y + 5.5, a - 11, b - 11, 3)}" fill="none" stroke="${css(border ?? titleColor)}" stroke-width="2" opacity="${title ? 0 : 0.8}"/>`}`;
    if (style === 'wood') { const frame = small ? color : look().main; return `<g filter="url(#shadow)"><path d="${shape()}" fill="${css(small ? color : mix(frame, '#3a1d08', 0.25))}"/></g>${plank(x, y, a, b, small ? color : frame)}${small ? '' : `<path d="${shape(6)}" fill="${css(color)}"/>`}${top}${small ? '' : `<path d="${shape(6)}" fill="none" stroke="#000" stroke-width="1.6" opacity=".3"/>`}<path d="${shape()}" fill="none" stroke="${dark(small ? color : frame, small ? 0.4 : 0.6)}" stroke-width="2"/>`; }
    if (style === 'stone' && small) return `${plain}<path d="${shape(0.4)}" fill="none" stroke="${css(border ?? look().accent)}" stroke-width="1.5" opacity=".85"/>`;
    if (style === 'stone') return `${plain}${top}<path d="${shape(4.5)}" fill="none" stroke="${css(border ?? look().accent)}" stroke-width="1.4" opacity="${title ? 0.55 : 0.8}"/><path d="${shape()}" fill="none" stroke="${css(mix(color, '#101020', 0.62))}" stroke-width="2.2"/>`;
    if (style === 'bubble') return `${plain}${top}<path d="${shape(1)}" fill="none" stroke="${css(border ?? (small ? '#ffffff' : mix(look().main, '#ffffff', 0.35)))}" stroke-width="${small ? 1.8 : 3.4}" opacity="${small ? 0.7 : 1}"/>`;
    return `${plain}${top}<path d="${shape()}" fill="none" stroke="${css(edge)}" stroke-width="${style === 'flat' ? 1.4 : 2}"/>`;
}
/** A plate with a soft shadow, for texts to stand on. title: a band with this text along the top */
export const panel = (w, h, { name, ...options } = {}) => svgPicture(w, h, plateSvg(w, h, options), { name: name ?? (options.title ? 'panel_title' : 'panel') });

/**
 * A speech bubble with a picture (pic.thing('apple', { size: 40 })) or a short text in it: what someone wants or thinks. Its tail points to the lower left
 * (tail: 'right', 'down', 'none'). costume finds it by the name of the picture inside. { color, border, fontSize, name }
 */
export function bubble(inside, { color = '#ffffff', border = null, tail = 'left', fontSize = 16, textColor, name } = {}) {
    const text = typeof inside === 'string' || typeof inside === 'number' ? String(inside) : null, rows = text?.split('\n');
    if (text === null && !(inside?.svg && inside.fit === null)) throw new Error("pic.bubble(그림이나 글): pic.thing pic.animal pic.person pic.svg 가 준 그림이나 '글' 을 넣습니다");
    const a = text === null ? inside.w : wide(text, fontSize), b = text === null ? inside.h : rows.length * fontSize * 1.25, w = Math.ceil(a) + 26, h = Math.ceil(b) + 20, foot = tail === 'none' ? 0 : 13;
    const W = w + 8, H = h + foot + 8, edge = css(border ?? mix(color, '#101020', bright(color) > 0.5 ? 0.62 : 0.3)), y = 3 + h, x = { left: 4 + w * 0.26, right: 4 + w * 0.74, down: 4 + w / 2 }[tail] ?? 0, tip = { left: -11, right: 11, down: 0 }[tail] ?? 0;
    const round_ = box(4, 3, w, h, Math.min(20, h * 0.42)), point = foot ? `M${round(x - 8)} ${y - 1.4} L${round(x + tip)} ${y + foot} L${round(x + 8)} ${y - 1.4}` : '';
    return svgPicture(W, H, `<g filter="url(#shadow)"><path d="${round_}" fill="${css(color)}" stroke="${edge}" stroke-width="2.2"/>${foot ? `<path d="${point} z" fill="${css(color)}"/><path d="${point}" fill="none" stroke="${edge}" stroke-width="2.2"/>` : ''}</g>
${text === null ? inlay(inside, 4 + (w - a) / 2, 3 + (h - b) / 2, a, b) : rows.map((t, i) => `<text x="${W / 2}" y="${round(3 + h / 2 + (i - (rows.length - 1) / 2) * fontSize * 1.25 + fontSize * 0.36)}" font-size="${fontSize}" font-weight="700" text-anchor="middle" fill="${css(textColor ?? ink(color))}">${safe(t)}</text>`).join('')}`, { name: name ?? (text === null ? inside.name : text.replace(/\s+/g, ' ').slice(0, 20)) });
}

/**
 * Large letters as a picture: a title, a word that jumps, a sign. \n makes lines. gradient: [upper colour, lower colour] (without color: that of the theme)
 * logo: with a second line around them and a light over them, dancing up and down
 */
export function textPicture(text, { size = 40, color = null, gradient = color ? null : look().title, outline: around = look().line, outlineWidth = size * 0.16, shadow = true, bold = true, logo = false, name = String(text).replace(/\s+/g, ' ').slice(0, 20) } = {}) {
    const dance = logo && !['neon', 'castle', 'clean', 'paper', 'retro', 'space'].includes(look().name);
    const lines = String(text).split('\n').map((l, i) => { const n = [...l].length, up = Array.from({ length: n }, (_, k) => (k % 2 ? 1 : -1) * size * 0.045); return `<tspan x="0" y="${round(i * size * 1.2)}"${dance && n > 1 && n < 12 ? ` dy="${up.map((v, k) => round(k ? v - up[k - 1] : v)).join(' ')}" rotate="${up.map((v, k) => (k % 2 ? 4 : -4)).join(' ')}"` : ''}>${safe(l) || ' '}</tspan>`; }).join('');
    const paint = `font-size="${size}" font-weight="${bold ? 900 : 500}" text-anchor="middle"`, wide = logo ? outlineWidth * 1.15 : outlineWidth, second = logo && around ? wide + size * 0.13 : 0, rim = bright(around ?? '#000000') > 0.6 ? look().main : '#ffffff';
    return svgPicture(0, 0, `${gradient ? `<defs><linearGradient id="letters" x2="0" y2="1"><stop offset=".15" stop-color="${css(gradient[0])}"/><stop offset=".95" stop-color="${css(gradient[1])}"/></linearGradient><linearGradient id="shine" x2="0" y2="1"><stop offset=".12" stop-color="#fff" stop-opacity=".75"/><stop offset=".52" stop-color="#fff" stop-opacity=".25"/><stop offset=".53" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>` : ''}
<g>${shadow && around ? `<text ${paint} fill="${css(around)}" stroke="${css(bright(around) > 0.6 ? '#22263a' : around)}" stroke-width="${second || wide}" opacity="${bright(around) > 0.6 ? 0.25 : 0.45}" transform="translate(0 ${round(size * (logo ? 0.11 : 0.07))})">${lines}</text>` : ''}
${second ? `<text ${paint} fill="${css(rim)}" stroke="${css(rim)}" stroke-width="${second}"${look().style === 'neon' ? ' filter="url(#glow)"' : ''}>${lines}</text>` : ''}
<text ${paint} fill="${gradient ? 'url(#letters)' : css(color ?? '#ffffff')}" ${around ? `stroke="${css(around)}" stroke-width="${wide}" paint-order="stroke"` : ''}>${lines}</text>${logo && gradient ? `<text ${paint} fill="url(#shine)">${lines}</text>` : ''}</g>`, { name, fit: Math.ceil(around ? second || wide : 2) + 1 });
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
    return Object.assign(svgPicture(round(84 * k), round(size * (1 + over / 100)), `<g transform="scale(${k}) translate(42 ${4 + over})"><ellipse cy="93" rx="20" ry="3" fill="#000" opacity=".22"/>${leg(-6, a)}${leg(6, b)}
${arm(side ? -8 : -15, left, 1)}<path d="M-14 48 Q-14 41 -6 41 H6 Q14 41 14 48 V64 Q14 70 8 70 H-8 Q-14 70 -14 64 z" fill="${css(shirt)}" stroke="${shirtLine}" stroke-width="1.6"/><path d="M-14 48 Q-14 41 -6 41 H6 Q14 41 14 48 V64 Q14 70 8 70 H-8 Q-14 70 -14 64 z" fill="url(#top)" opacity=".5"/>${arm(side ? 6 : 15, right, -1)}
<g transform="translate(0 23)">${head}</g></g>`, { name }), size >= 80 ? { stands: true } : {});
}
