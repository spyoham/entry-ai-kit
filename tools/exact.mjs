// Works that were brought in (tools/import.mjs) are built back exactly: what was not changed in main.js and work.mjs comes out as it
// was in the .ent file, with its ids, its memos and its place in the editor.
//   data/original.ent    the file itself
//   data/original.json   ids: which id each name of the code had, base: what the kit made of the rest when it was brought in
// The code says by itself which blocks it is (the compiler writes them down as they stand, see "as it stands" in ejs.mjs); what code
// cannot say (where a script lies, how large a memo is) is taken from the file for every script whose blocks are still the same.
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { SHAPES } from './blocks.mjs';
import { readEnt } from './runner/ent.js';

export const parsed = (x) => (typeof x === 'string' ? JSON.parse(x || '[]') : x ?? []);
const text = (v) => String(v ?? '');
const isBlock = (b) => !!b && typeof b === 'object' && !Array.isArray(b) && typeof b.type === 'string';
const hash = (v) => crypto.createHash('sha1').update(JSON.stringify(v) ?? '').digest('base64').slice(0, 12);

/* ---------------------------------------------------------- the same? --- */

/** [a, b, null] is [a, b] */
const cut = (list) => { let n = list?.length ?? 0; while (n && (list[n - 1] === null || list[n - 1] === undefined)) n--; return n; };
const listsOf = (b) => { const l = b.statements ?? []; let n = l.length; while (n && !l[n - 1]?.length) n--; return n; };

/** Are these the same blocks? Not looked at: ids of blocks, where they lie, memos. Entry keeps 10 and '10' for the same number */
export function same(a, b) {
    if (!isBlock(a) || !isBlock(b)) {
        if (a === null || a === undefined) return b === null || b === undefined;
        if (b === null || b === undefined) return false;
        return typeof a === 'object' || typeof b === 'object' ? JSON.stringify(a) === JSON.stringify(b) : String(a) === String(b);
    }
    if (a.type !== b.type) return false;
    const n = cut(a.params), m = listsOf(a);
    if (n !== cut(b.params) || m !== listsOf(b)) return false;
    for (let i = 0; i < n; i++) if (!same(a.params[i], b.params[i])) return false;
    for (let i = 0; i < m; i++) if (!sameList(a.statements[i], b.statements[i])) return false;
    return true;
}
export const sameList = (a, b) => (a?.length ?? 0) === (b?.length ?? 0) && (a ?? []).every((x, i) => same(x, b[i]));

/**
 * Where `now` is not `was`: the blocks of `was` that the code has to say more plainly are put into `rough`.
 * A block that is in there already did not help: the one around it goes in.
 */
export function differences(now, was, rough) {
    let found = 0;
    const mark = (chain) => { found++; for (const b of chain) if (!rough.has(b)) { rough.add(b); return; } rough.add('all'); };
    const look = (a, b, chain) => {
        if (same(a, b)) return;
        const up = [b, ...chain];
        if (!isBlock(a) || a.type !== b.type) { mark(up); return; }
        const own = Math.max(a.params?.length ?? 0, b.params?.length ?? 0);
        let plain = true;
        for (let i = 0; i < own; i++) {
            const p = a.params?.[i], q = b.params?.[i];
            if (same(p, q)) continue;
            if (isBlock(q) && p !== null && p !== undefined) look(p, q, up); else plain = false;
        }
        if (!plain || listsOf(a) !== listsOf(b)) mark(up);
        for (let i = 0; i < Math.min(listsOf(a), listsOf(b)); i++) go(a.statements[i], b.statements[i], up);
    };
    const go = (a, b, chain) => {
        const n = Math.min(a?.length ?? 0, b?.length ?? 0), before = found;
        for (let i = 0; i < n; i++) { look(a[i], b[i], chain); if (a.length !== b.length && found > before) return; }
        if ((a?.length ?? 0) !== (b?.length ?? 0)) mark([...(b ?? []).slice(n), ...chain]);
    };
    go(now, was, []);
    return found;
}

