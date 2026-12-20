/**
 * Reading an .ent file: a gzip-compressed tar with temp/project.json and the work's pictures and sounds.
 */

const decoder = new TextDecoder('utf-8');

function field(bytes, at, length) {
    let end = at;
    while (end < at + length && bytes[end] !== 0) end++;
    return decoder.decode(bytes.subarray(at, end));
}

/** tar archive -> Map(path -> Uint8Array) */
export function parseTar(bytes) {
    const files = new Map();
    let at = 0;
    let longName = null;
    while (at + 512 <= bytes.length) {
        const name = field(bytes, at, 100);
        if (!name && bytes[at] === 0) break;
        const size = parseInt(field(bytes, at + 124, 12).trim() || '0', 8) || 0;
        const type = String.fromCharCode(bytes[at + 156] || 48);
        const prefix = field(bytes, at + 257, 6) === 'ustar' ? field(bytes, at + 345, 155) : '';
        const body = bytes.subarray(at + 512, at + 512 + size);
        if (type === 'L') longName = field(body, 0, body.length);
        else if (type === 'x') {
            const m = /\d+ path=([^\n]*)\n/.exec(decoder.decode(body));
            if (m) longName = m[1];
        } else {
            if (type === '0' || type === '\0' || type === '7') {
                const path = (longName ?? (prefix ? `${prefix}/${name}` : name)).replace(/\\/g, '/');
                files.set(path, body);
            }
            longName = null;
        }
        at += 512 + Math.ceil(size / 512) * 512;
    }
    return files;
}

async function gunzip(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
}

/**
 * @param bytes   the .ent file
 * @param inflate optional synchronous gunzip (Node passes zlib.gunzipSync)
 * @returns { project, files }  files: Map(path inside the archive -> bytes)
 */
export async function readEnt(bytes, inflate) {
    const isGzip = bytes[0] === 0x1f && bytes[1] === 0x8b;
    const tar = isGzip ? (inflate ? inflate(bytes) : await gunzip(bytes)) : bytes;
    const files = parseTar(tar instanceof Uint8Array ? tar : new Uint8Array(tar));
    let entry = null;
    for (const [path, body] of files) if (/(^|\/)project\.json$/.test(path)) { entry = body; break; }
    if (!entry) throw new Error('project.json 이 없는 파일입니다');
    return { project: JSON.parse(decoder.decode(entry)), files };
}

/** The file an asset URL of the project (fileurl or filename) points at inside the archive. */
export function findAsset(files, asset, kind) {
    const candidates = [];
    if (asset.fileurl) {
        const url = String(asset.fileurl).replace(/\\/g, '/').replace(/^\.?\/+/, '');
        candidates.push(url, url.replace(/^temp\//, ''), `temp/${url}`);
    }
    if (asset.filename) {
        const n = asset.filename;
        const dir = `${n.slice(0, 2)}/${n.slice(2, 4)}`;
        const exts = kind === 'sound' ? [asset.ext ?? '.mp3', '.mp3', '.wav', '.ogg'] : [`.${asset.imageType ?? 'png'}`, '.png', '.svg', '.jpg'];
        for (const ext of exts) {
            candidates.push(`temp/${dir}/${kind === 'sound' ? 'sound' : 'image'}/${n}${ext}`, `temp/${dir}/${n}${ext}`);
        }
    }
    for (const c of candidates) if (files.has(c)) return { path: c, bytes: files.get(c) };
    // last resort: by file name anywhere in the archive
    const base = asset.filename ?? String(asset.fileurl ?? '').split('/').pop()?.replace(/\.\w+$/, '');
    if (base) for (const [path, bytes] of files) if (path.includes(base) && !/thumb/.test(path)) return { path, bytes };
    return null;
}
