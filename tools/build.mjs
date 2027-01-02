// Builds a work: works/<name>/work.mjs + its EJS sources -> out/<name>.ent
//   node tools/build.mjs works/<name> [--out file.ent] [--quiet]
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { acorn } from './need.mjs';
import { compileProgram, CompileErrors } from './ejs.mjs';
import { expandMacros } from './inline.mjs';
import { packEnt } from './pack.mjs';
import { partsFor } from './parts.mjs';
import { expandLists } from './lists.mjs';
import { extrasFor } from './extras.mjs';
import { toWatch } from './lively.mjs';
import { forget, remarks, look } from './theme.mjs';
import { breakTexts, scan, giveSounds, platesBehind, backgroundsBehind, turnSideways } from './scan.mjs';
import { buttonUnder, centred, inWater, pressable, standing, whereItCounts } from './placing.mjs';
import { letGo } from './browser.mjs';
import { packModels, readySound, readyNames, sprite, pic } from './kit.mjs';
import { drawSvgs, svgPicture, DENSITY } from './svg.mjs';
import { makeTables } from './tables.mjs';
import { SHAPES } from './blocks.mjs';
import { imageSize, MIME } from './images.mjs';
import { sizesOf, nearLimit } from './size.mjs';
import { checkCredit, ROOT } from './credit.mjs';
import { Original } from './exact.mjs';

const LIST_MAX = 5000;      // Entry keeps no more items in a list

export class BuildError extends Error {}
const NO_MODELS = Object.fromEntries(['mesh', 'meshTurned', 'actor', 'actorPose'].map((f) => [f, { index: 0, names: {}, what: '모델' }]));
const TOLD = 12;            // more mistakes than this are counted, not listed

/** the length of an mp3 in seconds, from the heads of its frames (Entry waits for that long in soundWait) */
export function mp3Duration(buf) {
    const RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };         // (3: MPEG 1, 2: MPEG 2, 0: MPEG 2.5)
    const ONE = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], TWO = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
    let at = buf.toString('latin1', 0, 3) === 'ID3' ? 10 + ((buf[6] & 127) << 21) + ((buf[7] & 127) << 14) + ((buf[8] & 127) << 7) + (buf[9] & 127) : 0, seconds = 0, lost = 0;
    while (at + 4 <= buf.length && lost < 4096) {
        const version = (buf[at + 1] >> 3) & 3, layer = (buf[at + 1] >> 1) & 3, kbps = (version === 3 ? ONE : TWO)[buf[at + 2] >> 4], rate = RATES[version]?.[(buf[at + 2] >> 2) & 3];
        if (buf[at] !== 255 || (buf[at + 1] & 224) !== 224 || layer !== 1 || !kbps || !rate) { at++; lost++; continue; }
        const samples = version === 3 ? 1152 : 576, long = Math.floor((samples / 8) * kbps * 1000 / rate) + ((buf[at + 2] >> 1) & 1);
        // (the first frame may only tell about the others)
        if (!(seconds === 0 && /Xing|Info/.test(buf.toString('latin1', at, at + 60)))) seconds += samples / rate;
        at += long;
        lost = 0;
    }
    return Math.round(seconds * 100) / 100;
}
function wavDuration(buf) {
    if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF') return 0;
    const byteRate = buf.readUInt32LE(28);
    let at = 12;
    while (at + 8 <= buf.length) {
        const id = buf.toString('ascii', at, at + 4), size = buf.readUInt32LE(at + 4);
        if (id === 'data') return byteRate ? Math.round((Math.min(size, buf.length - at - 8) / byteRate) * 100) / 100 : 0;
        at += 8 + size + (size & 1);
    }
    return 0;
}

const short = (t) => (t.length > 110 ? t.slice(0, 110) + ' …' : t);

export function workDir(arg) {
    if (!arg) throw new BuildError('작품 폴더를 적어 주세요: node tools/build.mjs works/<이름>');
    let dir = path.resolve(arg);
    if (!fs.existsSync(dir) && fs.existsSync(path.join(ROOT, 'works', arg))) dir = path.join(ROOT, 'works', arg);
    if (fs.existsSync(dir) && fs.statSync(dir).isFile()) dir = path.dirname(dir);
    if (!fs.existsSync(path.join(dir, 'work.mjs'))) throw new BuildError(`${path.join(dir, 'work.mjs')} 가 없습니다`);
    return dir;
}

