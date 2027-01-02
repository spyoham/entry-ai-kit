// What tools/entry.mjs does inside the editor of playentry.org: loads the work, runs test.mjs on the real
// engine with the methods of tools/run.mjs (Run), and measures the speed.
// Part of the Entry AI kit. Made by spyoham.
import { keyCode } from './builtins.mjs';
import { STEPS, moment, BEGINS, judge, untrue } from './steps.js';
import { Samples } from './samples.mjs';
import { EXP } from './runner/expdata.js';
import { whole } from './lines.mjs';

const E = window.Entry;
const K = window.__clock;
const wait = (ms) => new Promise((r) => K.real.setTimeout.call(window, r, ms));
const round = (v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);
const errors = [];

function countBlocks(project) {
    const types = new Map();
    let all = 0;
    (function go(x) {
        if (Array.isArray(x)) { x.forEach(go); return; }
        if (!x || typeof x !== 'object') return;
        if (typeof x.type === 'string' && Array.isArray(x.params)) { types.set(x.type, (types.get(x.type) ?? 0) + 1); if (x.statements || !/^(number|text|get_variable|True|False)$/.test(x.type)) all++; }
        for (const k in x) if (typeof x[k] === 'object') go(x[k]);
    })([...project.objects.map((o) => (typeof o.script === 'string' ? JSON.parse(o.script) : o.script)), ...project.functions.map((f) => (typeof f.content === 'string' ? JSON.parse(f.content) : f.content))]);
    return { types, all };
}

/** the made-up answers of the server (t.server), the same as in the check */
const samples = new Samples(EXP.weather.areas, () => new Date());
window.__answers = (address) => {
    const u = new URL(address, location.href);
    if (!u.pathname.startsWith('/api/expansionBlock/')) return null;
    return (async () => { const said = samples.fetch(u.pathname, Object.fromEntries(u.searchParams)); return { ok: true, status: 200, json: async () => said }; })();
};
// Promises do not come while a test holds the clock: a block that gives one waits (held back in `waits`) until the test lets go for a moment
const waits = [];
function heldBack(types) {
    for (const type of types) {
        const b = E.block[type], f = b?.func;
        if (!f || f.held) continue;
        b.func = function (...a) { const r = f.apply(this, a); return K.held && typeof r?.then === 'function' ? new Promise((ok, no) => waits.push(() => r.then(ok, no))) : r; };
        b.func.held = true;
    }
    // nothing is read aloud, but it takes its time
    const wait = E.block.wait_second.func;
    if (E.block.read_text) E.block.read_text.func = (sprite, script) => { const said = script.getStringValue('TEXT', script); return said.then ? said.then(() => script.callReturn()) : script.callReturn(); };
    if (E.block.read_text_wait_with_block) E.block.read_text_wait_with_block.func = function (sprite, script) { if (!script.isPlay && !script.timeFlag) { const long = Samples.spoken(script.getStringValue('TEXT', script)) * (E.FPS || 60) / 60; script.getNumberValue = () => long; } return wait.call(this, sprite, script); };
}

/** played: for a person, so that what asks the site's servers really asks them */
export async function load(project, played = false) {
    const problems = [];
    const before = countBlocks(project);
    if (!played) heldBack(before.types.keys());
    for (const t of before.types.keys()) if (!E.block[t] && !/^func_|^(string|boolean)Param_/.test(t)) problems.push(`엔트리에 없는 블록: ${t}`);
    const stop = E.Utils.stopProjectWithToast;
    E.Utils.stopProjectWithToast = function (scope, message, error) {
        const owner = scope?.entity?.parent?.id ?? scope?.block?.getCode?.()?.object?.id ?? '?';
        errors.push(`오브젝트 ${owner}: ${error?.message || message}`);
        return stop.apply(this, arguments);
    };
    if (!E.engine.isState('stop')) await E.engine.toggleStop();
    E.clearProject();
    await E.loadProject(structuredClone(project));
    for (let i = 0; i < 100; i++) {
        await wait(100);
        if (E.container.getAllObjects().every((o) => o.pictures.length === 0 || o.entity.object)) break;
    }
    await wait(800);
    const after = countBlocks(E.exportProject());
    if (after.all < before.all) problems.push(`블록 ${before.all}개 가운데 ${after.all}개만 불러와짐`);
    if (E.container.getAllObjects().length !== project.objects.length) problems.push(`오브젝트 ${project.objects.length}개 가운데 ${E.container.getAllObjects().length}개만 불러와짐`);
    return { problems, objects: E.container.getAllObjects().length, blocks: after.all };
}

