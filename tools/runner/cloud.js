/**
 * Entry's real-time variables and lists.
 *
 * Entry keeps them on a server of its own (socket.io at /cv of the site): every write of a block
 * goes there as one "action", the server puts the actions of all players in one order (seq) and
 * answers each with the operation as it was carried out; every player applies the operations in
 * that order. This file is that client, written to do what Entry's own (CloudVariable.js and
 * dmet.js of entry-js, as the site serves them) does on the wire, so that a work run here and the
 * same work run in Entry share their real-time variables.
 *
 * Three parts:
 *   CloudCopy  what the server holds, as far as it told us (Entry's "dmet")
 *   CloudLink  the socket and the order of the operations; outlives a rebuild of the runtime
 *   CloudVars  the runtime's side: what a block's write does and when the thread goes on
 *
 * A write as Entry does it (CloudVars, exact = true) is not at once in the variable:
 *   - the server knows the variable and we are connected: the write is sent, it lands when the
 *     answer comes, and the thread waits for that;
 *   - the server knows it and we are not connected: it lands at once;
 *   - nobody told us about the variable (a work file, a viewer who is not signed in: the server
 *     turns those away): it lands after the frame.
 *   In all three the thread goes on a frame later at the earliest. Adding to a real-time list is
 *   the exception: Entry does not wait for it, so the block after it does not see the item yet.
 * For works made for tessvm (exact = false) a write is in the variable at once and the thread does
 * not wait, as there: the runtime's copy is then the server's state with the writes not answered
 * yet played on top, and it is made anew whenever an answer or somebody else's operation comes.
 */
import { canonical } from './helpers.js';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
/** A key for a list item the server gave none for (Entry makes one up as well). */
export function makeKey() {
    let out = '';
    for (let i = 0; i < 12; i++) out += ALPHABET[Math.floor(Math.random() * 36)];
    return out + Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36);
}

/** A value of the server's for a variable of the runtime. */
export function fromWire(v) {
    if (typeof v === 'number') return v === v ? v : 0;
    if (typeof v === 'string') return canonical(v);
    if (typeof v === 'boolean') return v;
    return 0;
}
/** A value of the runtime's as it is sent (JSON carries numbers, texts and booleans). */
export function toWire(v) {
    if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') return v;
    return v === undefined || v === null ? 0 : String(v);
}

/* ============================================================== the server's state === */

const plain = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

export class CloudCopy {
    /** @param variables what "welcome" carries: an array of variables, or Entry's { variable, list } object */
    constructor(variables) {
        this.vars = new Map(); // id -> { id, _id, type: 'variable' | 'slide', value }
        this.lists = new Map(); // id -> { id, _id, cells: [{ key, data }], byKey: Map }
        if (Array.isArray(variables)) for (const v of variables) this.add(v);
        else if (plain(variables)) {
            for (const group of [variables.variable, variables.slide, variables.list]) {
                if (plain(group)) for (const v of Object.values(group)) this.add(v);
            }
        }
    }
    add(v) {
        if (!plain(v) || v.id === undefined || v.id === null) return;
        const id = String(v.id);
        const type = String(v.variableType ?? 'variable');
        if (type === 'variable' || type === 'slide') {
            this.vars.set(id, { id, _id: v._id, type, value: v.value === undefined ? '' : v.value });
        } else if (type === 'list') {
            const list = { id, _id: v._id, cells: [], byKey: new Map() };
            const put = (key, data) => {
                const cell = { key: key === undefined || key === null ? makeKey() : String(key), data };
                list.cells.push(cell);
                list.byKey.set(cell.key, cell);
            };
            if (Array.isArray(v.array)) {
                for (const item of v.array) {
                    if (plain(item)) put(item.key ?? item._key, item.data);
                    else put(undefined, item);
                }
            } else if (Array.isArray(v.list) && plain(v.value)) {
                for (const key of v.list) put(key, v.value[key]);
            }
            this.lists.set(id, list);
        }
    }
    variable(id) { return this.vars.get(id) ?? null; }
    list(id) { return this.lists.get(id) ?? null; }

    /** The item an operation names: by key (a text) or by place (a number), as dmetList.get. */
    static cellOf(list, key) {
        if (typeof key === 'number') return list.cells[key];
        if (typeof key === 'string') return list.byKey.get(key);
        return undefined;
    }

