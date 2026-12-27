// Writes PNG files. Part of the Entry AI kit. Made by spyoham.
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
