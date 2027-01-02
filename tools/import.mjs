// Brings a work that was made elsewhere into the kit: an .ent file -> works/<name>/ (work.mjs, main.js, test.mjs, img/, snd/, data/).
// Then it is built again and looked at block by block: it has to be the same file (the blocks, their places, all ids). Where the
// usual words of the code would make other blocks, the block is written as raw('type', …). See exact.mjs.
//   node tools/import.mjs 파일.ent [works/<name>] [--again] [--offline]
// --again: over a folder an earlier import made. --offline: pictures and sounds of Entry's own library are not fetched.
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { decompile, each, quoted, literal, numeral } from './decompile.mjs';
import { Original, baseOf, idsOf, differences, parsed, silent, firstDifference } from './exact.mjs';
import { makeTar } from './pack.mjs';
import { readEnt, findAsset } from './runner/ent.js';
import { parseFont } from './runner/project.js';
import { loadRows } from './runner/table.js';
import { sprite, textBox } from './kit.mjs';
import { imageSize } from './images.mjs';
import { sameRun } from './same.mjs';
import { buildWork, BuildError } from './build.mjs';
import { checkCredit, ROOT } from './credit.mjs';

/** what goes into work.mjs: numbers, texts, lists and { } as a person would write them */
const code = (v) => (Array.isArray(v) ? `[${v.map(code).join(', ')}]` : v && typeof v === 'object' ? `{ ${Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${/^[\p{L}_][\p{L}\p{Nd}_]*$/u.test(k) ? k : quoted(k)}: ${code(x)}`).join(', ')} }` : typeof v === 'string' ? quoted(v) : String(v));
const LIBRARY = /^(?:https?:\/\/playentry\.org)?\.?\/?(?:bower_components|lib)\/entry-js\/(.+)$/;
/** where on the site a picture or sound that is not in the file is, or null */
const onSite = (fileurl) => { const u = String(fileurl ?? ''), lib = LIBRARY.exec(u); return lib ? `https://playentry.org/lib/entry-js/${lib[1]}` : /^\/?uploads\/[\w./-]+$/.test(u) ? `https://playentry.org/${u.replace(/^\//, '')}` : null; };
const kindOfSound = (b) => (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' ? 'wav' : b.length > 3 && (b.toString('latin1', 0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) ? 'mp3' : null);
const grey = (w, h) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#b0b0b0"/></svg>`);
const SILENCE = path.join(ROOT, 'tools', 'sfx', 'click.mp3');

/** how work.mjs names the kit (a folder on another drive: by its whole address) */
const kitFrom = (dir) => { const kit = path.join(ROOT, 'tools', 'kit.mjs'), r = path.relative(dir, kit); return path.isAbsolute(r) ? url.pathToFileURL(kit).href : r.replace(/\\/g, '/'); };
/** a file's name that every system takes */
const fileName = (s) => String(s).normalize('NFC').replace(/[^\p{L}\p{Nd}_-]+/gu, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'x';

/**
 * Writes the files of a work and builds it. project: as Entry keeps it, files: Map(path in the .ent -> bytes).
 * fetchAsset(address) -> bytes or null: for pictures and sounds that is not in the file. bytes: the .ent file itself.
 * -> { d: what decompile gives, notes: [texts], built: what buildWork gives, rough: how many blocks are written as raw(…), differs: the first thing that is not as in the file, or null }
 */
export async function writeWork(project, files, dir, { title = project.name, fetchAsset = async () => null, out, bytes = null } = {}) {
    const notes = [], header = `${title} — ${path.basename(dir)} (.ent 에서 옮긴 작품)`;
    // (read once: the blocks that have to be written more plainly are remembered as they are)
    const rough = new Set(), open = { ...project, objects: (project.objects ?? []).map((o) => ({ ...o, script: parsed(o.script) })), functions: (project.functions ?? []).map((f) => ({ ...f, content: parsed(f.content) })) };
    let d = decompile(open, { header, rough });
    fs.mkdirSync(dir, { recursive: true });

    // ---- pictures and sounds: a file for each, one that is used twice only once
    const stored = new Map(), taken = new Set();
    const bytesOf = async (asset, kind) => { const hit = findAsset(files, asset, kind); if (hit) return Buffer.from(hit.bytes); const inside = /^data:[^,]*;base64,(.*)$/s.exec(asset.fileurl ?? ''); if (inside) return Buffer.from(inside[1], 'base64'); const at = onSite(asset.fileurl); return at ? fetchAsset(at) : null; };
    const store = (bytes, folder, name, ext) => {
        const key = folder + crypto.createHash('sha1').update(bytes).digest('hex');
        if (stored.has(key)) return stored.get(key);
        let file = `${folder}/${fileName(name)}.${ext}`;
        for (let i = 2; taken.has(file.toLowerCase()); i++) file = `${folder}/${fileName(name)}_${i}.${ext}`;
        taken.add(file.toLowerCase());
        fs.mkdirSync(path.join(dir, folder), { recursive: true });
        fs.writeFileSync(path.join(dir, file), bytes);
        stored.set(key, file);
        return file;
    };
    const lost = { pictures: 0, sounds: 0, wav: 0 };
    for (const o of d.objects) {
        for (const p of o.pictures) {
            let bytes = await bytesOf(p.was, 'image'), size = bytes && imageSize(bytes);
            const w = Number(p.was.dimension?.width) || size?.w || 1, h = Number(p.was.dimension?.height) || size?.h || 1;
            if (!size) { lost.pictures++; bytes = grey(w, h); size = imageSize(bytes); }
            p.code = `pic.file(${quoted(store(bytes, 'img', `${o.id}_${p.name}`, size.type))}, ${code({ name: p.name, ...(w === size.w && h === size.h ? {} : { w, h }) })})`;
        }
        for (const s of o.sounds) {
            let bytes = await bytesOf(s.was, 'sound'), kind = bytes && kindOfSound(bytes);
            if (!kind) { lost.sounds++; bytes = fs.readFileSync(SILENCE); kind = 'mp3'; }
            if (kind === 'wav') lost.wav++;
            s.code = `sound(${quoted(store(bytes, 'snd', s.name, kind))}, ${code({ name: s.name, duration: Number(s.was.duration) || 1 })})`;
        }
    }
    if (lost.pictures) notes.push(`그림 ${lost.pictures}개는 파일에 없어 회색 네모로 넣었습니다`);
    if (lost.sounds) notes.push(`소리 ${lost.sounds}개는 파일에 없거나 mp3·wav 가 아니어서 짧은 딸깍 소리로 넣었습니다`);

    // ---- objects
    const many = d.scenes.length > 1, ALIGN = ['center', 'left', 'right'];
    const objects = d.objects.map((o) => {
        const e = o.was.entity ?? {}, box = o.was.objectType === 'textBox', n = (v, other) => (Number.isFinite(Number(v)) && v !== null && v !== undefined && v !== '' ? Number(v) : other);
        const selected = Math.max(1, o.pictures.findIndex((p) => p.was.id === o.was.selectedPictureId) + 1), font = box ? parseFont(e.font) : null;
        const x = n(e.x, 0), y = n(e.y, 0), sx = n(e.scaleX, 1), sy = n(e.scaleY, 1);
        const given = {
            name: String(o.was.name ?? '') === o.id ? undefined : String(o.was.name ?? ''), scene: many ? d.sceneOf(o) : undefined,
            ...(box ? { text: String(o.was.text ?? e.text ?? '') } : {}), x: x || undefined, y: y || undefined,
            ...(box ? { width: n(e.width, 200), height: n(e.height, 30), fontSize: n(e.fontSize, font.size), color: String(e.colour ?? '#000000'), bgColor: String(e.bgColor ?? 'transparent'), align: ALIGN[n(e.textAlign, 0)] ?? 'center', lineBreak: e.lineBreak ? true : undefined,
                bold: font.bold || undefined, italic: font.italic || undefined, underLine: e.underLine ? true : undefined, strike: e.strike ? true : undefined, font: font.family === 'Nanum Gothic' ? undefined : font.family }
                : sx === sy ? { scale: sx === 1 ? undefined : sx } : { scaleX: sx, scaleY: sy }),
            ...(box ? {} : { rotation: n(e.rotation, 0) || undefined, direction: n(e.direction, 90) === 90 ? undefined : n(e.direction, 90), selected: selected === 1 ? undefined : selected }),
            visible: e.visible === false ? false : undefined, rotateMethod: (o.was.rotateMethod ?? 'free') === 'free' ? undefined : o.was.rotateMethod, lock: o.was.lock ? true : undefined,
        };
        // what the kit would make of it, and what the file has besides
        const first = o.pictures[selected - 1]?.was.dimension, w = Number(first?.width) || 1, h = Number(first?.height) || 1;
        const made = { regX: 0, regY: 0, width: 1, height: 1, ...(first ? { width: w, height: h, regX: w / 2, regY: h / 2 } : {}), ...(box ? textBox : sprite)(o.id, { ...Object.fromEntries(Object.entries(given).filter(([, v]) => v !== undefined)), scene: null, ...(box ? { entity: {} } : { pictures: [] }) }).entity };
        const over = {};
        for (const k of ['x', 'y', 'regX', 'regY', 'scaleX', 'scaleY', 'rotation', 'direction', 'width', 'height', ...(box ? ['fontSize', 'textAlign'] : [])]) if (e[k] !== undefined && e[k] !== null && n(e[k], made[k]) !== made[k]) over[k] = n(e[k], made[k]);
        if (box) for (const k of ['font', 'colour', 'bgColor']) if (typeof e[k] === 'string' && e[k] !== made[k]) over[k] = e[k];
        if (Object.keys(over).length || (box && given.text === '')) given.entity = over;
        const list = (all) => (all.length > 2 || all.join(', ').length > 120 ? `[\n            ${all.join(',\n            ')},\n        ]` : `[${all.join(', ')}]`);
        const rest = code(given).slice(1, -1).trim(), files = [...(box ? [] : [`pictures: ${list(o.pictures.map((p) => p.code))}`]), ...(o.sounds.length ? [`sounds: ${list(o.sounds.map((s) => s.code))}`] : [])];
        return `        ${box ? 'textBox' : 'sprite'}(${quoted(o.id)}, { ${[rest, ...files].filter(Boolean).join(', ')} }),`;
    });

    // ---- lists, tables, what is shared, what is seen on the stage
    fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
    const far = Object.keys(d.data).length > 0;
    if (far) fs.writeFileSync(path.join(dir, 'data', 'lists.json'), `{\n${Object.entries(d.data).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
    const csv = (v) => { const s = String(v ?? ''); return /[",\t\r\n]|^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const tables = d.tables.map(({ name, was }) => {
        const columns = (was.fields ?? []).map(String), rows = loadRows(was.data, columns.length), charts = (was.chart ?? []).map((raw) => ({ raw }));
        const odd = new Set(columns).size !== columns.length || rows.some((r) => r.length !== columns.length);
        // (a cell that a CSV file could not give back as it is)
        const plain = !odd && !charts.length && rows.length > 12 && columns.length > 1 && [columns, ...rows].every((r) => r.some((v) => String(v) !== '') && r.every((v) => { const s = String(v); return s === s.trim() && (typeof v === 'number') === numeral(s); }));
        if (plain) { const file = `data/${fileName(name)}.csv`; fs.writeFileSync(path.join(dir, file), [columns, ...rows].map((r) => r.map(csv).join(',')).join('\n') + '\n'); return `        ${quoted(name)}: ${quoted(file)},`; }
        return `        ${quoted(name)}: { columns: ${code(columns)}, ${odd ? 'raw: true, ' : ''}rows: [${rows.map((r) => code(r)).join(', ')}]${charts.length ? `, charts: ${JSON.stringify(charts)}` : ''} },`;
    });
    const shown = {}, place = (v) => ({ x: Number(v.x) || 0, y: -(Number(v.y) || 0), ...(v.visible ? {} : { visible: false }) });
    const later = new Set([...JSON.stringify([d.objects.map((o) => o.scripts), project.functions]).matchAll(/"type\\?":\\?"show_(?:variable|list)\\?",.{0,200}?\\?"params\\?":\[\\?"([^"\\]+)/g)].map((m) => m[1]));
    for (const v of d.variables) if (v.raw.visible || later.has(v.id)) shown[v.code] = { ...place(v.raw), ...(v.list ? { width: Number(v.raw.width) || 100, height: Number(v.raw.height) || 120 } : {}) };
    const asked = JSON.stringify(d.objects.map((o) => o.scripts)) + JSON.stringify(project.functions ?? []);
    for (const [kind, name, blocks] of [['timer', 'timer', /set_visible_project_timer/], ['answer', 'answer', /set_visible_answer|ask_and_wait/]]) { const v = (project.variables ?? []).find((q) => q.variableType === kind); if (v && (v.visible || blocks.test(asked))) shown[name] = place(v); }
    const pick = (f) => d.variables.filter((v) => f(v.raw)).map((v) => v.code);
    const shared = pick((v) => v.isCloud), realtime = pick((v) => v.isRealTime);
    const range = Object.fromEntries(d.variables.filter((v) => v.raw.variableType === 'slide').map((v) => [v.code, [Number(v.raw.minValue ?? 0), Number(v.raw.maxValue ?? 100)]]));
    const block = (key, o) => (Object.keys(o).length ? [`    ${key}: {`, ...Object.entries(o).map(([k, v]) => `        ${/^[\p{L}_][\p{L}\p{Nd}_]*$/u.test(k) ? k : quoted(k)}: ${code(v)},`), '    },'] : []);
    const speed = Number(project.speed) || 60;
    fs.writeFileSync(path.join(dir, 'work.mjs'), [
        ...(far ? ["import fs from 'node:fs';"] : []),
        `import { ${['sprite', 'textBox', 'pic', 'sound'].filter((f) => f === 'pic' || new RegExp(`\\b${f}\\(`).test(objects.join('\n'))).join(', ')} } from '${kitFrom(dir)}';`,
        '',
        'export default {',
        `    name: ${quoted(title)}, speed: ${speed},`,
        "    original: 'data/original.ent',     // 가져온 원본: 고치지 않은 것은 블록의 자리와 메모까지 원본 그대로 만듭니다",
        ...(many ? [`    scenes: ${code(d.scenes)},`] : d.scenes[0] && d.scenes[0] !== '장면 1' ? [`    scenes: ${code(d.scenes)},`] : []),
        ...(far ? ["    data: JSON.parse(fs.readFileSync(new URL('data/lists.json', import.meta.url), 'utf8')),        // 긴 리스트"] : []),
        ...(shared.length ? [`    shared: ${code(shared)},`] : []), ...(realtime.length ? [`    realtime: ${code(realtime)},`] : []),
        ...(tables.length ? ['    tables: {', ...tables, '    },'] : []),
        ...block('range', range), ...block('show', shown),
        // (names in the code -> names the work shows)
        ...block('names', d.names),
        '    objects: [',
        ...objects,
        '    ],',
        '};',
        '',
    ].join('\n'));
    fs.writeFileSync(path.join(dir, 'main.js'), d.source);
    const keys = [...new Set(d.source.match(/(?<=\bkey\(|'key:)'?[^')]+/g) ?? [])].map((k) => k.replace(/'/g, '')).slice(0, 3);
    fs.writeFileSync(path.join(dir, 'test.mjs'), `// 원본과 똑같이 도는지는 가져올 때 견주었습니다. 여기에는 고친 것이 되는지를 적습니다
export default function (t) {
    t.frames(30).shot('시작');${keys.map((k) => `\n    t.press(${quoted(k)}, 20);`).join('')}
    t.frames(30).shot('조금 뒤');
}
`);
    const again = d.objects.flatMap((o) => [...o.pictures, ...o.sounds]).filter((x) => x.name !== String(x.was.name ?? ''));
    if (again.length) notes.push(`한 오브젝트 안에서 이름이 겹치던 모양·소리 ${again.length}개에 번호를 붙였습니다 ('${again[0].was.name ?? ''}' → '${again[0].name}'). 모양 이름을 읽어 쓰는 코드가 있으면 볼 것`);
    if (d.detached.blocks) notes.push(`시작 블록에 이어지지 않아 돌지 않는 블록 ${d.detached.blocks}개(덩어리 ${d.detached.pieces}개)는 on('detached', …) 로 적었습니다`);
    for (const [why, n] of d.missing) notes.push(`${why}: ${n}곳`);

    // ---- what the code becomes, against the blocks of the file: what comes out differently is written more plainly
    const ids = idsOf(d), original = new Original(project, files, ids);
    for (let round = 0; round < 60; round++) {
        const prog = await buildWork(dir, { original, codeOnly: true }), made = new Map(prog.functions.map((f) => [String(f.id), f]));
        let found = 0;
        const compare = (now, was) => {
            found += differences(now, was, rough);
            if (rough.delete('all')) each(was, (b) => { rough.add(b); });
        };
        for (const f of d.functions) {
            if (f.kept) continue;
            const head = JSON.parse(made.get(f.id).content)[0][0];
            compare([...(head.statements[0] ?? []), ...(f.value && head.params[3] ? [head.params[3]] : [])], [...f.body, ...(f.value && f.head.params?.[3]?.type ? [f.head.params[3]] : [])]);
        }
        for (const o of d.objects) {
            const now = prog.objectScripts[o.id] ?? [];
            o.scripts.filter((t) => !silent(t)).forEach((t, i) => compare(now[i] ?? [], t));
        }
        if (!found) break;
        d = decompile(open, { header, rough });
        fs.writeFileSync(path.join(dir, 'main.js'), d.source);
    }
    // ---- and everything else: what the kit makes of work.mjs now, so that a later change can be told from it
    const draft = await buildWork(dir, { original, out });
    fs.writeFileSync(path.join(dir, 'data', 'original.ent'), bytes ?? zlib.gzipSync(makeTar(new Map([...files, ['temp/project.json', Buffer.from(JSON.stringify(project))]]))));
    fs.writeFileSync(path.join(dir, 'data', 'original.json'), JSON.stringify({ ids, base: baseOf(draft.project, project) }));
    const built = await buildWork(dir, { out });
    return { d, notes, built, rough: d.source.split(/\braw\('/).length - 1, differs: firstDifference(project, built.project) };
}

/** the pairs sameRun() needs. built: what buildWork gives */
export function pairsOf(d, built) {
    const now = new Map(built.project.variables.map((v) => [built.names[v.id] ?? v.name, v]));
    return {
        variables: d.variables.filter((v) => now.has(v.code)).map((v) => ({ code: v.code, list: v.list, was: v.id, now: now.get(v.code).id, owner: v.owner ? [String(v.owner.was.id), v.owner.id] : null })),
        objects: d.objects.map((o) => [String(o.was.id), String(o.was.id), o.id]),
    };
}
export const countBlocks = (project) => [...(project.objects ?? []).map((o) => o.script), ...(project.functions ?? []).map((f) => f.content)].reduce((n, s) => n + (typeof s === 'string' ? s : JSON.stringify(s ?? [])).split(/"type":"/).length - 1, 0);

if (process.argv[1] && import.meta.url === url.pathToFileURL(path.resolve(process.argv[1])).href) {
    checkCredit();
    const args = process.argv.slice(2), plain = args.filter((a) => !a.startsWith('--')), stop = (m) => { console.error(m); process.exit(1); };
    const file = plain[0];
    if (!file) stop("쓰는 법: node tools/import.mjs 파일.ent [works/<이름>]\n사이트의 작품은 작품 페이지의 '리메이크하기'나 '코드 보기'로 만들기 화면을 연 뒤 '저장하기 → 내 컴퓨터에 저장하기'로 .ent 파일을 받아 옵니다 (만든 사람의 허락과 라이선스를 지킵니다)");
    if (/^https?:/.test(file)) stop("주소에서 바로 가져오지는 않습니다: 작품을 만들기 화면에서 열어 '저장하기 → 내 컴퓨터에 저장하기'로 받은 .ent 파일을 적어 주세요");
    if (!fs.existsSync(file)) stop(`${file}: 그런 파일이 없습니다`);
    const bytes = fs.readFileSync(file);
    let read;
    try { read = await readEnt(new Uint8Array(bytes), (b) => new Uint8Array(zlib.gunzipSync(b))); } catch (e) { stop(`${file}: 엔트리 작품 파일(.ent)이 아닙니다 (${e.message})`); }
    const name = plain[1] ? path.basename(plain[1]) : fileName(path.basename(file).replace(/\.ent$/i, '')).toLowerCase();
    const dir = plain[1] && /[\\/]/.test(plain[1]) ? path.resolve(plain[1]) : path.join(ROOT, 'works', name);
    if (fs.existsSync(dir) && fs.readdirSync(dir).length && !args.includes('--again')) stop(`${path.relative(process.cwd(), dir) || dir} 에 이미 작품이 있습니다: 다른 이름을 적거나(node tools/import.mjs ${file} works/이름), 다시 가져와 덮어쓰려면 --again 을 붙입니다`);
    const kept = new Map(), fetchAsset = async (at) => {
        if (args.includes('--offline')) return null;
        if (!kept.has(at)) kept.set(at, fetch(at, { signal: AbortSignal.timeout(15000) }).then(async (r) => (r.ok ? Buffer.from(await r.arrayBuffer()) : null)).catch(() => null));
        return kept.get(at);
    };
    const { project, files } = read;
    let made;
    try { made = await writeWork(project, files, dir, { title: String(project.name || path.basename(file).replace(/\.ent$/i, '')), fetchAsset, bytes }); } catch (e) { if (!(e instanceof BuildError)) throw e; stop(`${path.relative(process.cwd(), dir) || dir} 에 옮겨 적었지만 다시 만들지 못했습니다. main.js 의 이 곳을 고칩니다:\n${e.message}`); }
    const { d, notes, built, rough, differs } = made;
    const { loadEnt } = await import('./check.mjs');
    const at = path.relative(process.cwd(), dir).replace(/\\/g, '/') || dir;
    console.log(`가져왔습니다: ${at}/  장면 ${d.scenes.length}, 오브젝트 ${d.objects.length}, 스크립트 ${d.scripts.length}, 함수 ${d.functions.length}, 변수 ${d.variables.filter((v) => !v.list).length}, 리스트 ${d.variables.filter((v) => v.list).length}, main.js ${d.source.split('\n').length}줄`);
    // (the same file does the same: only one that differs has to be run)
    const r = differs ? sameRun(project, await loadEnt(built.file), pairsOf(d, built)) : null;
    for (const n of notes) console.log('볼 것: ' + n);
    if (r?.stopped) console.log(`볼 것: 원본이 스스로 멈추는 때가 있습니다 — ${r.stopped}`);
    if (rough) console.log(`보통 문법에 없는 모양이라 raw('블록', …) 로 적은 곳: ${rough}곳`);
    console.log(`다시 만들었습니다: ${path.relative(process.cwd(), built.file)} (블록 ${countBlocks(project)}개 → ${built.stats.blocks}개)`);
    if (!r) console.log('원본과 견줌: 모든 블록과 그 자리, 메모, 변수, 오브젝트, id가 원본과 똑같습니다');
    else if (r.differs) console.log(`원본과 다른 곳: ${r.differs.frame}프레임째 ${r.differs.what}: 원본 ${r.differs.was}, 옮긴 것 ${r.differs.now}${r.differs.last ? ` (그때까지 한 일: ${r.differs.last})` : ''}`);
    else console.log(`원본과 견줌: 파일이 한 곳에서 다르지만 (${differs}), 같은 키와 마우스로 ${r.plays}판, ${r.frames}프레임을 돌려 모든 변수·리스트·오브젝트가 같았습니다`);
    console.log(`다음: node tools/show.mjs ${at} (무엇이 들어 있는지), 고친 뒤 node tools/check.mjs ${at}`);
    process.exit(0);
}
