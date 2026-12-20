// Builds a work: works/<name>/work.mjs + its EJS sources -> out/<name>.ent
//   node tools/build.mjs works/<name> [--out file.ent] [--quiet]
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import * as acorn from 'acorn';
import { compileProgram } from './ejs.mjs';
import { expandMacros } from './inline.mjs';
import { packEnt } from './pack.mjs';
import { pngSize } from './kit.mjs';
import { checkCredit, ROOT } from './credit.mjs';

const LIST_MAX = 5000;      // Entry keeps no more items in a list
const SAVE_MAX = 15.5e6;    // the site refuses a work whose project is larger than about 16 MB

export class BuildError extends Error {}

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
    const mod = await import(url.pathToFileURL(path.join(dir, 'work.mjs')).href + '?t=' + Date.now());
    const work = mod.default;
    if (!work || !Array.isArray(work.objects) || !work.objects.length) throw new BuildError('work.mjs: export default { name, sources, objects: [...] } 가 필요합니다');
    const warnings = [];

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
            throw new BuildError(`${f}:${e.loc ? e.loc.line + ':' + (e.loc.column + 1) : '?'} 문법 오류: ${e.message.replace(/ \(\d+:\d+\)$/, '')}`);
        }
        starts.push({ file: f, line });
        text += src + (src.endsWith('\n') ? '' : '\n');
        line = text.split('\n').length;
    }
    const whereIs = (n) => { let hit = starts[0]; for (const s of starts) if (s.line <= n) hit = s; return `${hit.file}:${n - hit.line + 1}`; };

    // ---- scenes and objects
    const sceneNames = work.scenes ?? ['장면 1'];
    const scenes = sceneNames.map((name, i) => ({ id: 'sc' + String(i + 1).padStart(2, '0'), name }));
    const sceneOf = Object.fromEntries(scenes.map((s) => [s.name, s.id]));
    const ids = work.objects.map((o) => o.id);
    for (const o of work.objects) {
        if (!o || !o.kind) throw new BuildError('work.mjs: objects 에는 sprite(...) 나 textBox(...) 를 넣습니다');
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(o.id)) throw new BuildError(`오브젝트 id '${o.id}': 영문자, 숫자, _ 만 씁니다 (보이는 이름은 name 에)`);
        if (ids.indexOf(o.id) !== ids.lastIndexOf(o.id)) throw new BuildError(`오브젝트 id '${o.id}' 가 두 번 나옵니다`);
        if (o.scene !== null && !(o.scene in sceneOf)) throw new BuildError(`오브젝트 '${o.id}': 장면 '${o.scene}' 이 scenes 에 없습니다`);
    }

    // ---- compile
    let expanded, count;
    try { ({ src: expanded, count } = expandMacros(text)); } catch (e) { throw new BuildError('매크로: ' + e.message); }
    let prog;
    try {
        prog = compileProgram([expanded], { consts: work.consts ?? {}, objects: ids, scenes: sceneOf, ...(work.options ?? {}) });
    } catch (e) {
        const m = /\(line (\d+)\)$/.exec(e.message);
        if (!m) throw new BuildError('컴파일: ' + e.message);
        const n = Number(m[1]);
        const msg = e.message.replace(/ \(line \d+\)$/, '');
        if (count === 0) throw new BuildError(`${whereIs(n)} ${msg}\n    ${(expanded.split('\n')[n - 1] ?? '').trim()}`);
        const dump = path.join(ROOT, 'out', id + '.expanded.js');
        fs.mkdirSync(path.dirname(dump), { recursive: true });
        fs.writeFileSync(dump, expanded);
        throw new BuildError(`${msg}\n    매크로를 펼친 소스 ${path.relative(ROOT, dump)} 의 ${n}번째 줄: ${(expanded.split('\n')[n - 1] ?? '').trim()}`);
    }

    // ---- data put into lists, variables shown on the stage
    for (const [name, items] of Object.entries(work.data ?? {})) {
        const v = prog.variables.find((x) => x.variableType === 'list' && x.name === name);
        if (!v) throw new BuildError(`data.${name}: 소스에 \`let ${name} = [];\` 가 없습니다`);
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
            const fp = path.join(dir, s.file);
            if (!fs.existsSync(fp)) throw new BuildError(`오브젝트 '${o.id}': 소리 파일 ${s.file} 이 없습니다`);
            const buf = fs.readFileSync(fp);
            const ext = path.extname(s.file).slice(1).toLowerCase();
            if (ext !== 'wav' && ext !== 'mp3') throw new BuildError(`오브젝트 '${o.id}': 소리는 wav 나 mp3 입니다 (${s.file})`);
            return { id: 's' + (++seq).toString(36).padStart(3, '0'), name: s.name, buf, ext, duration: s.duration ?? (ext === 'wav' ? wavDuration(buf) : 0) ?? 1 };
        });
        const names = pictures.map((p) => p.name);
        if (new Set(names).size !== names.length) throw new BuildError(`오브젝트 '${o.id}': 그림 이름이 겹칩니다 (${names.join(', ')}) — pic.…({ name }) 으로 이름을 줍니다`);
        return {
            id: o.id, name: o.name, objectType: o.kind === 'textBox' ? 'textBox' : 'sprite', rotateMethod: o.rotateMethod, text: o.text,
            scene: o.scene === null ? scenes[0].id : sceneOf[o.scene], pictures, sounds, entity: o.entity, script: prog.objectScripts[o.id] ?? [],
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
    return { id, dir, file, project, stats, warnings, work };
}

export function report(err) {
    if (err instanceof BuildError) { console.error('빌드 실패: ' + err.message); process.exit(1); }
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
}
