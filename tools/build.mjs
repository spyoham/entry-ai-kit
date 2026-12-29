// Builds a work: works/<name>/work.mjs + its EJS sources -> out/<name>.ent
//   node tools/build.mjs works/<name> [--out file.ent] [--quiet]
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import * as acorn from 'acorn';
import { compileProgram, CompileErrors } from './ejs.mjs';
import { expandMacros } from './inline.mjs';
import { packEnt } from './pack.mjs';
import { partsFor } from './parts.mjs';
import { expandLists } from './lists.mjs';
import { extrasFor } from './extras.mjs';
import { scan, giveSounds, platesBehind, backgroundsBehind, turnSideways } from './scan.mjs';
import { letGo } from './browser.mjs';
import { pngSize, packModels, readySound, readyNames } from './kit.mjs';
import { drawSvgs, svgPicture, DENSITY } from './svg.mjs';
import { checkCredit, ROOT } from './credit.mjs';

const LIST_MAX = 5000;      // Entry keeps no more items in a list
const SAVE_MAX = 15.5e6;    // the site refuses a work whose project is larger than about 16 MB

export class BuildError extends Error {}
const NO_MODELS = Object.fromEntries(['mesh', 'meshTurned', 'actor', 'actorPose'].map((f) => [f, { index: 0, names: {}, what: '모델' }]));
const TOLD = 12;            // more mistakes than this are counted, not listed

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