const canvas = () => document.getElementById('entryCanvas');
/** the veils out of which new scenes come: the test clicks through them, and they are not in the pictures (as in tools/run.mjs, sheet.html) */
// (a work that was brought in keeps the ids of its file: name in the code -> id)
let ids = new Map();
const objectOf = (id) => E.container.getObject(ids.get(id) ?? id);
const veils = () => E.container.getAllObjects().filter((o) => /^veil\d+_$/.test(o.id)).map((o) => o.entity.object).filter(Boolean);
function picture() {
    const on = veils().filter((v) => v.visible);
    for (const v of on) v.visible = false;
    try { return photo(); } finally { for (const v of on) v.visible = true; }
}
function photo() {
    E.stage.updateForce();
    const c = canvas();
    const small = document.createElement('canvas');
    small.width = 960;
    small.height = 540;
    small.getContext('2d').drawImage(c, 0, 0, 960, 540);
    return small.toDataURL('image/png');
}
function pointer(type, x, y) {
    const c = canvas();
    const r = c.getBoundingClientRect();
    const at = { bubbles: true, cancelable: true, view: window, clientX: r.left + ((x + 240) / 480) * r.width, clientY: r.top + ((135 - y) / 270) * r.height, button: 0, buttons: type === 'up' ? 0 : 1, which: 1, pointerId: 1, pointerType: 'mouse', isPrimary: true };
    c.dispatchEvent(new PointerEvent('pointer' + type, at));
    c.dispatchEvent(new MouseEvent('mouse' + type, at));
    // (an event holds whole pixels of the page only, and the stage is small here: Entry's mouse would be up to 1.4 beside the place)
    if (E.stage.mouseCoordinate) E.stage.mouseCoordinate = { x: Math.max(-240, Math.min(240, x)).toFixed(1), y: Math.max(-135, Math.min(135, y)).toFixed(1) };
}
function press(type, code) {
    // Entry goes by the name of the key ('ArrowLeft'), with 'Digit', 'Numpad' and the side of Shift taken off
    const name = Object.entries(E.KeyboardCode.codeToKeyCode).find(([, c]) => c === code)?.[0] ?? '';
    const e = new KeyboardEvent(type, { bubbles: true, cancelable: true, code: /^\d$/.test(name) ? 'Digit' + name : name });
    Object.defineProperty(e, 'keyCode', { get: () => code });
    Object.defineProperty(e, 'which', { get: () => code });
    document.dispatchEvent(e);
}

/** The Run of tools/run.mjs, on the real engine. */
/** Entry keeps "3" and 3 alike: a text that is exactly a number is given as that number (as tools/run.mjs does) */
const plain = (v) => (typeof v === 'string' && v !== '' && String(Number(v)) === v ? Number(v) : v);

