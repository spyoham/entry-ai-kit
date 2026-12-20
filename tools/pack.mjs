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

/**
 * objects: front to back. Each: { id, name, objectType: 'sprite' | 'textBox', scene (id), pictures: [{ id, name, buf, w, h }],
 *   sounds: [{ id, name, buf, ext, duration }], entity: {...}, text, script, rotateMethod }
 * scenes: [{ id, name }]
 */
export function packEnt(outFile, { name, objects, variables, functions, messages = [], scenes = [{ id: 'sc01', name: '장면 1' }], tables = [], speed = 60 }) {
    const files = new Map();
    const store = (buf, kind, ext) => {
        const h = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 32);
        const rel = `temp/${h.slice(0, 2)}/${h.slice(2, 4)}/${kind}/${h}.${ext}`;
        files.set(rel, buf);
        return { hash: h, fileurl: rel };
    };
    const outObjects = objects.map((o) => {
        const pictures = (o.pictures || []).map((p) => {
            const { hash, fileurl } = store(p.buf, 'image', 'png');
            return { id: p.id, dimension: { width: p.w, height: p.h }, filename: hash, name: p.name, imageType: 'png', fileurl };
        });
        const sounds = (o.sounds || []).map((s) => {
            const { hash, fileurl } = store(s.buf, 'sound', s.ext || 'wav');
            return { id: s.id, name: s.name, fileurl, filename: hash, ext: '.' + (s.ext || 'wav'), duration: s.duration || 1 };
        });
        const ent = {
            x: 0, y: 0, regX: 0, regY: 0, scaleX: 1, scaleY: 1, rotation: 0, direction: 90, width: 1, height: 1, visible: true, font: 'undefinedpx ',
            ...(pictures[0] ? { width: pictures[0].dimension.width, height: pictures[0].dimension.height, regX: pictures[0].dimension.width / 2, regY: pictures[0].dimension.height / 2 } : {}),
            ...(o.entity || {}),
        };
        const out = {
            id: o.id, name: o.name, objectType: o.objectType || 'sprite', rotateMethod: o.rotateMethod || 'free', scene: o.scene || scenes[0].id,
            sprite: { pictures, sounds }, selectedPictureId: pictures[0] ? pictures[0].id : undefined, lock: false,
            script: JSON.stringify(o.script && o.script.length ? o.script : [[]]), entity: ent,
        };
        if (o.objectType === 'textBox') { out.text = o.text || ''; out.entity.text = o.text || ''; }
        return out;
    });
    const project = {
        objects: outObjects, scenes, variables, messages, functions, tables, speed,
        interface: { canvasWidth: 480, menuWidth: 280, object: outObjects[0].id },
        expansionBlocks: [], aiUtilizeBlocks: [], hardwareLiteBlocks: [], externalModules: [], externalModulesLite: [],
        name, isPracticalCourse: false,
    };
    files.set('temp/project.json', Buffer.from(JSON.stringify(project)));
    fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
    fs.writeFileSync(outFile, zlib.gzipSync(makeTar(files), { level: 9 }));
    return project;
}