/* ------------------------------------------------------------- scripts --- */

export const isHat = (type) => (SHAPES[type] ? SHAPES[type].kind === 'h' : /^when_|_clicked$/.test(type));
/** can it be written down at all? (files that were not made by Entry hold all kinds of things) */
export function wellFormed(list) {
    const block = (b) => isBlock(b) && (b.params === undefined || b.params === null || Array.isArray(b.params)) && (b.params ?? []).every((p) => !isBlock(p) || block(p)) &&
        (b.statements === undefined || b.statements === null || Array.isArray(b.statements)) && (b.statements ?? []).every((s) => s === null || s === undefined || (Array.isArray(s) && s.every(block)));
    return Array.isArray(list) && list.every(block);
}
/** scripts that the code does not show: empty ones, memos that lie alone, a beginning with nothing under it, what cannot be written down */
export const silent = (t) => !Array.isArray(t) || !t.length || t[0]?.type === 'comment' || !wellFormed(t) || (isHat(t[0].type) && t.length === 1 && !listsOf(t[0]));

/** the memos of some blocks, in the order in which the code has them */
function memosOf(list, out = []) {
    for (const b of list ?? []) {
        if (!isBlock(b)) continue;
        if (typeof b.comment?.value === 'string' && b.comment.value.trim()) out.push(b.comment.value);
        memosOf((b.params ?? []).filter(isBlock), out);
        for (const s of b.statements ?? []) memosOf(s, out);
    }
    return out;
}
const says = (list) => memosOf(list).join('\n').replace(/[-=*~]{4,}/g, '').replace(/[\s*]+/g, '');

/** a memo whose words were changed stays where it is */
const memo = (now, was) => (!now || !was ? now : now.value === was.value ? was : { ...was, value: now.value });
/** `was` with the memos of `now` (the blocks are the same) */
function withMemos(was, now) {
    const go = (a, b) => {
        if (!isBlock(a) || !isBlock(b)) return a;
        const out = { ...a, params: (a.params ?? []).map((p, i) => go(p, b.params?.[i])) };
        delete out.comment;
        if (b.comment) out.comment = memo(b.comment, a.comment);
        if (a.statements) out.statements = a.statements.map((s, i) => (s ?? []).map((x, k) => go(x, b.statements?.[i]?.[k])));
        return out;
    };
    return was.map((b, i) => go(b, now[i]));
}
/** a block that was changed somewhere inside: the same block with the other things in its places */
function touched(now, was) {
    if (!isBlock(now) || !isBlock(was) || now.type !== was.type) return now;
    if (same(now, was)) return says([now]) === says([was]) ? was : withMemos([was], [now])[0];
    const { comment, ...rest } = was, words = memo(now.comment, comment), long = Math.max(cut(now.params), was.params?.length ?? 0);
    return { ...rest, ...(words ? { comment: words } : {}), params: (now.params ?? []).slice(0, long).map((p, i) => (same(p, was.params?.[i]) && !isBlock(p) ? was.params[i] ?? p : touched(p, was.params?.[i]))),
        ...(now.statements?.length || was.statements ? { statements: (now.statements ?? []).map((l, i) => mended(l, was.statements?.[i])) } : {}) };
}
/** blocks as they were in the file where they still are the same: a list of commands that was changed in one place */
function mended(now, was) {
    const out = [...now], from = [...(was ?? [])];
    let low = 0, high = 0;
    while (low < Math.min(out.length, from.length) && same(out[low], from[low])) low++;
    while (high < Math.min(out.length, from.length) - low && same(out.at(-1 - high), from.at(-1 - high))) high++;
    const keep = (i, k) => { out[i] = says([now[i]]) === says([from[k]]) ? from[k] : withMemos([from[k]], [now[i]])[0]; };
    for (let i = 0; i < low; i++) keep(i, i);
    for (let i = 1; i <= high; i++) keep(out.length - i, from.length - i);
    // (what was changed in place keeps its block, and everything in it that is still the same)
    if (out.length === from.length) for (let i = low; i < out.length - high; i++) out[i] = touched(out[i], from[i]);
    return out;
}

