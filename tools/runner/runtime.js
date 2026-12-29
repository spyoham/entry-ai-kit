/**
 * The virtual machine: entities, threads, the frame scheduler, events.
 *
 * Scheduling is Entry's, down to how it keeps its list of threads. Every frame the objects of the
 * current scene are visited in project order and each of their threads (the object's and its
 * clones' in one list, in the order they were started) runs until it gives up the frame. A thread
 * started for an object not visited yet runs in the same frame. A thread that ended stays in the
 * list until the next visit; "stop the other scripts of this object" takes threads out of the list
 * at once, which makes the visit skip as many of the threads that follow (Entry does, and works
 * may lean on it). Broadcasts are raised after the frame.
 */
import * as X from './exact.js';
import { makeHelpers, canonical } from './helpers.js';
import { compileProject } from './compiler.js';
import { loadModel, parseFont } from './project.js';
import { asksForTessvm, markRunner } from './extras.js';
import { makeOps } from './ops.js';

/** Thrown by a block that ends the running thread from inside a function. */
export const STOP = { name: 'stop' };

export const MAX_CLONES = 360;

/** Pen strokes or fills of one entity: one item of the display list. */
export class PenLayer {
    constructor(owner, kind) {
        this.kind = kind; // 'brush' | 'paint'
        this.owner = owner;
        this.stride = kind === 'brush' ? 10 : 7;
        this.buffer = new ArrayBuffer(4 * this.stride * 64);
        this.f = new Float32Array(this.buffer);
        this.u = new Uint32Array(this.buffer);
        this.count = 0; // records
        this.epoch = 0; // bumped when records were rewritten or dropped (not only appended)
    }
    grow() {
        const buffer = new ArrayBuffer(this.buffer.byteLength * 2);
        new Uint32Array(buffer).set(this.u);
        this.buffer = buffer;
        this.f = new Float32Array(buffer);
        this.u = new Uint32Array(buffer);
    }
    clear() {
        this.count = 0;
        this.epoch++;
    }
}

export class Entity {
    constructor(target, isClone) {
        this.target = target;
        this.owner = this;
        this.kind = 'entity';
        this.ti = target.index;
        this.isClone = isClone;
        this.type = target.objectType;
        this.x = 0;
        this.y = 0;
        this.regX = 0;
        this.regY = 0;
        this.scaleX = 1;
        this.scaleY = 1;
        this.rotation = 0;
        this.direction = 90;
        this.width = 0;
        this.height = 0;
        this.visible = true;
        this.flip = false;
        this.scaleOriginX = 1;
        this.scaleOriginY = 1;
        this.collision = 0;
        this.picture = null;
        this.hsv = 0;
        this.brightness = 0;
        this.alpha = 1;
        this.text = '';
        this.colour = '#000000';
        this.bgColor = 'transparent';
        this.fontSize = 20;
        this.fontFamily = 'Nanum Gothic';
        this.fontBold = false;
        this.fontItalic = false;
        this.underLine = false;
        this.strike = false;
        this.textAlign = 0;
        this.lineBreak = false;
        this.textVersion = 0;
        this.brush = null;
        this.paint = null;
        this.brushLayer = null;
        this.paintLayer = null;
        this.stamps = [];
        this.dialog = null;
        this.voice = { speaker: 'kyuri', speed: 0, pitch: 0, volume: 1 };
        this.v = null;
        this.removed = false;
    }
    setDirection(dir, flippable) {
        let d = dir % 360;
        if (d < 0) d += 360;
        if (this.target.rotateMethod === 'vertical' && !flippable) {
            const wasRight = this.direction >= 0 && this.direction < 180;
            const isRight = d >= 0 && d < 180;
            if (wasRight !== isRight) {
                this.scaleX = -this.scaleX;
                this.flip = !this.flip;
            }
        }
        this.direction = d;
    }
    setRotation(rotation) {
        let r = (this.target.rotateMethod === 'free' ? rotation : 0) % 360;
        if (r < 0) r += 360;
        this.rotation = r;
    }
    getSize() {
        return (this.width * Math.abs(this.scaleX) + this.height * Math.abs(this.scaleY)) / 2;
    }
    setSize(size) {
        const scale = Math.max(1, size) / this.getSize();
        this.scaleX *= scale;
        this.scaleY *= scale;
    }
    setImage(picture) {
        if (!picture) return;
        const ax = this.regX - this.width / 2;
        const ay = this.regY - this.height / 2;
        this.picture = picture;
        this.width = picture.width;
        this.height = picture.height;
        this.regX = this.width / 2 + ax;
        this.regY = this.height / 2 + ay;
    }
}

