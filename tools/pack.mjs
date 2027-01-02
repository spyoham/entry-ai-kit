// Packs a project into an Entry work file (.ent): a gzip-compressed tar that holds
// temp/project.json and the pictures and sounds.
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

function tarHeader(name, size, isDir) {
    const h = Buffer.alloc(512);
    if (Buffer.byteLength(name) > 100) throw new Error('path too long for tar: ' + name);
    h.write(name, 0, 100, 'utf8');
    h.write(isDir ? '0000755\0' : '0000644\0', 100, 8, 'ascii');
    h.write('0000000\0', 108, 8, 'ascii');
    h.write('0000000\0', 116, 8, 'ascii');
    h.write(size.toString(8).padStart(11, '0') + '\0', 124, 12, 'ascii');
    h.write('00000000000\0', 136, 12, 'ascii');
    h.write('        ', 148, 8, 'ascii');
    h.write(isDir ? '5' : '0', 156, 1, 'ascii');
    h.write('ustar\0', 257, 6, 'ascii');
    h.write('00', 263, 2, 'ascii');
    let sum = 0;
    for (let i = 0; i < 512; i++) sum += h[i];
    h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8, 'ascii');
    return h;
}

/** files: Map(path -> Buffer); folders are added before what they hold */
export function makeTar(files) {
    const parts = [];
    const dirs = new Set();
    const paths = [...files.keys()].sort();
    for (const p of paths) {
        const seg = p.split('/');
        for (let i = 1; i < seg.length; i++) {
            const d = seg.slice(0, i).join('/') + '/';
            if (!dirs.has(d)) { dirs.add(d); parts.push(tarHeader(d, 0, true)); }
        }
        const body = files.get(p);
        parts.push(tarHeader(p, body.length, false), body);
        const pad = (512 - (body.length % 512)) % 512;
        if (pad) parts.push(Buffer.alloc(pad));
    }
    parts.push(Buffer.alloc(1024));
    return Buffer.concat(parts);
}

const FILLED = { x: 0, y: 0, movable: null, deletable: 1, emphasized: false, readOnly: null, copyable: true, assemble: true };
/** blocks without what Entry fills in by itself when it opens a work: the code is a third as large and opens faster */
export function slim(b) {
    if (Array.isArray(b)) return b.map(slim);
    if (!b || typeof b !== 'object' || typeof b.type !== 'string' || b.type === 'comment') return b;
    const out = {};
    for (const [k, v] of Object.entries(b)) if (!((k in FILLED && v === FILLED[k]) || ((k === 'statements' || k === 'extensions') && Array.isArray(v) && !v.length))) out[k] = k === 'params' || k === 'statements' ? slim(v) : v;
    return out;
}
const slimText = (t) => { try { return JSON.stringify(slim(JSON.parse(t))); } catch { return t; } };

/**
 * objects: front to back. Each: { id, name, objectType: 'sprite' | 'textBox', scene (id), pictures: [{ id, name, buf, w, h }],
 *   sounds: [{ id, name, buf, ext, duration }], entity: {...}, text, script, rotateMethod, lock, selected (which picture, from 1) }
 * scenes: [{ id, name }]
 */
export function packEnt(outFile, { name, objects, variables, functions, messages = [], scenes = [{ id: 'sc01', name: '장면 1' }], tables = [], speed = 60, expansionBlocks = [], aiUtilizeBlocks = [], windows = [], original = null }) {
    const files = new Map();
    const store = (buf, kind, ext) => {
        const h = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 32);
        const rel = `temp/${h.slice(0, 2)}/${h.slice(2, 4)}/${kind}/${h}.${ext}`;
        files.set(rel, buf);
        return { hash: h, fileurl: rel };
    };
    const outObjects = objects.map((o) => {
        const pictures = (o.pictures || []).map((p) => {
            const type = p.type ?? 'png', { hash, fileurl } = store(p.buf, 'image', type);
            return { id: p.id, dimension: { width: p.w, height: p.h }, filename: hash, name: p.name, imageType: type, fileurl };
        });
        const sounds = (o.sounds || []).map((s) => {
            const { hash, fileurl } = store(s.buf, 'sound', s.ext || 'wav');
            return { id: s.id, name: s.name, fileurl, filename: hash, ext: '.' + (s.ext || 'wav'), duration: s.duration || 1 };
        });
        const first = pictures[(o.selected ?? 1) - 1] ?? pictures[0];
        const ent = {
            x: 0, y: 0, regX: 0, regY: 0, scaleX: 1, scaleY: 1, rotation: 0, direction: 90, width: 1, height: 1, visible: true, font: 'undefinedpx ',
            ...(first ? { width: first.dimension.width, height: first.dimension.height, regX: first.dimension.width / 2, regY: first.dimension.height / 2 } : {}),
            ...(o.entity || {}),
        };
        const out = {
            id: o.id, name: o.name, objectType: o.objectType || 'sprite', rotateMethod: o.rotateMethod || 'free', scene: o.scene || scenes[0].id,
            sprite: { pictures, sounds }, selectedPictureId: first?.id, lock: !!o.lock,
            script: JSON.stringify(o.script && o.script.length ? o.script : [[]]), entity: ent,
        };
        if (o.objectType === 'textBox') { out.text = o.text || ''; out.entity.text = o.text || ''; }
        return out;
    });
    const project = {
        objects: outObjects, scenes, variables: [...variables, ...windows], messages, functions, tables, speed,
        interface: { canvasWidth: 480, menuWidth: 280, object: outObjects[0].id },
        expansionBlocks, aiUtilizeBlocks, hardwareLiteBlocks: [], externalModules: [], externalModulesLite: [],
        name, isPracticalCourse: false,
    };
    // (a work that was brought in: what was not changed is as it was in its file, see exact.mjs)
    const settled = original && !original.draft ? original.settle(project, files) : null;
    if (!settled) files.set('temp/project.json', Buffer.from(JSON.stringify({ ...project, objects: project.objects.map((o) => ({ ...o, script: slimText(o.script) })), functions: project.functions.map((f) => ({ ...f, content: slimText(f.content) })) })));
    fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
    fs.writeFileSync(outFile, zlib.gzipSync(makeTar(settled?.files ?? files), { level: 9 }));
    return settled?.project ?? project;
}
