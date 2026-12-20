// What a work's work.mjs is written with: objects, text boxes, pictures, sounds.
// Described in docs/03-작품-구성.md.
// Part of the Entry AI kit. Made by spyoham.
import zlib from 'node:zlib';

/* ------------------------------------------------------------------ PNG --- */

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
}
/** rgba: w * h * 4 bytes -> PNG file bytes */
export function encodePng(w, h, rgba) {
    const head = Buffer.alloc(13);
    head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6;
    const raw = Buffer.alloc((w * 4 + 1) * h);
    for (let y = 0; y < h; y++) Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
export function pngSize(buf) {
    if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG file');
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

/** '#rgb', '#rrggbb', '#rrggbbaa' or [r, g, b, a] -> [r, g, b, a] */
export function colour(c) {
    if (Array.isArray(c)) return [c[0], c[1], c[2], c[3] ?? 255];
    if (c === null || c === undefined || c === 'transparent') return [0, 0, 0, 0];
    let s = String(c).replace('#', '');
    if (s.length === 3 || s.length === 4) s = [...s].map((x) => x + x).join('');
    if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(s)) throw new Error('colour: ' + c);
    return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16), s.length === 8 ? parseInt(s.slice(6, 8), 16) : 255];
}

// a picture from a function of the point: f(x, y) -> a colour or null. Edges are smoothed by
// asking 3 x 3 points a pixel.
function painted(name, w, h, f, smooth = true) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    const rgba = new Uint8Array(w * h * 4);
    const n = smooth ? 3 : 1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let r = 0, g = 0, b = 0, a = 0;
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
            // one point a pixel: the pixel's own whole-number coordinates
            const c = n === 1 ? f(x, y) : f(x + (i + 0.5) / n, y + (j + 0.5) / n);
            if (!c) continue;
            const q = colour(c);
            r += q[0] * q[3]; g += q[1] * q[3]; b += q[2] * q[3]; a += q[3];
        }
        const o = (y * w + x) * 4;
        if (a > 0) { rgba[o] = Math.round(r / a); rgba[o + 1] = Math.round(g / a); rgba[o + 2] = Math.round(b / a); rgba[o + 3] = Math.round(a / (n * n)); }
    }
    return { name, buf: encodePng(w, h, rgba), w, h };
}

/** Pictures. Every one takes a last { name } (the name `costume('name')` finds it by). */
export const pic = {
    /** a PNG file of the work's folder */
    file: (file, { name } = {}) => ({ name: name ?? String(file).replace(/^.*[\\/]/, '').replace(/\.png$/i, ''), file }),
    /** one transparent pixel: for an object that only draws with the pen */
    blank: ({ name = 'blank' } = {}) => ({ name, buf: encodePng(1, 1, new Uint8Array(4)), w: 1, h: 1 }),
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
    /** f(x, y) -> a colour or null, for every pixel (x, y whole numbers from 0); { smooth: true } asks 9 points inside each pixel instead */
    paint: (w, h, f, { name = 'paint', smooth = false } = {}) => painted(name, w, h, f, smooth),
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
 */
export function sprite(id, { name = id, pictures = [pic.blank()], sounds = [], x = 0, y = 0, scale = 1, scaleX = scale, scaleY = scale,
    rotation = 0, direction = 90, visible = true, scene = null, rotateMethod = 'free' } = {}) {
    return { kind: 'sprite', id, name, pictures, sounds, scene, rotateMethod, entity: { x, y, scaleX, scaleY, rotation, direction, visible } };
}

const ALIGN = { center: 0, left: 1, right: 2 };
/**
 * A text box. width / height: the box in stage units (used when lineBreak is true: the text wraps inside it;
 * without lineBreak the box grows with the text, on one line). `write(text)` changes the text.
 */
export function textBox(id, { name = id, text = '', x = 0, y = 0, width = 200, height = 30, fontSize = 20, color = '#000000', bgColor = 'transparent',
    align = 'center', lineBreak = false, bold = false, italic = false, font = 'Nanum Gothic', visible = true, scene = null } = {}) {
    if (!(align in ALIGN)) throw new Error(`textBox ${id}: align is 'left', 'center' or 'right'`);
    return {
        kind: 'textBox', id, name, text, scene, rotateMethod: 'free', pictures: [], sounds: [],
        entity: { x, y, scaleX: 1, scaleY: 1, rotation: 0, direction: 90, colour: color, bgColor, font: `${bold ? 'bold ' : ''}${italic ? 'italic ' : ''}${fontSize}px ${font}`,
            textAlign: ALIGN[align], lineBreak, bold, italic, underLine: false, strike: false, fontSize, width, height, visible },
    };
}
