// What tools/entry.mjs does inside the editor of playentry.org: loads the work, runs test.mjs on the real
// engine with the methods of tools/run.mjs (Run), and measures the speed.
// Part of the Entry AI kit. Made by spyoham.
import { keyCode } from './builtins.mjs';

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

export async function load(project) {
    const problems = [];
    const before = countBlocks(project);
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
function picture() {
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

class RealRun {
    constructor() { this.frame = 0; this.failed = []; this.shots = []; this.logs = []; this.answers = []; this.at = { x: 0, y: 0 }; this.plays = []; this.solved = 0; }
    get running() { return E.engine.isState('run'); }
    get errors() { return errors; }
    begin() {
        E.engine.toggleRun();
        clearInterval(E.engine.ticker);
        K.move(0);
        return this;
    }
    frames(n = 1) {
        for (let i = 0; i < n && this.running; i++) {
            this.frame++;
            K.move((this.frame * 1000) / (E.FPS || 60));
            const input = E.container.inputValue;
            if (this.answers.length && E.stage.inputField && !E.stage.inputField._isHidden && input && !input.complete) {
                E.stage.inputField.value(this.answers.shift());
                E.dispatchEvent('canvasInputComplete');
            }
            E.engine.update();
            K.move(K.time);
        }
        return this;
    }
    seconds(s) { return this.frames(Math.round(s * (E.FPS || 60))); }
    keyDown(k) { press('keydown', keyCode(k)); return this; }
    keyUp(k) { press('keyup', keyCode(k)); return this; }
    press(k, n = 1) { this.keyDown(k); this.frames(n); return this.keyUp(k); }
    mouse(x, y) { this.at = { x, y }; pointer('move', x, y); return this; }
    mouseDown(x, y) { if (x !== undefined) this.mouse(x, y); E.stage.updateForce(); pointer('down', this.at.x, this.at.y); return this; }
    mouseUp() { pointer('up', this.at.x, this.at.y); return this; }
    drag(x1, y1, x2, y2, n = 20) { this.mouseDown(x1, y1); this.frames(1); for (let k = 1; k <= n; k++) { this.mouse(x1 + ((x2 - x1) * k) / n, y1 + ((y2 - y1) * k) / n); this.frames(1); } return this.mouseUp(); }
    click(x, y, n = 1) { this.mouseDown(x, y); this.frames(n); return this.mouseUp(); }
    answer(text) { this.answers.push(String(text)); return this; }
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
        const v = E.variableContainer[kind].find((x) => x.getName() === name);
        if (!v) throw new Error(`${kind === 'lists_' ? '리스트' : '전역 변수'} ${name} 이 없습니다`);
        return v;
    }
    get(name) { const v = this._var(name, 'variables_').getValue(); return typeof v === 'string' && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : v; }
    set(name, value) { this._var(name, 'variables_').setValue(value); return this; }
    list(name) { return this._var(name, 'lists_').getArray().map((x) => plain(x.data)); }
    _entity(e, id) {
        const count = (o) => (o ? o._graphicsData?.length ?? o.geometry?.graphicsData?.length ?? o.graphics?._instructions?.length ?? o.graphics?.instructions?.length ?? 0 : 0);
        const vars = {};
        for (const v of E.variableContainer.variables_) if (v.object_ === id) { const own = e.variables?.find((x) => x.id_ === v.id_) ?? v; const n = own.getValue(); vars[v.getName().replace(/^[^$]+\$/, '')] = typeof n === 'string' && n !== '' && !Number.isNaN(Number(n)) ? Number(n) : n; }
        return { id, x: round(e.getX()), y: round(e.getY()), visible: e.getVisible(), size: round(e.getSize()), rotation: round(e.getRotation()), direction: round(e.getDirection()), costume: e.picture?.name ?? null,
            text: e.getText?.() ?? '', says: e.dialog?.message_ ?? null, strokes: count(e.brush?.shape ?? e.shape), fills: Math.max(count(e.paint?.shape ?? e.paintShape), ...(e.paintShapes ?? []).map(count)), stamps: e.stamps?.length ?? 0, vars };
    }
    object(id) {
        const o = E.container.getObject(id);
        if (!o) throw new Error(`오브젝트 ${id} 가 없습니다`);
        return { ...this._entity(o.entity, id), clones: o.clonedEntities.map((c) => this._entity(c, id)) };
    }
    shot(name = `${this.frame}프레임`) { if (this.shots.length < 9) this.shots.push({ name: '엔트리: ' + name, image: picture() }); return this; }
    expect(cond, message) { if (!cond) this.failed.push(message ?? '기대와 다름'); return this; }
    log(...a) { this.logs.push(a.join(' ')); return this; }
}

function seeded(seed) {
    let s = seed >>> 0;
    return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export async function test(address, seed, plays = []) {
    const module = await import(address);
    errors.length = 0;
    const random = Math.random;
    const run = new RealRun();
    run.plays = plays;
    let testError = null;
    K.hold();
    Math.random = seeded(seed);
    try {
        run.begin();
        await module.default(run);
        if (!run.shots.length) run.shot('끝');
    } catch (e) { testError = e.stack || e.message; } finally { Math.random = random; K.release(); }
    const frame = run.frame;
    if (!E.engine.isState('stop')) await E.engine.toggleStop();
    E.pressedKeys.length = 0;
    // the timers the page itself had asked for meanwhile are gone: start the drawing and the engine's clock again
    E.stage.render();
    return { shots: run.shots, logs: run.logs, failed: run.failed, errors: [...errors], testError, frame };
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
    E.container.selectObject(id);
    E.playground.changeViewMode('code');
    const code = E.container.getObject(id).script;
    const board = E.playground.mainWorkspace?.board;
    board?.changeCode?.(code);
    const r = (board?.svgDom?.[0] ?? board?.svg ?? document.body).getBoundingClientRect();
    return { x: Math.max(0, r.x), y: Math.max(0, r.y), width: Math.min(r.width, innerWidth - r.x), height: Math.min(r.height, innerHeight - r.y) };
}