/** The scripts of an object: those that stand in the code (now) put between and in place of those of the file (was) */
function settleScripts(now, was) {
    const shown = was.map((t, i) => (silent(t) ? -1 : i)).filter((i) => i >= 0), at = new Array(now.length).fill(-1);
    // the same ones first, in their order; then what was changed: what stands between the same two
    let k = 0;
    now.forEach((t, i) => { const hit = shown.findIndex((s, j) => j >= k && sameList(t, was[s])); if (hit >= 0) { at[i] = shown[hit]; k = hit + 1; } });
    for (let i = 0; i < now.length; i++) if (at[i] < 0) {
        const before = at.slice(0, i).findLast((x) => x >= 0) ?? -1, after = at.slice(i).find((x) => x >= 0) ?? Infinity;
        const free = shown.find((s) => s > before && s < after && !at.includes(s) && was[s][0].type === now[i][0]?.type);
        if (free !== undefined) at[i] = free;
    }
    let low = 0;
    for (const t of was) if (Number.isFinite(t?.[0]?.y)) low = Math.max(low, t[0].y);
    const settled = now.map((t, i) => {
        const o = at[i] >= 0 ? was[at[i]] : null;
        if (!o) return t.length ? [{ ...t[0], x: 50, y: (low += 300) }, ...t.slice(1)] : t;
        if (sameList(t, o)) return says(t) === says(o) ? o : withMemos(o, t);
        const list = mended(t, o);
        list[0] = { ...list[0], x: o[0].x, y: o[0].y };
        return list;
    });
    // (the silent ones stay where they were)
    const out = [], rest = settled.map((t, i) => [at[i], t]);
    was.forEach((t, i) => {
        if (silent(t)) { out.push(t); return; }
        const j = rest.findIndex(([a]) => a === i);
        if (j < 0) return;
        out.push(...rest.splice(0, j + 1).map(([, x]) => x));
    });
    return [...out, ...rest.map(([, x]) => x)];
}

/** what stands on the block of a function: 'move %1 by %2' */
const headOf = (label) => { const out = []; for (let b = label, n = 0; isBlock(b); b = b.params?.[1]) { if (b.type === 'function_field_label') { const s = text(b.params?.[0]).trim(); if (s) out.push(s); } else out.push(`%${++n}:${b.params?.[0]?.type ?? ''}`); } return out.join(' '); };
/** only these have a value (the others may still hold one that is never used) */
const gives = (head) => head.type === 'function_create_value';
export const createOf = (f) => parsed(f.content).find((t) => /^function_create/.test(t?.[0]?.type ?? ''))?.[0] ?? null;

function settleFunction(now, was, known) {
    const all = parsed(was.content), head = all.find((t) => /^function_create/.test(t?.[0]?.type ?? ''))?.[0], made = createOf(now);
    if (!head || head.type !== made.type) return now;
    const sameBody = sameList(made.statements?.[0], head.statements?.[0]) && (!gives(head) || same(made.params?.[3], head.params?.[3])), sameHead = headOf(made.params[0]) === headOf(head.params[0]), sameMemo = says([made]) === says([head]);
    const added = (now.localVariables ?? []).filter((v) => !known.has(v.id)), locals = { localVariables: [...(was.localVariables ?? []), ...added], useLocalVariables: was.useLocalVariables || added.length > 0 };
    if (sameBody && sameHead && sameMemo && !added.length) return was;
    const params = [...(head.params ?? [])];
    if (!sameHead) params[0] = made.params[0];
    if (gives(head) && !same(made.params[3], params[3])) { while (params.length < 3) params.push(null); params[3] = made.params[3]; }
    let one = { ...head, params, statements: [sameBody ? head.statements?.[0] ?? [] : mended(made.statements?.[0] ?? [], head.statements?.[0])] };
    if (sameBody) { if (!sameMemo) [one] = withMemos([one], [made]); } else if (made.comment && made.comment.value !== head.comment?.value) one.comment = memo(made.comment, head.comment); else if (!made.comment) delete one.comment;
    for (const t of all) if (t?.[0] === head) t[0] = one;
    return { ...was, ...(added.length ? locals : {}), content: typeof was.content === 'string' ? JSON.stringify(all) : all };
}