    /**
     * Carries an operation out, as dmet.exec does. Returns what changed: { variable } or { list },
     * or null when it changed nothing. A key the operation lacked is written into it.
     */
    exec(op) {
        if (!plain(op)) return null;
        const id = String(op.id);
        const type = op.variableType;
        if (type === 'variable' || type === 'slide') {
            const variable = this.vars.get(id);
            if (!variable || op.type !== 'set') return null;
            variable.value = op.value;
            return { variable };
        }
        if (type !== 'list') return null;
        const list = this.lists.get(id);
        if (!list) return null;
        const cells = list.cells;
        switch (op.type) {
            case 'append': {
                if (!op.key) op.key = makeKey();
                const cell = { key: String(op.key), data: op.data };
                list.byKey.set(cell.key, cell);
                cells.push(cell);
                return { list };
            }
            case 'insert': {
                if (!op.key) op.key = makeKey();
                const cell = { key: String(op.key), data: op.data };
                let at = op.index;
                if (op.anchor === '') at = cells.length;
                else if (op.anchor && list.byKey.has(String(op.anchor))) at = cells.indexOf(list.byKey.get(String(op.anchor)));
                list.byKey.set(cell.key, cell);
                cells.splice(typeof at === 'number' ? at : 0, 0, cell);
                return { list };
            }
            case 'delete': {
                const key = op.key ? op.key : op.index;
                const cell = CloudCopy.cellOf(list, key);
                if (!cell) return null;
                const at = typeof key === 'number' ? key : cells.indexOf(cell);
                list.byKey.delete(cell.key);
                cells.splice(at, 1);
                return { list };
            }
            case 'replace': {
                const cell = CloudCopy.cellOf(list, op.key);
                if (!cell) return null;
                if (!op.newKey) op.newKey = makeKey();
                list.byKey.delete(cell.key);
                cell.key = String(op.newKey);
                cell.data = op.data;
                list.byKey.set(cell.key, cell);
                return { list };
            }
            default:
                return null;
        }
    }
}

/* The operations as Entry's getOperation shapes them (the order of the fields too; what is undefined is not sent). */
// (a slide variable is a 'variable' to Entry's client, whatever the server called it)
const setOp = (variable, value) => ({ _id: variable._id, id: variable.id, variableType: 'variable', type: 'set', value });
const listOp = (list, key, type, rest) => ({ _id: list._id || undefined, id: list.id, variableType: 'list', key, type, ...rest });

/* ==================================================================== the socket === */

/**
 * socket.io 2 (engine.io 3) over one WebSocket, as much of it as Entry's client uses: events, events
 * with an answer both ways, the heartbeat, and coming back twice after the line dropped.
 *
 * on: { connect(), disconnect(reason), connectError(), event(name, args, answer) }
 */