/** { file, project, stats, warnings } - throws BuildError with a message that says where */
export async function buildWork(arg, { out } = {}) {
    const dir = workDir(arg);
    const id = path.basename(dir);
    let mod;
    try { mod = await import(url.pathToFileURL(path.join(dir, 'work.mjs')).href + '?t=' + Date.now()); } catch (e) {
        const at = /work\.mjs[^:\n]*:(\d+)/.exec(e.stack ?? '');
        throw new BuildError(`work.mjs${at ? ':' + at[1] : ''} ${e.name}: ${e.message}`);
    }
    // (objects: lists in the list are fine: slider(...) gives several)
    const work = mod.default && Array.isArray(mod.default.objects) ? { ...mod.default, objects: mod.default.objects.flat(Infinity) } : mod.default;
    if (!work || !Array.isArray(work.objects) || !work.objects.length) throw new BuildError('work.mjs: export default { name, sources, objects: [...] } 가 필요합니다');
    const warnings = [];
    const wrong = [];               // all the mistakes found, told together
    // `uses: [tilemap(...), ...]`: ready-made lists, constants and objects
    const consts = Object.assign({}, ...(work.uses ?? []).map((u) => u.consts ?? {}), work.consts ?? {});
    const data = Object.assign({}, ...(work.uses ?? []).map((u) => u.data ?? {}), work.data ?? {});
    const models = work.models ? packModels(work.models) : null;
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
    const files = work.sources ?? ['main.js'];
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
    let extra;
    const asides = [];          // [{ node, message }]
    try {
        const found = scan(text, { ...data, ...consts });
        extra = extrasFor(found, work);
        asides.push(...extra.asides, ...giveSounds(found, work.objects, { ready: readySound, names: readyNames(), data: { ...data, ...consts } }));
        turnSideways(found, work.objects);
        const scene1 = (work.scenes ?? ['장면 1'])[0], twice = [...new Map(found.frames.map((n) => [n.loc.start.line, n])).values()];
        warnings.push(...backgroundsBehind(work.objects, found, scene1), ...platesBehind(work.objects, found, scene1));
        if (twice.length) asides.push({ node: twice[0], message: `for (;;) 는 한 바퀴마다 저절로 한 프레임을 쉬므로 그 끝의 nextFrame() 은 빼고 만들었습니다 (${twice.length}곳: 있으면 두 프레임에 한 바퀴). 고칠 것은 없습니다` });
    } catch (e) { throw new BuildError(e.message); }
    if (extra.source) {
        work.objects = [...extra.objects, ...work.objects];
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
    const scenes = sceneNames.map((name, i) => ({ id: 'sc' + String(i + 1).padStart(2, '0'), name }));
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
    const info = Object.fromEntries(work.objects.map((o) => [o.id, { kind: o.kind, scene: o.scene ?? sceneNames[0], first: (o.scene ?? sceneNames[0]) === sceneNames[0], pictures: o.pictures.map((p) => p.name), sounds: o.sounds.map((s) => s.name) }]));
    let prog;
    try {
        prog = compileProgram([expanded], { speed: work.speed ?? 60, blankLists: Object.keys(data).filter((l) => data[l].includes('')), data: { ...data, ...consts }, consts, objects: ids, scenes: sceneOf, info, nameArgs: { ...(models?.nameArgs ?? NO_MODELS), turnTo: { index: 0, names: viewed, what: 'views(...) 그림을 가진 오브젝트' } }, nameOf: (o) => work.objects.find((x) => x.id === o)?.name ?? o, ...(work.options ?? {}) });
    } catch (e) {
        if (!(e instanceof CompileErrors)) throw new BuildError('컴파일: ' + e.message + (process.env.EJS_DEBUG ? '\n' + e.stack : ''));
        const lines = expanded.split('\n');
        const told = e.list.slice(0, TOLD).map((x) => `${whereIs(x.line)} ${x.message}\n    ${short((lines[x.line - 1] ?? '').trim())}`);
        if (e.list.length > TOLD) told.push(`… 그 밖에 ${e.list.length - TOLD}개`);
        throw new BuildError(told.join('\n'));
    }

    // ---- data put into lists, variables shown on the stage
    for (const w of prog.warnings) warnings.push(`${whereIs(w.line)} ${w.message}`);
    for (const a of asides) warnings.push(`${whereIs(a.node.loc?.start.line ?? 1)} ${a.message}`);
    for (const [name, items] of Object.entries(data)) {
        const v = prog.variables.find((x) => x.variableType === 'list' && x.name === name);
        if (!v) { if (work.data && name in work.data) warnings.push(`data.${name}: 코드가 이 리스트를 쓰지 않습니다`); continue; }
        if (items.some((x) => /^(true|false)$/i.test(String(x)))) throw new BuildError(`data.${name}: true / false 글자는 항목으로 쓸 수 없습니다`);
        v.array = items.map((data, i) => ({ id: `${v.id}_${i}`, data }));
    }
    for (const [name, at] of Object.entries(work.show ?? {})) {
        const v = prog.variables.find((x) => x.name === name);
        if (!v) throw new BuildError(`show.${name}: 그런 변수나 리스트가 없습니다`);
        Object.assign(v, { visible: true, x: at.x ?? 0, y: at.y ?? 0 }, at.width ? { width: at.width } : {}, at.height ? { height: at.height } : {});
    }
    for (const v of prog.variables) {
        if (v.variableType === 'list' && v.array.length > LIST_MAX) throw new BuildError(`리스트 ${v.name}: 항목 ${v.array.length}개 — 엔트리의 리스트는 ${LIST_MAX}개까지입니다 (docs/04-함정.md 의 "리스트 5000칸")`);
    }

    // ---- pictures and sounds
    // the pictures of one object are all as fine: a file next to a drawing is drawn too
    for (const o of work.objects) if (o.pictures.some((p) => p.svg || p.density === DENSITY)) o.pictures.forEach((p, i) => {
        if (p.density === DENSITY || p.svg) return;
        if (p.w === 1 && p.h === 1) { o.pictures[i] = { ...p, density: DENSITY }; return; }
        const buf = p.buf ?? (fs.existsSync(path.join(dir, p.file)) ? fs.readFileSync(path.join(dir, p.file)) : null);
        if (!buf) return;           // (told below)
        const { w, h } = pngSize(buf);
        o.pictures[i] = svgPicture(w, h, `<image width="${w}" height="${h}" href="data:image/png;base64,${buf.toString('base64')}"/>`, { name: p.name });
    });
    try { warnings.push(...await drawSvgs(work.objects.flatMap((o) => o.pictures))); } catch (e) { throw new BuildError(e.message); }
    let seq = 0;
    const objects = work.objects.map((o) => {
        const pictures = o.pictures.map((p) => {
            let { buf, w, h } = p;
            if (p.file) {
                const fp = path.join(dir, p.file);
                if (!fs.existsSync(fp)) throw new BuildError(`오브젝트 '${o.id}': 그림 파일 ${p.file} 이 없습니다`);
                buf = fs.readFileSync(fp);
                try { ({ w, h } = pngSize(buf)); } catch { throw new BuildError(`오브젝트 '${o.id}': ${p.file} 은 PNG 파일이 아닙니다`); }
            }
            return { id: 'p' + (++seq).toString(36).padStart(3, '0'), name: p.name, buf, w, h };
        });
        const sounds = o.sounds.map((s) => {
            const fp = path.resolve(dir, s.file);
            if (!fs.existsSync(fp)) throw new BuildError(`오브젝트 '${o.id}': 소리 파일 ${s.file} 이 없습니다`);
            const buf = fs.readFileSync(fp);
            const ext = path.extname(s.file).slice(1).toLowerCase();
            if (ext !== 'wav' && ext !== 'mp3') throw new BuildError(`오브젝트 '${o.id}': 소리는 wav 나 mp3 입니다 (${s.file})`);
            if (ext === 'wav') warnings.push(`오브젝트 '${o.id}': ${s.file} — 엔트리 사이트에서는 wav 가 소리 나지 않을 수 있습니다. mp3 로 바꿔 넣거나 sfx('jump') 같은 키트의 효과음을 씁니다`);
            return { id: 's' + (++seq).toString(36).padStart(3, '0'), name: s.name, buf, ext, duration: s.duration ?? (ext === 'wav' ? wavDuration(buf) : 0) ?? 1 };
        });
        return {
            id: o.id, name: o.name, objectType: o.kind === 'textBox' ? 'textBox' : 'sprite', rotateMethod: o.rotateMethod, text: o.text,
            scene: o.scene === null ? scenes[0].id : sceneOf[o.scene], pictures, sounds, entity: finer(o), script: prog.objectScripts[o.id] ?? [],
        };
    });
    for (const o of objects) if (!o.script.length && o.objectType === 'sprite' && o.pictures.every((p) => p.w === 1 && p.h === 1)) warnings.push(`오브젝트 '${o.id}': 코드도 그림도 없습니다`);

    const file = out ?? path.join(ROOT, 'out', id + '.ent');
    const project = packEnt(file, { name: work.name ?? id, objects, variables: prog.variables, functions: prog.functions, messages: prog.messages, scenes, speed: work.speed ?? 60 });
    const blocks = prog.functions.reduce((a, f) => a + f.content.split('"type"').length - 1, 0) + objects.reduce((a, o) => a + JSON.stringify(o.script).split('"type"').length - 1, 0);
    const jsonBytes = Buffer.byteLength(JSON.stringify(project));
    if (jsonBytes > SAVE_MAX) warnings.push(`작품 자료가 ${(jsonBytes / 1e6).toFixed(1)} MB 입니다: 엔트리 사이트는 약 16 MB 를 넘는 작품을 저장하지 못합니다`);
    const stats = { blocks, variables: prog.variables.filter((v) => v.variableType !== 'list').length, lists: prog.variables.filter((v) => v.variableType === 'list').length,
        functions: prog.functions.length, objects: objects.length, macros: count, bytes: fs.statSync(file).size };
    /** the line a block comes from: 'main.js:12  the line' */
    const code = expanded.split('\n');
    const lineOf = (block) => { const n = prog.blockLines[block]; return n ? `${whereIs(n)}  ${short((code[n - 1] ?? '').trim())}` : null; };
    return { id, dir, file, project, stats, warnings, work, lineOf, added: extra.objects.map((o) => o.id), quiet: [...prog.hidden.filter((n) => /^임시글?\d+(_|$)/.test(n)), ...prog.linesOfHidden.filter(([, l]) => l >= attached).map(([n]) => n), ...work.objects.flatMap((o) => [...(o.source ?? '').matchAll(/^let ([^\s=;]+)/gm)].map((m) => m[1])), ...prog.passed, ...parts.names, ...grown.names, ...extra.names, ...Object.keys(extra.data), ...Object.keys(data).filter((n) => /^VIEW_/.test(n)), ...Object.keys(models?.data ?? {}), ...(work.uses ?? []).flatMap((u) => [...Object.keys(u.data ?? {}), ...Object.keys(u.consts ?? {})])] };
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
        console.log(`만들었습니다: ${path.relative(process.cwd(), r.file)}  (블록 ${r.stats.blocks}, 변수 ${r.stats.variables}, 리스트 ${r.stats.lists}, 함수 ${r.stats.functions}, 오브젝트 ${r.stats.objects}, ${(r.stats.bytes / 1024).toFixed(1)} KB)`);
    } catch (e) { report(e); }
    await letGo();
    process.exit(0);
}
