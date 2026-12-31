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
 *
 * A thread gives up the frame by yielding. What it yields says when it goes on: nothing, in its
 * turn of the next frame; a job ({ done, raf }, a write to a real-time variable: a promise in
 * Entry), in its turn of the first frame after the job is done, or, when raf is set (the write was
 * inside a function), after the frame in which it is done: Entry runs the rest of such a function
 * from an animation frame, not from its frame loop. While a thread runs there, `raf` is true.
 */
import * as X from './exact.js';
import { makeHelpers, canonical } from './helpers.js';
import { compileProject } from './compiler.js';
import { loadModel, parseFont } from './project.js';
import { asksForTessvm, markRunner } from './extras.js';
import { makeOps } from './ops.js';
import { CloudVars } from './cloud.js';
import { savedSlots } from './save.js';
import { resetTable } from './table.js';

// (kit: what the accelerator does with WebAssembly, threads and the graphics card is left out)
const Memory = null, Threads = null, Gpu = null, TRIG_TABLES = null;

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

/** The font every text box of Entry begins with, as a work's file has it. */
const FIRST_FONT = '20px Nanum Gothic';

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
        this.hue = 0; // the colour effect of the old effect block: degrees, another filter than hsv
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
        this.firstFontStill = false; // a text box whose font Entry has never set: 20px Nanum Gothic from the beginning (text.js, lineHeightOf)
        this.firstFont = null; // of a box that breaks lines: its font before the work changed it (text.js, firstLine)
        this.brush = null;
        this.paint = null;
        this.brushLayer = null;
        this.paintLayer = null;
        this.stamps = [];
        this.dialog = null;
        this.dialogWait = null; // the wait of the script that shows it for some seconds
        this.voice = { speaker: 'kyuri', speed: 0, pitch: 0, volume: 1 };
        this.v = null;
        this.removed = false;
    }
    setDirection(dir, flippable) {
        const d = this.target.wrap(dir);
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
        this.rotation = this.target.rotateMethod === 'free' ? this.target.wrap(rotation) : 0;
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

/**
 * The keys a work asks about: the numbers of its "when key pressed" heads and of its "is key
 * pressed" blocks. any: one of those blocks takes its key from another block, so it may be any key.
 * (The player lets the page keep a key the work never asks about, if Entry has no number for it.)
 */
function keysRead(model, hats) {
    const codes = new Set();
    let any = false;
    for (const [, event, key] of hats) if (event === 'key') codes.add(Number(key));
    const seen = new Set();
    const walk = (node) => {
        if (!node || typeof node !== 'object' || seen.has(node)) return;
        seen.add(node);
        if (Array.isArray(node)) { for (const item of node) walk(item); return; }
        if (node.type === 'is_press_some_key') {
            const key = node.params?.[0];
            if (key && typeof key === 'object') any = true;
            else codes.add(Number(key));
        }
        walk(node.params);
        walk(node.statements);
    };
    for (const target of model.targets) walk(target.scripts);
    for (const fn of model.functions ?? []) {
        let content = fn.content;
        if (typeof content === 'string') { try { content = JSON.parse(content); } catch { content = null; } }
        walk(content);
    }
    return { codes, any };
}

/**
 * A picture or a sound by a value, as Entry looks for it (EntryObject.getPicture, getSound): the value is read as a
 * text, then it is an id, or a name, or the number of the place. So 2 is the picture NAMED 2 when there is one, and
 * 2.5 is no place at all.
 */
function lookup(items, value) {
    const key = String(value).trim();
    for (const item of items) if (item.id === key) return item;
    for (const item of items) if (item.name === key) return item;
    const place = /^-?\d+\.?\d*(?:[eE][+-]?\d+)?$|^0x/i.test(key) ? Number(key) : NaN;
    return place > 0 && place <= items.length ? items[place - 1] ?? null : null;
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
        this.wrap = vm.exact && !vm.tessvm ? X.mod360 : X.mod360js; // how an angle is brought between 0 and 360
        this.pictures = model.pictures;
        this.sounds = model.sounds;
        this.found = new Map(); // value of a block -> the picture it means
        this.entity = null;
        this.clones = [];
        this.threads = [];
        this.hats = { start: [], mouseDown: [], mouseUp: [], objDown: [], objUp: [], scene: [], clone: [], key: new Map(), message: new Map() };
        this.firstText = String(model.text || model.name); // a text box: what its clone says when it says nothing itself
    }
    getPicture(value) {
        let picture = this.found.get(value);
        if (picture === undefined) {
            picture = this.pick(this.pictures, value, this.model.defaultPicture ?? this.pictures[0] ?? null);
            if (this.found.size > 5000) this.found.clear();
            this.found.set(value, picture);
        }
        return picture;
    }
    getSound(value) {
        return this.pick(this.sounds, value, this.sounds[0] ?? null);
    }
    /** chosen: the one that is chosen in the editor, for an empty value (for tessvm 0 is empty too, when nothing is called so). */
    pick(items, value, chosen) {
        if (value === '' || value === null || value === undefined) return chosen;
        return lookup(items, value) ?? (this.vm.tessvm && !value ? chosen : null);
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
            e.text = this.vm.tessvm ? String(this.model.text ?? m.text ?? '') : String(m.text || this.firstText);
            e.colour = String(m.colour ?? '#000000');
            e.bgColor = String(m.bgColor ?? 'transparent');
            e.textAlign = Number(m.textAlign ?? 0);
            e.lineBreak = Boolean(m.lineBreak);
            e.underLine = Boolean(m.underLine);
            e.strike = Boolean(m.strike);
            const font = parseFont(m.font ?? '20px Nanum Gothic');
            e.fontSize = Number(m.fontSize) || font.size;
            this.fontApart = !this.vm.tessvm && e.fontSize !== font.size; // (then Entry measures the height too)
            e.fontFamily = font.family;
            e.fontBold = font.bold;
            e.fontItalic = font.italic;
            e.firstFontStill = m.font === FIRST_FONT && !this.fontApart && !this.vm.tessvm;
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
        this.job = null; // what it waits for (see the top of this file)
    }
}