class Socket {
    constructor(url, on, env = {}) {
        this.url = url;
        this.on = on;
        this.WebSocket = env.WebSocket ?? globalThis.WebSocket;
        this.setTimeout = env.setTimeout ?? ((fn, ms) => setTimeout(fn, ms));
        this.clearTimeout = env.clearTimeout ?? ((t) => clearTimeout(t));
        this.random = env.random ?? Math.random;
        this.ws = null;
        this.connected = false;
        this.closed = false; // for good
        this.attempts = 0; // tries to come back since the line was last up
        this.acks = new Map();
        this.ackId = 0;
        this.timers = { open: null, ping: null, pong: null, retry: null };
        this.pingEvery = 25000;
        this.pongWithin = 20000;
        this.open();
    }
    stop(name) {
        if (this.timers[name] !== null) { this.clearTimeout(this.timers[name]); this.timers[name] = null; }
    }
    open() {
        if (this.closed) return;
        let ws;
        try { ws = new this.WebSocket(this.url); } catch { this.lost(null, false); return; }
        this.ws = ws;
        this.served = false; // the server said goodbye itself
        this.timers.open = this.setTimeout(() => { this.timers.open = null; try { ws.close(); } catch { /* gone */ } this.lost(ws, false); }, 5000);
        ws.onmessage = (event) => { if (this.ws === ws) this.frame(String(event.data)); };
        ws.onclose = () => this.lost(ws, this.served);
        ws.onerror = () => {};
    }
    /** The line is gone (or never came up). */
    lost(ws, served) {
        if (ws !== null && this.ws !== ws) return;
        this.ws = null;
        for (const name of ['open', 'ping', 'pong']) this.stop(name);
        const was = this.connected;
        this.connected = false;
        if (this.closed) return;
        this.dropAcks();
        if (was) this.on.disconnect('transport close');
        else if (!served) this.on.connectError();
        if (this.closed || served) return; // socket.io does not come back after the server's own goodbye
        if (this.attempts >= 2) return;
        const delay = Math.min(1000 * 2 ** this.attempts, 5000);
        this.attempts++;
        this.stop('retry');
        this.timers.retry = this.setTimeout(() => { this.timers.retry = null; this.open(); }, delay * (0.5 + this.random()));
    }
    send(text) {
        try { if (this.ws && this.ws.readyState === 1) this.ws.send(text); } catch { /* the close event follows */ }
    }
    beat() {
        this.stop('ping');
        this.timers.ping = this.setTimeout(() => {
            this.timers.ping = null;
            this.send('2');
            const ws = this.ws;
            this.stop('pong');
            this.timers.pong = this.setTimeout(() => { this.timers.pong = null; try { ws?.close(); } catch { /* gone */ } this.lost(ws, false); }, this.pongWithin);
        }, this.pingEvery);
    }
    frame(text) {
        switch (text.charCodeAt(0)) {
            case 48: { // open
                this.stop('open');
                try {
                    const hello = JSON.parse(text.slice(1));
                    if (hello.pingInterval > 0) this.pingEvery = hello.pingInterval;
                    if (hello.pingTimeout > 0) this.pongWithin = hello.pingTimeout;
                } catch { /* the defaults */ }
                this.beat();
                return;
            }
            case 49: // close
                try { this.ws?.close(); } catch { /* gone */ }
                return;
            case 50: this.send('3'); return; // a ping of the server's
            case 51: this.stop('pong'); this.beat(); return;
            case 52: break;
            default: return;
        }
        const kind = text.charCodeAt(1);
        if (kind === 48) { // connected to the namespace
            if (this.connected) return;
            this.connected = true;
            this.attempts = 0;
            this.on.connect();
            return;
        }
        if (kind === 49) { // the server says goodbye: the line is of no more use (socket.io hangs up too)
            this.served = true;
            const was = this.connected;
            this.connected = false;
            for (const name of ['open', 'ping', 'pong']) this.stop(name);
            this.dropAcks();
            if (was) this.on.disconnect('io server disconnect');
            try { this.ws?.close(); } catch { /* gone */ }
            return;
        }
        if (kind === 52) { this.on.event('error', [], null); return; }
        if (kind !== 50 && kind !== 51) return;
        let at = 2;
        while (at < text.length && text.charCodeAt(at) >= 48 && text.charCodeAt(at) <= 57) at++;
        const id = at > 2 ? Number(text.slice(2, at)) : null;
        let args;
        try { args = JSON.parse(text.slice(at)); } catch { return; }
        if (!Array.isArray(args)) return;
        if (kind === 51) { // an answer to something we sent
            const fn = this.acks.get(id);
            if (fn) { this.acks.delete(id); fn(args, true); }
            return;
        }
        const name = String(args[0]);
        const answer = id === null ? null : (...back) => this.send('43' + id + JSON.stringify(back));
        this.on.event(name, args.slice(1), answer);
    }
    /** @param answered (args, true) when the server answers, ([], false) when the line dropped first */
    emit(name, args, answered) {
        let id = '';
        if (answered) { id = String(this.ackId++); this.acks.set(Number(id), answered); }
        this.send('42' + id + JSON.stringify([name, ...args]));
    }
    dropAcks() {
        if (!this.acks.size) return;
        const waiting = [...this.acks.values()];
        this.acks.clear();
        for (const fn of waiting) fn([], false);
    }
    close() {
        if (this.closed) return;
        this.closed = true;
        const was = this.connected;
        this.connected = false;
        for (const name of Object.keys(this.timers)) this.stop(name);
        const ws = this.ws;
        this.ws = null;
        try { ws?.close(); } catch { /* gone */ }
        this.dropAcks();
        if (was) this.on.disconnect('io client disconnect');
    }
}

/** The address socket.io makes of Entry's server info ({ url, query, type }). */
export function socketAddress(info) {
    const base = new URL(String(info.url));
    const scheme = base.protocol === 'http:' || base.protocol === 'ws:' ? 'ws:' : 'wss:';
    const q = (v) => encodeURIComponent(String(v));
    return `${scheme}//${base.host}/cv/?type=${q(info.type)}&q=${q(info.query)}&stream=1&EIO=3&transport=websocket`;
}

