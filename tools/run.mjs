// Runs a work with a clock that counts frames: the same seed gives the same run, in Node and in a browser.
// test.mjs of a work gets a Run as `t` (docs/05-확인하기.md).
// Part of the Entry AI kit. Made by spyoham.
import { Vm } from './runner/runtime.js';
import { pick } from './runner/collide.js';
import { keyCode } from './builtins.mjs';
import { withCounter, COUNTER, SCALE } from './cost.mjs';
import { search, actionsOf } from './solve.mjs';

function seeded(seed) {
    let s = seed >>> 0;
    const next = () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    next.again = () => { s = seed >>> 0; };
    return next;
}

const round = (v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);
const short = (v, n = 60) => { const s = typeof v === 'string' ? JSON.stringify(v) : String(v); return s.length > n ? s.slice(0, n) + '…' : s; };

export class Run {
    /**
     * start: false makes it ready only (the pictures have to be loaded first: begin() starts it).
     * plays: what solve() found in an earlier run; searching: false only repeats them
     */
    constructor(project, { seed = 1, tessvm = 'auto', host = {}, start = true, plays = [], searching = true } = {}) {
        this.plays = plays;
        this.searching = searching;
        this.solved = [];               // what solve() found, for the next run
        this.did = [];                  // everything done to the work so far
        this.held = [];                 // keys solve() holds
        this.random = seeded(seed);
        this.places = new Map();
        this.shots = 0;
        this.onFrame = null;            // after every frame
        this.onShot = null;             // (name): takes a picture of the stage
        this.answers = [];
        this.failed = [];
        this.seen = new Map();          // what look() found: what -> where
        this.times = [];
        this.costs = [];                // what every frame would take in the real Entry, about, in ms
        const counted = withCounter(project);
        this.vm = new Vm(counted.project, {
            mode: 'entry', clock: 'frame', tessvm, random: this.random, spinLimit: 5000,
            host: { ...host, answer: () => (this.answers.length ? this.answers.shift() : undefined), nickname: () => '시험' },
        });
        const at = counted.names.map((name, i) => ({ name, i: this.vm.model.globals.findIndex((v) => v.name === COUNTER + i), ms: 0 }));
        this.costOf = at;
        this._cost = () => { let sum = 0; for (const c of at) { const ms = (this.vm.globalGet[c.i]() / 10000) * SCALE; if (ms) { c.ms += ms; sum += ms; this.vm.globalSet[c.i](0); } } return sum; };
        if (start) this.begin();
    }
    begin() { this.vm.start(); return this; }
    /** a picture of the stage as it is now, for the sheet out/<name>.png (none without a browser) */
    shot(name = `${this.vm.frame}프레임`) { this.shots++; this.onShot?.(String(name)); return this; }
    /** looks for texts that do not fit: only where they can be measured (in a browser). name: the picture */
    look(name) {
        const box = (e) => { const w = e.width * Math.abs(e.scaleX), h = e.height * Math.abs(e.scaleY); const left = e.x - (e.lineBreak || e.textAlign === 0 ? w / 2 : e.textAlign === 1 ? 0 : w); return { e, left, right: left + w, top: e.y + h / 2, bottom: e.y - h / 2, w, h }; };
        const note = (key, text) => { if (!this.seen.has(key)) this.seen.set(key, `${text} (그림 "${name}")`); };
        const boxes = this.vm.displayList.filter((e) => e.kind === 'entity' && e.type === 'textBox' && !e.isClone && e.visible && String(e.text).trim() && !(e.rotation % 360)).map(box);
        for (const b of boxes) {
            const id = b.e.target.id;
            const out = Math.max(-240 - b.left, b.right - 240, -135 - b.bottom, b.top - 135);
            if (b.w > 482) note(id, `글상자 ${id}: 글이 무대보다 넓어 잘림 (너비 ${Math.round(b.w)}, 무대 480) ${short(b.e.text, 30)}`);
            else if (out > 3 && out < Math.min(b.w, b.h * 3)) note(id, `글상자 ${id}: 글이 무대 밖으로 ${Math.round(out)}만큼 나감 ${short(b.e.text, 30)}`);
        }
        // front to back: a box with a background may cover what is behind it on purpose
        boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
            const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const h = Math.min(a.top, b.top) - Math.max(a.bottom, b.bottom);
            if (w > 4 && h > 0.3 * Math.min(a.h, b.h) && !/^#/.test(a.e.bgColor) && !/^#/.test(b.e.bgColor)) note(a.e.target.id + b.e.target.id, `글상자 ${a.e.target.id}와 ${b.e.target.id}의 글이 겹침`);
        }));
        return this;
    }
    /** what to look at, besides mistakes */
    get hints() { return [...this.solved.flatMap((p, i) => (p.note ? [`${i + 1}번째 t.solve: ${p.note}`] : [])), ...this.seen.values(), ...[...(this.vm.tooManyClones ?? [])].map((id) => `오브젝트 ${id}: 복제본이 360개를 넘어 더 만들어지지 않음 (deleteClone 을 빠뜨렸는지 봅니다)`)]; }
    /** runs n frames (stops early when the work stops) */
    frames(n = 1) {
        if (this.did.at(-1)?.[0] === 'tick') this.did.at(-1)[1] += n; else this.did.push(['tick', n]);
        for (let i = 0; i < n && this.vm.running; i++) {
            const t0 = performance.now();
            this.vm.tick();
            this.times.push(performance.now() - t0);
            this.costs.push(this._cost());
            this.onFrame?.();
        }
        return this;
    }
    seconds(s) { return this.frames(Math.round(s * this.vm.fps)); }
    keyDown(k) { this._do(['keyDown', keyCode(k)]); return this; }
    keyUp(k) { this._do(['keyUp', keyCode(k)]); return this; }
    /** holds a key for n frames */
    press(k, n = 1) { this.keyDown(k); this.frames(n); return this.keyUp(k); }
    mouse(x, y) { this._do(['mouse', x, y]); return this; }
    mouseDown(x, y) { if (x !== undefined) this.mouse(x, y); this._do(['mouseDown']); return this; }
    mouseUp() { this._do(['mouseUp']); return this; }
    /** drags from one place to another in n frames, then lets go */
    drag(x1, y1, x2, y2, n = 20) { this.mouseDown(x1, y1); this.frames(1); for (let k = 1; k <= n; k++) { this.mouse(x1 + ((x2 - x1) * k) / n, y1 + ((y2 - y1) * k) / n); this.frames(1); } return this.mouseUp(); }
    /** presses the pointer at (x, y), n frames, lets go */
    click(x, y, n = 1) { this.mouseDown(x, y); this.frames(n); return this.mouseUp(); }
    /** the next thing typed into "ask and wait" */
    answer(text) { this._do(['answer', String(text)]); return this; }

    /** does one thing to the work; note: false when it is only done again */
    _do(what, note = true) {
        const { vm } = this, [name, a, b] = what;
        if (note) this.did.push(what);
        if (name === 'tick') { for (let i = 0; i < a && vm.running; i++) vm.tick(); } else if (name === 'keyDown') vm.keyDown(a); else if (name === 'keyUp') vm.keyUp(a);
        else if (name === 'mouse') vm.mouseMove(a, b); else if (name === 'mouseDown') vm.mouseDown(pick(vm.displayList, vm.mouse.x, vm.mouse.y)); else if (name === 'mouseUp') vm.mouseUp();
        else if (name === 'answer') this.answers.push(a); else if (name === 'set') vm.globalSet[a](b);
    }
    /** the work from its beginning, everything that was done, then a play: as fast as it goes */
    back(play, actions) {
        const { vm } = this;
        vm.running = false;
        vm.pending = null;
        vm.errors.length = 0;
        this.answers.length = 0;
        this.held = [];
        this.random.again();
        vm.reset();
        vm.mouse.x = vm.mouse.y = 0;
        vm.start();
        for (const what of this.did) this._do(what, false);
        for (const [a, n] of play) { this.hold(actions[a]); for (let i = 0; i < n && vm.running; i++) vm.tick(); }
        for (const c of this.costOf) vm.globalSet[c.i](0);
    }
    /** holds exactly these keys */
    hold(keys) {
        for (const k of this.held) if (!keys.includes(k)) this.vm.keyUp(k);
        for (const k of keys) if (!this.held.includes(k)) this.vm.keyDown(k);
        this.held = keys;
    }
    /** plays what solve() found, as a person would */
    play(play, actions) {
        let held = [];
        for (const [a, n] of play) {
            for (const k of held) if (!actions[a].includes(k)) this.keyUp(k);
            for (const k of actions[a]) if (!held.includes(k)) this.keyDown(k);
            held = actions[a];
            this.frames(n);
        }
        for (const k of held) this.keyUp(k);
    }
    /**
     * Can a player do it from here? Tries keys thousands of times until goal() is true; true when a way was found (the
     * work is then at the goal), else false (at the furthest place). { keys: ['left', ['right', 'space']], goal: () => ..,
     * lost: () => .. (that try is over), progress: () => number (more is nearer), who: 'player' (or where: () => [x, y]), seconds: 40 of play }
     */
    solve(o) {
        const actions = actionsOf(o.keys ?? []);
        const known = this.plays[this.solved.length];
        if (!this.searching) {
            if (known) this.play(known.play, actions);
            this.solved.push(known ?? {});
            return !!known?.ok && !!o.goal(this);
        }
        let r = null;
        if (known?.ok) {
            this.back(known.play, actions);
            if (this.vm.running && o.goal(this)) r = known;
            this.hold([]);
            this.back([], actions);
        }
        if (!r) try { r = search(this, o); } catch (e) { r = { ok: false, play: [], tries: 0, note: e.message }; }
        this.back([], actions);
        this.play(r.play, actions);
        this.solved.push(r);
        return r.ok;
    }

    _global(name) {
        if (this.places.has(name)) return this.places.get(name);
        const i = this.vm.model.globals.findIndex((v) => v.name === name);
        if (i < 0) throw new Error(`전역 변수 ${name} 이 없습니다 (있는 것: ${this.vm.model.globals.map((v) => v.name).filter((n) => !/^임시\d+$/.test(n)).slice(0, 30).join(', ')})` + (this.vm.targets.some((t) => t.model.locals.some((l) => l.name === name)) ? ': 오브젝트 변수입니다. t.object(id).vars 로 읽습니다' : ''));
        this.places.set(name, i);
        return i;
    }
    get(name) { return this.vm.globalGet[this._global(name)](); }
    set(name, value) { this._do(['set', this._global(name), value]); return this; }
    list(name) { const i = this.vm.model.lists.findIndex((v) => v.name === name); if (i < 0) throw new Error(`리스트 ${name} 이 없습니다`); return this.vm.lists[i].map((v) => (typeof v === 'string' && v !== '' && String(Number(v)) === v ? Number(v) : v)); }
    /** the variables of the object itself (rock$y -> y) */
    _vars(e) { return Object.fromEntries(e.target.model.locals.map((l, i) => [l.name.replace(/^[^$]+\$/, ''), e.v?.[i]])); }
    _entity(e, id) {
        return { id, x: round(e.x), y: round(e.y), visible: e.visible, size: round(e.getSize()), rotation: round(e.rotation), direction: round(e.direction),
            costume: e.picture?.name ?? null, text: e.text, says: e.dialog?.text ?? null, strokes: e.brushLayer?.count ?? 0, fills: e.paintLayer?.count ?? 0, stamps: e.stamps.length, vars: this._vars(e) };
    }
    /** { x, y, visible, size, rotation, direction, costume, text, says, strokes, fills, stamps, clones: [...] } */
    object(id) {
        const t = this.vm.targetById.get(id);
        if (!t) throw new Error(`오브젝트 ${id} 가 없습니다 (${this.vm.targets.map((x) => x.id).join(', ')})`);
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

    /** quiet: names of variables and lists that are not the work's own (parts, models, hidden ones) */
    summary({ all = false, quiet = [] } = {}) {
        const skip = new Set(all ? [] : quiet);
        for (const v of this.vm.model.globals) if (v.name.startsWith(COUNTER)) skip.add(v.name);
        const vm = this.vm;
        const out = [];
        const sorted = this.costs.slice().sort((a, b) => a - b);
        const usual = sorted[Math.floor(sorted.length * 0.9)] ?? 0;
        const ms = (v) => (v < 10 ? v.toFixed(1) : v.toFixed(0));
        out.push(`실행: ${vm.frame}프레임 (${(vm.frame / vm.fps).toFixed(1)}초), ${vm.running ? '도는 중' : '멈춤'}, 살아 있는 스크립트 ${vm.liveThreads()}개`);
        const limit = 1000 / vm.fps;
        out.push(`실제 엔트리에서의 어림: 한 프레임에 보통 ${ms(usual)} ms, 가장 무거울 때 ${ms(sorted.at(-1) ?? 0)} ms (한도 ${ms(limit)} ms)` + (usual > limit * 0.8 ? ` → 초당 ${Math.max(1, Math.round(1000 / Math.max(limit, usual * 1.1)))}프레임쯤으로 느립니다. AGENTS.md 의 "Speed" 대로 줄입니다` : ''));
        const total = this.costOf.reduce((s, c) => s + c.ms, 0);
        if (all || usual > limit * 0.8) out.push('  많이 쓰는 곳: ' + this.costOf.filter((c) => c.ms > total * 0.02).sort((a, b) => b.ms - a.ms).slice(0, all ? 20 : 6).map((c) => `${c.name} ${Math.round((c.ms / total) * 100)}%`).join(', '));
        if (vm.scenes.length > 1) out.push(`장면: ${vm.scenes.find((s) => s.id === vm.sceneId)?.name}`);
        const globals = vm.model.globals.map((v, i) => [v.name, vm.globalGet[i]()]).filter(([n]) => !skip.has(n));
        if (globals.length) out.push('변수: ' + globals.map(([n, v]) => `${n}=${short(round(v), 30)}`).join(', '));
        vm.model.lists.forEach((v, i) => skip.has(v.name) || out.push(`리스트 ${v.name}: ${vm.lists[i].length}개` + (vm.lists[i].length ? ` [${vm.lists[i].slice(0, 8).map((x) => short(round(x), 16)).join(', ')}${vm.lists[i].length > 8 ? ', …' : ''}]` : '')));
        out.push('오브젝트 (앞에서 뒤로):');
        const most = all ? Infinity : 24;
        if (vm.targets.length > most) out.push(`  (${vm.targets.length}개 가운데 ${most}개, --all 로 모두 봄)`);
        for (const t of vm.targets.slice(0, most)) {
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