/** What a thread yields to go on after this frame, out of the frame loop (see the top of this file). */
const RAF = Object.freeze({ done: true, raf: true });
const ENDED = Object.freeze({ done: true, value: undefined });

export class Vm {
    /**
     * @param project  Entry project JSON
     * @param opts     { mode: 'entry' | 'js', clock: 'real' | 'frame', tessvm: 'auto' | true | false, random, host, saves }
     *
     * tessvm: behave as the tessvm runner does where it differs from Entry, for works written for
     * it. 'auto' (the default) turns it on for a work that carries the variable $TESSVM. Then:
     * the clock counts frames (the timer and the waits go by frames of 1/speed s, not by real
     * time), $TESSVM is 1, start values that look like numbers are numbers, a function's own
     * variables start at 0, a negative repeat count runs no round, the old arithmetic blocks
     * calculate as the new one, and the id block answers as tessvm does.
     *
     * gpu: the graphics card (a Card of gpu.js) that may run the loops of the functions named $GPU ..., in mode 'js'.
     *
     * saves: what is kept of the work between runs (Saves of save.js, read already). Its values take
     * the place of the start values. Without it the functions that save are functions like any other.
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
        this.saves = opts.saves ?? null;
        this.saved = savedSlots(model);
        this.saves?.into(model);
        this.fps = model.speed;
        this.frameMs = 1000 / this.fps;
        this.X = opts.X ?? X; // a test can put bignumber itself here
        // With the frame clock even the calendar follows the frames, so that two runs agree.
        // (9 o'clock on this computer's clock, wherever it is; epoch can be set while it runs: another time of day)
        this.epoch0 = this.epoch = opts.epoch ?? new Date(2026, 0, 1, 9).getTime();
        const today = opts.clock === 'frame' ? () => new Date(this.epoch + this.clockMs) : () => new Date();
        this.today = today;
        this.H = makeHelpers({ strict: opts.strict ?? true, exact: this.exact, random: () => this.random(), X: this.X, today });
        model.helpers = this.H;
        this.scenes = model.scenes;
        this.targets = model.targets.map((t) => new Target(this, t));
        this.targetById = new Map(this.targets.map((t) => [t.id, t]));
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
        this.mouse = { x: 0, y: 0, moved: false, down: false, clicked: null }; // moved: it has been over the stage
        this.answerValue = 0;
        this.askToken = null;
        this.askOwner = null;
        this.messageIds = new Set(model.messages.map((m) => m.id));
        this.volume = 1;
        this.speed = 1;
        this.timer = { init: false, paused: false, start: 0, pausedTime: 0, pauseStart: 0, value: 0 };
        this.tables = model.tables.map((t) => ({ id: t.id, name: t.name, fields: t.fields.slice(), rows: t.rows.map((r) => r.slice()), charts: t.charts ?? [] }));
        this.monitorVersion = 0;
        // shared and real-time variables keep their values when the work is stopped
        this.keptGlobals = model.globals.map((v, i) => (v.isCloud || v.isRealTime ? i : -1)).filter((i) => i >= 0);
        this.fresh = true;
        this.RAF = RAF;
        this.raf = false;
        this.rafQueue = [];
        this.late = false;
        this.runs = 0;
        this.cloud = new CloudVars(this);
        this.answered = []; // (kit) what a server has answered in this frame, when opts.now
        this.O = makeOps(this);

        this.gpu = null; // the loops the graphics card may run, when the work names some
        this.threads = null; // several threads for heavy loops, when there is a pool of them and the memory can be shared
        const load = (wasm, threads = false) => {
            const compiled = compileProject(model, { mode: this.mode, tessvm: this.tessvm, promote: opts.promote, trace: opts.trace, wasm, saves: this.saves !== null, threads, gpu: Boolean(opts.gpu) });
            this.source = compiled.source;
            this.unknown = compiled.unknown;
            this.hats = [];
            this.setModule(compiled.module);
            this.threads = this.mem && compiled.module.hooks?.size ? new Threads(this, opts.threads) : null;
            this.namesGpu = compiled.namesGpu;
            // eslint-disable-next-line no-new-func
            new Function('R', compiled.source)(this);
            return compiled;
        };
        let compiled;
        try {
            if (opts.threads && !opts.threads.broken) try { compiled = load(opts.wasm, opts.threads.eager ? 'all' : true); } catch (err) { this.threadsError = err; this.threads = null; }
            compiled ??= load(false);
        } catch (err) {
            // no WebAssembly for this work (a browser that refuses it, too little memory, ...): all of it as JavaScript
            if (this.module === null) throw err;
            this.wasmError = err;
            compiled = load(false);
        }
        if (compiled.gpu) this.gpu = new Gpu(this, opts.gpu, compiled.gpu);
        this.expansion.start(compiled.expansions);
        this.keysRead = keysRead(model, this.hats);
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

    /** The part of the work that became WebAssembly (null: none): its memory, where some of the lists live then. */
    setModule(module) {
        this.module = module;
        this.mem = module ? new Memory(module, module.lists, TRIG_TABLES) : null;
        this.lists = this.model.lists.map((l, i) => (this.mem?.has(i) ? this.mem.list(i) : l.array.slice()));
    }
    /** The items of a list, only to be read, and only until the work goes on. */
    listItems(i) { this.gpu?.give(i); return this.itemsHere(i); }
    /** The same as the processor has them (gpu.js: the graphics card may have newer ones). */
    itemsHere(i) { return this.mem?.has(i) ? this.mem.items(i) : this.lists[i]; }
    /** The list holds these numbers from now on. */
    fillList(i, values) {
        this.gpu?.wrote(i);
        if (this.mem?.has(i)) { this.mem.assign(i, values); return; }
        const L = this.lists[i];
        L.length = 0;
        for (let k = 0; k < values.length; k++) L.push(values[k]);
    }
    /** Called by the compiled code: imports are the functions the module calls back; gives the module's functions. */
    startModule(imports) {
        const module = new WebAssembly.Module(this.module.bytes);
        return new WebAssembly.Instance(module, { js: { memory: this.mem.memory, ...imports }, math: Math }).exports;
    }

