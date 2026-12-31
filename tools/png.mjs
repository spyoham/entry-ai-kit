// Writes PNG files (also moving ones) and reads them. Part of the Entry AI kit. Made by spyoham.
import zlib from 'node:zlib';

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
}
/** pixels: w * h * 4 bytes (red, green, blue, alpha), or with colours [[r, g, b, a], ...] (at most 256) w * h numbers of them */
export function pngFile(w, h, pixels, colours = null) {
    const wide = colours ? w : w * 4;
    const head = Buffer.alloc(13);
    head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = colours ? 3 : 6;
    const raw = Buffer.alloc((wide + 1) * h);
    for (let y = 0; y < h; y++) Buffer.from(pixels.buffer, pixels.byteOffset + y * wide, wide).copy(raw, y * (wide + 1) + 1);
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head),
        ...(colours ? [chunk('PLTE', Buffer.from(colours.flatMap((c) => c.slice(0, 3)))), chunk('tRNS', Buffer.from(colours.map((c) => c[3])))] : []),
        chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/** 255 colours that serve all the pictures (halving the widest box of colours until there are enough) */
export function palette(images) {
    const count = new Map();
    for (const p of images) for (let i = 0; i < p.length; i += 4) if (p[i + 3]) { const k = ((p[i + 3] >> 6) << 18) | ((p[i] >> 2) << 12) | ((p[i + 1] >> 2) << 6) | (p[i + 2] >> 2); count.set(k, (count.get(k) ?? 0) + 1); }
    const part = (k, c) => (c === 3 ? (k >> 18) * 24 : (k >> (12 - 6 * c)) & 63);
    const box = (keys) => { const w = [0, 1, 2, 3].map((c) => { let lo = 99, hi = 0; for (const k of keys) { const v = part(k, c); if (v < lo) lo = v; if (v > hi) hi = v; } return hi - lo; }); const c = w.indexOf(Math.max(...w)); return { keys, c, wide: w[c], n: keys.reduce((s, k) => s + count.get(k), 0) }; };
    const boxes = [box([...count.keys()])];
    while (boxes.length < 255) {
        let best = -1, most = 0;
        boxes.forEach((b, i) => { const v = b.wide * Math.sqrt(b.n); if (b.keys.length > 1 && v > most) { most = v; best = i; } });
        if (best < 0) break;
        const [b] = boxes.splice(best, 1);
        b.keys.sort((p, q) => part(p, b.c) - part(q, b.c));
        // where the value changes, as near to the middle as there is
        let sum = 0, cut = 1, off = Infinity;
        for (let i = 1; i < b.keys.length; i++) { sum += count.get(b.keys[i - 1]); const d = Math.abs(sum - b.n / 2); if (d < off && part(b.keys[i], b.c) !== part(b.keys[i - 1], b.c)) { off = d; cut = i; } }
        boxes.push(box(b.keys.slice(0, cut)), box(b.keys.slice(cut)));
    }
    const index = new Map();
    const colours = [[0, 0, 0, 0], ...boxes.map((b, i) => { const s = [0, 0, 0, 0]; for (const k of b.keys) { index.set(k, i + 1); const n = count.get(k); s[0] += part(k, 0) * 4.05 * n; s[1] += part(k, 1) * 4.05 * n; s[2] += part(k, 2) * 4.05 * n; s[3] += [32, 64, 128, 255][k >> 18] * n; } return s.map((x) => Math.round(x / b.n)); })];
    return { colours, of: (p, i) => (p[i + 3] ? index.get(((p[i + 3] >> 6) << 18) | ((p[i] >> 2) << 12) | ((p[i + 1] >> 2) << 6) | (p[i + 2] >> 2)) : 0) };
}