/* ====================================================================== the link === */

export class CloudLink {
    /** @param env { WebSocket, setTimeout, clearTimeout, random }: for tests */
    constructor(env = {}) {
        this.env = env;
        this.socket = null;
        this.copy = null; // what the server holds; null until it said so
        this.vars = null; // the CloudVars of the runtime in use
        this.state = 'idle'; // 'idle' | 'connecting' | 'online' | 'offline' | 'blocked'
        this.blockedBy = '';
        this.onState = null;
        this.held = null; // operations that came before the welcome was complete
        this.chunked = null; // a welcome that comes in pieces
        this.seq = 0; // the last operation carried out
        this.snapshotSeq = {}; // per variable: the operation its welcome copy already includes
        this.waiting = new Map(); // seq -> { op, done }: came ahead of their turn
        this.gapTimer = null;
        this.welcomed = false;
        this.drops = 0;
        this.settle = null;
    }
    get connected() { return this.socket !== null && this.socket.connected; }
    setState(state) {
        if (this.state === state) return;
        this.state = state;
        this.onState?.(state);
    }

    /**
     * Connects. Resolves when it is known where we stand: welcomed, turned away, or no line.
     * @param info { url, query, type }: Entry's cloudServerInfo
     */
    connect(info) {
        if (this.socket || this.state === 'blocked' || !info || !info.url) return Promise.resolve();
        this.setState('connecting');
        return new Promise((resolve) => {
            this.settle = () => { this.settle = null; resolve(); };
            this.held = [];
            this.socket = new Socket(socketAddress(info), {
                connect: () => { this.welcomed = false; this.chunked = null; this.held = []; },
                connectError: () => { if (!this.welcomed) this.setState('offline'); this.settle?.(); },
                disconnect: () => {
                    this.chunked = null;
                    this.setState(this.state === 'blocked' ? 'blocked' : 'offline');
                    this.settle?.();
                    if (!this.welcomed && ++this.drops > 2) this.socket?.close();
                },
                event: (name, args, answer) => this.event(name, args, answer),
            }, this.env);
        });
    }
    close() {
        const socket = this.socket;
        this.socket = null;
        socket?.close();
        this.clearGap();
        this.flushWaiting();
        if (this.state !== 'blocked') this.setState('offline');
        this.settle?.();
    }

    event(name, args, answer) {
        const first = args[0];
        switch (name) {
            case 'action':
                if (this.held) this.held.push(first);
                else this.inOrder(first, null);
                return;
            case 'welcome':
                this.welcome(plain(first) ? first : {});
                return;
            case 'welcome:begin': {
                const { variables = [], isOffline, seq } = plain(first) ? first : {};
                const lists = {};
                if (Array.isArray(variables)) {
                    for (const v of variables) if (plain(v) && v.variableType === 'list') { v.array = []; lists[v.id] = v.array; }
                }
                this.chunked = { variables, isOffline, lists, seq, snapshotSeq: {} };
                return;
            }
            case 'welcome:chunk': {
                const { id, seq, keys = [], values = [] } = plain(first) ? first : {};
                const list = this.chunked?.lists[id];
                if (list && Array.isArray(keys) && Array.isArray(values)) {
                    this.chunked.snapshotSeq[id] = seq;
                    for (let i = 0; i < keys.length; i++) list.push({ key: keys[i], data: values[i] });
                }
                answer?.();
                return;
            }
            case 'welcome:end': {
                const whole = this.chunked;
                this.chunked = null;
                if (whole) this.welcome(whole);
                return;
            }
            case 'reset':
                this.copy = new CloudCopy(first);
                this.vars?.loaded();
                return;
            case 'check':
                this.socket?.emit('imAlive', [first], null);
                return;
            case 'blocked':
                this.blockedBy = String((plain(first) ? first.reason : '') ?? '');
                this.setState('blocked');
                this.socket?.close();
                this.settle?.();
                return;
            case 'changeMode':
                if (first === 'offline') this.socket?.close();
                this.settle?.();
                return;
            default:
        }
    }

