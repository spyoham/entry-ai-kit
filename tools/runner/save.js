/**
 * What a work keeps between runs, in this browser: the convention of the Entry Save Manager and of
 * tessvm (its runtime/save.js), so that a work written for either saves here as well.
 *
 *   @이름            a variable or list of the whole work whose name begins with @ is kept
 *   @저장            calling the function of this name writes all of them, and waits until they are written
 *   @비동기저장      the same without waiting
 *   @확장프로그램    a variable that is 1 while saving is possible (a work asks before it relies on it)
 *
 * What was kept is read once, when the work is opened, and stands in the variables before the first
 * block runs, at every start. Two things differ from tessvm, both to keep what is there:
 *   - when the values cannot be read, nothing is written either and @확장프로그램 stays as it was.
 *     (tessvm takes them for empty then, and the next save wipes what could not be read.)
 *   - only what has changed is sent, so a small save does not carry a large map along.
 * Shared and real-time variables are left out: they live on Entry's server, and a value kept here
 * would wipe there what others have written since.
 *
 * Nothing here knows where the values go. That is the host's part: savedb.js (IndexedDB) for a page
 * that may keep things itself, savelink.js for one that has to ask the extension.
 */
import { canonical } from './helpers.js';

const FLAG = '@확장프로그램';
const CALLS = { '@저장': 'wait', '@비동기저장': 'async' };

/** Whether a variable's name is the one that tells a work that it can save. */
export const isSaveFlag = (name) => typeof name === 'string' && name.replace(/\s+/g, '') === FLAG;
/** Whether what stands under this name is kept. */
export const isSavedName = (name) => typeof name === 'string' && name.trim().startsWith('@') && !isSaveFlag(name);
/** What calling a function of this name does: 'wait', 'async' or null. (Written with brackets or a space after the @ it is the same name.) */
export function saveCall(label) {
    if (typeof label !== 'string') return null;
    const name = label.trim().replace(/\s*\([^)]*\)\s*$/, '').replace(/^@\s+/, '@');
    return Object.hasOwn(CALLS, name) ? CALLS[name] : null;
}

/** The name something is kept under: without the spaces around it (tessvm writes it so). */
const keyOf = (v) => v.name.trim();
const isGlobal = (v) => v && !v.object && !v.isRealTime && !v.isCloud;
/** Whether a project (as JSON) has anything to keep, or asks whether it could. */
export function usesSaves(project) {
    return (project?.variables ?? []).some((v) => isGlobal(v) && (isSavedName(v.name) || isSaveFlag(v.name)));
}

/** The slots of a model that are kept: { globals, lists, flags }, indices of model.globals and model.lists. */
export function savedSlots(model) {
    const which = (all, test) => all.map((v, i) => (isGlobal(v) && test(v.name) ? i : -1)).filter((i) => i >= 0);
    return { globals: which(model.globals, isSavedName), lists: which(model.lists, isSavedName), flags: which(model.globals, isSaveFlag) };
}

const plain = (x) => (typeof x === 'number' || typeof x === 'string' || typeof x === 'boolean' ? x : 0);
const same = Object.is;
function sameItems(a, b) {
    if (!b || typeof b === 'string' || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) return false;
    return true;
}
const isList = (x) => Array.isArray(x) || x instanceof Float64Array;

/** The kept values of one opened work. It outlives the runtime, which is made anew when the way of calculating changes. */
export class Saves {
    /**
     * @param host  { read() -> Promise<{ stamp, values: Map }>, write({ base, names, values: Map, whole }) -> Promise<{ stamp } | { again: true }> }
     *
     * `stamp` names the state the store was in. A save that leaves out what has not changed says on
     * which state it builds (`base`); if the store has another one by now (the work saved in a second
     * tab), it asks for everything (`again`): the last save counts as a whole, never a mixture.
     */
    static async open(host) {
        let kept;
        try { kept = await host.read(); } catch { kept = await host.read(); } // (a sleeping extension: once more)
        return new Saves(host, kept);
    }
    constructor(host, { stamp = null, values = new Map() } = {}) {
        this.host = host;
        this.stamp = stamp;
        this.values = values; // name -> what the store has, or will have once the writes under way are through
        this.stored = new Set(values.keys()); // the names the store has for certain
        this.names = [];
        this.waiting = new Set(); // names that have changed since the last write was sent
        this.flying = null; // the write under way
        this.next = null; // the one after it
        this.error = null;
        /** (this) after every write, whether it went through (error: null) or not. */
        this.onWrite = null;
    }

    /** Puts the kept values into a model as its start values, before it is compiled: the code is made for what is in them. */
    into(model) {
        const find = (v) => this.values.get(keyOf(v)) ?? this.values.get(v.name);
        const slots = savedSlots(model);
        for (const i of slots.globals) {
            const v = model.globals[i];
            const x = find(v);
            if (x === undefined || isList(x)) continue;
            v.value = canonical(plain(x));
            v.textZero = x === '0';
        }
        for (const i of slots.lists) {
            const l = model.lists[i];
            const x = find(l);
            if (x === undefined || !isList(x)) continue;
            l.array = Array.from(x, (item) => canonical(plain(item)));
            l.textZeros = null;
            for (let k = 0; k < x.length; k++) if (x[k] === '0') (l.textZeros ??= []).push(k);
        }
    }

    /** Takes what the kept variables hold now, and writes what has changed. Settles once it is written; it never fails (see error). */
    write(vm) {
        const { model, saved: slots } = vm;
        for (const i of slots.globals) {
            const v = model.globals[i];
            const key = keyOf(v);
            const x = plain(vm.globalGet[i]());
            if (!this.stored.has(key) || !same(x, this.values.get(key))) { this.values.set(key, x); this.waiting.add(key); }
            v.value = x; // the next start begins with it
        }
        for (const i of slots.lists) {
            const l = model.lists[i];
            const key = keyOf(l);
            const now = vm.listItems(i);
            if (this.stored.has(key) && sameItems(now, this.values.get(key))) { l.array = this.values.get(key); continue; }
            l.array = now.slice();
            this.values.set(key, l.array);
            this.waiting.add(key);
        }
        this.names = [...new Set([...slots.globals.map((i) => keyOf(model.globals[i])), ...slots.lists.map((i) => keyOf(model.lists[i]))])];
        if (!this.names.length) return Promise.resolve();
        // a save asked for while another is under way goes after it; any number of them become one
        if (this.flying) return (this.next ??= this.flying.then(() => { this.next = null; return this.send(); }));
        return this.send();
    }

    send() {
        const { host, names } = this;
        const pack = (which) => new Map(which.map((name) => [name, this.values.get(name)]));
        const changed = names.filter((name) => this.waiting.has(name) || !this.stored.has(name));
        this.waiting.clear();
        const job = (async () => {
            const part = pack(changed);
            const all = pack(names);
            const whole = () => host.write({ base: null, names, values: all, whole: true });
            try {
                let answer;
                try {
                    answer = await host.write({ base: this.stamp, names, values: part, whole: part.size === all.size });
                    if (answer.again) answer = await whole();
                } catch { answer = await whole(); } // (the extension's worker may have been put to sleep in between: once more)
                this.stamp = answer.stamp;
                this.stored = new Set(names);
                this.error = null;
            } catch (err) {
                // what the store has now is not known: the next save sends everything
                this.stamp = null;
                this.stored.clear();
                this.error = err;
            }
            this.flying = null;
            this.onWrite?.(this);
        })();
        this.flying = job;
        return job;
    }
}
