// Shows what a work is made of without reading all of it: scenes, objects, scripts, functions, variables, with their lines.
//   node tools/show.mjs works/<name> | file.ent               the outline
//   node tools/show.mjs works/<name> hero jump score ...       the code of these objects and functions, and where
//                                                              these variables, signals or words are used
//   node tools/show.mjs works/<name> --size                    how large it is for the site, and what is largest
// --all: nothing is left out of a long list. Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import zlib from 'node:zlib';
import { acorn } from './need.mjs';
import { checkCredit } from './credit.mjs';

const clip = (s, n) => { const t = String(s).replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const walk = (node, see) => { if (Array.isArray(node)) { for (const n of node) walk(n, see); return; } if (!node || typeof node.type !== 'string') return; see(node); for (const k in node) if (k !== 'loc' && node[k] && typeof node[k] === 'object') walk(node[k], see); };

/** what a source file is made of -> [{ kind: 'function' | 'script' | 'variable' | 'list' | 'const', name, file, from, to, note, calls, writes, sends, ... }] */
export function partsOf(file, text) {
    const lines = text.split('\n'), items = [];
    // the comment over a line, or else the one behind it
    const note = (n) => {
        const over = [];
        for (let i = n - 2; i >= 0 && /^\s*\/\//.test(lines[i]) && !/^\s*\/\/ ═/.test(lines[i]); i--) over.unshift(lines[i].replace(/^\s*\/\/\s?/, ''));
        return over.join(' ').trim() || (/\/\/\s*(.*)$/.exec(lines[n - 1].replace(/'[^']*'|"[^"]*"|`[^`]*`/g, (s) => ' '.repeat(s.length))) ? /\/\/\s*(.*)$/.exec(lines[n - 1].slice(lines[n - 1].replace(/'[^']*'|"[^"]*"|`[^`]*`/g, (s) => ' '.repeat(s.length)).indexOf('//')))[1].trim() : '');
    };
    for (const node of acorn.parse(text, { ecmaVersion: 2022, sourceType: 'script', locations: true }).body) {
        const from = node.loc.start.line, to = node.loc.end.line, base = { file, from, to, note: note(from), calls: new Set(), writes: new Set(), sends: new Set() };
        if (node.type === 'VariableDeclaration') {
            for (const d of node.declarations) if (d.id.type === 'Identifier') {
                const list = d.init && (d.init.type === 'ArrayExpression' || /^Array\(/.test(text.slice(d.init.start, d.init.end)));
                items.push({ ...base, kind: node.kind === 'const' ? 'const' : list ? 'list' : 'variable', name: d.id.name, from: d.loc.start.line, to: d.loc.end.line, value: d.init ? text.slice(d.init.start, d.init.end) : '0', note: note(d.loc.start.line) });
            }
            continue;
        }
        const locals = new Set();
        walk(node, (n) => { if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier') locals.add(n.id.name); if (/Function/.test(n.type)) for (const p of n.params) if (p.type === 'Identifier') locals.add(p.name); else if (p.left?.name) locals.add(p.left.name); });
        walk(node, (n) => {
            if (n.type === 'CallExpression' && n.callee.type === 'Identifier') { base.calls.add(n.callee.name); if (/^broadcast/.test(n.callee.name) && typeof n.arguments[0]?.value === 'string') base.sends.add(n.arguments[0].value); }
            if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && n.callee.object.type === 'Identifier' && /^(push|pop|removeAt|insertAt|fill|sort|shuffle|reverse)$/.test(n.callee.property.name)) base.writes.add(n.callee.object.name);
            const set = n.type === 'AssignmentExpression' ? n.left : n.type === 'UpdateExpression' ? n.argument : null, name = set?.type === 'MemberExpression' ? set.object.name : set?.name;
            if (name && !locals.has(name)) base.writes.add(name);
        });
        if (node.type === 'FunctionDeclaration') { items.push({ ...base, kind: 'function', name: node.id.name, head: text.slice(node.start, node.body.start).trim().replace(/^function /, '') }); continue; }
        // on(...), or a loop that writes several of them
        const ons = [];
        walk(node, (n) => { if (n.type === 'CallExpression' && n.callee.name === 'on') ons.push(n); });
        if (!ons.length) continue;
        const words = new Set();
        walk(node.type === 'ExpressionStatement' ? ons[0].arguments[1] : [node.right, node.init, ...ons.map((o) => o.arguments[1])], (n) => { if (n.type === 'Literal') words.add(String(n.value)); });
        const [one] = ons, loop = node.type !== 'ExpressionStatement';
        const params = one.arguments[2]?.params?.map((p) => text.slice(p.start, p.end)).join(', ');
        items.push({ ...base, kind: 'script', name: '', objects: words, loop, event: one.arguments[0]?.value, head: loop ? lines[from - 1].trim() : `on(${text.slice(one.arguments[0].start, one.arguments[1]?.end ?? one.arguments[0].end)})${params ? ` (${params})` : ''}` });
    }
    return items;
}

const asArg = (a) => (/[^\p{L}\p{N}_./\\:-]/u.test(a) ? `"${a}"` : a);
/** everything of a work: { title, at, scenes, objects: [{ id, name, scene, about }], sources: [{ file, text }], notes } */
async function read(arg) {
    if (/\.ent$/i.test(arg)) {
        const { readEnt } = await import('./runner/ent.js'), { decompile } = await import('./decompile.mjs');
        const { project } = await readEnt(new Uint8Array(fs.readFileSync(arg)), (b) => new Uint8Array(zlib.gunzipSync(b)));
        const d = decompile(project, {});
        return {
            title: String(project.name ?? ''), scenes: d.scenes, sources: [{ file: '(.ent)', text: d.source }], notes: [`고치려면 먼저 가져옵니다: node tools/import.mjs ${asArg(arg)}`],
            objects: d.objects.map((o) => ({ id: o.id, name: String(o.was.name ?? ''), scene: d.sceneOf(o), box: o.was.objectType === 'textBox', text: o.was.text, pictures: o.pictures.map((p) => p.name), sounds: o.sounds.map((s) => s.name), entity: o.was.entity ?? {} })),
        };
    }
    const { workDir } = await import('./build.mjs');
    const dir = workDir(arg), work = (await import(url.pathToFileURL(path.join(dir, 'work.mjs')).href)).default;
    const scenes = work.scenes ?? ['장면 1'];
    return {
        title: work.name ?? path.basename(dir), scenes, notes: [],
        sources: (work.sources ?? ['main.js']).map((f) => ({ file: f, text: fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r\n/g, '\n').replace(/^\uFEFF/, '') })),
        objects: work.objects.flat(Infinity).map((o) => ({ id: o.id, name: o.name, scene: o.scene ?? scenes[0], box: o.kind === 'textBox', ready: !!o.source, text: o.text, pictures: o.pictures.map((p) => p.name), sounds: o.sounds.map((s) => s.name), entity: o.entity })),
    };
}

const n1 = (v) => Math.round(Number(v) * 10) / 10;
const about = (o, long) => [
    o.name && o.name !== o.id ? `"${clip(o.name, 20)}"` : '',
    o.box ? `글상자 '${clip(o.text ?? '', long ? 60 : 18)}'` : o.ready ? '단추' : o.pictures.length ? `모양 ${o.pictures.length}${o.pictures.length > 1 || long ? `: ${clip(o.pictures.slice(0, long ? 40 : 5).join(' '), long ? 300 : 40)}${!long && o.pictures.length > 5 ? ' …' : ''}` : ''}` : '',
    long && o.sounds.length ? `소리: ${o.sounds.slice(0, 20).join(' ')}` : '',
    long ? `(${n1(o.entity.x ?? 0)}, ${n1(o.entity.y ?? 0)})${o.entity.scaleX !== undefined && n1(o.entity.scaleX) !== 1 ? ` 크기 ${n1(o.entity.scaleX * 100)}%` : ''}` : '',
    o.entity.visible === false ? '안 보임' : '',
].filter(Boolean).join(' · ');
const at = (i) => `${i.file}:${i.from}${i.to > i.from ? `-${i.to}` : ''}`;

/** the outline as text. most: how many lines a list may have */
export function outline(w, { most = 45 } = {}) {
    const items = w.sources.flatMap((s) => partsOf(s.file, s.text)), of = (k) => items.filter((i) => i.kind === k), out = [];
    const scripts = of('script'), functions = of('function'), many = w.sources.length > 1, called = new Set(items.flatMap((i) => [...i.calls]));
    const mine = (id) => scripts.filter((s) => s.objects.has(id));
    out.push(`${w.title}: 장면 ${w.scenes.length}, 오브젝트 ${w.objects.length}, 스크립트 ${scripts.length}, 함수 ${functions.length}, 변수 ${of('variable').length}, 리스트 ${of('list').length} · ${w.sources.map((s) => `${s.file} ${s.text.split('\n').length - 1}줄`).join(', ')}`);
    const few = w.objects.length <= most;
    for (const scene of w.scenes) {
        const here = w.objects.filter((o) => o.scene === scene);
        if (few) { out.push(`장면 '${scene}' (앞에 있는 것부터)`); for (const o of here) out.push(`  ${o.id}: ${about(o)}${mine(o.id).length ? ` · 스크립트 ${mine(o.id).map((s) => s.from).slice(0, 12).join(', ')}째 줄` : ''}`); } else out.push(`장면 '${scene}' ${here.length}개: ${clip(here.map((o) => (mine(o.id).length ? `${o.id}(${mine(o.id).length})` : o.id)).join(' '), 900)}`);
    }
    const values = (kind, name) => { const l = of(kind); if (l.length) out.push(`${name}: ${clip(l.slice(0, most * 2).map((v) => (kind === 'list' ? v.name : `${v.name} = ${clip(v.value, 24)}`)).join(', '), 1500)}${l.length > most * 2 ? ` … (모두 ${l.length})` : ''}`); };
    values('const', '상수'); values('variable', '변수'); values('list', '리스트');
    const say = (list, title, text) => {
        if (!list.length) return;
        out.push(title);
        // (a long list: the longest ones, in their order)
        const shown = list.length <= most ? list : [...list].sort((a, b) => b.to - b.from - (a.to - a.from)).slice(0, most).sort((a, b) => list.indexOf(a) - list.indexOf(b));
        for (const i of shown) out.push(`  ${many ? at(i) : `${i.from}${i.to > i.from ? `-${i.to}` : ''}`}  ${text(i)}${i.note ? `  // ${clip(i.note, 70)}` : ''}`);
        if (shown.length < list.length) out.push(`  … 짧은 것 ${list.length - shown.length}개는 뺐습니다 (--all 이면 모두)`);
    };
    say(functions, '함수 (줄)', (f) => `${clip(f.head, 90)}${called.has(f.name) ? '' : ' [부르는 곳 없음]'}`);
    say(scripts, '스크립트 (줄)', (s) => `${clip(s.head, 110)}${s.sends.size ? ` → ${clip([...s.sends].map((m) => `'${m}'`).join(' '), 60)}` : ''}`);
    return out;
}

/** the code of an object or a function, or where a name is used */
export function detail(w, word, { most = 220 } = {}) {
    const items = w.sources.flatMap((s) => partsOf(s.file, s.text)), out = [], want = word.toLowerCase();
    const code = (i) => { const l = w.sources.find((s) => s.file === i.file).text.split('\n').slice(i.from - 1, i.to); out.push(...l.slice(0, most).map((x, k) => `${String(i.from + k).padStart(5)}  ${x}`)); if (l.length > most) out.push(`      … ${l.length - most}줄 더: ${at({ ...i, from: i.from + most })}`); };
    const o = w.objects.find((x) => x.id === word) ?? w.objects.find((x) => String(x.name).toLowerCase() === want || x.id.toLowerCase() === want);
    if (o) {
        out.push(`오브젝트 ${o.id} (장면 '${o.scene}'): ${about(o, true)}`);
        for (const s of items.filter((i) => i.kind === 'script' && i.objects.has(o.id))) { out.push(`${at(s)}${s.note ? `  // ${clip(s.note, 100)}` : ''}`); code(s); }
        // (who else speaks of it)
        const others = items.filter((i) => (i.kind === 'function' || (i.kind === 'script' && !i.objects.has(o.id))) && new RegExp(`['"\`]${o.id}['"\`]`).test(w.sources.find((s) => s.file === i.file).text.split('\n').slice(i.from - 1, i.to).join('\n')));
        if (others.length) out.push(`이 오브젝트를 읽거나 복제하는 곳: ${others.slice(0, 20).map((i) => `${at(i)} ${i.kind === 'function' ? i.name : clip(i.head, 40)}`).join(' · ')}`);
        return out;
    }
    const f = items.find((i) => i.kind === 'function' && i.name === word) ?? items.find((i) => i.kind === 'function' && i.name.toLowerCase() === want);
    const places = (test, title) => {
        const found = w.sources.flatMap((s) => s.text.split('\n').map((l, k) => [s.file, k + 1, l]).filter(([, , l]) => test(l)));
        if (!found.length) return false;
        out.push(`${title} (${found.length}줄)`);
        for (const [file, n, l] of found.slice(0, 60)) { const i = items.find((x) => x.file === file && x.from <= n && x.to >= n && (x.kind === 'function' || x.kind === 'script')); out.push(`  ${file}:${n}  ${clip(l, 120)}${i && i.from !== n ? `   (${i.kind === 'function' ? i.name : clip(i.head, 40)})` : ''}`); }
        if (found.length > 60) out.push(`  … ${found.length - 60}줄 더`);
        return true;
    };
    const whole = new RegExp(`(^|[^\\p{L}\\p{N}_$])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}_$])`, 'u');
    if (f) { out.push(`함수 ${f.head} — ${at(f)}${f.note ? `  // ${f.note}` : ''}`); code(f); places((l) => whole.test(l) && !new RegExp(`function\\s+${f.name.replace(/\$/g, '\\$')}\\b`, 'u').test(l), '부르는 곳'); return out; }
    if (places((l) => whole.test(l), `'${word}' 이(가) 나오는 곳`) || places((l) => l.toLowerCase().includes(want), `'${word}' 이(가) 든 줄`)) return out;
    const near = [...new Set([...w.objects.flatMap((x) => [x.id, x.name]), ...items.map((i) => i.name)])].filter((x) => x && (x.toLowerCase().includes(want.slice(0, 3)) || want.includes(x.toLowerCase()))).slice(0, 10);
    out.push(`'${word}' 은(는) 이 작품에 없습니다${near.length ? `. 비슷한 것: ${near.join(' ')}` : ''}`);
    return out;
}

if (process.argv[1] && import.meta.url === url.pathToFileURL(path.resolve(process.argv[1])).href) {
    checkCredit({ quiet: true });
    const [arg, ...words] = process.argv.slice(2).filter((a) => !a.startsWith('--')), all = process.argv.includes('--all');
    if (!arg) { console.error('쓰는 법: node tools/show.mjs works/<이름> 또는 파일.ent [오브젝트·함수·변수·신호 이름 …]'); process.exit(1); }
    if (process.argv.includes('--size')) {
        const { readEnt } = await import('./runner/ent.js'), { sizesOf, tellSize } = await import('./size.mjs');
        let file = arg;
        try { if (!/\.ent$/i.test(arg)) file = (await (await import('./build.mjs')).buildWork(arg)).file; } catch (e) { console.error(e.message); process.exit(1); }
        const { project, files } = await readEnt(new Uint8Array(fs.readFileSync(file)), (b) => new Uint8Array(zlib.gunzipSync(b)));
        const names = new Map(project.objects.flatMap((o) => [...(o.sprite?.pictures ?? []).map((p) => [String(p.filename), `${o.name}/${p.name}`]), ...(o.sprite?.sounds ?? []).map((s) => [String(s.filename), s.name])]));
        const media = [...files].filter(([p]) => /\.(png|jpe?g|svg|gif|bmp|webp|mp3|wav)$/i.test(p) && !/\/thumb\//.test(p)).map(([p, b]) => ({ kind: /\.(mp3|wav)$/i.test(p) ? 'sound' : 'picture', name: names.get(path.basename(p).replace(/\.\w+$/, '')) ?? path.basename(p), bytes: b.length }));
        console.log(tellSize(sizesOf(project, media)).join('\n'));
        process.exit(0);
    }
    let w;
    try { w = await read(arg); } catch (e) { console.error(e.message); process.exit(1); }
    if (words.length) for (const x of words) console.log(detail(w, x, all ? { most: 1e9 } : {}).join('\n')); else console.log([...outline(w, all ? { most: 1e9 } : {}), ...w.notes, `더 보기: node tools/show.mjs ${asArg(arg)} 이름 … (오브젝트·함수는 코드를, 변수·신호는 나오는 곳을)`].join('\n'));
    process.exit(0);
}