    welcome({ variables = [], isOffline, seq = 0, snapshotSeq = {} }) {
        this.welcomed = true;
        this.drops = 0;
        this.copy = new CloudCopy(variables);
        this.clearGap();
        this.flushWaiting();
        this.seq = Number(seq) || 0;
        this.snapshotSeq = plain(snapshotSeq) ? snapshotSeq : {};
        this.vars?.loaded();
        const held = this.held ?? [];
        this.held = null;
        for (const op of held) {
            try {
                if (this.seq && plain(op) && op.seq) this.inOrder(op, null);
                else if (!this.has(op)) this.apply(op);
            } catch (err) { console.warn(err); }
        }
        if (isOffline) {
            this.socket?.close();
            this.setState('offline');
        } else this.setState(this.connected ? 'online' : 'offline');
        this.settle?.();
    }
    /** An item an early append or insert names is already in the welcome copy. */
    has(op) {
        if (!plain(op) || op.variableType !== 'list' || (op.type !== 'append' && op.type !== 'insert') || !op.key) return false;
        return Boolean(this.copy?.list(String(op.id))?.byKey.has(String(op.key)));
    }

    apply(op) {
        const changed = this.copy?.exec(op);
        if (changed) this.vars?.changed(changed, op);
    }
    clearGap() {
        if (this.gapTimer !== null) { (this.env.clearTimeout ?? clearTimeout)(this.gapTimer); this.gapTimer = null; }
    }
    flushWaiting() {
        const waiting = [...this.waiting.values()];
        this.waiting.clear();
        for (const w of waiting) w.done?.();
    }
    /** Carries an operation out when its turn has come (the server numbers them). */
    inOrder(op, done) {
        const seq = plain(op) ? op.seq : 0;
        if (!this.seq || !seq) { this.apply(op); done?.(); return; }
        if (seq <= this.seq || this.waiting.has(seq)) { done?.(); return; }
        this.waiting.set(seq, { op, done });
        this.drain(false);
    }
    drain(force) {
        this.clearGap();
        let jump = force;
        while (this.waiting.size) {
            let next = this.seq + 1;
            if (!this.waiting.has(next)) {
                if (!jump) break;
                next = Math.min(...this.waiting.keys()); // the one in between is not coming any more
            }
            jump = false;
            const { op, done } = this.waiting.get(next);
            this.waiting.delete(next);
            this.seq = next;
            try { if (!(next <= this.snapshotSeq[op.id])) this.apply(op); } catch (err) { console.warn(err); }
            done?.();
        }
        if (this.waiting.size) this.gapTimer = (this.env.setTimeout ?? setTimeout)(() => { this.gapTimer = null; this.drain(true); }, 1500);
    }

    /**
     * One write. done(op) is called once it has been carried out here, with the operation as it
     * was carried out; done(null) when the server refused it. Without a line the write is carried
     * out here alone.
     */
    request(op, done) {
        if (!this.connected) { this.apply(op); done?.(op); return; }
        this.socket.emit('action', [op], (args, answered) => {
            if (!answered) { this.apply(op); done?.(op); return; } // the line dropped: as if written without one
            const [ok, confirmed] = args;
            if (!ok) { done?.(null); return; }
            const real = plain(confirmed) ? confirmed : op;
            if (this.held) { this.held.push(real); this.apply(real); done?.(real); } else this.inOrder(real, () => done?.(real));
        });
    }
}

/* ============================================================== the runtime's side === */

/** How many writes to one list may be on their way at a time (tessvm mode). */
const WINDOW = 64;

export class CloudVars {
    /** @param vm the runtime (model, globalGet/globalSet, lists) */
    constructor(vm) {
        this.vm = vm;
        this.link = null;
        this.queue = []; // writes that land after the frame
        this.vars = new Map(); // global index -> { id, index, dirty, flying }
        this.lists = new Map(); // list index -> { id, index, cells, pending, flying }
        this.varById = new Map();
        this.listById = new Map();
        vm.model.globals.forEach((v, index) => {
            if (!v.isRealTime) return;
            const info = { id: v.id, index, dirty: false, flying: false };
            this.vars.set(index, info);
            this.varById.set(v.id, info);
        });
        vm.model.lists.forEach((v, index) => {
            if (!v.isRealTime) return;
            // pending: our writes not answered yet, the first `flying` of them sent
            const info = { id: v.id, index, cells: null, pending: [], flying: 0, pumping: false };
            this.lists.set(index, info);
            this.listById.set(v.id, info);
        });
        this.dirtyVars = new Set();
        this.dirtyLists = new Set();
    }
    get any() { return this.vars.size + this.lists.size > 0; }
    /** Something waits for the end of the frame. */
    get busy() { return this.queue.length > 0; }