function lookup(items, key) {
    if (key === null || key === undefined || key === '') return null;
    for (const item of items) if (item.id === key) return item;
    for (const item of items) if (item.name === key) return item;
    const index = typeof key === 'number' ? key : /^-?\d+\.?\d*$/.test(key) ? Number(key) : NaN;
    if (index > 0 && index <= items.length) return items[Math.floor(index) - 1] ?? null;
    return null;
}

class Target {
    constructor(vm, model) {
        this.vm = vm;
        this.model = model;
        this.id = model.id;
        this.index = model.index;
        this.name = model.name;
        this.objectType = model.objectType;
        this.sceneId = model.sceneId;
        this.rotateMethod = model.rotateMethod;
        this.pictures = model.pictures;
        this.sounds = model.sounds;
        this.entity = null;
        this.clones = [];
        this.threads = [];
        this.hats = { start: [], mouseDown: [], mouseUp: [], objDown: [], objUp: [], scene: [], clone: [], key: new Map(), message: new Map() };
    }
    getPicture(value) {
        return lookup(this.pictures, value) ?? (value ? null : this.model.defaultPicture ?? this.pictures[0] ?? null);
    }
    getSound(value) {
        return lookup(this.sounds, value) ?? (value ? null : this.sounds[0] ?? null);
    }
    /** The entity as the project file describes it. */
    makeMain() {
        const m = this.model.entity ?? {};
        const e = new Entity(this, false);
        e.x = Number(m.x ?? 0);
        e.y = Number(m.y ?? 0);
        e.regX = Number(m.regX ?? 0);
        e.regY = Number(m.regY ?? 0);
        e.scaleX = Number(m.scaleX ?? 1);
        e.scaleY = Number(m.scaleY ?? 1);
        e.scaleOriginX = e.scaleX;
        e.scaleOriginY = e.scaleY;
        e.rotation = Number(m.rotation ?? 0);
        e.direction = Number(m.direction ?? 90);
        e.width = Number(m.width ?? 0);
        e.height = Number(m.height ?? 0);
        e.visible = m.visible !== false;
        if (this.objectType === 'textBox') {
            e.text = String(this.model.text ?? m.text ?? '');
            e.colour = String(m.colour ?? '#000000');
            e.bgColor = String(m.bgColor ?? 'transparent');
            e.textAlign = Number(m.textAlign ?? 0);
            e.lineBreak = Boolean(m.lineBreak);
            e.underLine = Boolean(m.underLine);
            e.strike = Boolean(m.strike);
            const font = parseFont(m.font ?? '20px Nanum Gothic');
            e.fontSize = Number(m.fontSize) || font.size;
            e.fontFamily = font.family;
            e.fontBold = font.bold;
            e.fontItalic = font.italic;
            e.regX = 0;
            e.regY = 0;
        } else {
            e.picture = this.model.defaultPicture;
            if (e.picture && !e.width) {
                e.width = e.picture.width;
                e.height = e.picture.height;
            }
        }
        return e;
    }
    initialLocals() {
        return this.model.locals.map((v) => (v.isList ? v.array.slice() : v.value));
    }
}

class Thread {
    constructor(gen, e) {
        this.gen = gen;
        this.e = e;
        this.done = false;
        this.detached = false;
    }
}