/* --------------------------------------------------- everything else --- */

/** now: what the kit made; was: what the file has; base: { key: the mark of what the kit made when the work was brought in } */
function merge(now, was, base = {}) {
    const out = { ...was };
    for (const k of new Set([...Object.keys(now), ...Object.keys(was)])) {
        if (now[k] === undefined) continue;
        const a = JSON.stringify(now[k]);
        if (a === JSON.stringify(was[k]) || base[k] === hash(now[k])) continue;
        out[k] = now[k];
    }
    return out;
}
/** what merge() needs to know later: the keys where the kit made something else than the file has */
function basis(now, was) {
    const out = {};
    for (const k of Object.keys(now)) if (now[k] !== undefined && JSON.stringify(now[k]) !== JSON.stringify(was[k])) out[k] = hash(now[k]);
    return out;
}
const LISTED = ['objects', 'scenes', 'variables', 'messages', 'functions', 'tables'];
const pick = (o, leave) => Object.fromEntries(Object.entries(o ?? {}).filter(([k]) => !leave.includes(k)));
const byId = (list) => new Map((list ?? []).map((x) => [text(x?.id), x]));
/** ids that several have (files that were not made by Entry): those stay as they are */
const twice = (list) => { const once = new Set(), more = new Set(); for (const x of list ?? []) (once.has(text(x?.id)) ? more : once).add(text(x?.id)); return more; };

/** base of data/original.json. project: what was built, was: what the file holds */
export function baseOf(project, was) {
    const pair = (a, b, leave = []) => { const m = byId(b); return Object.fromEntries((a ?? []).filter((x) => m.has(text(x.id))).map((x) => [x.id, basis(pick(x, leave), m.get(text(x.id)))]).filter(([, v]) => Object.keys(v).length)); };
    const old = byId(was.objects), objects = {};
    for (const o of project.objects) {
        const w = old.get(text(o.id));
        if (!w) continue;
        objects[o.id] = { own: basis(pick(o, ['script', 'sprite', 'entity']), w), entity: basis(o.entity, w.entity ?? {}), pictures: pair(o.sprite.pictures, w.sprite?.pictures), sounds: pair(o.sprite.sounds, w.sprite?.sounds) };
    }
    return { top: basis(pick(project, LISTED), was), objects, scenes: pair(project.scenes, was.scenes), variables: pair(project.variables, was.variables), messages: pair(project.messages, was.messages), tables: pair(project.tables, was.tables) };
}

/** What a work was brought in with, for the compiler and for what comes out */
export class Original {
    /** project, files: of the .ent file; ids: see idsOf; base: null while it is being brought in */
    constructor(project, files, ids, base = null) {
        Object.assign(this, { project, files, ids, base, rough: new Map(), draft: base === null });
        this.functions = byId(project.functions);
        this.objects = byId(project.objects);
        this.threads = new Map();
        this.heads = new Map();
        // (no new thing gets an id that is taken)
        this.used = new Set([...['variables', 'functions', 'messages', 'objects', 'scenes', 'tables'].flatMap((k) => (project[k] ?? []).map((x) => text(x?.id))), ...(project.objects ?? []).flatMap((o) => [...(o.sprite?.pictures ?? []), ...(o.sprite?.sounds ?? [])].map((x) => text(x.id)))]);
    }
    static async load(dir, file) {
        const at = path.join(dir, file), ids = at.replace(/\.ent$/, '.json');
        if (!fs.existsSync(at) || !fs.existsSync(ids)) throw new Error(`original: ${file} 이나 그 옆의 .json 이 없습니다 (가져올 때의 원본입니다. 없이 만들려면 work.mjs 에서 original 줄을 뺍니다)`);
        const { project, files } = await readEnt(new Uint8Array(fs.readFileSync(at)), (b) => new Uint8Array(zlib.gunzipSync(b))), known = JSON.parse(fs.readFileSync(ids, 'utf8'));
        return new Original(project, files, known.ids, known.base);
    }
    scriptsOf(code) { if (!this.threads.has(code)) this.threads.set(code, parsed(this.objects.get(text(this.ids.objects[code]))?.script)); return this.threads.get(code); }
    headOf(code) { if (!this.heads.has(code)) { const f = this.functions.get(text(this.ids.functions[code]?.id)); this.heads.set(code, f ? createOf(f) : null); } return this.heads.get(code); }
    /** are these the blocks of that function in the file? */
    isFunction(code, body, back) { const h = this.headOf(code); return !!h && sameList(body, h.statements?.[0]) && (!gives(h) || same(back, h.params?.[3])); }
    isScript(code, list) { return this.scriptsOf(code).some((t) => !silent(t) && sameList(list, t)); }