    attach(link) {
        if (this.link && this.link.vars === this) this.link.vars = null;
        this.link = link;
        if (link) {
            link.vars = this;
            if (link.copy) this.loaded();
        }
    }
    detach() { this.attach(null); }

    knownVar(info) { return this.link?.copy?.variable(info.id) ?? null; }
    knownList(info) { return this.link?.copy?.list(info.id) ?? null; }
    touch() {
        this.vm.monitorVersion++;
        this.vm.host.cloudChanged?.();
    }

    /* --------------------------------------------------- from the link --- */

    /** The server's state came (again): everything it knows is as it says. */
    loaded() {
        for (const info of this.vars.values()) {
            info.dirty = false;
            info.flying = false;
            const entry = this.knownVar(info);
            if (entry) this.vm.globalSet[info.index](fromWire(entry.value));
        }
        for (const info of this.lists.values()) {
            info.pending = [];
            info.flying = 0;
            const entry = this.knownList(info);
            if (entry) this.rebuild(info, entry);
            else info.cells = null;
        }
        this.dirtyVars.clear();
        this.dirtyLists.clear();
        this.touch();
    }
    /** An operation was carried out on the copy. */
    changed(what, op) {
        if (what.variable) {
            const info = this.varById.get(what.variable.id);
            if (!info || info.dirty || info.flying) return; // our own write is newer
            this.vm.globalSet[info.index](fromWire(what.variable.value));
        } else {
            const info = this.listById.get(what.list.id);
            if (!info) return;
            const list = this.vm.lists[info.index];
            if (op.type === 'append' && info.pending.length === 0 && info.cells !== null && info.cells.length === what.list.cells.length - 1) {
                info.cells.push(what.list.cells[what.list.cells.length - 1]);
                list.push(fromWire(op.data));
            } else this.rebuild(info, what.list);
        }
        this.touch();
    }
    /** The runtime's list: the server's, with the writes not answered yet on top. */
    rebuild(info, entry) {
        const cells = entry.cells.slice();
        const list = this.vm.lists[info.index];
        list.length = 0;
        for (let i = 0; i < cells.length; i++) list.push(fromWire(cells[i].data));
        for (const w of info.pending) {
            switch (w.type) {
                case 'append': cells.push(w.cell); list.push(w.data); break;
                case 'insert': {
                    let at = w.before ? cells.indexOf(w.before) : cells.length;
                    if (at < 0) at = cells.length;
                    cells.splice(at, 0, w.cell);
                    list.splice(at, 0, w.data);
                    break;
                }
                case 'delete': {
                    const at = cells.indexOf(w.cell);
                    if (at >= 0) { cells.splice(at, 1); list.splice(at, 1); }
                    break;
                }
                default: {
                    const at = cells.indexOf(w.cell);
                    if (at >= 0) list[at] = w.data;
                }
            }
        }
        info.cells = cells;
    }

    /* ------------------------------------------- writes as Entry does them --- */

    /** Runs what waited for the end of the frame. */
    land() {
        const queue = this.queue;
        this.queue = [];
        for (let i = 0; i < queue.length; i++) queue[i]();
        this.vm.monitorVersion++;
    }
    later(job, fn) {
        this.queue.push(() => { fn(); job.done = true; });
        return job;
    }