export class Vm {
    /**
     * @param project  Entry project JSON
     * @param opts     { mode: 'entry' | 'js', clock: 'real' | 'frame', tessvm: 'auto' | true | false, random, host }
     *
     * tessvm: behave as the tessvm runner does where it differs from Entry, for works written for
     * it. 'auto' (the default) turns it on for a work that carries the variable $TESSVM. Then:
     * the clock counts frames (the timer and the waits go by frames of 1/speed s, not by real
     * time), $TESSVM is 1, start values that look like numbers are numbers, a function's own
     * variables start at 0, a negative repeat count runs no round, the old arithmetic blocks
     * calculate as the new one, and the id block answers as tessvm does.
     */
    constructor(project, opts = {}) {
        this.opts = opts;
        this.mode = opts.mode === 'js' ? 'js' : 'entry';
        this.exact = this.mode !== 'js';
        this.host = opts.host ?? {};
        this.random = opts.random ?? Math.random;
        const tess = opts.tessvm ?? 'auto';
        this.tessvm = tess === true || tess === 'on' || (tess === 'auto' && asksForTessvm(project));
        this.frameClock = opts.clock === 'frame' || this.tessvm;
        this.spinLimit = opts.spinLimit ?? 30000;
        const model = (this.model = loadModel(project, { tessvm: this.tessvm }));
        this.fps = model.speed;
        this.frameMs = 1000 / this.fps;
        this.X = opts.X ?? X; // a test can put bignumber itself here
        // With the frame clock even the calendar follows the frames, so that two runs agree.
        // (9 o'clock on this computer's clock, wherever it is; epoch can be set while it runs: another time of day)
        this.epoch0 = this.epoch = opts.epoch ?? new Date(2026, 0, 1, 9).getTime();
        const today = opts.clock === 'frame' ? () => new Date(this.epoch + this.clockMs) : () => new Date();
        this.H = makeHelpers({ strict: opts.strict ?? true, exact: this.exact, random: () => this.random(), X: this.X, today });
        model.helpers = this.H;
        this.scenes = model.scenes;
        this.targets = model.targets.map((t) => new Target(this, t));
        this.targetById = new Map(this.targets.map((t) => [t.id, t]));
        this.lists = model.lists.map((l) => l.array.slice());
        this.mains = this.targets.map(() => null);
        this.errors = [];
        this.current = null;
        this.frame = 0;
        this.clockMs = 0;
        this.frameStart = 0;
        this.running = false;
        this.pending = null; // 'stop' | 'restart', carried out after the frame
        this.castQueue = [];
        this.keys = new Set();
        this.mouse = { x: 0, y: 0, down: false, clicked: null };
        this.answerValue = 0;
        this.askToken = null;
        this.askOwner = null;
        this.messageIds = new Set(model.messages.map((m) => m.id));
        this.volume = 1;
        this.speed = 1;
        this.timer = { init: false, paused: false, start: 0, pausedTime: 0, pauseStart: 0, value: 0 };
        this.tables = model.tables.map((t) => ({ id: t.id, name: t.name, fields: t.fields.slice(), rows: t.rows.map((r) => r.slice()) }));
        this.monitorVersion = 0;
        this.O = makeOps(this);

        const compiled = compileProject(model, { mode: this.mode, tessvm: this.tessvm, promote: opts.promote, trace: opts.trace });
        this.source = compiled.source;
        this.unknown = compiled.unknown;
        this.hats = [];
        // eslint-disable-next-line no-new-func
        new Function('R', compiled.source)(this);
        for (const [ti, event, key, fn] of this.hats) {
            const hats = this.targets[ti].hats;
            if (event === 'key' || event === 'message') {
                if (!hats[event].has(key)) hats[event].set(key, []);
                hats[event].get(key).push(fn);
            } else hats[event].push(fn);
        }
        this.buildMonitors();
        this.reset();
    }

    now() {
        return this.frameClock ? this.clockMs : performance.now();
    }

    /* ----------------------------------------------------------------------- state --- */