    /** project, files: what the kit made (ids as in the file) -> what goes into the file */
    settle(project, files) {
        const was = this.project, base = this.base ?? {}, keep = this.ids, out = merge(pick(project, LISTED), pick(was, LISTED), base.top);
        for (const k of ['expansionBlocks', 'aiUtilizeBlocks']) if (Array.isArray(was[k]) && Array.isArray(project[k]) && project[k].some((x) => !was[k].includes(x))) out[k] = [...new Set([...was[k], ...project[k]])];
        const join = (key, known) => {
            const old = byId(was[key]), now = byId(project[key]), many = twice(was[key]), gone = new Set(Object.values(known ?? {}).map(text));
            return [...(was[key] ?? []).flatMap((x) => (many.has(text(x?.id)) ? [x] : now.has(text(x?.id)) ? [merge(now.get(text(x.id)), x, base[key]?.[x.id])] : gone.has(text(x?.id)) ? [] : [x])), ...(project[key] ?? []).filter((x) => !old.has(text(x.id)))];
        };
        const scenes = byId(was.scenes), result = {
            objects: project.objects.map((o) => this.object(o, base.objects?.[o.id])),
            scenes: project.scenes.map((s) => (scenes.has(text(s.id)) ? merge(s, scenes.get(text(s.id)), base.scenes?.[s.id]) : s)),
            variables: join('variables', keep.variables), messages: join('messages', {}), tables: join('tables', keep.tables),
        };
        const code = new Map(Object.entries(keep.functions).map(([c, f]) => [text(f.id), c])), made = byId(project.functions);
        result.functions = [...(was.functions ?? []).flatMap((f) => {
            const c = code.get(text(f.id)), now = made.get(text(f.id));
            if (c === undefined || keep.functions[c].kept) return [f];
            return now ? [settleFunction(now, f, new Set(Object.values(keep.functions[c].locals)))] : [];
        }), ...project.functions.filter((f) => !code.has(text(f.id)))];
        const order = [...new Set([...Object.keys(was), ...Object.keys(project)])], done = {};
        for (const k of order) if (k in result) { if (k in was || result[k].length) done[k] = result[k]; } else if (k in out) done[k] = out[k];
        return { project: done, files: this.filesFor(done, files) };
    }
    object(o, base) {
        const was = this.objects.get(text(o.id));
        if (!was) return o;
        const out = merge(pick(o, ['script', 'sprite', 'entity']), was, base?.own), list = (now, old, marks) => { const m = byId(old); return (now ?? []).map((x) => (m.has(text(x.id)) ? merge(x, m.get(text(x.id)), marks?.[x.id]) : x)); };
        if (was.entity || o.entity) out.entity = merge(o.entity, was.entity ?? {}, base?.entity);
        if (was.sprite || o.sprite.pictures.length || o.sprite.sounds.length) out.sprite = { ...was.sprite, ...(was.sprite?.pictures || o.sprite.pictures.length ? { pictures: list(o.sprite.pictures, was.sprite?.pictures, base?.pictures) } : {}), ...(was.sprite?.sounds || o.sprite.sounds.length ? { sounds: list(o.sprite.sounds, was.sprite?.sounds, base?.sounds) } : {}) };
        // (a text box shows no pictures: work.mjs does not have those of the file)
        if (o.objectType === 'textBox' && !o.sprite.pictures.length && was.sprite) out.sprite = { ...out.sprite, ...(was.sprite.pictures ? { pictures: was.sprite.pictures } : {}) };
        const old = parsed(was.script), now = settleScripts(parsed(o.script).filter((t) => t.length), old);
        out.script = now.length === old.length && now.every((t, i) => t === old[i]) ? was.script : typeof was.script === 'string' ? JSON.stringify(now) : now;
        return out;
    }
    /** the files the work still needs, and those that were in there besides pictures and sounds */
    filesFor(project, files) {
        const urls = (p) => new Set((p.objects ?? []).flatMap((o) => [...(o.sprite?.pictures ?? []), ...(o.sprite?.sounds ?? [])].flatMap((x) => [x.fileurl, x.filename].filter(Boolean).map(text))));
        const now = urls(project), before = urls(this.project), out = new Map();
        const holds = (set, at) => { for (const u of set) if (at.includes(u.replace(/^\.?\/+/, ''))) return true; return false; };
        const gone = new Set([...before].filter((u) => !now.has(u)));
        for (const [at, body] of this.files) if (/(^|\/)project\.json$/.test(at) ? false : !gone.size || !holds(gone, at) || holds(now, at)) out.set(at, Buffer.from(body));
        const fresh = new Set([...now].filter((u) => !before.has(u)));
        for (const [at, body] of files) if (fresh.has(at)) out.set(at, body);
        out.set([...this.files.keys()].find((at) => /(^|\/)project\.json$/.test(at)) ?? 'temp/project.json', Buffer.from(JSON.stringify(project)));
        return out;
    }
}