    /**
     * set and change. Returns what the thread waits for: { done, raf }.
     * @param now a slide variable: Entry puts the value into it before it asks the server
     */
    set(index, value, raf, now) {
        const job = { done: false, raf };
        const info = this.vars.get(index);
        const entry = info ? this.knownVar(info) : null;
        if (!entry) {
            if (now) this.vm.globalSet[index](value);
            return this.later(job, () => { this.vm.globalSet[index](value); });
        }
        this.link.request(setOp(entry, toWire(value)), () => { job.done = true; });
        return job;
    }
    /** A write that comes from outside the work's threads (somebody drags a slide variable). */
    poke(index, value) {
        this.put(index, value);
        this.flush();
        this.vm.monitorVersion++;
    }
    /** Adding to a list: Entry does not wait for it. */
    append(index, value) {
        const info = this.lists.get(index);
        const entry = info ? this.knownList(info) : null;
        if (!entry) { this.queue.push(() => { this.vm.lists[index].push(value); }); return; }
        this.link.request(listOp(entry, undefined, 'append', { data: toWire(value) }), null);
    }
    /** Adding to a list that is shared as well as real-time: that one Entry does wait for. */
    appendWait(index, value, raf) {
        const job = { done: false, raf };
        const info = this.lists.get(index);
        const entry = info ? this.knownList(info) : null;
        if (!entry) return this.later(job, () => { this.vm.lists[index].push(value); });
        this.link.request(listOp(entry, undefined, 'append', { data: toWire(value) }), () => { job.done = true; });
        return job;
    }
    /*
     * Removing, inserting, changing an item. null: the block does nothing with this place (the
     * rules are those of the helpers for ordinary lists), and nothing is waited for.
     */
    remove(index, at, raf) {
        const list = this.vm.lists[index];
        const k = this.vm.H.lidx(list, at);
        if (k !== k || k > list.length) return null;
        const job = { done: false, raf };
        const info = this.lists.get(index);
        const entry = info ? this.knownList(info) : null;
        if (!entry) return this.later(job, () => { list.splice(k - 1, 1); });
        const cell = entry.cells[k - 1];
        if (!cell) { job.done = true; return job; } // Entry asks the server for nothing that it has
        this.link.request(listOp(entry, cell.key, 'delete', { index: k - 1 }), () => { job.done = true; });
        return job;
    }
    insert(index, at, value, raf) {
        const list = this.vm.lists[index];
        const k = this.vm.H.lidx(list, at);
        if (k !== k || k == 0 || k > list.length + 1) return null;
        const job = { done: false, raf };
        const info = this.lists.get(index);
        const entry = info ? this.knownList(info) : null;
        if (!entry) return this.later(job, () => { list.splice(k - 1, 0, value); });
        if (!Number.isInteger(k) || k < 1) { job.done = true; return job; }
        this.link.request(listOp(entry, undefined, 'insert', { index: k - 1, data: toWire(value), beforeKey: entry.cells[k - 1]?.key }), () => { job.done = true; });
        return job;
    }
    replace(index, at, value, raf) {
        const list = this.vm.lists[index];
        const k = this.vm.H.lidx(list, at);
        if (!((k | 0) === k && k > 0 && k <= list.length)) return null;
        const job = { done: false, raf };
        const info = this.lists.get(index);
        const entry = info ? this.knownList(info) : null;
        if (!entry) return this.later(job, () => { if (k <= list.length) list[k - 1] = value; });
        const cell = entry.cells[k - 1];
        if (!cell) { job.done = true; return job; }
        this.link.request(listOp(entry, cell.key, 'replace', { data: toWire(value), newKey: undefined }), () => { job.done = true; });
        return job;
    }

    /* ------------------------------------------ writes as tessvm does them --- */

    /** set and change: in the variable at once; the last value of the frame is what is sent. */
    put(index, value) {
        this.vm.globalSet[index](value);
        const info = this.vars.get(index);
        if (!info || !this.knownVar(info)) return;
        info.dirty = true;
        this.dirtyVars.add(info);
    }
    /**
     * The record of a list the server knows, if it is in step with the runtime's list (something
     * that wrote into the runtime's list directly, as an extension can, puts it out of step until
     * the next operation from the server: the writes in between stay here).
     */
    tracked(index) {
        const info = this.lists.get(index);
        if (!info || info.cells === null || info.cells.length !== this.vm.lists[index].length || !this.knownList(info)) return null;
        return info;
    }
    add(index, value) {
        const info = this.tracked(index);
        const list = this.vm.lists[index];
        if (!info) { list.push(value); return; }
        const cell = { key: null, data: null };
        info.cells.push(cell);
        list.push(value);
        info.pending.push({ type: 'append', cell, before: null, data: value });
        this.dirtyLists.add(info);
    }
    insertNow(index, at, value) {
        const info = this.tracked(index);
        const list = this.vm.lists[index];
        if (!info) { this.vm.H.lins(list, at, value); return; }
        const k = this.vm.H.lidx(list, at);
        if (!(Number.isInteger(k) && k >= 1 && k <= list.length + 1)) return;
        const cell = { key: null, data: null };
        const before = info.cells[k - 1] ?? null;
        info.cells.splice(k - 1, 0, cell);
        list.splice(k - 1, 0, value);
        info.pending.push({ type: 'insert', cell, before, data: value });
        this.dirtyLists.add(info);
    }
    removeNow(index, at) {
        const info = this.tracked(index);
        const list = this.vm.lists[index];
        if (!info) { this.vm.H.lrem(list, at); return; }
        const k = this.vm.H.lidx(list, at);
        if (!(Number.isInteger(k) && k >= 1 && k <= list.length)) return;
        const cell = info.cells[k - 1];
        info.cells.splice(k - 1, 1);
        list.splice(k - 1, 1);
        info.pending.push({ type: 'delete', cell, before: null, data: null });
        this.dirtyLists.add(info);
    }
    replaceNow(index, at, value) {
        const info = this.tracked(index);
        const list = this.vm.lists[index];
        if (!info) { this.vm.H.lset(list, at, value); return; }
        const k = this.vm.H.lidx(list, at);
        if (!(Number.isInteger(k) && k >= 1 && k <= list.length)) return;
        list[k - 1] = value;
        info.pending.push({ type: 'replace', cell: info.cells[k - 1], before: null, data: value });
        this.dirtyLists.add(info);
    }