/** a PNG file -> { w, h, rgba } (8 bits, not interlaced: what browsers write) */
export function readPng(buf) {
    const parts = {}, data = [];
    for (let at = 8; at + 8 <= buf.length;) { const n = buf.readUInt32BE(at), type = buf.toString('latin1', at + 4, at + 8), d = buf.subarray(at + 8, at + 8 + n); if (type === 'IDAT') data.push(d); else parts[type] ??= d; at += 12 + n; }
    const w = parts.IHDR.readUInt32BE(0), h = parts.IHDR.readUInt32BE(4), kind = parts.IHDR[9], n = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[kind], wide = w * n;
    if (parts.IHDR[8] !== 8 || parts.IHDR[12]) throw new Error('이 PNG 는 읽지 못합니다 (8비트가 아니거나 인터레이스)');
    const raw = zlib.inflateSync(Buffer.concat(data)), px = new Uint8Array(wide * h), rgba = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
        const f = raw[y * (wide + 1)], from = y * (wide + 1) + 1, to = y * wide;
        for (let i = 0; i < wide; i++) {
            const left = i >= n ? px[to + i - n] : 0, up = y ? px[to + i - wide] : 0, both = y && i >= n ? px[to + i - wide - n] : 0;
            let add = 0;
            if (f === 1) add = left; else if (f === 2) add = up; else if (f === 3) add = (left + up) >> 1;
            else if (f === 4) { const q = left + up - both, l = Math.abs(q - left), u = Math.abs(q - up), c = Math.abs(q - both); add = l <= u && l <= c ? left : u <= c ? up : both; }
            px[to + i] = raw[from + i] + add;
        }
    }
    for (let i = 0; i < w * h; i++) {
        const k = i * n, c = kind === 3 ? [...parts.PLTE.subarray(px[k] * 3, px[k] * 3 + 3), parts.tRNS?.[px[k]] ?? 255] : n >= 3 ? [px[k], px[k + 1], px[k + 2], n === 4 ? px[k + 3] : 255] : [px[k], px[k], px[k], n === 2 ? px[k + 1] : 255];
        rgba.set(c, i * 4);
    }
    return { w, h, rgba };
}

/** a picture made smaller (each new pixel is the middle colour of what it covers) */
export function shrink({ w, h, rgba }, W, H) {
    const out = new Uint8Array(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const x0 = (x * w) / W, x1 = ((x + 1) * w) / W, y0 = (y * h) / H, y1 = ((y + 1) * h) / H, s = [0, 0, 0, 0];
        let all = 0;
        for (let j = Math.floor(y0); j < Math.ceil(y1); j++) for (let i = Math.floor(x0); i < Math.ceil(x1); i++) {
            const part = (Math.min(i + 1, x1) - Math.max(i, x0)) * (Math.min(j + 1, y1) - Math.max(j, y0)), k = (j * w + i) * 4;
            all += part; for (let c = 0; c < 4; c++) s[c] += rgba[k + c] * part;
        }
        out.set(s.map((v) => Math.round(v / all)), (y * W + x) * 4);
    }
    return { w: W, h: H, rgba: out };
}

/** pictures of one size -> one PNG that moves, over and over. seconds: how long each is seen. Only what changes is written */
export function movingPng(pictures, seconds) {
    const [{ w, h }] = pictures, { colours, of } = palette(pictures.map((p) => p.rgba));
    const u32 = (...n) => { const b = Buffer.alloc(n.length * 4); n.forEach((v, i) => b.writeUInt32BE(v, i * 4)); return b; };
    const head = Buffer.concat([u32(w, h), Buffer.from([8, 3, 0, 0, 0])]);
    const out = [Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('acTL', u32(pictures.length, 0)), chunk('PLTE', Buffer.from(colours.flatMap((c) => c.slice(0, 3)))), chunk('tRNS', Buffer.from(colours.map((c) => c[3])))];
    let seq = 0, was = null;
    pictures.forEach((p, n) => {
        const now = new Uint8Array(w * h);
        for (let i = 0; i < now.length; i++) now[i] = of(p.rgba, i * 4);
        let x0 = 0, y0 = 0, x1 = w, y1 = h;
        if (was) { x0 = w; y0 = h; x1 = y1 = 0; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (now[i] !== was[i]) { if (x < x0) x0 = x; if (x >= x1) x1 = x + 1; if (y < y0) y0 = y; if (y >= y1) y1 = y + 1; } if (x1 <= x0) { x0 = y0 = 0; x1 = y1 = 1; } }
        const W = x1 - x0, H = y1 - y0, raw = Buffer.alloc((W + 1) * H);
        // (0: see through, the picture before stays)
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y + y0) * w + x + x0; raw[y * (W + 1) + 1 + x] = was && now[i] === was[i] ? 0 : now[i]; }
        const time = Buffer.alloc(6);
        time.writeUInt16BE(Math.round(seconds * 1000), 0); time.writeUInt16BE(1000, 2); time[5] = was ? 1 : 0;
        out.push(chunk('fcTL', Buffer.concat([u32(seq++, W, H, x0, y0), time])));
        const data = zlib.deflateSync(raw, { level: 9 });
        out.push(n ? chunk('fdAT', Buffer.concat([u32(seq++), data])) : chunk('IDAT', data));
        was = now;
    });
    return Buffer.concat([...out, chunk('IEND', Buffer.alloc(0))]);
}
