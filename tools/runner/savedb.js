/**
 * Where works' kept values (save.js) are: an IndexedDB database of the page this runs in. In the
 * extension that is its own pages and its worker (background.js), all of one origin, so the list in
 * the popup shows what the works on the site and in the page for .ent files have saved.
 *
 *   works   { work, title, updated, stamp, names: { name: length of its text }, size }
 *   values  [work, name] -> the value as text (encode)
 *
 * One entry per name: a save that changes a number does not write a map of a million items again.
 * The file to take saves elsewhere has the form of tessvm's own (exportSaves, importSaves).
 */
const DATABASE = 'entry-accel-saves';

const done = (request) => new Promise((ok, no) => { request.onsuccess = () => ok(request.result); request.onerror = () => no(request.error); });
const finished = (tx) => new Promise((ok, no) => {
    tx.oncomplete = () => ok();
    tx.onabort = () => no(tx.error ?? new Error('저장이 취소됐습니다'));
    tx.onerror = () => no(tx.error);
});

let database = null;
function open() {
    if (database) return database;
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
        request.result.createObjectStore('works', { keyPath: 'work' });
        request.result.createObjectStore('values');
    };
    database = done(request).then((db) => {
        // another page wants to change or delete the database, or the browser closed it: open it anew next time
        db.onversionchange = () => { db.close(); database = null; };
        db.onclose = () => { database = null; };
        return db;
    });
    database.catch(() => { database = null; });
    return database;
}
async function begin(mode) {
    const start = async () => { const tx = (await open()).transaction(['works', 'values'], mode); return { tx, works: tx.objectStore('works'), values: tx.objectStore('values') }; };
    try { return await start(); } catch { database = null; return start(); }
}
const everythingOf = (work) => IDBKeyRange.bound([work], [work, []]); // (an array comes after every text)

/* ------------------------------------------------------------------------ values as text --- */

