// What kind of picture a file is, and its size. Part of the Entry AI kit. Made by spyoham.

export const MIME = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', svg: 'image/svg+xml' };

/** the size an SVG says of itself: width and height, else its viewBox */
function svgSize(text) {
    const head = text.match(/<svg\b[^>]*>/i)?.[0];
    if (!head) return null;
    const of = (k) => head.match(new RegExp(`\\s${k}\\s*=\\s*["']\\s*([^"']+?)\\s*["']`, 'i'))?.[1], long = (v) => (v && /^[\d.]+(px)?$/.test(v) ? parseFloat(v) : 0);
    const box = (of('viewBox') ?? '').split(/[\s,]+/).map(Number), w = long(of('width')) || box[2], h = long(of('height')) || box[3];
    return w > 0 && h > 0 ? { type: 'svg', w, h } : null;
}

/** bytes of a file -> { type: 'png' 'jpg' 'gif' 'bmp' 'svg', w, h }, or null when it is no picture */
export function imageSize(bytes) {
    const b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length);
    if (b.length >= 24 && b.readUInt32BE(0) === 0x89504e47) return { type: 'png', w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
    if (b.length >= 10 && b.toString('latin1', 0, 4) === 'GIF8') return { type: 'gif', w: b.readUInt16LE(6), h: b.readUInt16LE(8) };
    if (b.length >= 26 && b.toString('latin1', 0, 2) === 'BM') return { type: 'bmp', w: b.readInt32LE(18), h: Math.abs(b.readInt32LE(22)) };
    if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
        for (let at = 2; at + 9 < b.length;) {
            if (b[at] !== 0xff) { at++; continue; }
            const kind = b[at + 1];
            if (kind === 0xff) { at++; continue; }
            if (kind >= 0xc0 && kind <= 0xcf && kind !== 0xc4 && kind !== 0xc8 && kind !== 0xcc) return { type: 'jpg', w: b.readUInt16BE(at + 7), h: b.readUInt16BE(at + 5) };
            at += kind === 0x01 || (kind >= 0xd0 && kind <= 0xd9) ? 2 : 2 + b.readUInt16BE(at + 2);
        }
        return null;
    }
    return svgSize(b.toString('utf8', 0, Math.min(b.length, 20000)));
}