// t.restart(): the engine can only be stopped between two calls of the test. So the test is run again from its
// beginning, and what it did before gives what it gave the first time, without doing it. The same when the work
// itself asks for a new start (restart()): the frames that were still to come go on after it.
const AGAIN = new Error('t.restart');
// The same way the test lets go when a block waits for a promise: what it did is not done again, only the promise comes in between.
const SETTLE = new Error('waiting');
function repeatable(run) {
    const SELF = {}, log = [];
    let at = 0, depth = 0;
    const keep = (r) => { log.push(r === run ? SELF : r); at = log.length; };
    const t = new Proxy(run, { get(_, k) {
        const v = run[k];
        const known = () => { const r = log[at++]; return r === SELF ? t : r; };
        if (typeof v !== 'function') { if (depth) return v; if (at < log.length) return known(); keep(v); return v; }
        return (...a) => {
            if (depth) return v.apply(run, a);
            if (at < log.length) return known();
            if (k === 'restart') { log.push(SELF); run.seed = a[0]; throw AGAIN; }
            depth++;
            run.direct = k === 'frames' || k === 'seconds' || k === 'until';
            try { const r = v.apply(run, a); keep(r); if (waits.length) throw SETTLE; return r === run ? t : r; } catch (e) {
                if (e === AGAIN && !run.direct) { log.push(SELF); run.rest = null; }       // (a click or a key that did it is over)
                throw e;
            } finally { depth--; }
        };
    } });
    return { t, rewind: () => { at = 0; } };
}

/** what a test does to the work, so that it can be done again (replay) */
const ACTS = {
    key(type, code) { press(type, code); },
    point(type, x, y) { pointer(type, x, y); },
    draw() { E.stage.updateForce(); },
    answer(text) { this.answers.push(text); },
    server(o) { samples.set(o); },
    /** the clock on the wall is put on or back; the timers of Entry itself (the stopwatch, the ends of sounds) go by it too and are put along */
    clock(at) {
        const by = moment(Date.now(), ...at) - Date.now();
        K.base += by;
        for (const timer of [E.engine.projectTimer, E.engine.engineTimer]) for (const k of ['start', 'pauseStart']) if (timer?.[k]) timer[k] += by;
    },
    put(id, x, y, n) { const o = objectOf(id), e = n ? o?.clonedEntities[n - 1] : o?.entity; e?.setX(x); e?.setY(y); },
    set(name, value) { if (Array.isArray(value)) this._var(name, 'lists_').setArray(value.map((data) => ({ data: typeof data === 'boolean' ? Number(data) : data }))); else this._var(name, 'variables_').setValue(value); },
};