// JSON has no NaN, no infinity and no -0
const odd = (x) => typeof x === 'number' && (!Number.isFinite(x) || Object.is(x, -0));
const wrap = (x) => (odd(x) ? { n: Object.is(x, -0) ? '-0' : String(x) } : x);
const unwrap = (x) => (x !== null && typeof x === 'object' ? Number(x.n) : x);
export function encode(value) {
    if (typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(wrap(value));
    const items = Array.isArray(value) ? value : Array.from(value);
    return JSON.stringify(items.some(odd) ? items.map(wrap) : items);
}
export function decode(text) {
    const value = JSON.parse(text);
    if (!Array.isArray(value)) return unwrap(value);
    return text.includes('{"n":') ? value.map(unwrap) : value;
}

/* ------------------------------------------------------------------------------ the store --- */

/** -> { stamp, texts: [[name, text]] }; a work that never saved: { stamp: null, texts: [] } */
export async function readTexts(work) {
    const { works, values } = await begin('readonly');
    const row = await done(works.get(work));
    if (!row) return { stamp: null, texts: [] };
    const texts = await Promise.all(Object.keys(row.names).map(async (name) => [name, await done(values.get([work, name]))]));
    return { stamp: row.stamp, texts: texts.filter(([, text]) => typeof text === 'string') };
}

/** One save, all of it or nothing. names: every name the work keeps (others it had are dropped); texts: those that changed. */
export async function writeTexts({ work, title, base, names, texts, whole }) {
    const { tx, works, values } = await begin('readwrite');
    const end = finished(tx);
    end.catch(() => {}); // (awaited below)
    const row = await done(works.get(work));
    if (!whole && (!row || row.stamp !== base)) { tx.abort(); return { again: true }; }
    const sizes = {};
    for (const name of names) if (row && Object.hasOwn(row.names, name)) sizes[name] = row.names[name];
    for (const [name, text] of texts) {
        values.put(text, [work, name]);
        sizes[name] = text.length;
    }
    for (const name of Object.keys(row?.names ?? {})) if (!Object.hasOwn(sizes, name)) values.delete([work, name]);
    const stamp = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    works.put({ work, title: String(title || work), updated: Date.now(), stamp, names: sizes, size: Object.values(sizes).reduce((a, b) => a + b, 0) });
    await end;
    return { stamp };
}

/** Every work that has something kept, the last written first: [{ work, title, updated, names, size }] */
export async function listSaves() {
    const { works } = await begin('readonly');
    const rows = await done(works.getAll());
    return rows.map((r) => ({ work: r.work, title: r.title, updated: r.updated, names: Object.keys(r.names).length, size: r.size })).sort((a, b) => b.updated - a.updated);
}
export async function removeSaves(work) {
    const { tx, works, values } = await begin('readwrite');
    works.delete(work);
    values.delete(everythingOf(work));
    await finished(tx);
}
export async function clearSaves() {
    const { tx, works, values } = await begin('readwrite');
    works.clear();
    values.clear();
    await finished(tx);
}

/* ------------------------------------------------------------------------------- the file --- */

// tessvm writes its database out with dexie-export-import: one table, works, a row per work with
// { work, title, values: { name: value, or a list as [{ data }] }, updated }.
const TESSVM = 'tessvm-store';
const FORMAT = './dexie.mjs'; // (what the copy of that library in tessvm 0.4.39 calls itself, and asks for)

/** The saves of these works (none given: of all) as a file that tessvm takes as well. */
export async function exportSaves(only = null) {
    const rows = (await listSaves()).filter((r) => !only || only.includes(r.work));
    const parts = [JSON.stringify({ formatName: FORMAT, formatVersion: 1, data: { databaseName: TESSVM, databaseVersion: 1,
        tables: [{ name: 'works', schema: 'work', rowCount: rows.length }] } }).slice(0, -2), ',"data":[{"tableName":"works","inbound":true,"rows":['];
    const bare = (x) => (typeof x === 'number' && !Number.isFinite(x) ? String(x) : x);
    let first = true;
    for (const r of rows) {
        const { texts } = await readTexts(r.work);
        const values = {};
        for (const [name, text] of texts) {
            const value = decode(text);
            values[name] = Array.isArray(value) ? value.map((x) => ({ data: bare(x) })) : bare(value);
        }
        parts.push((first ? '' : ',') + JSON.stringify({ work: r.work, title: r.title, values, updated: r.updated }));
        first = false;
    }
    parts.push(']}]}}');
    return new Blob(parts, { type: 'application/json' });
}

/** Takes such a file in, tessvm's or our own: a work in it lands over the one kept here, others stay. -> how many works */
export async function importSaves(file) {
    const wrong = () => new Error('저장 데이터 파일이 아닙니다 (tessvm이나 엔트리 가속기가 내보낸 .json 파일을 골라 주세요)');
    let content;
    try { content = JSON.parse(await file.text()); } catch { throw wrong(); }
    if (content?.data?.databaseName !== TESSVM || !Array.isArray(content.data.data)) throw wrong();
    const rows = content.data.data.filter((t) => t?.tableName === 'works' && Array.isArray(t.rows)).flatMap((t) => (t.inbound === false ? t.rows.map((r) => r?.[1]) : t.rows));
    const plain = (x) => (typeof x === 'number' || typeof x === 'string' || typeof x === 'boolean' ? x : 0);
    let count = 0;
    for (const row of rows) {
        if (!row || typeof row !== 'object' || row.work === undefined || !row.values || typeof row.values !== 'object') continue;
        const texts = Object.entries(row.values).filter(([name]) => name !== '$types').map(([name, value]) => [name, encode(Array.isArray(value)
            ? value.map((item) => plain(item !== null && typeof item === 'object' ? item.data : item)) : plain(value))]);
        await writeTexts({ work: String(row.work), title: row.title, base: null, names: texts.map(([name]) => name), texts, whole: true });
        count++;
    }
    if (rows.length && !count) throw wrong();
    return count;
}

/** The host for save.js in a page that may use the database itself. */
export function localSaves(work, title) {
    if (typeof indexedDB === 'undefined') return null;
    return {
        async read() {
            const { stamp, texts } = await readTexts(work);
            return { stamp, values: new Map(texts.map(([name, text]) => [name, decode(text)])) };
        },
        write: ({ base, names, values, whole }) => writeTexts({ work, title, base, names, whole, texts: [...values].map(([name, value]) => [name, encode(value)]) }),
    };
}
