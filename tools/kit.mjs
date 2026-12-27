// What a work's work.mjs is written with: objects, text boxes, pictures, sounds.
// Described in docs/03-작품-구성.md.
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import zlib from 'node:zlib';
import { colour, mix } from './colour.mjs';
export { model, packModels } from './model.mjs';
export { colour, mix };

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
    return { name, buf: encodePng(w, h, rgba), w, h, rgba };
}
/** the pixels of a picture made here or of a PNG file next to the work (for pic.layers) */
const inside = (p) => { if (!p.rgba) throw new Error(`pic.layers: '${p.name}' 는 코드로 만든 그림이 아닙니다 (pic.file 은 겹칠 수 없음)`); return p; };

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
        const out = new Uint8Array(w * h * 4);
        for (const [p, px = 0, py = 0] of list) {
            const { rgba, w: pw, h: ph } = inside(p);
            for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
                const tx = Math.round(px) + x, ty = Math.round(py) + y;
                if (tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
                const a = (y * pw + x) * 4, b = (ty * w + tx) * 4;
                const sa = rgba[a + 3] / 255, da = out[b + 3] / 255, oa = sa + da * (1 - sa);
                if (oa <= 0) continue;
                for (let k = 0; k < 3; k++) out[b + k] = Math.round((rgba[a + k] * sa + out[b + k] * da * (1 - sa)) / oa);
                out[b + 3] = Math.round(oa * 255);
            }
        }
        return { name, buf: encodePng(w, h, out), w, h, rgba: out };
    },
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
    if (text === '') text = ' ';          // (Entry shows the name of the object when there is no text)
    if (!(align in ALIGN)) throw new Error(`textBox ${id}: align is 'left', 'center' or 'right'`);
    return {
        kind: 'textBox', id, name, text, scene, rotateMethod: 'free', pictures: [], sounds: [],
        entity: { x, y, scaleX: 1, scaleY: 1, rotation: 0, direction: 90, colour: color, bgColor, font: `${bold ? 'bold ' : ''}${italic ? 'italic ' : ''}${fontSize}px ${font}`,
            textAlign: ALIGN[align], lineBreak, bold, italic, underLine: false, strike: false, fontSize, width, height, visible },
    };
}

/* ---------------------------------------------------------------- sounds --- */

const SFX = path.join(path.dirname(url.fileURLToPath(import.meta.url)), 'sfx');
/** A ready-made sound effect of the kit (mp3): sfx('jump') and `sound('jump')` in the code. */
export function sfx(which, { name = which } = {}) {
    const table = JSON.parse(fs.readFileSync(path.join(SFX, 'list.json'), 'utf8'));
    if (!Object.hasOwn(table, which)) throw new Error(`sfx('${which}') 는 없습니다 (${Object.keys(table).join(', ')})`);
    return { name, file: path.join(SFX, which + '.mp3'), duration: table[which][0] };
}

/* ------------------------------------------------------------ tile maps --- */

const LOOK = { '#': { color: '#8a5a3b', top: '#5fb04a', solid: true } };
/**
 * A map of squares for side-view or top-view games. rows: texts from the top to the bottom, one letter a square.
 * tiles: { '#': { color, top (colour of the upper edge when nothing is above), solid, art: (x, y, open) => colour } }.
 * Letters without a tile are empty squares; find(letter) tells where they stand. Use it like this:
 *   const map = tilemap([...]);   uses: [map],   objects: [..., ...map.objects, background]
 * The map follows CAM_X, CAM_Y (the point of the map in the middle of the stage). Functions: tools/parts/tile.js.
 */
export function tilemap(rows, { size = 24, tiles = LOOK, scene = null, id = 'map', name = '지도' } = {}) {
    const cells = rows.map((r) => [...r]);
    const nr = cells.length, nc = Math.max(...cells.map((r) => r.length));
    const kinds = Object.keys(tiles);
    const at = (c, r) => (r < 0 || r >= nr ? undefined : cells[r][c]);       // r from the top
    const grid = [];
    for (let r = nr - 1; r >= 0; r--) for (let c = 0; c < nc; c++) grid.push(kinds.indexOf(at(c, r)) + 1);
    if (grid.length > 5000) throw new Error(`tilemap: ${nc} x ${nr} = ${grid.length}칸 (5000칸까지)`);
    const speck = (x, y) => { const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return n - Math.floor(n); };
    const look = (t, x, y, c, r) => {
        const open = at(c, r - 1) === undefined || !(at(c, r - 1) in tiles);
        if (t.art) return t.art(x, y, open);
        const edge = Math.max(3, Math.round(size * 0.22));
        if (t.top && open && y < edge + (speck(Math.floor((c * size + x) / 3), 1) > 0.5 ? 2 : 0)) return mix(t.top, '#ffffff', y < 2 ? 0.25 : 0);
        return mix(t.color, speck(Math.floor((c * size + x) / 4), Math.floor((r * size + y) / 4)) > 0.75 ? '#ffffff' : '#000000', 0.07);
    };
    // pictures of at most 480 x 270 stage units, each an object of its own
    const wide = Math.max(1, Math.floor(480 / size)), high = Math.max(1, Math.floor(270 / size));
    const objects = [], code = [];
    for (let r0 = 0; r0 < nr; r0 += high) for (let c0 = 0; c0 < nc; c0 += wide) {
        const w = Math.min(wide, nc - c0), h = Math.min(high, nr - r0);
        let any = false;
        for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) if (at(c, r) in tiles) any = true;
        if (!any) continue;
        const oid = `${id}${objects.length + 1}`;
        const art = painted('map', w * size, h * size, (x, y) => {
            const c = c0 + Math.floor(x / size), r = r0 + Math.floor(y / size), t = tiles[at(c, r)];
            return t ? look(t, x % size, y % size, c, r) : null;
        }, false);
        objects.push(sprite(oid, { name: `${name} ${objects.length + 1}`, pictures: [art], scene }));
        const mx = (c0 + w / 2) * size, my = (nr - r0 - h / 2) * size;
        code.push(`on('${scene === null ? 'start' : 'scene'}', '${oid}', function () {
    for (;;) {
        goto(${mx} - CAM_X, ${my} - CAM_Y);
        if (Math.abs(x()) < ${240 + (w * size) / 2} && Math.abs(y()) < ${135 + (h * size) / 2}) { show(); } else { hide(); }
    }
});`);
    }
    const spots = (letter) => { const out = []; cells.forEach((row, r) => row.forEach((ch, c) => { if (ch === letter) out.push({ x: (c + 0.5) * size, y: (nr - r - 0.5) * size, c, r: nr - 1 - r }); })); return out; };
    return {
        objects, find: spots, width: nc * size, height: nr * size,
        consts: { TILE_SIZE: size, TILE_COLS: nc, TILE_ROWS: nr, MAP_W: nc * size, MAP_H: nr * size },
        data: { TILES: grid, TILE_SOLID: [0, ...kinds.map((k) => (tiles[k].solid === false ? 0 : 1))] },
        source: `let CAM_X = 240;\nlet CAM_Y = 135;\n${code.join('\n')}\n`,
    };
}