class RealRun {
    constructor() { this.takes = []; this.sceneAt = []; this.spent = []; this.drawn = []; this.slow = 1; this.frame = 0; this.failed = []; this.shots = []; this.logs = []; this.answers = []; this.at = { x: 0, y: 0 }; this.plays = []; this.solved = 0; this.let = new Map(); this.rest = null; this.asked = false; }
    get running() { return E.engine.isState('run'); }
    get errors() { return errors; }
    /** does something to the work and keeps it in mind. takes: one for every start of the work: { seed, from: its first frame, log: [[frame, what, …]] } */
    _act(what, ...a) { this.takes.at(-1)?.log.push([this.frame, what, a]); ACTS[what].apply(this, a); return this; }
    begin(seed = null) {
        this.takes.push({ seed, from: this.frame, log: [] });
        K.base = BEGINS() - K.time;               // (the same day and time as in the check)
        const w = E.EXPANSION_BLOCK?.weather;
        if (w?.isInitialized) { w.isInitialized = false; w.init(); }        // (it asks for the day once)
        E.engine.toggleRun();
        for (const v of veils()) v.interactive = v.mouseEnabled = false;
        clearInterval(E.engine.ticker);
        K.move((this.frame * 1000) / (E.FPS || 60));
        return this;
    }
    frames(n = 1) {
        if (this.rest !== null) { n = this.rest; this.rest = null; }
        for (let i = 0; i < n && this.running; i++) {
            this.frame++;
            K.move((this.frame * 1000) / (E.FPS || 60));
            const input = E.container.inputValue;
            if (this.answers.length && E.stage.inputField && !E.stage.inputField._isHidden && input && !input.complete) {
                E.stage.inputField.value(this.answers.shift());
                E.dispatchEvent('canvasInputComplete');
            }
            const t = K.real.now();
            E.engine.update();
            K.move(K.time);
            this.spent[this.frame] = K.real.now() - t;
            this.sceneAt[this.frame] = E.scene.selectedScene?.name;
            if (waits.length && this.direct) { this.rest = n - i - 1; throw SETTLE; }
            if (this.asked) { this.asked = false; this.itself = true; this.rest = n - i - 1; throw AGAIN; }
            if (!this.repeats) {
                if (this.frame % 12 === 0) { const d = K.real.now(); E.stage.updateForce(); this.drawn[this.frame] = (K.real.now() - d) / this.slow; this.slow = slowness(); }
                this.spent[this.frame] /= this.slow;
            }
        }
        return this;
    }
    /** the heaviest second of the test: { from, to (frames), tick, draw (ms a frame), scene }. The first half second warms the engine up */
    heaviest() {
        const n = Math.min(E.FPS || 60, this.spent.length - 30);
        if (n < 10) return null;
        let best = null, sum = 0;
        for (let i = 30; i < this.spent.length; i++) {
            sum += this.spent[i] ?? 0;
            if (i - n >= 30) sum -= this.spent[i - n] ?? 0;
            if (i - 30 >= n - 1 && (!best || sum > best.sum)) best = { sum, from: i - n + 1, to: i };
        }
        if (!best) return null;
        const seen = this.drawn.slice(best.from, best.to + 1).filter((v) => v !== undefined);
        return { from: best.from, to: best.to, tick: best.sum / n, draw: seen.length ? seen.reduce((a, b) => a + b, 0) / seen.length : 0 };
    }
    /** what a frame takes in each scene, in ms: { name, frames, usual (the middle), high (19 of 20 take less) } */
    scenes() {
        const by = new Map();
        for (const t of this.takes.keys()) for (let i = this.takes[t].from + 31; i <= (this.takes[t + 1]?.from ?? this.frame); i++) { const n = this.sceneAt[i]; if (this.spent[i] === undefined) continue; if (!by.has(n)) by.set(n, []); by.get(n).push(this.spent[i]); }
        return [...by].map(([name, l]) => { l.sort((a, b) => a - b); return { name, frames: l.length, usual: l[l.length >> 1], high: l[Math.floor(l.length * 0.95)] }; }).filter((s) => s.frames >= 10);
    }
    seconds(s) { return this.frames(Math.round(s * (E.FPS || 60))); }
    restart() { throw AGAIN; }
    _again(what) { if (this.let.get(what) === this.frame) this.frames(1); }
    keyDown(k) { this._again(keyCode(k)); return this._act('key', 'keydown', keyCode(k)); }
    keyUp(k) { this._act('key', 'keyup', keyCode(k)); this.let.set(keyCode(k), this.frame); return this; }
    press(k, n = 1) { this.keyDown(k); this.frames(n); return this.keyUp(k); }
    mouse(x, y) { this.at = { x, y }; return this._act('point', 'move', x, y); }
    mouseDown(x, y) { this._again('mouse'); if (x !== undefined) this.mouse(x, y); return this._act('draw')._act('point', 'down', this.at.x, this.at.y); }
    mouseUp() { this._act('point', 'up', this.at.x, this.at.y); this.let.set('mouse', this.frame); return this; }
    drag(x1, y1, x2, y2, n = 20) { this.mouseDown(x1, y1); this.frames(1); for (let k = 1; k <= n; k++) { this.mouse(x1 + ((x2 - x1) * k) / n, y1 + ((y2 - y1) * k) / n); this.frames(1); } return this.mouseUp(); }
    _middle(id, n) {
        const o = objectOf(id);
        if (!o) throw new Error(`오브젝트 ${id} 가 없습니다`);
        const e = [o.entity, ...o.clonedEntities].filter((c) => c.getVisible())[n - 1];
        if (!e || (E.scene.scenes_.length > 1 && o.scene !== E.scene.selectedScene)) return null;
        const align = o.objectType === 'textBox' && !e.getLineBreak() ? e.getTextAlign() : 0;
        return [e.getX() + (align ? (align === 1 ? 1 : -1) * e.getWidth() * e.getScaleX() / 2 : 0), e.getY()];
    }
    answer(text) { return this._act('answer', String(text)); }
    clock(...at) { return this._act('clock', at); }
    /** repeats what tools/solve.mjs found */
    solve({ keys = [], goal }) {
        const known = this.plays[this.solved++];
        if (!known) return false;
        const actions = [[], ...keys.map((k) => [k].flat())];
        let held = [];
        for (const [a, n] of known.play) {
            for (const k of held) if (!actions[a].includes(k)) this.keyUp(k);
            for (const k of actions[a]) if (!held.includes(k)) this.keyDown(k);
            held = actions[a];
            this.frames(n);
        }
        for (const k of held) this.keyUp(k);
        return known.ok && !!goal(this);
    }
    _var(name, kind) {
        const v = E.variableContainer[kind].find((x) => this.nameOf(x) === name);
        if (!v) throw new Error(`${kind === 'lists_' ? '리스트' : '전역 변수'} ${name} 이 없습니다`);
        return v;
    }
    get(name) { if (E.variableContainer.lists_.some((x) => this.nameOf(x) === name)) return this.list(name); const v = this._var(name, 'variables_').getValue(); return typeof v === 'string' ? plain(v) : v; }
    set(name, value) { return this._act('set', name, value); }
    put(id, x, y, n = 0) { return this._act('put', id, x, y, n); }
    list(name) { return this._var(name, 'lists_').getArray().map((x) => plain(x.data)); }
    _entity(e, id) {
        const count = (o) => (o ? o._graphicsData?.length ?? o.geometry?.graphicsData?.length ?? o.graphics?._instructions?.length ?? o.graphics?.instructions?.length ?? 0 : 0);
        const vars = {};
        for (const v of E.variableContainer.variables_) if (v.object_ === id) { const own = e.variables?.find((x) => x.id_ === v.id_) ?? v; const n = own.getValue(); vars[this.nameOf(v).replace(/^[^$]+\$/, '')] = typeof n === 'string' && n !== '' && !Number.isNaN(Number(n)) ? Number(n) : n; }
        return { id, x: round(e.getX()), y: round(e.getY()), visible: e.getVisible(), size: round(e.getSize()), rotation: round(e.getRotation()), direction: round(e.getDirection()), costume: e.picture?.name ?? null,
            text: e.getLineBreak?.() ? whole(e.getText(), e.getWidth(), e.getHeight(), e.getFontSize()) : e.getText?.() ?? '', says: e.dialog?.message_ ?? null, strokes: count(e.brush?.shape ?? e.shape), fills: Math.max(count(e.paint?.shape ?? e.paintShape), ...(e.paintShapes ?? []).map(count)), stamps: e.stamps?.length ?? 0, vars };
    }
    object(id) {
        const o = objectOf(id);
        if (!o) throw new Error(`오브젝트 ${id} 가 없습니다`);
        return { ...this._entity(o.entity, id), clones: o.clonedEntities.map((c) => this._entity(c, id)) };
    }
    shot(name = `${this.frame}프레임`) { if (this.shots.length < 9) this.shots.push({ name: '엔트리: ' + name + this._early(), image: picture() }); return this; }
    /** the golden stars of ending(…) come one after the other: a picture may be too early for all of them */
    _early() {
        const gold = E.container.getAllObjects().filter((o) => /^end\d+_star$/.test(o.id) && o.scene === E.scene.selectedScene).flatMap((o) => o.clonedEntities.filter((c) => c.getVisible()).map((c) => c.picture.id !== o.pictures[0].id));
        if (!gold.length) return '';
        const want = Math.min(3, Number(this.get('END_STARS')) || 0);
        return gold.filter(Boolean).length < want ? ` (별 ${want}개가 뜨는 중)` : '';
    }
    get _fps() { return E.FPS || 60; }
    expect(cond, message) { const { ok, now } = judge(this, cond); return ok ? this : this._wrong(untrue(cond, message, now)); }
    _wrong(what) { this.failed.push(what); return this; }
    log(...a) { this.logs.push(a.join(' ')); return this; }
    server(o) { return this._act('server', o); }
}