/** ids of data/original.json. d: what decompile() gives */
export function idsOf(d) {
    const named = (list) => Object.fromEntries(list.map((x) => [x.name, x.was.id]));
    return {
        objects: Object.fromEntries(d.objects.map((o) => [o.id, o.was.id])), scenes: Object.fromEntries(d.sceneIds), messages: Object.fromEntries([...d.messages].map(([id, name]) => [name, id])),
        variables: Object.fromEntries(d.variables.map((v) => [v.code, v.id])), tables: Object.fromEntries(d.tables.map((t) => [t.name, t.was.id])),
        functions: Object.fromEntries(d.functions.map((f) => [f.code, { id: f.id, params: f.parts.filter((p) => typeof p === 'object').map((p) => p.id), locals: Object.fromEntries([...f.locals].map(([id, v]) => [v.name, id])), ...(f.kept ? { kept: true } : {}) }])),
        pictures: Object.fromEntries(d.objects.map((o) => [o.id, named(o.pictures)])), sounds: Object.fromEntries(d.objects.map((o) => [o.id, named(o.sounds)])),
    };
}

/** the first thing in which two works differ: 'objects[0].name: … → …', or null */
export function firstDifference(a, b, at = '') {
    if (a === b) return null;
    if (typeof a === 'string' && typeof b === 'string' && /^\s*\[/.test(a) && /^\s*\[/.test(b)) { try { return firstDifference(JSON.parse(a), JSON.parse(b), at); } catch { /* a text */ } }
    if (a && b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b)) {
        for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const hit = firstDifference(a[k], b[k], Array.isArray(a) ? `${at}[${k}]` : at ? `${at}.${k}` : k); if (hit) return hit; }
        return null;
    }
    const show = (v) => { const s = JSON.stringify(v) ?? '없음'; return s.length > 90 ? s.slice(0, 90) + '…' : s; };
    return `${at}: ${show(a)} → ${show(b)}`;
}