    /** Sends what the frame wrote (tessvm mode). */
    flush() {
        if (this.dirtyVars.size) {
            const vars = [...this.dirtyVars];
            this.dirtyVars.clear();
            for (const info of vars) this.sendVar(info);
        }
        if (this.dirtyLists.size) {
            const lists = [...this.dirtyLists];
            this.dirtyLists.clear();
            for (const info of lists) this.pump(info);
        }
    }
    sendVar(info) {
        if (!info.dirty || info.flying) return;
        const entry = this.knownVar(info);
        info.dirty = false;
        if (!entry) return;
        info.flying = true;
        this.link.request(setOp(entry, toWire(this.vm.globalGet[info.index]())), () => {
            info.flying = false;
            if (info.dirty) { this.sendVar(info); return; }
            // nothing newer of ours: the variable is what the server has now
            const now = this.knownVar(info);
            if (now) { this.vm.globalSet[info.index](fromWire(now.value)); this.touch(); }
        });
    }
    /**
     * Sends the writes to a list in their order, as far as the items they name have their keys
     * (an item of our own has its key when the answer to the write that made it is here).
     */
    pump(info) {
        if (info.pumping) return; // an answer came while sending (without a line it comes at once)
        info.pumping = true;
        try {
            while (info.flying < WINDOW && info.flying < info.pending.length) {
                const entry = this.knownList(info);
                if (!entry) { info.pending = []; info.flying = 0; break; }
                const w = info.pending[info.flying];
                let op;
                if (w.type === 'append') op = listOp(entry, undefined, 'append', { data: toWire(w.data) });
                else if (w.type === 'insert') {
                    if (w.before && w.before.key === null) break; // the item it goes before is not answered yet
                    const at = w.before ? entry.cells.indexOf(w.before) : -1;
                    op = listOp(entry, undefined, 'insert', { index: at < 0 ? entry.cells.length : at, data: toWire(w.data), beforeKey: at < 0 ? undefined : w.before.key });
                } else {
                    if (w.cell.key === null) break;
                    const at = entry.cells.indexOf(w.cell);
                    if (at < 0) { info.pending.splice(info.flying, 1); continue; } // somebody removed the item meanwhile
                    op = w.type === 'delete'
                        ? listOp(entry, w.cell.key, 'delete', { index: at })
                        : listOp(entry, w.cell.key, 'replace', { data: toWire(w.data), newKey: undefined });
                }
                info.flying++;
                this.link.request(op, (confirmed) => this.answered(info, w, confirmed));
            }
        } finally { info.pumping = false; }
    }
    answered(info, w, confirmed) {
        const at = info.pending.indexOf(w);
        if (at < 0) return; // the server's state came anew meanwhile
        info.pending.splice(at, 1);
        info.flying--;
        const entry = this.knownList(info);
        if (!entry) return;
        if (w.type === 'append' || w.type === 'insert') {
            // the item the server made is the one the later writes of ours name
            const real = confirmed && confirmed.key ? entry.byKey.get(String(confirmed.key)) : undefined;
            if (real && real !== w.cell) {
                w.cell.key = real.key;
                w.cell.data = real.data;
                entry.cells[entry.cells.indexOf(real)] = w.cell;
                entry.byKey.set(real.key, w.cell);
            } else if (!real) {
                // refused, or lost on the way: what we meant to do with the item cannot be said any more
                info.pending = info.pending.filter((p, i) => i < info.flying || p.cell !== w.cell);
                for (const p of info.pending) if (p.before === w.cell) p.before = null;
            }
        }
        this.rebuild(info, entry);
        this.touch();
        this.pump(info);
    }
}