Object.assign(RealRun.prototype, STEPS);

function seeded(seed) {
    let s = seed >>> 0;
    return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** the blocks that draw a number get numbers of their own, so that they get the same as in tools/run.mjs (the page asks for random numbers too) */
function ownRandom(seed) {
    const page = Math.random, kept = [];
    let own = seeded(seed);
    for (const type of ['calc_rand', 'set_random_color', 'set_fill_random_color', 'value_of_index_from_list']) {
        const b = E.block[type], f = b?.func;
        if (!f) continue;
        kept.push([b, f]);
        b.func = function (...a) { const was = Math.random; Math.random = own; try { return f.apply(this, a); } finally { Math.random = was; } };
    }
    return { again: (other = seed) => { own = seeded(other); }, end: () => { for (const [b, f] of kept) b.func = f; Math.random = page; } };
}

let last = null;             // the run of the test, for replay
export async function test(address, { seed, plays = [], names = {} }) {
    ids = new Map(Object.entries(names.$objects ?? {}).map(([id, code]) => [code, id]));
    const module = await import(address);
    errors.length = 0;
    const random = ownRandom(seed);
    const run = last = new RealRun();
    run.plays = plays;
    run.nameOf = (v) => names[v.id_] ?? v.getName();
    // (Entry stops and starts by promises, which do not come while the test holds the clock)
    const anew = E.block.restart_project, own = anew.func;
    anew.func = () => { run.asked = true; return E.STATIC.BREAK; };
    let testError = null;
    K.hold();
    try {
        run.begin(seed);
        const { t, rewind } = repeatable(run);
        for (let more = true; more;) {
            more = false;
            try { await module.default(t); } catch (e) {
                if (e === SETTLE) { more = true; rewind(); for (const go of waits.splice(0)) go(); for (let k = 0; k < 3; k++) await wait(0); continue; }
                if (e !== AGAIN) throw e;
                more = true;
                rewind();
                await E.engine.toggleStop();
                E.pressedKeys.length = 0;
                run.answers.length = 0;
                // (a work that starts itself anew goes on with its random numbers)
                const itself = run.itself;
                if (itself) run.itself = false; else random.again(run.seed);
                run.begin(itself ? null : run.seed ?? seed);
            }
        }
        if (!run.shots.length) run.shot('끝');
    } catch (e) { testError = e.stack || e.message; } finally { random.end(); anew.func = own; K.release(); }
    const frame = run.frame;
    if (!E.engine.isState('stop')) await E.engine.toggleStop();
    E.pressedKeys.length = 0;
    // the timers the page itself had asked for meanwhile are gone: start the drawing and the engine's clock again
    E.stage.render();
    return { shots: run.shots, logs: run.logs, failed: run.failed, errors: [...errors], testError, frame, heaviest: run.heaviest(), scenes: run.scenes(), want: E.FPS || 60 };
}

/**
 * The pace of this computer: how long a small piece of arithmetic takes here and now, in ms. Some processors have slow cores,
 * and a browser without a window is put on them now and then; other programs take their share too. What is measured
 * then says nothing about the work. full: the best that was seen (known: in earlier runs)
 */
let full = Infinity;
function pace() {
    const t = K.real.now();
    let x = 1;
    for (let i = 0; i < 1.5e5; i++) x = (x * 1103515245 + 12345) % 2147483648;
    const ms = K.real.now() - t + (x < 0 ? 1 : 0);
    full = Math.min(full, ms);
    return ms;
}
/** how many times slower than at its best the computer is now: 1 when it is itself (a single slow one may be chance) */
function slowness() {
    let p = pace();
    for (let k = 0; k < 2 && p > full * 1.3; k++) p = Math.min(p, pace());
    return p > full * 1.3 ? p / full : 1;
}
export function fullPace(known) {
    for (let k = 0; k < 12; k++) pace();        // (the first ones are not compiled yet)
    if (known) full = Math.min(full, known);
    return full;
}
/**
 * The heaviest place of the test once more, with everything the test did, now as fast as the clock on the wall goes: how many
 * frames a second does a player see there? Only frames count in which the computer was at its full speed; when it gets slow
 * the work stands still for a moment. -> { fps, want, scene, seconds, tick, draw, worst (the heaviest second), errors, slow }, or
 * null. slow: 1, or how many times slower the computer was all the time (then it is all frames that count)
 */
export async function replay(seconds) {
    const run = last, h = run?.heaviest(), want = E.FPS || 60;
    if (!h) return null;
    const k = run.takes.findLastIndex((t) => t.from < h.to), take = run.takes[k];
    if (!take || take.seed === null) return null;           // (the work began itself anew: its random numbers cannot be had again)
    const end = run.takes[k + 1]?.from ?? run.frame, n = Math.min(Math.round(seconds * want), end - take.from - 1);
    const from = Math.max(take.from, Math.min(end - n, Math.round((h.from + h.to - n) / 2)));
    errors.length = 0;
    const random = ownRandom(take.seed), again = new RealRun(), frames = [], every = E.tickTime ?? 16;      // frames: { at, tick, draw, good, last (before a stop) }
    again.nameOf = run.nameOf;
    again.repeats = true;
    again.frame = take.from;
    let i = 0, stops = 0, good = true;
    const slow = [];
    const acts = () => { while (i < take.log.length && take.log[i][0] <= again.frame) { const [, what, a] = take.log[i++]; again._act(what, ...a); } };
    const settle = async () => { if (!waits.length) return; for (const go of waits.splice(0)) go(); for (let j = 0; j < 3; j++) await wait(0); };
    /** every ten frames: were these ten good, and can it go on? */
    const look = async () => {
        let f = slowness();
        slow.push(f);
        if (f > 1) for (const x of frames.slice(-10)) x.good = false;
        for (; f > 1 && stops < 12; f = slowness()) { stops++; if (frames.length) frames.at(-1).last = true; await wait(400); }
        good = f === 1;
    };
    K.hold();
    try {
        K.move((take.from * 1000) / want);
        pointer('move', 0, 0);                  // (where it is when a test begins)
        again.begin(take.seed);
        while (again.frame < from && again.running) { acts(); again.frames(1); await settle(); if (again.frame % 200 === 0) await wait(0); }
        await new Promise((ok, no) => {
            let busy = false, looked = -1;
            const id = K.real.setInterval.call(window, async () => {
                if (busy) return;
                busy = true;
                try {
                    if (frames.length % 10 === 0 && looked !== frames.length) { looked = frames.length; await look(); }
                    const a = K.real.now();
                    acts();
                    again.frames(1);
                    const b = K.real.now();
                    E.stage.updateForce();
                    frames.push({ at: a, tick: b - a, draw: K.real.now() - b, good });
                    await settle();
                    if (frames.length >= n || !again.running) { K.real.clearInterval.call(window, id); frames.at(-1).last = true; await look(); ok(); }
                } catch (e) { K.real.clearInterval.call(window, id); if (e === AGAIN) ok(); else no(e); }
                busy = false;
            }, every);
        });
    } finally { random.end(); K.release(); }
    const scene = run.sceneAt[h.to];
    if (!E.engine.isState('stop')) await E.engine.toggleStop();
    E.pressedKeys.length = 0;
    E.stage.render();
    if (frames.length < 20) return null;
    frames.forEach((f, j) => { f.ms = f.tick + f.draw; f.long = f.last || !frames[j + 1] ? Math.max(every, f.ms) : frames[j + 1].at - f.at; });
    const clean = frames.filter((f) => f.good), enough = clean.length >= Math.max(20, frames.length / 4), l = enough ? clean : frames, sum = (f) => l.reduce((a, x) => a + f(x), 0);
    const second = Math.min(want, l.length);
    let worst = 0, some = 0;
    l.forEach((f, j) => { some += f.ms; if (j >= second) some -= l[j - second].ms; if (j >= second - 1) worst = Math.max(worst, some / second); });
    slow.sort((a, b) => a - b);
    return { fps: Math.min(want, (l.length * 1000) / sum((f) => f.long)), want, scene, seconds: n / want, tick: sum((f) => f.tick) / l.length, draw: sum((f) => f.draw) / l.length, worst, errors: [...errors], slow: enough ? 1 : Math.max(1.3, slow[slow.length >> 1]), full, stops, clean: clean.length, of: frames.length };
}

export async function speed(seconds, keys) {
    errors.length = 0;
    clearInterval(E.engine.ticker);
    const spent = [];
    const drawn = [];
    const update = E.engine.update;
    const draw = E.stage.updateForce;
    E.stage.updateForce = function () { const t = performance.now(); draw.call(E.stage); drawn.push(performance.now() - t); };
    E.engine.ticker = setInterval(() => { const t = performance.now(); update.call(E.engine); spent.push(performance.now() - t); }, E.tickTime ?? 16);
    E.engine.toggleRun();
    for (const k of keys) press('keydown', k);
    await wait(500);
    spent.length = 0;
    drawn.length = 0;
    const t0 = performance.now();
    const shots = [];
    await wait(seconds * 1000);
    const took = (performance.now() - t0) / 1000;
    const mean = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);
    const r = { fps: spent.length / took, tick: mean(spent), worst: Math.max(0, ...spent), draw: mean(drawn), want: E.FPS || 60 };
    shots.push({ name: `엔트리: 그냥 실행 ${seconds}초`, image: picture() });
    for (const k of keys) press('keyup', k);
    E.stage.updateForce = draw;
    if (!E.engine.isState('stop')) await E.engine.toggleStop();
    return { ...r, shots, errors: [...errors] };
}