    /* ----------------------------------------------------------------------- state --- */

    /** Everything back to what the project file says. */
    reset() {
        // Entry puts back what the work started with, except its shared and real-time variables and lists
        const fresh = this.fresh;
        this.fresh = false;
        const kept = fresh ? null : this.keptGlobals.map((i) => this.globalGet[i]());
        this.resetGlobals();
        if (kept) this.keptGlobals.forEach((i, k) => this.globalSet[i](kept[k]));
        markRunner(this);
        if (this.saves) {
            // what the last save left, which the code (made before it) does not know
            for (const i of this.saved.globals) this.globalSet[i](this.model.globals[i].value);
            for (const i of this.saved.flags) this.globalSet[i](1);
        }
        this.model.lists.forEach((l, i) => {
            if (!fresh && (l.isCloud || l.isRealTime)) return;
            this.fillList(i, l.array);
        });
        this.rafQueue = [];
        this.answered = [];
        this.raf = false;
        this.display = new Map(this.scenes.map((s) => [s.id, []]));
        for (const target of this.targets) {
            target.threads = [];
            target.clones = [];
            const e = target.makeMain();
            e.v = target.initialLocals();
            target.entity = e;
            this.mains[target.index] = e;
            this.host.measureText?.(e, target.fontApart);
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
        this.model.tables.forEach((t, i) => resetTable(this.tables[i], t, fresh));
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
        m.globals.forEach((v, i) => add(v, () => this.globalGet[i](), v.isRealTime ? (x) => this.cloud.poke(i, x) : (x) => this.globalSet[i](x), null));
        m.lists.forEach((v, i) => add(v, () => { this.gpu?.give(i); return this.lists[i]; }, null, null));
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
        this.runs++; // what a stopped run still waits for outside the frames can tell that it is over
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
                const job = thread.job;
                if (job !== null) {
                    if (job.raf || !job.done) continue;
                    thread.job = null;
                }
                this.current = thread;
                let r;
                try {
                    r = thread.gen.next();
                } catch (err) {
                    r = ENDED;
                    if (err !== STOP) this.fail(err, thread);
                }
                if (r.done || thread.detached) thread.done = true;
                else if (r.value !== undefined) this.park(thread, r.value);
            }
        }
        this.current = null;
        const cloud = this.cloud;
        if (cloud.busy) cloud.land();
        if (this.castQueue.length) {
            const queue = this.castQueue;
            this.castQueue = [];
            for (let i = 0; i < queue.length; i++) this.raise('message', queue[i]);
        }
        if (this.rafQueue.length) this.afterFrame();
        cloud.flush();
        if (this.answered.length) for (const go of this.answered.splice(0)) go();
        if (this.threads !== null && this.gpu) this.threads.spare(this.gpu.making);
        if (this.gpu !== null) this.gpu.afterTick();
        if (this.threads !== null) this.threads.afterTick(performance.now() - this.frameStart);
        if (this.pending) this.settle();
    }

    park(thread, job) {
        thread.job = job;
        if (job.raf) this.rafQueue.push(thread);
    }

    /** The threads that go on out of the frame loop (Entry: from an animation frame), each once. */
    afterFrame() {
        const queue = this.rafQueue;
        this.rafQueue = [];
        this.raf = true;
        for (let i = 0; i < queue.length; i++) {
            const thread = queue[i];
            if (thread.done || thread.job === null) continue;
            if (!thread.job.done) { this.rafQueue.push(thread); continue; }
            thread.job = null;
            this.current = thread;
            let r;
            try {
                r = thread.gen.next();
            } catch (err) {
                r = ENDED;
                if (err !== STOP) this.fail(err, thread);
            }
            if (r.done || thread.detached) thread.done = true;
            else if (r.value !== undefined) this.park(thread, r.value);
        }
        this.raf = false;
        this.current = null;
        if (this.cloud.busy) this.cloud.land();
    }

    settle() {
        const what = this.pending;
        this.pending = null;
        if (what === 'stop') this.host.beforeStop?.(); // the variables still hold what the work left
        if (this.cloud.busy) this.cloud.land();
        this.cloud.flush();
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

    /**
     * A thread that waited for something from outside (an answer from a server) goes on as soon as
     * it has come, between two frames: Entry does what is left of the block then. In a script the
     * thread then waits for its turn in the next frame (the code yields). A function goes on from
     * an animation frame in Entry: here at once when it had asked from the frame loop, and after
     * the next frame when it had asked from an animation frame itself (`late`; the code yields RAF).
     */
    wake(thread, job, run) {
        if (!this.running || run !== this.runs || thread.done || thread.job !== job) return;
        thread.job = null;
        this.raf = job.fn === true;
        this.late = job.late === true;
        this.current = thread;
        let r;
        try {
            r = thread.gen.next();
        } catch (err) {
            r = ENDED;
            if (err !== STOP) this.fail(err, thread);
        }
        if (r.done || thread.detached) thread.done = true;
        else if (r.value !== undefined) this.park(thread, r.value);
        this.raf = false;
        this.late = false;
        this.current = null;
        if (this.cloud.busy) this.cloud.land();
        if (this.pending) this.settle();
    }

    /** The same from outside a frame (what a block waited for failed): the work stops then, not in the next frame. */
    failLater(err, thread, run) {
        if (!this.running || run !== this.runs) return;
        this.fail(err, thread);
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
        this.mouse.moved = true;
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
