// Builds a work and runs it without a screen, then says what happened: errors, variables,
// lists, where every object is. With works/<name>/test.mjs the run is the test's.
//   node tools/check.mjs works/<name> [--frames 180] [--seed 1] [--all]
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import zlib from 'node:zlib';
import { buildWork, BuildError, report } from './build.mjs';
import { checkCredit } from './credit.mjs';
import { readEnt } from './runner/ent.js';
import { Vm } from './runner/runtime.js';
import { pick } from './runner/collide.js';

export const KEYS = { left: 37, up: 38, right: 39, down: 40, space: 32, enter: 13, shift: 16, ctrl: 17, alt: 18, esc: 27, tab: 9, backspace: 8 };
export function keyCode(k) {
    if (typeof k === 'number') return k;
    const s = String(k);
    if (/^\d\d+$/.test(s)) return Number(s);
    if (s.toLowerCase() in KEYS) return KEYS[s.toLowerCase()];
    if (s.length === 1) return s.toUpperCase().charCodeAt(0);
    throw new Error(`모르는 키 '${k}' (left, up, right, down, space, enter, shift, ctrl, alt, esc, tab, backspace, 글자 하나, 또는 키 번호)`);
}

function seeded(seed) {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const round = (v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);
const short = (v, n = 60) => { const s = typeof v === 'string' ? JSON.stringify(v) : String(v); return s.length > n ? s.slice(0, n) + '…' : s; };

export class Run {
    constructor(project, { seed = 1, tessvm = 'auto' } = {}) {
        this.answers = [];
        this.failed = [];
        this.times = [];
        this.vm = new Vm(project, {
            mode: 'entry', clock: 'frame', tessvm, random: seeded(seed), spinLimit: 5000,
            host: { answer: () => (this.answers.length ? this.answers.shift() : undefined), nickname: () => '시험' },
        });
        this.vm.start();
    }
    /** runs n frames (stops early when the work stops) */
    frames(n = 1) {
        for (let i = 0; i < n && this.vm.running; i++) {
            const t0 = performance.now();
            this.vm.tick();
            this.times.push(performance.now() - t0);
        }
        return this;
    }
    seconds(s) { return this.frames(Math.round(s * this.vm.fps)); }
    keyDown(k) { this.vm.keyDown(keyCode(k)); return this; }
    keyUp(k) { this.vm.keyUp(keyCode(k)); return this; }
    /** holds a key for n frames */
    press(k, n = 1) { this.keyDown(k); this.frames(n); return this.keyUp(k); }
    mouse(x, y) { this.vm.mouseMove(x, y); return this; }
    mouseDown(x, y) { if (x !== undefined) this.mouse(x, y); this.vm.mouseDown(pick(this.vm.displayList, this.vm.mouse.x, this.vm.mouse.y)); return this; }
    mouseUp() { this.vm.mouseUp(); return this; }
    /** presses the pointer at (x, y), n frames, lets go */
    click(x, y, n = 1) { this.mouseDown(x, y); this.frames(n); return this.mouseUp(); }
    /** the next thing typed into "ask and wait" */
    answer(text) { this.answers.push(String(text)); return this; }

    _global(name) { const i = this.vm.model.globals.findIndex((v) => v.name === name); if (i < 0) throw new Error(`변수 ${name} 이 없습니다`); return i; }
    get(name) { return this.vm.globalGet[this._global(name)](); }
    set(name, value) { this.vm.globalSet[this._global(name)](value); return this; }
    list(name) { const i = this.vm.model.lists.findIndex((v) => v.name === name); if (i < 0) throw new Error(`리스트 ${name} 이 없습니다`); return this.vm.lists[i]; }
    _entity(e, id) {
        return { id, x: round(e.x), y: round(e.y), visible: e.visible, size: round(e.getSize()), rotation: round(e.rotation), direction: round(e.direction),
            costume: e.picture?.name ?? null, text: e.text, says: e.dialog?.text ?? null, strokes: e.brushLayer?.count ?? 0, fills: e.paintLayer?.count ?? 0, stamps: e.stamps.length };
    }
    /** { x, y, visible, size, rotation, direction, costume, text, says, strokes, fills, stamps, clones: [...] } */
    object(id) {
        const t = this.vm.targetById.get(id);
        if (!t) throw new Error(`오브젝트 ${id} 가 없습니다`);
        return { ...this._entity(t.entity, id), clones: t.clones.map((c) => this._entity(c, id)) };
    }
    get errors() {
        const hint = (m) => (/value (to|from) array/.test(m) ? m + ' (리스트 범위 밖: 없는 번째를 읽거나 바꾸거나 지움)' : /Maximum call stack/.test(m) ? m + ' (재귀가 너무 깊음)' : m || '(엔트리가 멈추는 오류)');
        return this.vm.errors.map((e) => `오브젝트 ${e.target || '?'}: ${hint(e.message)}`);
    }
    get frame() { return this.vm.frame; }
    get running() { return this.vm.running; }
    /** counts as a failure of the check when cond is not true */
    expect(cond, message) { if (!cond) this.failed.push(message ?? '기대와 다름'); return this; }
    log(...a) { console.log('  [test]', ...a); return this; }

    summary({ all = false } = {}) {
        const vm = this.vm;
        const out = [];
        const sorted = this.times.slice().sort((a, b) => a - b);
        const avg = sorted.length ? sorted.reduce((a, b) => a + b, 0) / sorted.length : 0;
        out.push(`실행: ${vm.frame}프레임 (${(vm.frame / vm.fps).toFixed(1)}초), ${vm.running ? '도는 중' : '멈춤'}, 살아 있는 스크립트 ${vm.liveThreads()}개, 프레임당 평균 ${avg.toFixed(2)} ms / 최대 ${(sorted.at(-1) ?? 0).toFixed(1)} ms`);
        if (sorted.length && sorted.at(-1) > 16.7) out.push('  주의: 16.7 ms 를 넘는 프레임이 있습니다. 실제 엔트리는 이 실행기보다 수십 배 느립니다 (docs/06-최적화.md)');
        if (vm.scenes.length > 1) out.push(`장면: ${vm.scenes.find((s) => s.id === vm.sceneId)?.name}`);
        const globals = vm.model.globals.map((v, i) => [v.name, vm.globalGet[i]()]).filter(([n]) => all || !/^h\d+\$/.test(n));
        if (globals.length) out.push('변수: ' + globals.map(([n, v]) => `${n}=${short(round(v), 30)}`).join(', '));
        vm.model.lists.forEach((v, i) => out.push(`리스트 ${v.name}: ${vm.lists[i].length}개` + (vm.lists[i].length ? ` [${vm.lists[i].slice(0, 8).map((x) => short(round(x), 16)).join(', ')}${vm.lists[i].length > 8 ? ', …' : ''}]` : '')));
        out.push('오브젝트 (앞에서 뒤로):');
        for (const t of vm.targets) {
            const o = this.object(t.id);
            const one = (e) => `(${e.x}, ${e.y})${e.visible ? '' : ' 숨김'} 크기 ${e.size}` + (e.costume ? ` 모양 ${e.costume}` : '') + (t.objectType === 'textBox' ? ` 글 ${short(e.text, 50)}` : '') +
                (e.says ? ` 말 ${short(e.says, 30)}` : '') + (e.strokes ? ` 선 ${e.strokes}` : '') + (e.fills ? ` 채우기 ${e.fills}` : '') + (e.stamps ? ` 도장 ${e.stamps}` : '');
            out.push(`  ${t.id}${t.name !== t.id ? ' (' + t.name + ')' : ''}${t.sceneId !== vm.sceneId ? ' [다른 장면]' : ''}: ${one(o)}` + (o.clones.length ? `, 복제본 ${o.clones.length}개` : ''));
            o.clones.slice(0, all ? 400 : 3).forEach((c, i) => out.push(`    복제본 ${i + 1}: ${one(c)}`));
            if (!all && o.clones.length > 3) out.push(`    … (${o.clones.length - 3}개 더, --all 로 모두 봄)`);
        }
        return out.join('\n');
    }
}

export async function loadEnt(file) {
    return (await readEnt(new Uint8Array(fs.readFileSync(file)), (b) => new Uint8Array(zlib.gunzipSync(b)))).project;
}

if (process.argv[1] && import.meta.url === url.pathToFileURL(path.resolve(process.argv[1])).href) {
    checkCredit();
    const args = process.argv.slice(2);
    const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
    const target = args.find((a, i) => !a.startsWith('--') && !['--frames', '--seed'].includes(args[i - 1]));
    let built;
    try { built = await buildWork(target); } catch (e) { report(e); }
    for (const w of built.warnings) console.log('주의: ' + w);
    console.log(`빌드: ${path.relative(process.cwd(), built.file)} (블록 ${built.stats.blocks}, 변수 ${built.stats.variables}, 리스트 ${built.stats.lists}, 함수 ${built.stats.functions}, ${(built.stats.bytes / 1024).toFixed(1)} KB)`);
    const project = await loadEnt(built.file);
    let run;
    try { run = new Run(project, { seed: Number(opt('seed', 1)), tessvm: built.work.options?.tessvm ? true : false }); } catch (e) {
        console.error('실행 준비 실패: ' + (e.stack || e.message));
        process.exit(1);
    }
    const testFile = path.join(built.dir, 'test.mjs');
    let testError = null;
    if (fs.existsSync(testFile)) {
        console.log('시험: ' + path.relative(process.cwd(), testFile));
        try { await (await import(url.pathToFileURL(testFile).href)).default(run); } catch (e) { testError = e; }
    } else run.frames(Number(opt('frames', 180)));
    console.log(run.summary({ all: args.includes('--all') }));
    const unknown = [...new Set(run.vm.unknown.map(([t]) => t))];
    let bad = false;
    if (unknown.length) { bad = true; console.log('실행기가 모르는 블록: ' + unknown.join(', ')); }
    if (run.errors.length) { bad = true; console.log('작품 오류 (엔트리에서는 작품이 멈춥니다):'); for (const e of run.errors) console.log('  ' + e); }
    if (testError) { bad = true; console.log('시험이 중단됨: ' + (testError.stack || testError.message)); }
    if (run.failed.length) { bad = true; console.log('시험 실패:'); for (const f of run.failed) console.log('  ' + f); }
    console.log(bad ? '결과: 실패' : '결과: 통과' + (fs.existsSync(testFile) ? '' : ' (오류 없이 돌았습니다. 동작까지 확인하려면 test.mjs 를 씁니다)'));
    process.exit(bad ? 1 : 0);
}