    /** Everything back to what the project file says. */
    reset() {
        this.resetGlobals();
        markRunner(this);
        this.model.lists.forEach((l, i) => {
            const L = this.lists[i];
            L.length = 0;
            for (let k = 0; k < l.array.length; k++) L.push(l.array[k]);
        });
        this.display = new Map(this.scenes.map((s) => [s.id, []]));
        for (const target of this.targets) {
            target.threads = [];
            target.clones = [];
            const e = target.makeMain();
            e.v = target.initialLocals();
            target.entity = e;
            this.mains[target.index] = e;
            this.host.measureText?.(e);
        }
        for (const scene of this.scenes) {
            const list = this.display.get(scene.id);
            for (let i = this.targets.length - 1; i >= 0; i--) {
                if (this.targets[i].sceneId === scene.id) list.push(this.targets[i].entity);
            }
        }
        this.setScene(this.scenes[0].id);
        this.castQueue.length = 0;
        this.keys.clear();
        this.mouse.down = false;
        this.mouse.clicked = null;
        this.answerValue = 0;
        this.askToken = null;
        this.volume = 1;
        this.speed = 1;
        this.timer = { init: false, paused: false, start: 0, pausedTime: 0, pauseStart: 0, value: 0 };
        this.model.tables.forEach((t, i) => {
            this.tables[i].fields = t.fields.slice();
            this.tables[i].rows = t.rows.map((r) => r.slice());
        });
        for (const m of this.monitors) m.visible = m.initialVisible;
        this.monitorVersion++;
        this.frame = 0;
        this.clockMs = 0;
        this.epoch = this.epoch0;
        this.host.reset?.();
    }

    setScene(id) {
        this.sceneId = id;
        this.sceneTargets = this.targets.filter((t) => t.sceneId === id);
        this.displayList = this.display.get(id);
        this.host.sceneChanged?.(id);
    }

    buildMonitors() {
        const m = this.model;
        const monitors = [];
        const add = (v, get, set, owner) => {
            monitors.push({
                id: v.id,
                kind: v.isList ? 'list' : v.type === 'slide' ? 'slide' : 'variable',
                name: owner ? `${owner.name}: ${v.name}` : v.name,
                x: v.x, y: v.y, width: v.width, height: v.height,
                min: v.minValue, max: v.maxValue,
                initialVisible: v.visible, visible: v.visible, get, set,
            });
        };
        m.globals.forEach((v, i) => add(v, () => this.globalGet[i](), (x) => this.globalSet[i](x), null));
        m.lists.forEach((v, i) => add(v, () => this.lists[i], null, null));
        this.targets.forEach((t) => t.model.locals.forEach((v, k) => {
            add(v, () => this.mains[t.index].v[k], (x) => { this.mains[t.index].v[k] = x; }, t);
        }));
        if (m.timer) {
            monitors.push({ id: m.timer.id, kind: 'timer', name: m.timer.name || '초시계', x: m.timer.x, y: m.timer.y,
                initialVisible: m.timer.visible, visible: m.timer.visible, get: () => this.O.timerValue() });
        }
        if (m.answer) {
            monitors.push({ id: m.answer.id, kind: 'answer', name: m.answer.name || '대답', x: m.answer.x, y: m.answer.y,
                initialVisible: m.answer.visible, visible: m.answer.visible, get: () => this.answerValue });
        }
        this.monitors = monitors;
        this.monitorById = new Map(monitors.map((x) => [x.id, x]));
        this.timerMonitor = monitors.find((x) => x.kind === 'timer') ?? null;
        this.answerMonitor = monitors.find((x) => x.kind === 'answer') ?? null;
    }

    /* --------------------------------------------------------------------- threads --- */

    startThread(fn, e) {
        const thread = new Thread(fn(e), e);
        e.target.threads.push(thread);
        return thread;
    }

    /** Starts the hats of one entity for an event; `out` collects the threads. */
    raiseOn(e, event, key, out) {
        const hats = e.target.hats[event];
        const fns = key === undefined ? hats : hats.get(key);
        if (!fns) return;
        for (let i = 0; i < fns.length; i++) {
            const thread = this.startThread(fns[i], e);
            if (out) out.push(thread);
        }
    }

    /** Starts the hats of every entity of the current scene (objects in order, each with its clones). */
    raise(event, key) {
        const out = [];
        const targets = this.sceneTargets;
        for (let i = 0; i < targets.length; i++) {
            const target = targets[i];
            const hats = target.hats[event];
            const fns = key === undefined ? hats : hats.get(key);
            if (!fns || !fns.length) continue;
            this.raiseOn(target.entity, event, key, out);
            const clones = target.clones;
            const n = clones.length;
            for (let k = 0; k < n; k++) this.raiseOn(clones[k], event, key, out);
        }
        return out;
    }

