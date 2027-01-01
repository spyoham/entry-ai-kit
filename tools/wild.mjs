// An impatient player: presses the keys a work listens to, clicks and drags, all at random, to find what
// stops it. check.mjs does this with every work after its test. The same seed always plays the same.
// Part of the Entry AI kit. Made by spyoham.
import { Run } from './run.mjs';
import { KEYS, known } from './builtins.mjs';
import { SHAPES } from './blocks.mjs';

const parsed = (x) => (typeof x === 'string' ? JSON.parse(x) : x);
const NAMES = new Map(Object.entries(KEYS).map(([k, v]) => [v, k]));
const nameOf = (code) => NAMES.get(code) ?? String.fromCharCode(code).toLowerCase();
const TYPED = ['', '0', '7', '-3', '2.5', 'abc', '가나다', ' ', '1234567890', '정답입니다 그리고 아주 긴 글'];

/** What a project listens to: { keys: [numbers], mouse, clicked: Set of objects with a script for clicks } */
export function listens(project) {
    const keys = new Set(), clicked = new Set();
    let mouse = false;
    const walk = (b, id) => {
        if (Array.isArray(b)) { for (const x of b) walk(x, id); return; }
        if (!b || typeof b !== 'object') return;
        if (b.type === 'is_press_some_key') keys.add(Number(b.params[0]));
        if (b.type === 'when_some_key_pressed') keys.add(Number(b.params[1]));
        if (/^(mouse_click|is_clicked|coordinate_mouse|when_object_click|is_object_clicked)/.test(b.type)) mouse = true;
        if (/^when_object_click/.test(b.type)) clicked.add(id);
        walk(b.params, id);
        walk(b.statements, id);
    };
    for (const o of project.objects) walk(parsed(o.script), o.id);
    for (const f of project.functions) walk(parsed(f.content), null);
    return { keys: [...keys].filter(known), mouse, clicked };
}

/** One play. -> { run, frames, last: what was done last, slow: ms a frame took at its worst } */
export function play(project, { seed, seconds, tessvm, trace = false, heard, names, watch, run = new Run(project, { seed, tessvm, trace, names, watch }), last = [], until = () => false }) {
    const { vm } = run;
    let s = (seed * 7919 + 13) >>> 0;
    const random = () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return ((s >>> 8) & 0xffffff) / 16777216; };
    const pick = (list) => list[Math.floor(random() * list.length)];
    const did = (text) => { last.push(text); if (last.length > 4) last.shift(); };
    const place = () => {
        const seen = vm.targets.filter((t) => t.sceneId === vm.sceneId).flatMap((t) => [t.entity, ...t.clones]).filter((e) => e.visible && Math.abs(e.x) < 240 && Math.abs(e.y) < 135);
        const own = seen.filter((e) => heard.clicked.has(e.target.id));
        const e = random() < 0.7 ? pick(own.length ? own : seen) : null;
        return e ? [Math.round(e.x + (random() - 0.5) * 12), Math.round(e.y + (random() - 0.5) * 12)] : [Math.round(random() * 470 - 235), Math.round(random() * 260 - 130)];
    };
    const end = seconds * vm.fps;
    run.frames(2);
    while (vm.running && vm.frame < end && !until()) {
        if (vm.askToken) { const text = pick(TYPED); did(`"${text}" 라고 대답`); run.answer(text); run.frames(2); continue; }
        const r = random();
        if (heard.keys.length && (r < 0.5 || (!heard.mouse && r < 0.9))) {
            const keys = random() < 0.25 && heard.keys.length > 1 ? [...new Set([pick(heard.keys), pick(heard.keys)])] : [pick(heard.keys)];
            const mash = random() < 0.35, n = mash ? 1 + Math.floor(random() * 2) : 1 + Math.floor(random() * random() * 60);
            did(`${keys.map(nameOf).join('+')} ${mash ? '여러 번' : n + '프레임'}`);
            for (let k = mash ? 2 + Math.floor(random() * 7) : 1; k > 0 && vm.running; k--) {
                for (const c of keys) run.keyDown(c);
                run.frames(n);
                for (const c of keys) run.keyUp(c);
                if (mash) run.frames(1 + Math.floor(random() * 2));
            }
        } else if (heard.mouse && r < 0.9) {
            const [x, y] = place();
            if (random() < 0.25) { const [x2, y2] = place(); did(`(${x}, ${y})에서 (${x2}, ${y2})로 끌기`); run.drag(x, y, x2, y2, 3 + Math.floor(random() * 20)); } else { did(`(${x}, ${y}) 누르기`); run.click(x, y, 1 + Math.floor(random() * 4)); }
            run.frames(1 + Math.floor(random() * 6));
        } else { const n = 5 + Math.floor(random() * 80); did(`${n}프레임 기다리기`); run.frames(n); }
    }
    return { run, last };
}

/**
 * Plays a work again and again for a few seconds of computing. -> { plays, seconds, problems: [text], hints: [text], ran: Set of what ran, entered: Set of the ifs whose inside ran }
 * built: what buildWork gives; load(): the project afresh
 */
export async function wild(built, load, { plays = 5, seconds = 40, patience = 5000 } = {}) {
    const project = await load(), heard = listens(project), tessvm = !!built.work.options?.tessvm;
    const problems = [], hints = [], told = new Set(), ran = new Set(), entered = new Set(), lively = [];
    const began = performance.now();
    let done = 0;
    for (let seed = 1; seed <= plays && (seed === 1 || performance.now() - began < patience); seed++) {
        const o = { seed, seconds, tessvm, heard, names: built.names, watch: built.watch };
        const { run } = play(project, o);
        done++;
        for (const n of run.ran) ran.add(n);
        for (const n of run.entered) entered.add(n);
        lively.push(run.lively?.told);
        if (run.vm.errors.length && !told.has(run.errors[0])) {
            told.add(run.errors[0]);
            const again = play(project, { ...o, trace: true });          // slower, but it knows the line
            const t = again.run;
            problems.push(`${(t.costs.length / t.vm.fps).toFixed(1)}초째, 마지막에 한 일: ${again.last.join(' → ')}\n    ${t.explained(built)[0] ?? run.errors[0]}`);
        }
        for (const m of run.missing) if (!told.has(m)) { told.add(m); problems.push(`없는 소리를 냄 (아무 소리도 안 남): ${m}`); }
        for (const [type] of run.vm.unknown) if (!told.has(type) && !SHAPES[type]?.group) { told.add(type); problems.push(`모르는 블록 ${type}`); }
        const costs = run.costs.slice().sort((a, b) => a - b), usual = costs[Math.floor(costs.length * 0.9)] ?? 0, limit = 1000 / run.vm.fps;
        if (usual > limit * 1.1 && !told.has('slow') && !run.forFaster) { told.add('slow'); hints.push(`마구 눌러 볼 때 느려짐: 한 프레임에 ${Math.round(usual)} ms (한도 ${Math.round(limit)} ms), 많이 쓰는 곳: ${run.costOf.slice().sort((a, b) => b.ms - a.ms).slice(0, 3).map((c) => c.name).join(', ')}`); }
        for (const h of run.stale) if (!told.has(h)) { told.add(h); hints.push(h); }
        for (const id of run.vm.tooManyClones ?? []) if (!told.has('clones ' + id)) { told.add('clones ' + id); hints.push(`마구 눌러 볼 때 오브젝트 ${id}의 복제본이 360개를 넘음`); }
    }
    return { plays: done, seconds, problems, hints, ran, entered, lively };
}
