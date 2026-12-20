/**
 * The handle tessvm leaves on its page for other extensions, window.tessvm = { vm, start, stop },
 * in the shape those extensions use, so that they work with this runner as they do with tessvm.
 * Entry Sync is the one this is made for: with no window.Entry on the page it looks for
 * window.tessvm.vm, reads and writes the work's variables through vm.variables
 * ({ name, isList, value, array: [{ data }], revision, setValue(), touch() }) and puts its own
 * functions around vm.tick, vm.start, vm.stop and vm.reset.
 *
 * So the player runs the work through this object, not the runtime itself: what an extension put
 * around tick, start, stop and reset is then called at the same moments as on tessvm.
 *
 * `revision` counts the writes to a variable. The runtime keeps its variables as plain JavaScript
 * variables and counts nothing, so a revision is worked out when it is asked for: the value (for a
 * list, every item) is compared with what it was at the last look. Only the variables somebody
 * asks about cost anything.
 */
import { canonical } from './helpers.js';
import { TY } from './compiler.js';

/** A value from outside, made to be something the compiled code expects in a slot of type `t`. */
function fit(x, t) {
    if (x === undefined || x === null) x = 0;
    else if (typeof x === 'object') x = x.data !== undefined && x.data !== null ? x.data : '';
    if (typeof x === 'string') x = canonical(x);
    else if (typeof x !== 'number' && typeof x !== 'boolean') x = String(x);
    if (!t || t === TY.ANY) return x;
    const is = typeof x === 'number' ? (Number.isInteger(x) ? TY.I : TY.F) : typeof x === 'string' ? TY.S : TY.B;
    if (t & is) return x;
    if (t & TY.S) return String(x);
    if (t & TY.F) return Number(x) || 0;
    if (t & TY.I) return Math.trunc(Number(x)) || 0;
    return x;
}

class BridgeVariable {
    constructor(vm, model, index) {
        this.vm = vm;
        this.index = index;
        this.id = model.id;
        this.name = model.name;
        this.isList = model.isList;
        this.kind = model.isList ? 'list' : model.type;
        this.objectId = null;
        this.isCloud = model.isCloud;
        this.isRealTime = model.isRealTime;
        this.type = (model.isList ? vm.listTypes : vm.globalTypes)?.[index] ?? TY.ANY;
        this.count = 0;
        this.seen = undefined; // the value at the last look (a list: a copy of it)
    }
    get value() {
        return this.isList ? undefined : this.vm.globalGet[this.index]();
    }
    set value(x) { this.setValue(x); }
    setValue(x) {
        if (this.isList) return;
        const v = fit(x, this.type);
        this.vm.globalSet[this.index](v);
        this.seen = v;
        this.count++;
        this.vm.monitorVersion++;
    }
    /** The list as tessvm keeps it: an array of { data }. A copy; assign a new one to change the list. */
    get array() {
        if (!this.isList) return [];
        return this.vm.lists[this.index].map((data) => ({ data }));
    }
    set array(items) {
        if (!this.isList || !Array.isArray(items)) return;
        const list = this.vm.lists[this.index];
        list.length = 0;
        for (let i = 0; i < items.length; i++) list.push(fit(items[i], this.type));
        this.touch();
    }
    /** The items themselves. */
    get values() {
        return this.isList ? this.vm.lists[this.index] : undefined;
    }
    /** Something outside changed the list in place. */
    touch() {
        if (this.isList) this.seen = this.vm.lists[this.index].slice();
        this.count++;
        this.vm.monitorVersion++;
    }
    get revision() {
        if (this.isList) {
            const list = this.vm.lists[this.index];
            const seen = this.seen;
            let changed = !seen || seen.length !== list.length;
            for (let i = 0; !changed && i < list.length; i++) if (list[i] !== seen[i]) changed = true;
            if (changed) {
                // the first look only notes what is there
                if (seen) this.count++;
                this.seen = list.slice();
            }
        } else {
            const v = this.vm.globalGet[this.index]();
            if (v !== this.seen && !(v !== v && this.seen !== this.seen)) {
                if (this.seen !== undefined) this.count++;
                this.seen = v;
            }
        }
        return this.count;
    }
    getValue() { return this.value; }
}

export class Bridge {
    /**
     * @param vm      the runtime
     * @param hooks   { start(), stop() }: what the player does for the two buttons
     */
    constructor(vm, hooks) {
        this.runtime = vm;
        this.hooks = hooks;
        this.stopping = false;
        this.selfStop = false;
        const bridge = this;
        const variables = [
            ...vm.model.globals.map((m, i) => new BridgeVariable(vm, m, i)),
            ...vm.model.lists.map((m, i) => new BridgeVariable(vm, m, i)),
        ];
        // the object other extensions hold; they replace tick, start, stop and reset with their own
        this.vm = {
            variables,
            messages: vm.model.messages.map((m) => ({ id: m.id, name: m.name })),
            get state() { return vm.running ? 'run' : 'stop'; },
            get frameRate() { return vm.fps; },
            get errors() { return vm.errors; },
            tick() { vm.tick(); },
            start() { bridge.hooks.start(); },
            stop() { bridge.realStop(); },
            reset() { /* the runtime has put the work back already; this is the moment after */ },
        };
    }

    /** One frame, through whatever an extension put around tick. */
    tick() { this.vm.tick(); }
    start() { this.vm.start(); }
    stop() { this.vm.stop(); }

    realStop() {
        if (this.selfStop || this.stopping) return;
        this.stopping = true;
        try { this.hooks.stop(); } finally { this.stopping = false; }
    }

    /** The runtime is about to stop by itself (a stop block, an error): tell whoever listens to stop. */
    beforeStop() {
        if (this.stopping || this.selfStop) return;
        this.selfStop = true;
        try { this.vm.stop(); } catch (err) { console.error('[엔트리 AI 키트]', err); } finally { this.selfStop = false; }
    }

    /** The runtime has put every variable back to its start value. */
    afterReset() {
        try { this.vm.reset(); } catch (err) { console.error('[엔트리 AI 키트]', err); }
    }
}