    clearThreads(target) {
        const list = target.threads;
        for (let i = 0; i < list.length; i++) list[i].done = true;
        target.threads = [];
    }

    start() {
        this.running = true;
        this.pending = null;
        this.raise('start');
        this.host.started?.();
    }

    /** One frame. */
    tick() {
        if (!this.running) return;
        this.frame++;
        // tessvm adds a frame's time to its clock every frame; the sum is not quite frame x time
        if (this.frameClock) this.clockMs = this.tessvm ? this.clockMs + this.frameMs : this.frame * this.frameMs;
        this.frameStart = performance.now();
        const order = this.sceneTargets;
        for (let k = 0; k < order.length; k++) {
            // The list is held for the whole visit: stopping the object swaps in a new one, and
            // what is started after that waits for the next frame.
            const list = order[k].threads;
            for (let i = 0; i < list.length; i++) {
                const thread = list[i];
                if (thread.done) {
                    list.splice(i--, 1);
                    continue;
                }
                this.current = thread;
                let done;
                try {
                    done = thread.gen.next().done;
                } catch (err) {
                    done = true;
                    if (err !== STOP) this.fail(err, thread);
                }
                if (done || thread.detached) thread.done = true;
            }
        }
        this.current = null;
        if (this.castQueue.length) {
            const queue = this.castQueue;
            this.castQueue = [];
            for (let i = 0; i < queue.length; i++) this.raise('message', queue[i]);
        }
        if (this.pending) this.settle();
    }

    settle() {
        const what = this.pending;
        this.pending = null;
        if (what === 'stop') this.host.beforeStop?.(); // the variables still hold what the work left
        this.running = false;
        this.host.stopSounds?.();
        this.reset();
        if (what === 'restart') this.start();
        else this.host.stopped?.();
    }

    /** Stops the project the way the stop button does. */
    stop() {
        for (const target of this.targets) this.clearThreads(target);
        this.pending = 'stop';
        this.settle();
    }

    fail(err, thread) {
        const where = thread?.e?.target?.name ?? '';
        const message = err && err.message !== undefined ? String(err.message) : String(err);
        this.errors.push({ message, target: where, stack: err?.stack, list: err?.list, index: err?.index, does: err?.does, length: err?.list?.length, block: this.at });
        this.host.error?.(message, where, err);
        // A runtime error stops the whole project in Entry.
        for (const target of this.targets) this.clearThreads(target);
        this.pending = 'stop';
    }

    liveThreads() {
        let n = 0;
        for (const target of this.targets) for (const th of target.threads) if (!th.done) n++;
        return n;
    }

    /* ----------------------------------------------------------------------- input --- */

    keyDown(code) {
        this.keys.add(code);
        if (this.running) this.raise('key', String(code));
    }
    keyUp(code) {
        this.keys.delete(code);
    }
    mouseMove(x, y) {
        this.mouse.x = Math.round(x * 10) / 10;
        this.mouse.y = Math.round(y * 10) / 10;
    }
    /** `picked` is the entity under the pointer (or null). */
    mouseDown(picked) {
        this.mouse.down = true;
        if (!this.running) return;
        this.raise('mouseDown');
        if (picked) {
            this.mouse.clicked = picked;
            this.raiseOn(picked, 'objDown');
        }
    }
    mouseUp() {
        this.mouse.down = false;
        const picked = this.mouse.clicked;
        this.mouse.clicked = null;
        if (!this.running) return;
        this.raise('mouseUp');
        if (picked && !picked.removed) this.raiseOn(picked, 'objUp');
    }
    submitAnswer(value) {
        const token = this.askToken;
        if (!token) return;
        // Entry keeps what was typed as text (nothing typed: 0); "0" stays text, it is not the number 0 for "and"
        this.answerValue = value === '' || value === undefined || value === null ? 0 : value === '0' ? value : canonical(value);
        token.done = true;
        this.askToken = null;
        this.host.hideAsk?.();
    }
}

export { loadModel };