/** the objects with the most blocks */
export const busiest = (n) => E.container.getAllObjects().map((o) => [o.id, o.script.countBlock?.() ?? 0]).sort((a, b) => b[1] - a[1]).slice(0, n).filter(([, c]) => c > 0).map(([id]) => id);

/** opens the blocks of an object; -> where they are on the page */
export function showCode(id) {
    for (const e of document.querySelectorAll('div')) {         // the guide of the first visit
        if (e.children.length || !/^\d\/\d$/.test(e.textContent.trim())) continue;
        let p = e;
        while (p.parentElement && p.parentElement !== document.body && !p.parentElement.contains(canvas())) p = p.parentElement;
        p.style.display = 'none';
    }
    try { E.block.close_table_chart?.func(null, { callReturn() {} }); } catch { /* no window of a table is open */ }
    E.container.selectObject(id);
    E.playground.changeViewMode('code');
    const code = E.container.getObject(id).script;
    const board = E.playground.mainWorkspace?.board;
    board?.changeCode?.(code);
    const r = (board?.svgDom?.[0] ?? board?.svg ?? document.body).getBoundingClientRect();
    return { x: Math.max(0, r.x), y: Math.max(0, r.y), width: Math.min(r.width, innerWidth - r.x), height: Math.min(r.height, innerHeight - r.y) };
}