let before = Promise.resolve();
/**
 * { file, project, stats, warnings } - throws BuildError with a message that says where.
 * One work after the other: theme(...) holds for the one that is built now
 */
export function buildWork(arg, options) { const mine = before.then(() => build(arg, options)); before = mine.catch(() => {}); return mine; }

/** original: what a work is being brought in from (tools/import.mjs); codeOnly: give back what the code becomes and write nothing */
async function build(arg, { out, original = null, codeOnly = false } = {}) {
    const dir = workDir(arg);
    const id = path.basename(dir);
    let mod;
    forget();
    try { mod = await import(url.pathToFileURL(path.join(dir, 'work.mjs')).href + '?t=' + Date.now()); } catch (e) {
        const at = /work\.mjs[^:\n]*:(\d+)/.exec(e.stack ?? '');
        throw new BuildError(`work.mjs${at ? ':' + at[1] : ''} ${e.name}: ${e.message}`);
    }
    // (objects: lists in the list are fine: slider(...) gives several)
    const work = mod.default && Array.isArray(mod.default.objects) ? { ...mod.default, objects: mod.default.objects.flat(Infinity) } : mod.default;
    if (!work || !Array.isArray(work.objects) || !work.objects.length) throw new BuildError('work.mjs: export default { name, sources, objects: [...] } 가 필요합니다');
    if (work.original && !original) { try { original = await Original.load(dir, work.original); } catch (e) { throw new BuildError(e.message); } }
    if (original) work.asIs = true;
    const keep = original?.ids;
    // (hud, ambient … that say no scene: the one after the title; a hud: see whereItCounts)
    const loose = work.objects.filter((o) => o?.play && o.scene === null);
    for (const o of loose) o.scene = work.scenes?.[1] ?? null;
    for (const o of work.objects) if (typeof o?.source === 'function') o.source = o.source(work.speed ?? 60);
    const warnings = remarks().map((t) => 'work.mjs: ' + t);
    const notes = [], put = (kind, list) => { for (const text of list) notes.push({ kind, text }); };         // (what was put right here: nothing has to be done)
    const wrong = [];               // all the mistakes found, told together
    // thumbnail: a picture in front of the first scene that is seen only while the work is stopped (what the site takes as its thumbnail)
    if (work.thumbnail) {
        const p = typeof work.thumbnail === 'string' ? pic.file(work.thumbnail, { name: '썸네일' }) : { ...work.thumbnail, name: '썸네일' };
        const size = p.file && fs.existsSync(path.join(dir, p.file)) ? imageSize(fs.readFileSync(path.join(dir, p.file))) : p;
        if (p.file && !size) throw new BuildError(`thumbnail: 그림 파일 ${p.file} 이 없습니다 (node tools/thumb.mjs 가 만듭니다)`);
        const w = size.w / (p.density ?? 1), h = size.h / (p.density ?? 1);
        work.objects = [{ ...sprite('thumbnail_', { name: '썸네일 (멈춰 있을 때만 보임)', pictures: [p], scale: Math.max(480 / w, 270 / h) }), source: "on('start', 'thumbnail_', function () { hide(); });\n" }, ...work.objects];
    }
    // `uses: [tilemap(...), ...]`: ready-made lists, constants and objects
    const consts = Object.assign({}, ...(work.uses ?? []).map((u) => u.consts ?? {}), work.consts ?? {});
    const data = Object.assign({}, ...(work.uses ?? []).map((u) => u.data ?? {}), work.data ?? {});
    const files = work.sources ?? ['main.js'];
    // (a space without a single model, only balls, land, quads: the drawing still looks into their lists)
    const space = files.some((f) => fs.existsSync(path.join(dir, f)) && /\bend3\s*\(/.test(fs.readFileSync(path.join(dir, f), 'utf8')));
    const models = work.models || space ? packModels(work.models ?? {}) : null;
    if (models) { Object.assign(data, models.data); Object.assign(consts, models.consts); }
    // objects whose pictures come from views(...): what turnTo of tools/parts/view.js looks up
    const viewed = {};
    for (const o of work.objects) {
        const first = o?.pictures?.findIndex((p) => p.views) ?? -1;
        if (first < 0) continue;
        const v = o.pictures[first].views;
        for (const [k, x] of Object.entries({ VIEW_FIRST: first + 1, VIEW_TURNS: v.turns, VIEW_TILTS: v.tilts, VIEW_LOW: v.low, VIEW_STEP: v.tilts > 1 ? (v.high - v.low) / (v.tilts - 1) : 1 })) viewed[o.id] = (data[k] ??= []).push(x);
    }

    // ---- sources: each is parsed alone first, so that a syntax error names its file and line
    const starts = [];
    let text = '';
    let line = 1;
    for (const f of files) {
        const p = path.join(dir, f);
        if (!fs.existsSync(p)) throw new BuildError(`${f}: 소스 파일이 없습니다`);
        const src = fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n').replace(/^﻿/, '');
        try { acorn.parse(src, { ecmaVersion: 2022, sourceType: 'script' }); } catch (e) {
            wrong.push(`${f}:${e.loc ? e.loc.line + ':' + (e.loc.column + 1) : '?'} 문법 오류: ${e.message.replace(/ \(\d+:\d+\)$/, '')}` + (e.loc ? `\n    ${(src.split('\n')[e.loc.line - 1] ?? '').trim()}` : ''));
        }
        starts.push({ file: f, line });
        text += src + (src.endsWith('\n') ? '' : '\n');
        line = text.split('\n').length;
    }
    for (const u of work.uses ?? []) if (u.source) {
        starts.push({ file: '(work.mjs 의 uses)', line });
        text += u.source + '\n';
        line = text.split('\n').length;
    }
    if (wrong.length) throw new BuildError(wrong.join('\n'));
    const attached = line;           // (what comes from here on is not the work's own code)
    // burst(...), talk(...): their objects and code
    let extra, mine = [], sized = [];       // mine: the objects as the work lists them, sized: those whose code sets their size
    const asides = [];          // [{ node, message }]
    let seenIn = null;
    try {
        const found = scan(text, { ...data, ...consts });
        mine = work.objects.slice();
        const counted = work.asIs ? null : whereItCounts(loose, mine, found, work.scenes);
        if (counted) put('hud', [counted]);
        sized = mine.filter((o) => o?.kind === 'sprite' && !o.source && found.scripts.some((s) => s.ids.includes(o.id) && (s.calls.has('setSize') || s.calls.has('changeSize'))));
        // (a sun of its own under a sky that has one)
        const sun = mine.find((o) => o?.kind === 'sprite' && !o.source && (/^(sun|moon|해|태양|달)$/i.test(o.id) || (o.pictures.length && o.pictures.every((p) => /^(sun|moon)$/.test(p.name)))) && mine.some((b) => b?.scene === o.scene && b.pictures?.some((p) => p.shines)));
        if (sun) warnings.push(`work.mjs: 배경(pic.scene)의 하늘에 해나 달이 이미 있어 '${sun.id}' 와 함께 둘로 보임: 배경에 { sun: false }`);
        // (behind the title: the place where the work happens, when it has a ready-made one)
        const front = mine.find((o) => o?.world !== undefined && o.world !== null), first = (work.scenes ?? [])[0] ?? null;
        const place = front && mine.findLast((o) => o?.kind === 'sprite' && o.pictures[0]?.place && (o.scene ?? first) !== (front.scene ?? first) && (!front.world || o.scene === front.world));
        if (place) front.pictures = [{ ...place.pictures[0] }];
        extra = extrasFor(found, work, { ...data, ...consts });
        // (the box of talk: narrower when it has faces, see talkScene in extras.mjs)
        if (!work.asIs) text = breakTexts(text, found, Object.fromEntries(mine.filter((o) => o?.kind === 'textBox' && o.entity.lineBreak).map((o) => [o.id, [o.entity.width, o.entity.height, o.entity.fontSize]])), [Object.keys(work.people ?? {}).length ? 340 : 424, 58, 16]);
        const had = original ? new Map(work.objects.filter((o) => o && Object.hasOwn(keep.objects, o.id)).map((o) => [o, [...o.sounds]])) : new Map(), heard = new Set([...had.values()].flat().map((s) => s.name));
        asides.push(...extra.asides, ...giveSounds(found, work.objects, { ready: readySound, names: readyNames(), data: { ...data, ...consts } }));
        // (a sound that an object of the file plays although another one has it: so it was made)
        for (const [o, sounds] of had) o.sounds = [...sounds, ...o.sounds.filter((s) => !sounds.includes(s) && !heard.has(s.name))];
        if (!original) turnSideways(found, work.objects);
        const scene1 = (work.scenes ?? ['장면 1'])[0], twice = [...new Map(found.frames.map((n) => [n.loc.start.line, n])).values()];
        if (!work.asIs) put('behind', [...backgroundsBehind(work.objects, found, scene1), ...platesBehind(work.objects, found, scene1)]);
        if (!work.asIs) { centred(mine, found); inWater(mine, scene1); }
        seenIn = found;
        if (twice.length) asides.push({ kind: 'frames', node: twice[0], message: `for (;;) 는 한 바퀴마다 저절로 한 프레임을 쉬므로 그 끝의 nextFrame() 은 빼고 만들었습니다 (${twice.length}곳: 있으면 두 프레임에 한 바퀴)` });
    } catch (e) { throw new BuildError(e.message); }
    if (extra.source || extra.objects.length) {
        const cover = work.objects[0]?.id === 'thumbnail_' ? 1 : 0;         // (stays in front)
        work.objects.splice(cover, 0, ...extra.objects);
        Object.assign(data, extra.data);
        starts.push({ file: '(효과와 말 상자)', line });
        text += extra.source;
        line = text.split('\n').length;
    }
    for (const o of work.objects) if (o?.source) {
        starts.push({ file: `(${o.id} 단추)`, line });
        text += o.source;
        line = text.split('\n').length;
    }
    const whereIs = (n) => { let hit = starts[0]; for (const s of starts) if (s.line <= n) hit = s; return `${hit.file}:${n - hit.line + (hit.at ?? 1)}`; };

    // ---- scenes and objects
    const sceneNames = work.scenes ?? ['장면 1'];
    const scenes = sceneNames.map((name, i) => ({ id: keep?.scenes[name] ?? 'sc' + String(i + 1).padStart(2, '0'), name }));
    const sceneOf = Object.fromEntries(scenes.map((s) => [s.name, s.id]));
    const ids = work.objects.map((o) => o?.id);
    for (const o of work.objects) {
        // pictures of the same name (all rects are called rect) are numbered: rect, rect2 ...
        const taken = new Set();
        o?.pictures?.forEach((p, i) => { let name = p.name; for (let k = 2; taken.has(name); k++) name = p.name + k; taken.add(name); if (name !== p.name) o.pictures[i] = { ...p, name }; });
        if (!o || !o.kind) throw new BuildError('work.mjs: objects 에는 sprite(...) 나 textBox(...) 를 넣습니다');
        if (!/^[\p{L}_][\p{L}\p{N}_]*$/u.test(o.id)) throw new BuildError(`오브젝트 id '${o.id}': 글자, 숫자, _ 만 씁니다 (보이는 이름은 name 에)`);
        if (ids.indexOf(o.id) !== ids.lastIndexOf(o.id)) throw new BuildError(`오브젝트 id '${o.id}' 가 두 번 나옵니다`);
        if (o.scene !== null && !(o.scene in sceneOf)) throw new BuildError(`오브젝트 '${o.id}': 장면 '${o.scene}' 이 scenes 에 없습니다`);
    }

    // ---- compile
    let expanded, count;
    try { ({ src: expanded, count } = expandMacros(text)); } catch (e) { throw new BuildError('매크로: ' + e.message); }
    // FPS: frames a second, unless the work has a name like that itself
    if (!/\b(const|let|function)\s+FPS\b|,\s*FPS\s*=/.test(expanded)) consts.FPS ??= work.speed ?? 60;
    // L.sort(), L = Array(200).fill(0) ...: functions of their own
    const grown = expandLists(expanded, { data, consts });
    expanded = grown.src;
    // functions of tools/parts that the source calls, and lists that data fills without the source declaring them
    const parts = partsFor(expanded, Object.keys(consts));
    if (parts.clash.length) throw new BuildError(`부품이 쓰는 이름과 겹칩니다: ${parts.clash.join(', ')} — 작품의 것을 다른 이름으로 바꿉니다`);
    if (!expanded.endsWith('\n')) expanded += '\n';
    const append = (file, at, code) => { starts.push({ file, line: expanded.split('\n').length, at }); expanded += code + '\n'; };
    for (const c of parts.chunks) append(c.file, c.line, c.text);
    for (const c of grown.chunks) append('리스트 부품', 1, c.trimEnd());
    const lists = Object.keys(data).filter((n) => !new RegExp(`^\\s*(let|const)\\b[^;]*\\b${n}\\s*=`, 'm').test(expanded) && new RegExp(`\\b${n}\\b`).test(expanded));
    if (lists.length) append('data', 1, lists.map((n) => `let ${n} = [];`).join(' '));
    let seq = 0;
    const newId = (c) => { const id = c + (++seq).toString(36).padStart(3, '0'); return original?.used.has(id) ? newId(c) : id; }, pictureIds = {}, soundIds = {};
    for (const o of work.objects) { pictureIds[o.id] = o.pictures.map((p) => keep?.pictures[o.id]?.[p.name] ?? newId('p')); soundIds[o.id] = o.sounds.map((s) => keep?.sounds[o.id]?.[s.name] ?? newId('s')); }
    const tables = makeTables(work.tables, dir, (m) => { throw new BuildError(m); }, keep?.tables);
    const able = pressable(seenIn.ast), bareText = (o) => o.kind === 'textBox' && o.entity.bgColor === 'transparent' && !extra.objects.includes(o) && !buttonUnder(o, work.objects, able, sceneNames[0]);
    const info = Object.fromEntries(work.objects.map((o) => [o.id, { kind: o.kind, text: o.text, clear: bareText(o), scene: o.scene ?? sceneNames[0], first: (o.scene ?? sceneNames[0]) === sceneNames[0], pictures: o.pictures.map((p) => p.name), sounds: o.sounds.map((s) => s.name), soundIds: Object.fromEntries(o.sounds.map((s, i) => [s.name, soundIds[o.id][i]])) }]));
    let prog;
    try {
        prog = compileProgram([expanded], { inner: attached, asIs: !!work.asIs, original, opener: extra.opener, through: extra.through, speed: work.speed ?? 60, blankLists: Object.keys(data).filter((l) => data[l].includes('')), data: { ...data, ...consts }, loose: [...Object.keys(work.range ?? {}), ...(work.shared ?? []), ...(work.realtime ?? [])], consts, objects: ids, scenes: sceneOf, info, tables: tables.known, names: work.names, nameArgs: { ...(models?.nameArgs ?? NO_MODELS), turnTo: { index: 0, names: viewed, what: 'views(...) 그림을 가진 오브젝트' } }, nameOf: (o) => work.objects.find((x) => x.id === o)?.name ?? o, ...(work.options ?? {}) });
    } catch (e) {
        if (!(e instanceof CompileErrors)) throw new BuildError('컴파일: ' + e.message + (process.env.EJS_DEBUG ? '\n' + e.stack : ''));
        const lines = expanded.split('\n');
        const told = e.list.slice(0, TOLD).map((x) => `${whereIs(x.line)} ${x.message}\n    ${short((lines[x.line - 1] ?? '').trim())}`);
        if (e.list.length > TOLD) told.push(`… 그 밖에 ${e.list.length - TOLD}개`);
        throw new BuildError(told.join('\n'));
    }

    if (codeOnly) return prog;
    // ---- data put into lists, variables shown on the stage
    for (const w of prog.warnings) warnings.push(`${whereIs(w.line)} ${w.message}`);
    // (one line for all of them: nothing has to be done)
    const later = prog.later.filter((l) => l.line < attached);
    if (later.length) put('later', [`${whereIs(later[0].line)} 장면이 시작되면 objects 의 앞에 있는 것부터 코드가 돕니다. ${[...new Set(later.map((l) => `'${l.object}'`))].slice(0, 6).join(', ')} 은(는) ${[...new Set(later.flatMap((l) => l.names))].slice(0, 5).join(', ')} 을(를) '${later[0].by}' 이(가) 새로 정하기 전에 쓰게 되어, 한 프레임 늦게 시작하게 만들었습니다`]);
    for (const a of asides) { const text = `${whereIs(a.node.loc?.start.line ?? 1)} ${a.message}`; if (a.kind) put(a.kind, [text]); else warnings.push(text); }
    for (const [name, items] of Object.entries(data)) {
        const v = prog.variables.find((x) => x.variableType === 'list' && (prog.ownNames[x.id] ?? x.name) === name);
        if (!v) { if (work.data && name in work.data) warnings.push(`data.${name}: 코드가 이 리스트를 쓰지 않습니다`); continue; }
        if (!work.asIs && items.some((x) => /^(true|false)$/i.test(String(x)))) throw new BuildError(`data.${name}: true / false 글자는 항목으로 쓸 수 없습니다`);
        v.array = items.map((data, i) => ({ id: `${v.id}_${i}`, data }));
    }
    // (by its name in the source, also where the work shows another one)
    const variable = (name, what) => { const v = prog.variables.find((x) => (prog.ownNames[x.id] ?? x.name) === name); if (!v) throw new BuildError(`${what} ${name}: 그런 변수나 리스트가 없습니다`); return v; };
    for (const name of work.shared ?? []) variable(name, 'shared:').isCloud = true;
    for (const name of work.realtime ?? []) variable(name, 'realtime:').isRealTime = true;       // (as the site keeps it: isCloud is only for `shared`)
    for (const [name, [min, max]] of Object.entries(work.range ?? {})) Object.assign(variable(name, 'range:'), { variableType: 'slide', minValue: min, maxValue: max });
    // (Entry's windows count y downward, the stage and work.mjs upward. The stopwatch and the answer have windows too: show: { timer: { x, y }, answer: { x, y } })
    const windows = [];
    for (const [name, at] of Object.entries(work.show ?? {})) {
        if ((name === 'timer' || name === 'answer') && !prog.variables.some((v) => (prog.ownNames[v.id] ?? v.name) === name)) {
            windows.push({ name: name === 'timer' ? '초시계' : '대답', id: original?.project.variables?.find((v) => v.variableType === name)?.id ?? `w${name}`, visible: at.visible ?? true, value: name === 'timer' ? '0' : 0, variableType: name, isCloud: false, isRealTime: false, cloudDate: false, object: null, x: at.x ?? 0, y: -(at.y ?? 0) });
            continue;
        }
        const v = variable(name, 'show:');
        Object.assign(v, { visible: at.visible ?? true, x: at.x ?? 0, y: -(at.y ?? 0) }, at.width ? { width: at.width } : {}, at.height ? { height: at.height } : {});
    }
    for (const v of prog.variables) {
        if (v.variableType === 'list' && v.array.length > LIST_MAX) (work.asIs ? (m) => warnings.push(m) : (m) => { throw new BuildError(m); })(`리스트 ${v.name}: 항목 ${v.array.length}개 — 엔트리의 리스트는 ${LIST_MAX}개까지입니다 (docs/04-함정.md 의 "리스트 5000칸")`);
    }

    // ---- pictures and sounds
    // the pictures of one object are all as fine: a file next to a drawing is drawn too
    for (const o of work.objects) if (o.pictures.some((p) => p.svg || p.density === DENSITY)) o.pictures.forEach((p, i) => {
        if (p.density === DENSITY || p.svg) return;
        if (p.w === 1 && p.h === 1) { o.pictures[i] = { ...p, density: DENSITY }; return; }
        const buf = p.buf ?? (fs.existsSync(path.join(dir, p.file)) ? fs.readFileSync(path.join(dir, p.file)) : null);
        if (!buf) return;           // (told below)
        const { type, w, h } = imageSize(buf) ?? {};
        if (type) o.pictures[i] = svgPicture(p.w ?? w, p.h ?? h, `<image width="${p.w ?? w}" height="${p.h ?? h}" href="data:${MIME[type]};base64,${buf.toString('base64')}"/>`, { name: p.name });
    });
    try { warnings.push(...await drawSvgs(work.objects.flatMap((o) => o.pictures))); } catch (e) { throw new BuildError(e.message); }
    if (!work.asIs) warnings.push(...standing(mine, seenIn, sceneNames[0]));
    const objects = work.objects.map((o) => {
        const pictures = o.pictures.map((p, n) => {
            let { buf, w, h } = p, type = 'png';
            if (p.file) {
                const fp = path.join(dir, p.file);
                if (!fs.existsSync(fp)) throw new BuildError(`오브젝트 '${o.id}': 그림 파일 ${p.file} 이 없습니다`);
                buf = fs.readFileSync(fp);
                const size = imageSize(buf);
                if (!size) throw new BuildError(`오브젝트 '${o.id}': ${p.file} 은 그림 파일이 아닙니다 (png, jpg, svg)`);
                type = size.type;
                w = p.w ?? size.w;
                h = p.h ?? size.h;
            }
            return { id: pictureIds[o.id][n], name: p.name, buf, w, h, type };
        });
        const sounds = o.sounds.map((s, n) => {
            const fp = path.resolve(dir, s.file);
            if (!fs.existsSync(fp)) throw new BuildError(`오브젝트 '${o.id}': 소리 파일 ${s.file} 이 없습니다`);
            const buf = fs.readFileSync(fp);
            const ext = path.extname(s.file).slice(1).toLowerCase();
            if (ext !== 'wav' && ext !== 'mp3') throw new BuildError(`오브젝트 '${o.id}': 소리는 wav 나 mp3 입니다 (${s.file})`);
            if (ext === 'wav') warnings.push(`오브젝트 '${o.id}': ${s.file} — 엔트리 사이트에서는 wav 가 소리 나지 않을 수 있습니다. mp3 로 바꿔 넣거나 sfx('jump') 같은 키트의 효과음을 씁니다`);
            return { id: soundIds[o.id][n], name: s.name, buf, ext, duration: s.duration ?? ((ext === 'wav' ? wavDuration(buf) : mp3Duration(buf)) || 1) };
        });
        return {
            id: keep?.objects[o.id] ?? o.id, name: o.name, objectType: o.kind === 'textBox' ? 'textBox' : 'sprite', rotateMethod: o.rotateMethod, text: o.text,
            scene: o.scene === null ? scenes[0].id : sceneOf[o.scene], pictures, sounds, entity: finer(o), script: prog.objectScripts[o.id] ?? [], lock: o.lock, selected: o.selected,
        };
    });
    for (const o of objects) if (!o.script.length && o.objectType === 'sprite' && o.pictures.every((p) => p.w === 1 && p.h === 1)) warnings.push(`오브젝트 '${o.id}': 코드도 그림도 없습니다`);

    const file = out ?? path.join(ROOT, 'out', id + '.ent');
    // blocks that are loaded only when a work asks for them (weather, reading aloud …)
    const types = new Set([...prog.functions.map((f) => f.content), ...objects.map((o) => JSON.stringify(o.script))].flatMap((t) => [...t.matchAll(/"type":"(\w+)"/g)].map((m) => m[1])));
    const groups = [...new Set([...types].map((t) => SHAPES[t]?.group).filter(Boolean))], asked = ['weather', 'festival', 'emergencyActionGuidelines', 'disasterAlert'];
    const project = packEnt(file, { original, tables: tables.list, windows, expansionBlocks: groups.filter((g) => asked.includes(g)), aiUtilizeBlocks: groups.filter((g) => !asked.includes(g)), name: work.name ?? id, objects, variables: prog.variables, functions: prog.functions, messages: prog.messages, scenes, speed: work.speed ?? 60 });
    const blocks = prog.functions.reduce((a, f) => a + f.content.split('"type"').length - 1, 0) + objects.reduce((a, o) => a + JSON.stringify(o.script).split('"type"').length - 1, 0);
    const media = new Map(objects.flatMap((o) => [...o.pictures.map((p) => [p.buf, { kind: 'picture', name: `${o.id}/${p.name}`, bytes: p.buf.length }]), ...o.sounds.map((s) => [s.buf.toString('latin1', 0, 4096) + s.buf.length, { kind: 'sound', name: s.name, bytes: s.buf.length }])])), near = nearLimit(sizesOf(project, [...media.values()]));
    if (near) warnings.push(near);
    const stats = { blocks, variables: prog.variables.filter((v) => v.variableType !== 'list').length, lists: prog.variables.filter((v) => v.variableType === 'list').length,
        functions: prog.functions.length, objects: objects.length, macros: count, bytes: fs.statSync(file).size };
    /** the line a block comes from: 'main.js:12  the line' */
    const code = expanded.split('\n');
    const lineOf = (block) => { const n = prog.blockLines[block]; return n ? `${whereIs(n)}  ${short((code[n - 1] ?? '').trim())}` : null; };
    // (what lively.mjs looks at: not what is brought in from elsewhere)
    const watch = work.asIs ? null : toWatch(mine, { ends: extra.ends, scenes: work.scenes, maps: (work.uses ?? []).flatMap((u) => (u.objects ?? []).flat(Infinity).map((o) => o?.id)) });
    // the objects whose own code sets their size: how many pixels of their pictures make one unit of the stage (run.mjs tells when they get too large)
    const drawn = Object.fromEntries(sized.flatMap((o) => { const d = o.pictures[0]?.density; return d > 1 && o.pictures.every((p) => p.density === d) ? [[o.id, d]] : []; }));
    return { id, dir, file, watch, drawn, own: work.objects.filter((o) => o.kind === 'sprite' && !o.source && !o.ready && o.pictures.some((p) => p.own)).map((o) => o.id), themed: !!look().chosen, names: original ? { ...prog.ownNames, $objects: Object.fromEntries(Object.entries(keep.objects).map(([code, id]) => [id, code])) } : prog.ownNames, texts: prog.texts, project, stats, warnings, notes, work, lineOf, ifs: prog.ifs, added: extra.objects.map((o) => o.id), ready: work.objects.filter((o) => o.source || o.ready || /_plate$/.test(o.id)).map((o) => o.id), quiet: [...Object.keys(data), ...prog.hidden.filter((n) => /^임시글?\d+(_|$)/.test(n)), ...prog.linesOfHidden.filter(([, l]) => l >= attached).flatMap(([n, , own]) => [n, own]), ...work.objects.flatMap((o) => [...(o.source ?? '').matchAll(/^let ([^\s=;]+)/gm)].map((m) => m[1])), ...prog.passed, ...parts.names, ...grown.names, ...extra.names, ...Object.keys(extra.data), ...Object.keys(data).filter((n) => /^VIEW_/.test(n)), ...Object.keys(models?.data ?? {}), ...(work.uses ?? []).flatMap((u) => [...Object.keys(u.data ?? {}), ...Object.keys(u.consts ?? {})])] };
}

/** where an object stands and how large it is, for pictures with more pixels than stage units */
function finer(o) {
    const d = o.pictures[0]?.density ?? 1;
    return d === 1 || o.kind === 'textBox' ? o.entity : { ...o.entity, scaleX: o.entity.scaleX / d, scaleY: o.entity.scaleY / d };
}

export function report(err) {
    if (err instanceof BuildError) { const n = err.message.split('\n').filter((l) => !l.startsWith(' ')).length; console.error(`빌드 실패${n > 1 ? ` (${n}곳)` : ''}:\n` + err.message); process.exit(1); }
    throw err;
}

if (process.argv[1] && import.meta.url === url.pathToFileURL(path.resolve(process.argv[1])).href) {
    checkCredit({ quiet: process.argv.includes('--quiet') });
    const args = process.argv.slice(2);
    const oi = args.indexOf('--out');
    try {
        const r = await buildWork(args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--out'), { out: oi >= 0 ? path.resolve(args[oi + 1]) : undefined });
        for (const w of r.warnings) console.log('주의: ' + w);
        for (const n of r.notes) console.log('알림: ' + n.text);
        console.log(`만들었습니다: ${path.relative(process.cwd(), r.file)}  (블록 ${r.stats.blocks}, 변수 ${r.stats.variables}, 리스트 ${r.stats.lists}, 함수 ${r.stats.functions}, 오브젝트 ${r.stats.objects}, ${(r.stats.bytes / 1024).toFixed(1)} KB)`);
    } catch (e) { report(e); }
    await letGo();
    process.exit(0);
}
