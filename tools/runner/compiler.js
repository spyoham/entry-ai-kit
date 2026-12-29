/**
 * Entry project -> one JavaScript module.
 *
 * What makes the result fast:
 *   - global variables are closure variables, object variables are slots of the entity, function
 *     parameters and local variables are JavaScript parameters and `let`s;
 *   - a whole-program type inference finds the variables, lists, parameters and return values that
 *     only ever hold numbers, so reading them needs no conversion;
 *   - a function that can never give up the frame (no waiting block, no loop iteration that ends
 *     without the "no-yield" trick, ...) becomes a plain function; the rest are generators;
 *   - a loop that nothing else can look into while it runs (no waiting, no call of another
 *     function, only runtime calls that leave variables and scripts alone) reads the global
 *     variables it uses into JavaScript locals once and writes them back when it is left;
 *   - arithmetic is emitted for one of two modes:
 *       'entry'  bit-exact with Entry (bignumber): native when both operands are 32-bit integers,
 *                otherwise the kernels of exact.js;
 *       'js'     the JavaScript operators as they are.
 *
 * Scheduling follows Entry in both modes: a loop gives up the frame once per iteration, an empty
 * branch costs a frame, `wait_until_true(not(continue_repeat))` continues without giving it up.
 */

export const TY = { I: 1, F: 2, S: 4, B: 8, U: 16, N: 3, ANY: 31 };
const { I, F, S, B, U, N, ANY } = TY;

const NUMERIC_RE = /^-?\d+\.?\d*(?:[eE][+-]?\d+)?$/;
const isBlock = (v) => v !== null && typeof v === 'object' && typeof v.type === 'string';
const lit = (v) => JSON.stringify(v);
const text = (v) => (v === null || v === undefined ? '' : String(v));
const isNum = (t) => t !== 0 && (t & ~N) === 0;
const isInt = (t) => t === I;
/** A type nothing has been seen for yet counts as anything when code is chosen. */
const maybeText = (t) => t === 0 || (t & S) !== 0;
const ATOM_RE = /^(?:[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*|\(?-?\d[\w.+-]*\)?)$/;

/** The number a literal stands for when writing it as a number changes nothing a block can see. */
function canonicalNumber(v) {
    if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
    if (typeof v === 'string' && NUMERIC_RE.test(v)) {
        const n = Number(v);
        if (Number.isFinite(n) && String(n) === v) return n;
    }
    return undefined;
}
function numLit(n) {
    if (Object.is(n, -0)) return '(-0)';
    if (n !== n) return 'NaN';
    if (n === Infinity) return 'Infinity';
    if (n === -Infinity) return '(-Infinity)';
    return n < 0 ? `(${n})` : String(n);
}
function typeOfConst(k) {
    if (typeof k === 'number') return Number.isInteger(k) ? I : F;
    if (typeof k === 'string') return S;
    if (typeof k === 'boolean') return B;
    return U;
}
function konst(v) {
    const n = canonicalNumber(v);
    if (n !== undefined) return { c: numLit(n), t: typeOfConst(n), k: n };
    if (typeof v === 'string') return { c: lit(v), t: S, k: v };
    if (typeof v === 'boolean') return { c: String(v), t: B, k: v };
    if (typeof v === 'number') return { c: numLit(v), t: F, k: v };
    return { c: 'null', t: U, k: null };
}
const isI32 = (k) => typeof k === 'number' && (k | 0) === k && !Object.is(k, -0);
/** 2^i * 5^j with small exponents: dividing an integer by it is exact within 20 decimals. */
function dividesPowerOfTen(k) {
    if (!isI32(k) || k === 0) return false;
    let x = Math.abs(k);
    let twos = 0;
    let fives = 0;
    while (x % 2 === 0) { x /= 2; twos++; }
    while (x % 5 === 0) { x /= 5; fives++; }
    return x === 1 && twos <= 20 && fives <= 20;
}
const ident = (s) => String(s).replace(/[^A-Za-z0-9_]/g, (ch) => '$' + ch.charCodeAt(0).toString(36));

export function parseScript(script) {
    if (!script) return [];
    if (typeof script === 'string') {
        if (!script.trim()) return [];
        try { return JSON.parse(script); } catch { return []; }
    }
    return script;
}

const HATS = {
    when_run_button_click: 'start',
    when_some_key_pressed: 'key',
    mouse_clicked: 'mouseDown',
    mouse_click_cancled: 'mouseUp',
    when_object_click: 'objDown',
    when_object_click_canceled: 'objUp',
    when_message_cast: 'message',
    when_scene_start: 'scene',
    when_clone_start: 'clone',
};
const MATH_OPS = new Set(['square', 'root', 'sin', 'cos', 'tan', 'asin_radian', 'acos_radian', 'atan_radian', 'log', 'ln',
    'unnatural', 'floor', 'ceil', 'round', 'factorial', 'abs']);
const LOOP_TRICK = { continue_repeat: 2, stop_repeat: 3 }; // the values Entry's flow constants have

// Marks around every loop in the code being written; promoteGlobals() takes them out again.
const LOOP_OPEN = '\x01';
const LOOP_CLOSE = '\x02';
const WRITE_BACK = '\x03';
/**
 * Runtime calls that start no script, end none, wait for nothing and read no variable: they
 * only look at or change the state of the stage. A loop whose runtime calls are all of this kind
 * (and that calls no function of the work and never gives up the frame) runs from its first round
 * to its last with nothing else in between, so nobody can tell where its global variables are kept.
 */
const QUIET_OPS = new Set(['spin', 'timerValue', 'mouseX', 'mouseY', 'isClicked', 'isKeyPressed', 'isObjectClicked', 'isBoost',
    'isDevice', 'isTouch', 'distanceTo', 'objProp', 'getSize', 'volume', 'speed', 'soundDuration', 'answer', 'userId', 'nickname',
    'touching', 'entityOf',
    'locateXY', 'locateX', 'locateY', 'locateTo', 'moveX', 'moveY', 'moveDirection', 'moveToAngle', 'setDirection', 'setRotation',
    'seeAngleObject', 'setVisible', 'setSize', 'setScalePercent', 'changeScalePercent', 'stretchSize', 'resetSize', 'setEffect',
    'addEffect', 'resetEffects', 'setPicture', 'nextPicture', 'flip', 'setText', 'appendText', 'prependText', 'textColor', 'textBgColor',
    'setPenColor', 'setRandomPenColor', 'setPenOpacity', 'changePenOpacity', 'setThickness', 'changeThickness', 'startDrawing',
    'stopDrawing', 'startFill', 'stopFill', 'setFillColor', 'eraseAll', 'stamp']);
const TOKEN_RE = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`|[A-Za-z_$][\w$]*/g;
const GLOBAL_WRITE_RE = /\bG(\d+)\s*(?:\+\+|--|(?:[-+*\/%&|^]|\*\*|<<|>>>?|&&|\|\||\?\?)?=(?!=))|(?:\+\+|--)\s*G(\d+)\b/g;

/** Blocks that wait by themselves: carrying a loop trick in a slot, they keep the loop going. */
const STAYING = new Set([
    'wait_second', 'move_xy_time', 'locate_xy_time', 'locate_object_time', 'rotate_by_time',
    'direction_relative_duration', 'dialog_time', 'sound_something_wait_with_block',
    'sound_something_second_wait_with_block', 'sound_from_to_and_wait', 'message_cast_wait',
    'ask_and_wait', 'read_text_wait_with_block',
]);

export class Compiler {
    /**
     * @param model  the loaded project (see project.js)
     * @param opts   { mode: 'entry' | 'js' }
     */
    constructor(model, opts = {}) {
        this.model = model;
        this.exact = (opts.mode ?? 'entry') !== 'js';
        this.tess = opts.tessvm === true; // the few things tessvm does differently from Entry
        this.trace = opts.trace === true; // (kit) R.at: the block that runs, to tell where a mistake is
        this.promote = opts.promote !== false && !this.trace; // global variables in locals for the time of a loop
        // variables somebody outside the work reads or writes stay where they are
        this.keptOut = new Set();
        model.globals.forEach((v, i) => {
            if (v.isCloud || v.isRealTime || (typeof v.name === 'string' && /^(?:\$|\?\?|\?!|!!)/.test(v.name))) this.keptOut.add(i);
        });
        this.unknown = new Map();
        this.used = new Set();
        // slots
        this.slot = new Map(); // variable or list id -> { kind: 'g' | 'o', list, index, target, name }
        model.globals.forEach((v, i) => this.slot.set(v.id, { kind: 'g', list: false, index: i, v }));
        model.lists.forEach((v, i) => this.slot.set(v.id, { kind: 'g', list: true, index: i, v }));
        model.targets.forEach((t, ti) => t.locals.forEach((v, i) => {
            this.slot.set(v.id, { kind: 'o', list: v.isList, index: i, target: ti, v });
        }));
        this.targetIndex = new Map(model.targets.map((t, i) => [t.id, i]));
        this.tableIndex = new Map((model.tables ?? []).map((t, i) => [t.id, i]));
        this.messageIds = new Set(model.messages.map((m) => m.id));
        // functions
        this.fns = [];
        this.fnById = new Map();
        this.carriedCache = new WeakMap();
        this.labels = 0;
        for (const raw of model.functions) {
            const content = parseScript(raw.content);
            const stack = content.find((s) => s[0] && (s[0].type === 'function_create' || s[0].type === 'function_create_value'));
            const define = stack?.[0] ?? null;
            const params = [];
            let node = define?.params?.[0];
            while (isBlock(node)) {
                if (node.type === 'function_field_string' || node.type === 'function_field_boolean') {
                    if (isBlock(node.params[0])) params.push(node.params[0].type);
                    node = node.params[1];
                } else if (node.type === 'function_field_label') node = node.params[1];
                else break;
            }
            const nested = define?.statements?.[0];
            const fn = {
                id: raw.id, index: this.fns.length, define, params,
                paramIndex: new Map(params.map((p, i) => [p, i])),
                body: define ? (nested?.length ? nested : stack.slice(1)) : [],
                isValue: define?.type === 'function_create_value',
                ret: define?.type === 'function_create_value' ? define.params[3] : null,
                locals: (raw.localVariables ?? []).map((l) => ({ id: l.id, value: l.value ?? 0, textZero: l.textZero === true })),
                name: `f${this.fns.length}`,
            };
            fn.localSet = new Map(fn.locals.map((l) => [l.id, l]));
            this.fns.push(fn);
            this.fnById.set(raw.id, fn);
        }
        // analysis state
        this.vt = new Map(); // slot key -> type
        this.pt = new Map(); // fn id -> [types]
        this.rt = new Map(); // fn id -> type
        this.fy = new Map(); // fn id -> can give up the frame
        this.rawKeys = this.findRawKeys();
        this.restoreTextZeros();
        this.initTypes();
    }

    note(type) { this.unknown.set(type, (this.unknown.get(type) ?? 0) + 1); }

    /* ------------------------------------------------------------------ type bookkeeping --- */

    /**
     * Numbers written as text ("12") are kept as numbers: no block can tell the two apart, except
     * that "and", "or" and "boolean to text" read their slots with Boolean(), where the text "0"
     * counts as true and the number 0 as false. Those slots only take boolean blocks in the editor,
     * but a hand-made project can put a variable there. So: every variable, list, function local,
     * parameter and return value that can carry a value as it is into such a slot is found here,
     * and for those the text "0" stays text (the start value and every literal written to them).
     */
    findRawKeys() {
        const sinks = new Set();
        const edges = new Map(); // key -> keys whose values are copied into it
        const keyOf = (blk, fn) => {
            if (!isBlock(blk)) return null;
            const p = blk.params ?? [];
            switch (blk.type) {
                case 'get_variable': return text(p[0]);
                case 'value_of_index_from_list': return text(p[1]);
                case 'get_func_variable': return fn ? fn.id + ':' + text(p[0]) : null;
                default: {
                    if (blk.type.startsWith('func_')) return blk.type.slice(5) + '@';
                    const slot = fn?.paramIndex.get(blk.type);
                    return slot !== undefined ? fn.id + '#' + slot : null;
                }
            }
        };
        const edge = (dest, blk, fn) => {
            const src = keyOf(blk, fn);
            if (!dest || !src) return;
            if (!edges.has(dest)) edges.set(dest, new Set());
            edges.get(dest).add(src);
        };
        const sink = (blk, fn) => { const k = keyOf(blk, fn); if (k) sinks.add(k); };
        const walk = (node, fn) => {
            if (Array.isArray(node)) { for (const x of node) walk(x, fn); return; }
            if (!isBlock(node)) return;
            const p = node.params ?? [];
            switch (node.type) {
                case 'boolean_and_or': sink(p[0], fn); sink(p[2], fn); break;
                case 'get_boolean_value': sink(p[0], fn); break;
                case 'set_variable': edge(text(p[0]), p[1], fn); break;
                case 'set_func_variable': if (fn) edge(fn.id + ':' + text(p[0]), p[1], fn); break;
                case 'add_value_to_list': case 'insert_value_to_list': edge(text(p[1]), p[0], fn); break;
                case 'change_value_list_index': edge(text(p[0]), p[2], fn); break;
                default:
                    if (node.type.startsWith('func_')) {
                        const callee = this.fnById.get(node.type.slice(5));
                        if (callee) callee.params.forEach((_, i) => edge(callee.id + '#' + i, p[i], fn));
                    }
            }
            walk(p, fn);
            if (node.statements) walk(node.statements, fn);
        };
        for (const target of this.model.targets) walk(target.scripts, null);
        for (const fn of this.fns) {
            walk(fn.body, fn);
            if (fn.ret) { walk(fn.ret, fn); edge(fn.id + '@', fn.ret, fn); }
        }
        const raw = new Set(sinks);
        const todo = [...sinks];
        while (todo.length) {
            for (const src of edges.get(todo.pop()) ?? []) if (!raw.has(src)) { raw.add(src); todo.push(src); }
        }
        return raw;
    }
    /** Puts the text "0" back into the start values of the slots found above. */
    restoreTextZeros() {
        if (!this.rawKeys.size) return;
        for (const [id, s] of this.slot) {
            if (!this.rawKeys.has(id)) continue;
            if (s.list) for (const i of s.v.textZeros ?? []) s.v.array[i] = '0';
            else if (s.v.textZero) s.v.value = '0';
        }
        for (const fn of this.fns) for (const l of fn.locals) if (l.textZero && this.rawKeys.has(fn.id + ':' + l.id)) l.value = '0';
    }
    /** A value on its way into a slot: the literal "0" stays text when the slot is one of rawKeys. */
    valRaw(param, cx, key) {
        if (this.rawKeys.has(key) && isBlock(param) && (param.type === 'number' || param.type === 'text') && param.params?.[0] === '0') return { c: '"0"', t: S };
        return this.val(param, cx);
    }
    /** An operand of "and" / "or" / "boolean to text": Boolean(value) of what the block gives. */
    truthVal(param, cx) {
        if (isBlock(param) && (param.type === 'number' || param.type === 'text') && typeof param.params?.[0] === 'string') {
            const k = param.params[0] !== '';
            return { c: String(k), t: B, k };
        }
        return this.val(param, cx);
    }

    valueType(v) {
        const n = canonicalNumber(v);
        if (n !== undefined) return typeOfConst(n);
        return typeOfConst(v);
    }
    initTypes() {
        // what something outside the work can write to: any type may arrive there
        const external = (v) => v.isCloud || v.isRealTime || (typeof v.name === 'string' && /^(?:\$|\?\?|\?!|!!)/.test(v.name));
        for (const [id, s] of this.slot) {
            let t = 0;
            if (s.list) {
                for (const item of s.v.array) t |= this.valueType(item);
                if (external(s.v) || this.rawKeys.has(id)) t = ANY;
            } else {
                t = this.valueType(s.v.value);
                if (s.kind === 'o' && (t & ~N) !== 0) t |= N;
                if (s.v.type === 'slide') t |= N;
                if (external(s.v) || this.rawKeys.has(id)) t = ANY;
            }
            this.vt.set(id, t);
        }
        for (const fn of this.fns) {
            for (const l of fn.locals) this.vt.set(fn.id + ':' + l.id, this.rawKeys.has(fn.id + ':' + l.id) ? ANY : this.valueType(l.value));
            this.pt.set(fn.id, fn.params.map(() => 0));
            this.rt.set(fn.id, 0);
            this.fy.set(fn.id, false);
        }
    }
    widen(key, t) {
        // an object's variable is made anew for every clone, where a text can turn into a number (madeValue)
        if ((t & ~N) !== 0) { const s = this.slot.get(key); if (s && s.kind === 'o' && !s.list) t |= N; }
        const old = this.vt.get(key) ?? 0;
        if ((old | t) !== old) { this.vt.set(key, old | t); this.changed = true; }
    }
    typeOf(key) { return this.vt.get(key) || ANY; }

    /* ------------------------------------------------------------------------- driver --- */

    compile() {
        let out;
        for (let pass = 0; pass < 40; pass++) {
            this.changed = false;
            this.final = false;
            this.emitAll();
            if (!this.changed) break;
        }
        this.final = true;
        this.used.clear();
        this.unknown.clear();
        out = this.emitAll();
        return out;
    }

    emitAll() {
        const m = this.model;
        this.labels = 0;
        const parts = [];
        const fnCode = [];
        for (const fn of this.fns) fnCode.push(this.emitFunction(fn));
        const hats = [];
        const scriptCode = [];
        let sid = 0;
        m.targets.forEach((target, ti) => {
            for (const stack of target.scripts) {
                const head = stack[0];
                const ev = head && HATS[head.type];
                if (!ev) continue;
                let key = null;
                if (ev === 'key' || ev === 'message') key = text(head.params?.[1]);
                const name = `s${sid++}`;
                const cx = this.context(null, ti);
                const body = this.stmts(stack.slice(1), cx, '  ');
                scriptCode.push(`function* ${name}(e) {\n${this.temps(cx)}${this.final ? this.promoteGlobals(body) : ''}}\n`);
                hats.push(`[${ti},${lit(ev)},${lit(key)},${name}]`);
            }
        });
        if (!this.final) return '';
        // prelude
        parts.push('"use strict";');
        parts.push('const O = R.O, H = R.H, M = R.mains;');
        if (this.exact) parts.push('const X = R.X, S = X.S, addS = X.addS, subS = X.subS, mulS = X.mulS, divS = X.divS;');
        const names = [...this.used].sort();
        const fromH = names.filter((n) => n.startsWith('h_')).map((n) => `${n.slice(2)}: ${n}`);
        const fromO = names.filter((n) => n.startsWith('o_')).map((n) => `${n.slice(2)}: ${n}`);
        if (fromH.length) parts.push(`const { ${fromH.join(', ')} } = H;`);
        if (fromO.length) parts.push(`const { ${fromO.join(', ')} } = O;`);
        parts.push('let spin = 0;');
        // globals
        const g = m.globals.map((v, i) => `g${i} = ${this.initCode(v.value, this.typeOf(v.id))}`);
        if (g.length) parts.push(`let ${g.join(', ')};`);
        const l = m.lists.map((v, i) => `L${i} = R.lists[${i}]`);
        if (l.length) parts.push(`const ${l.join(', ')};`);
        parts.push(`R.resetGlobals = function () { ${m.globals.map((v, i) => `g${i} = ${this.initCode(v.value, this.typeOf(v.id))};`).join(' ')} };`);
        parts.push(`R.globalGet = [${m.globals.map((v, i) => `() => g${i}`).join(', ')}];`);
        parts.push(`R.globalSet = [${m.globals.map((v, i) => `(v) => { g${i} = v; }`).join(', ')}];`);
        parts.push(fnCode.join('\n'));
        parts.push(scriptCode.join('\n'));
        parts.push(`R.hats = [${hats.join(', ')}];`);
        const numeric = (t) => isNum(t);
        parts.push(`R.numericGlobals = ${lit(m.globals.map((v) => numeric(this.typeOf(v.id))))};`);
        parts.push(`R.numericLists = ${lit(m.lists.map((v) => numeric(this.typeOf(v.id))))};`);
        // what the code expects each variable and list to hold (TY bits), for whoever writes to them from outside
        parts.push(`R.globalTypes = ${lit(m.globals.map((v) => this.typeOf(v.id)))};`);
        parts.push(`R.listTypes = ${lit(m.lists.map((v) => this.typeOf(v.id)))};`);
        return parts.join('\n');
    }

    legacyArith(type, p, cx) {
        const op = { calc_plus: '+', calc_minus: '-', calc_times: '*', calc_divide: '/' }[type];
        return { c: `(${this.num(p[0], cx)} ${op} ${this.num(p[2], cx)})`, t: N };
    }

    /** The initial value of a variable, as the type the inference settled on. */
    initCode(value, t) {
        if (value === '0') return '"0"'; // only a slot of rawKeys starts with the text
        const k = konst(value);
        if (isNum(t)) return numLit(typeof k.k === 'number' ? k.k : parseFloat(k.k) || 0);
        return k.c;
    }

    context(fn, target) {
        // frames: the blocks with statements around the code being written, outermost first
        // (Entry's call stack). A function's definition block is the outermost one of its body.
        return { fn, target, frames: fn ? [{ fn: true }] : [], ctlValues: null, temp: 0, maxTemp: 0, yielded: false };
    }
    temps(cx) {
        if (!cx.maxTemp) return '';
        const names = [];
        for (let i = 0; i < cx.maxTemp; i++) names.push(`t${i}`);
        return `  let ${names.join(', ')};\n`;
    }
    tmp(cx) {
        const name = `t${cx.temp++}`;
        if (cx.temp > cx.maxTemp) cx.maxTemp = cx.temp;
        return name;
    }

    emitFunction(fn) {
        const cx = this.context(fn, null);
        let body = '';
        if (!fn.define) {
            return this.final ? `function ${fn.name}() {}` : '';
        }
        if (fn.body.length === 0) {
            // Calling a function with nothing in it costs a frame in Entry.
            cx.yielded = true;
            body = '    yield;\n';
        } else body = this.stmts(fn.body, cx, '    ');
        let ret = '';
        if (fn.isValue) {
            const r = this.valRaw(fn.ret, cx, fn.id + '@');
            const old = this.rt.get(fn.id);
            if ((old | r.t) !== old) { this.rt.set(fn.id, old | r.t); this.changed = true; }
            ret = `  return ${r.c};\n`;
        }
        if (cx.yielded !== this.fy.get(fn.id)) {
            if (cx.yielded) { this.fy.set(fn.id, true); this.changed = true; }
        }
        if (!this.final) return '';
        const gen = this.fy.get(fn.id);
        const params = ['e', ...fn.params.map((p, i) => `p${i}`)];
        const locals = fn.locals.map((l) => `v_${ident(l.id)} = ${this.initCode(l.value, this.typeOf(fn.id + ':' + l.id))}`);
        return `function${gen ? '*' : ''} ${fn.name}(${params.join(', ')}) {\n` +
            (locals.length ? `  let ${locals.join(', ')};\n` : '') +
            this.temps(cx) +
            `  fn: {\n${this.promoteGlobals(body)}  }\n${ret}}`;
    }

    /* --------------------------------------------------------------------- statements --- */

    stmts(blocks, cx, ind) {
        let out = '';
        for (const block of blocks) {
            if (!isBlock(block)) continue;
            cx.temp = 0;
            if (this.trace) out += `${ind}R.at = ${JSON.stringify(block.id)};\n`;
            out += this.stmt(block, cx, ind);
        }
        return out;
    }

    /** Whether control can run off the end of these blocks (as opposed to always leaving the loop body another way). */
    fallsThrough(blocks) {
        for (let i = blocks.length - 1; i >= 0; i--) {
            const b = blocks[i];
            if (!isBlock(b)) continue;
            if (b.type === 'comment') continue;
            return !this.leaves(b);
        }
        return true;
    }
    leaves(b) {
        const p = b.params ?? [];
        if (this.carried(b) !== 0) return true;
        switch (b.type) {
            case 'stop_repeat':
            case 'continue_repeat':
            case 'restart_project':
            case 'stop_run':
                return true;
            case 'stop_object': {
                const which = text(p[0]);
                return which !== 'otherThread' && which !== 'other_objects';
            }
            case 'if_else': {
                const a = b.statements?.[0] ?? [];
                const c = b.statements?.[1] ?? [];
                return a.length > 0 && c.length > 0 && !this.fallsThrough(a) && !this.fallsThrough(c);
            }
            default:
                return false;
        }
    }

    /** A loop trick (continue_repeat / stop_repeat) sitting in a value slot of this block: its value, or 0. */
    carried(block) {
        return this.flowBlocks(block).length ? 1 : 0;
    }
    /** The flow blocks in the value slots of a statement, in the order Entry reads them. */
    flowBlocks(block) {
        const known = this.carriedCache.get(block);
        if (known !== undefined) return known;
        const found = [];
        const find = (param) => {
            if (!isBlock(param)) return;
            if (LOOP_TRICK[param.type]) { found.push(param); return; }
            for (const q of param.params ?? []) find(q);
        };
        for (const param of block.params ?? []) find(param);
        this.carriedCache.set(block, found);
        return found;
    }

    /** The container Entry's executor falls back to from here: the nearest loop, else the outermost block. */
    targetOf(cx) {
        const frames = cx.frames;
        for (let i = frames.length - 1; i >= 0; i--) if (frames[i].loop) return frames[i];
        return frames.length ? frames[0] : null;
    }
    labelOf(frame) {
        if (!frame.label) frame.label = `B${this.labels++}`;
        return frame.label;
    }
    /** Goes on with what follows the container. */
    exitTo(T) {
        if (!T) return '';
        if (T.fn) return 'break fn;';
        return T.loop ? 'break;' : `break ${this.labelOf(T)};`;
    }
    /** Runs the container again: the next round of a loop; any other block is over by then. */
    againTo(T) {
        if (T.fn) return 'break fn;';
        return T.loop ? 'continue;' : `break ${this.labelOf(T)};`;
    }

    yieldLine(cx, ind) {
        cx.yielded = true;
        return `${ind}yield;\n`;
    }
    /** Leaves the running script: the function when inside one (the caller goes on), the script otherwise. */
    endExecutor(cx) {
        return cx.fn ? 'break fn;' : 'return;';
    }
    /** Ends the whole thread from wherever it is. */
    die(cx) {
        this.used.add('o_die');
        return cx.fn ? 'o_die();' : 'return;';
    }
    op(name) { this.used.add('o_' + name); return 'o_' + name; }
    hp(name) { this.used.add('h_' + name); return 'h_' + name; }

    spinGuard(ind) {
        return `${ind}if ((++spin & 1048575) === 0) ${this.op('spin')}();\n`;
    }

    loop(header, body, cx, ind, opts = {}) {
        const info = { loop: true, noYield: false };
        cx.frames.push(info);
        let inner = this.stmts(body, cx, ind + '  ');
        cx.frames.pop();
        const falls = this.fallsThrough(body);
        let tail = '';
        if (falls && !opts.frameless) tail = this.yieldLine(cx, ind + '  ');
        const guard = info.noYield || opts.frameless ? this.spinGuard(ind + '  ') : '';
        return `${LOOP_OPEN}${ind}${header} {\n${guard}${inner}${tail}${ind}}\n${LOOP_CLOSE}`;
    }

    /**
     * Takes the loop marks out of a function's code and, on the way, rewrites every outermost loop
     * that qualifies (see QUIET_OPS) so that it works on copies of the global variables it uses:
     *   { let G3 = g3, G7 = g7;  ...the loop, on G3 and G7...  g3 = G3; }
     * Only the variables the loop assigns to are written back, and they are also written back
     * before every jump out of the loop to somewhere else than what follows it.
     */
    promoteGlobals(code) {
        if (!code.includes(LOOP_OPEN)) return code;
        if (!this.promote) return code.replace(/[\x01\x02]/g, '');
        let out = '';
        let at = 0;
        for (;;) {
            const open = code.indexOf(LOOP_OPEN, at);
            if (open < 0) { out += code.slice(at); break; }
            out += code.slice(at, open);
            let depth = 1;
            let i = open + 1;
            for (; depth > 0; i++) {
                const ch = code.charCodeAt(i);
                if (ch === 1) depth++;
                else if (ch === 2) depth--;
                else if (ch !== ch) throw new Error('loop marks do not pair up');
            }
            const inner = code.slice(open + 1, i - 1);
            out += this.promoteLoop(inner) ?? this.promoteGlobals(inner);
            at = i;
        }
        return out;
    }
    /** One loop (with the loops inside it): the rewritten code, or null when it has to stay as it is. */
    promoteLoop(marked) {
        const text = marked.replace(/[\x01\x02]/g, '');
        // First with no regard for what is code and what is a text literal: a word inside a
        // literal then only costs the rewrite, and nothing the reading below might skip can hide.
        if (/\byield\b|\bf\d+\b/.test(text)) return null;
        for (const m of text.matchAll(/\bo_(\w+)/g)) if (!QUIET_OPS.has(m[1])) return null;
        const jumps = (text.match(/\breturn\b|\b(?:break|continue)\s+[A-Za-z_$]/g) ?? []).length;
        let jumped = 0;
        const found = new Set();
        let out = '';
        let last = 0;
        TOKEN_RE.lastIndex = 0;
        for (let m; (m = TOKEN_RE.exec(text));) {
            const tok = m[0];
            const c = tok.charCodeAt(0);
            if (c === 34 || c === 39 || c === 96) continue; // a string
            if (m.index > 0 && text.charCodeAt(m.index - 1) === 46) continue; // a property name
            const end = m.index + tok.length;
            if (c === 103 && /^g\d+$/.test(tok)) {
                const index = Number(tok.slice(1));
                if (this.keptOut.has(index)) continue;
                found.add(index);
                out += text.slice(last, m.index) + 'G' + index;
                last = end;
            } else if (c === 111 && tok.startsWith('o_')) {
                if (!QUIET_OPS.has(tok.slice(2))) return null;
            } else if (c === 102 && /^f\d+$/.test(tok)) return null; // a function of the work
            else if (tok === 'yield') return null;
            else if (tok === 'return') {
                const rest = /^\s*;/.exec(text.slice(end, end + 40));
                if (!rest) return null;
                out += text.slice(last, m.index) + `{ ${WRITE_BACK}return; }`;
                last = end + rest[0].length;
                TOKEN_RE.lastIndex = last;
                jumped++;
            } else if (tok === 'break' || tok === 'continue') {
                const rest = /^\s*(?:([A-Za-z_$][\w$]*)\s*)?;/.exec(text.slice(end, end + 80));
                if (!rest) return null;
                if (!rest[1]) continue; // to the loop it is in
                if (tok === 'continue') return null;
                out += text.slice(last, m.index) + `{ ${WRITE_BACK}break ${rest[1]}; }`;
                last = end + rest[0].length;
                TOKEN_RE.lastIndex = last;
                jumped++;
            }
        }
        if (found.size === 0 || jumped !== jumps) return null;
        out += text.slice(last);
        // every use of a variable that moved has to have moved with it
        if (new RegExp(`\\bg(?:${[...found].join('|')})\\b`).test(out)) return null;
        const written = new Set();
        GLOBAL_WRITE_RE.lastIndex = 0;
        for (let m; (m = GLOBAL_WRITE_RE.exec(out));) {
            const index = Number(m[1] ?? m[2]);
            if (found.has(index)) written.add(index);
        }
        const order = (set) => [...set].sort((a, b) => a - b);
        const back = order(written).map((i) => `g${i} = G${i};`).join(' ');
        return `{ let ${order(found).map((i) => `G${i} = g${i}`).join(', ')};\n` +
            out.replaceAll(WRITE_BACK, back ? back + ' ' : '') + (back ? back + '\n' : '') + '}\n';
    }

    stmt(block, cx, ind) {
        const p = block.params ?? [];
        const line = (code) => `${ind}${code}\n`;
        const type = block.type;

        // A flow block in a value slot runs while the slots are read: the block still does its own
        // work, then the loop either goes on at once (a block that stays, i.e. waits) or ends.
        const trick = this.carried(block);
        if (trick) return this.ctlStmt(block, trick, cx, ind);

        switch (type) {
            /* ----- flow ----- */
            case 'wait_second': {
                cx.yielded = true;
                return line(`yield* ${this.op('wait')}(${this.num(p[0], cx)});`);
            }
            case 'repeat_basic': {
                const count = this.val(p[0], cx);
                const n = this.tmpLoop(cx);
                const head = `${ind}{ let ${n} = Math.floor(${this.numOf(count)});\n`;
                const again = count.imp ? `${count.c}, ` : '';
                const info = { loop: true, noYield: false };
                cx.frames.push(info);
                const inner = this.stmts(block.statements?.[0] ?? [], cx, ind + '    ');
                cx.frames.pop();
                const falls = this.fallsThrough(block.statements?.[0] ?? []);
                const tail = falls ? this.yieldLine(cx, ind + '    ') : '';
                const guard = info.noYield ? this.spinGuard(ind + '    ') : '';
                cx.loopVars--;
                // Entry stops the work on a negative count; tessvm goes on without a round.
                const check = this.tess ? '' : `${ind}  if (${n} < 0) throw new Error(${lit('반복 횟수는 0보다 작을 수 없습니다')});\n`;
                return `${LOOP_OPEN}${head}${check}` +
                    `${ind}  for (; ${n} > 0; ${again}${n}--) {\n${guard}${inner}${tail}${ind}  }\n${ind}}\n${LOOP_CLOSE}`;
            }
            case 'repeat_inf':
                return this.loop('while (true)', block.statements?.[0] ?? [], cx, ind);
            case 'ai_repeat_until_reach':
                return (block.statements?.[0]?.length)
                    ? this.loop('while (true)', block.statements[0], cx, ind, { frameless: true }) : '';
            case 'repeat_while_true': {
                const until = text(p[1] ?? 'until') === 'until';
                const cond = this.bool(p[0], cx);
                return this.loop(`while (${until ? `!(${cond})` : cond})`, block.statements?.[0] ?? [], cx, ind);
            }
            case '_if': {
                const body = block.statements?.[0] ?? [];
                const cond = this.bool(p[0], cx);
                const frame = { loop: false };
                cx.frames.push(frame);
                const inner = body.length ? this.stmts(body, cx, ind + '  ') : this.yieldLine(cx, ind + '  ');
                cx.frames.pop();
                return line(`${frame.label ? frame.label + ': ' : ''}if (${cond}) {`) + inner + line('}');
            }
            case 'if_else': {
                const a = block.statements?.[0] ?? [];
                const b = block.statements?.[1] ?? [];
                const cond = this.bool(p[0], cx);
                const frame = { loop: false };
                cx.frames.push(frame);
                const ia = a.length ? this.stmts(a, cx, ind + '  ') : this.yieldLine(cx, ind + '  ');
                const ib = b.length ? this.stmts(b, cx, ind + '  ') : this.yieldLine(cx, ind + '  ');
                cx.frames.pop();
                return line(`${frame.label ? frame.label + ': ' : ''}if (${cond}) {`) + ia + line('} else {') + ib + line('}');
            }
            case 'wait_until_true': {
                cx.yielded = true;
                return line(`while (!(${this.bool(p[0], cx)})) yield;`);
            }
            case 'stop_repeat': {
                // Leaves the nearest loop; with no loop around, the outermost block it sits in.
                const T = this.targetOf(cx);
                return T ? line(this.exitTo(T)) : '';
            }
            case 'continue_repeat': {
                // Gives up the frame, then the loop goes round again (outside every block: nothing).
                const T = this.targetOf(cx);
                if (!T) return '';
                cx.yielded = true;
                return line(`{ yield; ${this.againTo(T)} }`);
            }
            case 'stop_object': {
                switch (text(p[0])) {
                    case 'all': return line(`${this.op('stopAll')}(); ${this.die(cx)}`);
                    case 'thisOnly': return line(`${this.op('stopEntity')}(e); ${this.die(cx)}`);
                    case 'thisObject': return line(`${this.op('stopTarget')}(e); ${this.die(cx)}`);
                    case 'otherThread': return line(`${this.op('stopOtherThreads')}(e);`);
                    case 'other_objects': return line(`${this.op('stopOtherTargets')}(e);`);
                    default: return line(this.endExecutor(cx));
                }
            }
            case 'restart_project': return line(`${this.op('restart')}(); ${this.die(cx)}`);
            case 'stop_run': return line(`${this.op('stopRun')}(); ${this.die(cx)}`);
            case 'create_clone': return line(`${this.op('createClone')}(e, ${this.field(p[0], cx)});`);
            case 'delete_clone': return line(`if (e.isClone) { ${this.op('deleteClone')}(e); ${this.die(cx)} }`);
            case 'remove_all_clones': return line(`${this.op('removeAllClones')}(e);`);
            case 'message_cast': return line(`${this.op('cast')}(${this.field(p[0], cx)});`);
            case 'message_cast_wait':
                cx.yielded = true;
                return line(`yield* ${this.op('castWait')}(${this.field(p[0], cx)});`);
            case 'start_scene': return line(`if (${this.op('startScene')}(${this.field(p[0], cx)})) { ${this.die(cx)} }`);
            case 'start_neighbor_scene': return line(`if (${this.op('neighborScene')}(${this.field(p[0], cx)})) { ${this.die(cx)} }`);
            case 'switch_scope': return line(`e = ${this.op('entityOf')}(${this.field(p[0], cx)}) || e;`);

            /* ----- variables and lists ----- */
            case 'set_variable': return this.setVariable(text(p[0]), this.valRaw(p[1], cx, text(p[0])), cx, ind);
            case 'change_variable': return this.changeVariable(text(p[0]), this.val(p[1], cx), cx, ind);
            case 'show_variable': case 'show_list': return line(`${this.op('showVar')}(e, ${lit(text(p[0]))}, true);`);
            case 'hide_variable': case 'hide_list': return line(`${this.op('showVar')}(e, ${lit(text(p[0]))}, false);`);
            case 'set_func_variable': {
                const id = text(p[0]);
                const v = this.valRaw(p[1], cx, cx.fn ? cx.fn.id + ':' + id : '');
                if (!cx.fn || !cx.fn.localSet.has(id)) { this.note('set_func_variable'); return line(`${v.c};`); }
                const key = cx.fn.id + ':' + id;
                this.widen(key, v.t);
                return line(`v_${ident(id)} = ${this.coerce(v, this.typeOf(key))};`);
            }
            case 'add_value_to_list': {
                const v = this.valRaw(p[0], cx, text(p[1]));
                const ls = this.listRef(text(p[1]), cx);
                if (!ls) return line(`${v.c};`);
                this.widen(ls.id, v.t);
                return line(`${ls.c}.push(${this.coerce(v, this.typeOf(ls.id))});`);
            }
            case 'remove_value_from_list': {
                const v = this.val(p[0], cx);
                const ls = this.listRef(text(p[1]), cx);
                if (!ls) return line(`${v.c};`);
                return line(`${this.hp('lrem')}(${ls.c}, ${v.c});`);
            }
            case 'insert_value_to_list': {
                const v = this.valRaw(p[0], cx, text(p[1]));
                const ls = this.listRef(text(p[1]), cx);
                const at = this.val(p[2], cx);
                if (!ls) return line(`${v.c}; ${at.c};`);
                this.widen(ls.id, v.t);
                return line(`${this.hp('lins')}(${ls.c}, ${at.c}, ${this.coerce(v, this.typeOf(ls.id))});`);
            }
            case 'change_value_list_index': {
                const ls = this.listRef(text(p[0]), cx);
                const at = this.val(p[1], cx);
                const v = this.valRaw(p[2], cx, text(p[0]));
                if (!ls) return line(`${at.c}; ${v.c};`);
                this.widen(ls.id, v.t);
                const value = this.coerce(v, this.typeOf(ls.id));
                if (isNum(at.t) && at.k === undefined) {
                    const i = this.atom(at.c, cx, v.imp);
                    const w = v.imp ? this.atom(value, cx, false) : value;
                    const pre = [i.pre, v.imp ? w.pre : ''].filter(Boolean).join(', ');
                    return line(`${pre ? pre + ', ' : ''}(${i.c} | 0) === ${i.c} && ${i.c} > 0 && ${i.c} <= ${ls.c}.length ? ${ls.c}[${i.c} - 1] = ${v.imp ? w.c : value} : ${this.hp('lset')}(${ls.c}, ${i.c}, ${v.imp ? w.c : value});`);
                }
                return line(`${this.hp('lset')}(${ls.c}, ${at.c}, ${value});`);
            }
            case 'ask_and_wait':
                cx.yielded = true;
                return line(`yield* ${this.op('ask')}(e, ${this.raw(p[0], cx)});`);
            case 'set_visible_answer': return line(`${this.op('showAnswer')}(${this.field(p[0], cx)} !== 'HIDE');`);

            /* ----- moving ----- */
            case 'move_direction': return line(`${this.op('moveDirection')}(e, ${this.num(p[0], cx)});`);
            case 'bounce_wall': return line(`${this.op('bounceWall')}(e);`);
            case 'move_x': return line(`${this.op('moveX')}(e, ${this.num(p[0], cx)});`);
            case 'move_y': return line(`${this.op('moveY')}(e, ${this.num(p[0], cx)});`);
            case 'move_to_angle': return line(`${this.op('moveToAngle')}(e, ${this.num(p[1], cx)}, ${this.num(p[0], cx)});`);
            case 'locate_x': return line(`${this.op('locateX')}(e, ${this.num(p[0], cx)});`);
            case 'locate_y': return line(`${this.op('locateY')}(e, ${this.num(p[0], cx)});`);
            case 'locate_xy': return line(`${this.op('locateXY')}(e, ${this.num(p[0], cx)}, ${this.num(p[1], cx)});`);
            case 'locate': return line(`${this.op('locateTo')}(e, ${this.field(p[0], cx)});`);
            case 'move_xy_time': case 'locate_xy_time': case 'rotate_by_time': case 'direction_relative_duration': {
                cx.yielded = true;
                const name = { move_xy_time: 'moveXYTime', locate_xy_time: 'locateXYTime', rotate_by_time: 'rotateByTime', direction_relative_duration: 'directionByTime' }[type];
                const args = (type === 'rotate_by_time' || type === 'direction_relative_duration' ? [p[0], p[1]] : [p[0], p[1], p[2]]).map((q) => this.num(q, cx));
                return line(`yield* ${this.op(name)}(e, ${args.join(', ')});`);
            }
            case 'locate_object_time':
                cx.yielded = true;
                return line(`yield* ${this.op('locateObjectTime')}(e, ${this.num(p[0], cx)}, ${this.field(p[1], cx)});`);
            case 'rotate_relative': return line(`${this.op('setRotation')}(e, ${this.num(p[0], cx)} + e.rotation);`);
            case 'direction_relative': return line(`${this.op('setDirection')}(e, ${this.num(p[0], cx)} + e.direction);`);
            case 'rotate_absolute': return line(`${this.op('setRotation')}(e, ${this.num(p[0], cx)});`);
            case 'direction_absolute': return line(`${this.op('setDirection')}(e, ${this.num(p[0], cx)});`);
            case 'see_angle_object': return line(`${this.op('seeAngleObject')}(e, ${this.field(p[0], cx)});`);

            /* ----- looks ----- */
            case 'show': return line(`${this.op('setVisible')}(e, true);`);
            case 'hide': return line(`${this.op('setVisible')}(e, false);`);
            case 'dialog': return line(`${this.op('dialog')}(e, ${this.raw(p[0], cx)}, ${this.field(p[1], cx)});`);
            case 'dialog_time':
                cx.yielded = true;
                return line(`yield* ${this.op('dialogTime')}(e, ${this.raw(p[0], cx)}, ${this.num(p[1], cx)}, ${this.field(p[2], cx)});`);
            case 'remove_dialog': return line(`${this.op('removeDialog')}(e);`);
            case 'change_to_some_shape': return line(`${this.op('setPicture')}(e, ${this.raw(p[0], cx)});`);
            case 'change_to_next_shape': return line(`${this.op('nextPicture')}(e, ${this.field(p[0], cx)});`);
            case 'add_effect_amount': case 'set_effect_amount': return line(`${this.op('addEffect')}(e, ${this.field(p[0], cx)}, ${this.num(p[1], cx)});`);
            case 'change_effect_amount': return line(`${this.op('setEffect')}(e, ${this.field(p[0], cx)}, ${this.num(p[1], cx)});`);
            case 'set_effect': case 'set_entity_effect':
                return line(text(p[0]) === 'opacity'
                    ? `${this.op('setEffect')}(e, 'transparency', 100 - ${this.num(p[1], cx)});`
                    : `${this.op('setEffect')}(e, ${this.field(p[0], cx)}, ${this.num(p[1], cx)});`);
            case 'erase_all_effects': return line(`${this.op('resetEffects')}(e);`);
            case 'change_scale_size': return line(`${this.op('setSize')}(e, ${this.op('getSize')}(e) + ${this.num(p[0], cx)});`);
            case 'set_scale_size': return line(`${this.op('setSize')}(e, ${this.num(p[0], cx)});`);
            case 'stretch_scale_size': return line(`${this.op('stretchSize')}(e, ${this.raw(p[0], cx)}, ${this.num(p[1], cx)});`);
            case 'reset_scale_size': return line(`${this.op('resetSize')}(e);`);
            case 'set_scale_percent': return line(`${this.op('setScalePercent')}(e, ${this.num(p[0], cx)});`);
            case 'change_scale_percent': return line(`${this.op('changeScalePercent')}(e, ${this.num(p[0], cx)});`);
            case 'flip_x': return line(`${this.op('flip')}(e, 'y');`);
            case 'flip_y': return line(`${this.op('flip')}(e, 'x');`);
            case 'change_object_index': return line(`${this.op('changeIndex')}(e, ${this.field(p[0], cx)});`);

            /* ----- text boxes ----- */
            case 'text_write': return line(`${this.op('setText')}(e, ${this.str(p[0], cx)});`);
            case 'text_append': return line(`${this.op('appendText')}(e, ${this.str(p[0], cx)});`);
            case 'text_prepend': return line(`${this.op('prependText')}(e, ${this.str(p[0], cx)});`);
            case 'text_flush': return line(`${this.op('setText')}(e, '');`);
            case 'text_change_effect': return line(`${this.op('textEffect')}(e, ${this.field(p[0], cx)}, ${this.field(p[1], cx)});`);
            case 'text_change_font': return line(`${this.op('textFont')}(e, ${this.field(p[0], cx)});`);
            case 'text_change_font_color': return line(`${this.op('textColor')}(e, ${this.str(p[0], cx)});`);
            case 'text_change_bg_color': return line(`${this.op('textBgColor')}(e, ${this.str(p[0], cx)});`);

            /* ----- sound ----- */
            case 'sound_something_with_block': return line(`${this.op('playSound')}(e, ${this.str(p[0], cx)}, 0, 0);`);
            case 'sound_something_second_with_block': return line(`${this.op('playSound')}(e, ${this.str(p[0], cx)}, 0, ${this.num(p[1], cx)});`);
            case 'sound_from_to': return line(`${this.op('playSoundRange')}(e, ${this.str(p[0], cx)}, ${this.num(p[1], cx)}, ${this.num(p[2], cx)});`);
            case 'sound_something_wait_with_block':
                cx.yielded = true;
                return line(`yield* ${this.op('playSoundWait')}(e, ${this.str(p[0], cx)}, 0, 0);`);
            case 'sound_something_second_wait_with_block':
                cx.yielded = true;
                return line(`yield* ${this.op('playSoundWait')}(e, ${this.str(p[0], cx)}, 0, ${this.num(p[1], cx)});`);
            case 'sound_from_to_and_wait':
                cx.yielded = true;
                return line(`yield* ${this.op('playSoundRangeWait')}(e, ${this.str(p[0], cx)}, ${this.num(p[1], cx)}, ${this.num(p[2], cx)});`);
            case 'sound_volume_change': return line(`${this.op('changeVolume')}(${this.num(p[0], cx)});`);
            case 'sound_volume_set': return line(`${this.op('setVolume')}(${this.num(p[0], cx)});`);
            case 'sound_speed_change': return line(`${this.op('changeSpeed')}(${this.num(p[0], cx)});`);
            case 'sound_speed_set': return line(`${this.op('setSpeed')}(${this.num(p[0], cx)});`);
            case 'sound_silent_all': return line(`${this.op('stopSounds')}(e, ${this.field(p[0], cx)});`);
            case 'play_bgm': return line(`${this.op('playBgm')}(e, ${this.str(p[0], cx)});`);
            case 'stop_bgm': return line(`${this.op('stopBgm')}();`);

            /* ----- pen ----- */
            case 'brush_stamp': return line(`${this.op('stamp')}(e);`);
            case 'start_drawing': return line(`${this.op('startDrawing')}(e);`);
            case 'stop_drawing': return line(`${this.op('stopDrawing')}(e);`);
            case 'start_fill': return line(`${this.op('startFill')}(e);`);
            case 'stop_fill': return line(`${this.op('stopFill')}(e);`);
            case 'set_color': return line(`${this.op('setPenColor')}(e, ${this.str(p[0], cx)});`);
            case 'set_random_color': return line(`${this.op('setRandomPenColor')}(e);`);
            case 'set_fill_color': return line(`${this.op('setFillColor')}(e, ${this.str(p[0], cx)});`);
            case 'change_thickness': return line(`${this.op('changeThickness')}(e, ${this.num(p[0], cx)});`);
            case 'set_thickness': return line(`${this.op('setThickness')}(e, ${this.num(p[0], cx)});`);
            case 'change_brush_transparency': return line(`${this.op('changePenOpacity')}(e, ${this.num(p[0], cx)});`);
            case 'set_brush_tranparency': return line(`${this.op('setPenOpacity')}(e, ${this.num(p[0], cx)});`);
            case 'brush_erase_all': return line(`${this.op('eraseAll')}(e);`);

            /* ----- tables ----- */
            case 'append_row_to_table': return line(`${this.op('tableAppend')}(${this.tableRef(p[0])}, ${this.str(p[1], cx)});`);
            case 'insert_row_to_table': return line(`${this.op('tableInsert')}(${this.tableRef(p[0])}, ${this.num(p[1], cx)}, ${this.str(p[2], cx)});`);
            case 'delete_row_from_table': return line(`${this.op('tableDelete')}(${this.tableRef(p[0])}, ${this.num(p[1], cx)}, ${this.str(p[2], cx)});`);
            case 'set_value_from_table': return line(`${this.op('tableSet')}(${this.tableRef(p[0])}, ${this.num(p[1], cx)}, ${this.raw(p[2], cx)}, ${this.raw(p[3], cx)});`);
            case 'set_value_from_cell': return line(`${this.op('tableSetCell')}(${this.tableRef(p[0])}, ${this.raw(p[1], cx)}, ${this.raw(p[2], cx)});`);
            case 'open_table': return line(`${this.op('showTable')}(${this.tableRef(p[0])});`);
            case 'open_table_wait': return line(`${this.op('showTable')}(${this.tableRef(p[0])}, ${this.num(p[1], cx)});`);
            case 'close_table_chart': return line(`${this.op('closeTable')}();`);
            case 'open_table_chart': return line(`${this.op('showChart')}(${this.tableRef(p[0])}, ${this.num(p[1], cx)});`);
            case 'save_current_table': return '';

            /* ----- speech, timer ----- */
            case 'read_text': return line(`${this.op('speak')}(e, ${this.str(p[0], cx)});`);
            case 'read_text_wait_with_block':
                cx.yielded = true;
                return line(`yield* ${this.op('speakWait')}(e, ${this.str(p[0], cx)});`);
            case 'set_tts_property': return line(`${this.op('setVoice')}(e, ${this.field(p[0], cx)}, ${this.field(p[1], cx)}, ${this.field(p[2], cx)});`);
            case 'choose_project_timer_action': return line(`${this.op('timerAction')}(${this.field(p[1], cx)});`);
            case 'reset_project_timer': return line(`${this.op('timerAction')}('RESET');`);
            case 'set_visible_project_timer': return line(`${this.op('showTimer')}(${this.field(p[1], cx)} === 'SHOW');`);
            case 'comment': return '';
            default:
                if (type.startsWith('func_')) {
                    const call = this.call(block, cx, false);
                    return line(`${call.c};`);
                }
                if (HATS[type]) return '';
                this.note(type);
                return line(`/* ${type.replace(/\*\//g, '')} */`);
        }
    }

    tmpLoop(cx) {
        cx.loopVars = (cx.loopVars ?? 0) + 1;
        cx.loopVarMax = Math.max(cx.loopVarMax ?? 0, cx.loopVars);
        return `n${cx.loopVars}`;
    }

    /**
     * A statement with continue_repeat / stop_repeat in one of its value slots.
     *
     * Entry reads the slots before the statement runs, and reading the flow block makes the
     * executor fall back to the nearest loop around (with no loop: to the outermost block the
     * statement sits in; inside a function that is the function itself). The statement still does
     * its work, and what follows depends on how it ends:
     *   - it is done at once: the code after that loop goes on (the loop is left);
     *   - it "stays" (a wait that is not over): the loop runs again at once, without giving up the frame;
     *   - it opens statements (if, repeat): they run once, as if they stood in the loop itself, then
     *     the frame is given up and the loop runs again.
     * Outside every block nothing falls back and the slot simply reads 3.
     */
    ctlStmt(block, trick, cx, ind) {
        // Every flow block read pops Entry's stack down to the nearest loop (or to the bottom);
        // one read with nothing left on the stack changes nothing and reads 3.
        const frames = cx.frames;
        const values = new Map();
        let top = frames.length;
        let T = null;
        for (const flow of this.flowBlocks(block)) {
            if (top === 0) { values.set(flow, 3); continue; }
            let i = top - 1;
            while (i > 0 && !frames[i].loop) i--;
            T = frames[i];
            top = i;
            values.set(flow, LOOP_TRICK[flow.type]);
        }
        const outer = cx.ctlValues;
        cx.ctlValues = values;
        try {
            if (!T) return this.stmtPlain(block, cx, ind);
            return this.ctlBody(block, T, cx, ind);
        } finally { cx.ctlValues = outer; }
    }
    ctlBody(block, T, cx, ind) {
        const line = (code) => `${ind}${code}\n`;
        const p = block.params ?? [];
        const type = block.type;
        const exit = this.exitTo(T);
        const again = () => {
            if (T.loop) T.noYield = true;
            return this.againTo(T);
        };
        const child = (body) => {
            const saved = cx.frames;
            cx.frames = saved.slice(0, saved.indexOf(T) + 1);
            let code = this.stmts(body, cx, ind + '  ');
            cx.frames = saved;
            if (body.length === 0 || this.fallsThrough(body)) {
                if (T.loop || body.length === 0) code += this.yieldLine(cx, ind + '  ');
                code += `${ind}  ${this.againTo(T)}\n`;
            }
            return code;
        };
        switch (type) {
            case 'wait_until_true': {
                const cond = this.bool(p[0], cx);
                if (cond === 'false') return line(again());
                if (cond === 'true') return line(exit);
                return line(`if (${cond}) { ${exit} } else { ${again()} }`);
            }
            case '_if': {
                const cond = this.bool(p[0], cx);
                return line(`if (${cond}) {`) + child(block.statements?.[0] ?? []) + line(`} else { ${exit} }`);
            }
            case 'if_else': {
                const cond = this.bool(p[0], cx);
                return line(`if (${cond}) {`) + child(block.statements?.[0] ?? []) + line('} else {') +
                    child(block.statements?.[1] ?? []) + line('}');
            }
            case 'repeat_basic': {
                const count = this.val(p[0], cx);
                return line(`if (Math.floor(${this.numOf(count)}) !== 0) {`) + child(block.statements?.[0] ?? []) +
                    line(`} else { ${exit} }`);
            }
            case 'repeat_while_true': {
                const until = text(p[1] ?? 'until') === 'until';
                const cond = this.bool(p[0], cx);
                return line(`if (${until ? `!(${cond})` : cond}) {`) + child(block.statements?.[0] ?? []) +
                    line(`} else { ${exit} }`);
            }
            default:
        }
        if (STAYING.has(type)) return line(again());
        if (type.startsWith('func_')) {
            const fn = this.fnById.get(type.slice(5));
            if (fn && fn.define && this.fy.get(fn.id)) {
                // The call is given up at its first wait, and the loop runs again a frame later.
                const call = this.call(block, cx, false, true);
                cx.yielded = true;
                return line(`if (!${call.c}.next().done) { yield; ${this.againTo(T)} }`) + line(exit);
            }
        }
        // Anything else does its work with the value the flow block has, then the loop is left.
        return this.stmtPlain(block, cx, ind) + line(exit);
    }
    stmtPlain(block, cx, ind) {
        const carried = this.carried;
        this.carried = () => 0;
        try { return this.stmt(block, cx, ind); } finally { this.carried = carried; }
    }

    /* -------------------------------------------------------------- variables and lists --- */

    /** Code of a value to be stored in a slot of type t. */
    coerce(v, t) {
        // A slot that only ever holds numbers gets numbers; everything else is stored as it is.
        return v.c;
    }

    varRef(id, cx) {
        const s = this.slot.get(id);
        if (!s || s.list) return null;
        if (s.kind === 'g') return { c: `g${s.index}`, id, s };
        return { c: `${this.localsOf(s.target, cx)}[${s.index}]`, id, s };
    }
    listRef(id, cx) {
        const s = this.slot.get(id);
        if (!s || !s.list) { this.note('list:' + id); return null; }
        if (s.kind === 'g') return { c: `L${s.index}`, id, s };
        return { c: `${this.localsOf(s.target, cx)}[${s.index}]`, id, s };
    }
    /** The array of object variables an entity sees for the object `target`. */
    localsOf(target, cx) {
        if (cx.target === target) return 'e.v';
        return `(e.ti === ${target} ? e : M[${target}]).v`;
    }

    setVariable(id, v, cx, ind) {
        const ref = this.varRef(id, cx);
        if (!ref) { this.note('variable:' + id); return `${ind}${v.c};\n`; }
        const sv = ref.s.v;
        if (sv.type === 'slide') {
            this.widen(id, N);
            return `${ind}${ref.c} = ${this.hp('slide')}(${v.c}, ${numLit(Number(sv.minValue) || 0)}, ${numLit(Number(sv.maxValue) || 0)});\n`;
        }
        this.widen(id, v.t);
        const store = sv.isCloud ? ` ${this.op('cloud')}(${lit(id)});` : '';
        return `${ind}${ref.c} = ${v.c};${store}\n`;
    }

    changeVariable(id, v, cx, ind) {
        const ref = this.varRef(id, cx);
        if (!ref) { this.note('variable:' + id); return `${ind}${v.c};\n`; }
        const sv = ref.s.v;
        const cur = this.typeOf(id);
        const store = sv.isCloud ? ` ${this.op('cloud')}(${lit(id)});` : '';
        if (sv.type === 'slide') {
            this.widen(id, N);
            return `${ind}${ref.c} = ${this.hp('slide')}(${this.hp(this.exact ? 'chgA' : 'chgB')}(${ref.c}, ${v.c}), ${numLit(Number(sv.minValue) || 0)}, ${numLit(Number(sv.maxValue) || 0)});\n`;
        }
        let code;
        if (!this.exact) {
            if (isNum(cur) && isNum(v.t)) { this.widen(id, cur | v.t); code = `${ref.c} += ${v.c};`; }
            else {
                // number + number stays a number, anything else is text
                this.widen(id, N | S);
                code = `${ref.c} = ${this.hp('chgB')}(${ref.c}, ${v.c});`;
            }
        } else {
            const bothInt = isInt(cur) && isInt(v.t);
            const numeric = isNum(cur) && isNum(v.t);
            const a = this.atom(v.c, cx, false);
            const pre = a.pre ? a.pre + ', ' : '';
            const checkV = isI32(v.k) ? '' : ` && (${a.c} | 0) === ${a.c}`;
            // "| 0" in the sum tells V8 what the test just found out: both are 32-bit integers
            const quick = `(${ref.c} | 0) + ${isI32(v.k) ? a.c : `(${a.c} | 0)`}`;
            if (bothInt) {
                // integer + integer: Entry's toFixed(0) text is the number itself
                this.widen(id, I);
                code = `${ref.c} = (${pre}(${ref.c} | 0) === ${ref.c}${checkV} ? ${quick} : (S[0] = ${ref.c}, S[1] = ${a.c}, addS(), S[2]));`;
            } else {
                // the sum comes back as a number when Entry's text is exactly that number, as the text otherwise
                this.widen(id, numeric ? N | S : ANY);
                code = `${ref.c} = (${pre}(${ref.c} | 0) === ${ref.c}${checkV} ? ${quick} : ${this.hp('chgA')}(${ref.c}, ${a.c}));`;
            }
        }
        return `${ind}${code}${store}\n`;
    }

    /* -------------------------------------------------------------------------- values --- */

    /** { pre, c }: c can be written more than once; pre (if any) must run first. */
    atom(code, cx, siblingImpure) {
        if (ATOM_RE.test(code) && !(siblingImpure && /^[A-Za-z_$]/.test(code))) return { pre: '', c: code };
        const t = this.tmp(cx);
        return { pre: `${t} = ${code}`, c: t };
    }

    raw(param, cx) { return this.val(param, cx).c; }

    /** getNumberValue: parseFloat(v) || 0 */
    num(param, cx) { return this.numOf(this.val(param, cx)); }
    numOf(v) {
        if (v.k !== undefined) return numLit(typeof v.k === 'number' ? v.k || 0 : parseFloat(v.k) || 0);
        if (isNum(v.t)) return this.exact && (v.t & F) ? `(${v.c} || 0)` : v.c;
        return `${this.hp('num')}(${v.c})`;
    }
    /** A number for the arithmetic kernels (they take care of NaN themselves). */
    numArg(v) {
        if (v.k !== undefined) return numLit(typeof v.k === 'number' ? v.k || 0 : parseFloat(v.k) || 0);
        if (isNum(v.t)) return v.c;
        return `${this.hp('num')}(${v.c})`;
    }
    /** getStringValue */
    str(param, cx) { return this.strOf(this.val(param, cx)); }
    strOf(v) {
        if (v.k !== undefined) return lit(String(v.k));
        if (v.t === S) return v.c;
        return `("" + ${v.c})`;
    }
    /** getBooleanValue */
    bool(param, cx) { return this.boolOf(this.val(param, cx)); }
    boolOf(v) {
        if (v.k !== undefined) {
            if (v.k === undefined) return 'false';
            const n = Number(v.k);
            return String(Number.isNaN(n) ? true : Boolean(n));
        }
        if (v.t === B) return v.c;
        if (isNum(v.t)) return `(${v.c} !== 0)`;
        return `${this.hp('bool')}(${v.c})`;
    }
    field(param, cx) {
        if (isBlock(param)) return this.val(param, cx).c;
        return lit(param ?? null);
    }
    tableRef(param) {
        const index = this.tableIndex.get(text(param));
        if (index === undefined) { this.note('table:' + text(param)); return '-1'; }
        return String(index);
    }

    val(param, cx) {
        if (!isBlock(param)) return konst(param);
        const block = param;
        const p = block.params ?? [];
        const type = block.type;
        const o = (name, args, t, imp) => ({ c: `${this.op(name)}(${args.join(', ')})`, t, imp });
        switch (type) {
            case 'number': case 'text': return konst(p[0] ?? '');
            case 'angle': return konst(Number(p[0] ?? 0) || 0);
            case 'True': return { c: 'true', t: B, k: true };
            case 'False': return { c: 'false', t: B, k: false };
            case 'get_pictures': case 'get_sounds': case 'get_table_fields': case 'color': case 'text_color':
                return { c: lit(text(p[0])), t: S, k: text(p[0]) };
            case 'options_for_list': return { c: this.field(p[0], cx), t: S };
            case 'continue_repeat': case 'stop_repeat': {
                // what the flow block reads as (see ctlStmt)
                const k = cx.ctlValues?.get(block) ?? LOOP_TRICK[type];
                return { c: String(k), t: I, k };
            }

            /* ----- arithmetic ----- */
            case 'calc_basic': return this.arith(text(p[1] ?? 'PLUS'), this.val(p[0], cx), this.val(p[2], cx), cx);
            // The old arithmetic blocks are plain JavaScript arithmetic on numbers in Entry (no bignumber,
            // and the plus never joins text), in either mode.
            case 'calc_plus': case 'calc_minus': case 'calc_times': case 'calc_divide':
                // tessvm gives the old blocks the arithmetic of the new one
                if (this.tess) {
                    const op = { calc_plus: 'PLUS', calc_minus: 'MINUS', calc_times: 'MULTI', calc_divide: 'DIVIDE' }[type];
                    return this.arith(op, this.val(p[0], cx), this.val(p[2], cx), cx);
                }
                return this.legacyArith(type, p, cx);
            case 'calc_mod': return { c: `(${this.num(p[0], cx)} % ${this.num(p[2], cx)})`, t: N };
            case 'calc_share': return { c: `Math.floor(${this.num(p[0], cx)} / ${this.num(p[2], cx)})`, t: N };
            case 'calc_rand': {
                const a = this.val(p[1], cx);
                const b = this.val(p[3], cx);
                const ints = isInt(a.t) && isInt(b.t);
                if (ints) return { c: `${this.hp('randInt')}(${a.c}, ${b.c})`, t: I, imp: true };
                return { c: `${this.hp(this.exact ? 'rand' : 'randB')}(${this.strOf(a)}, ${this.strOf(b)})`, t: this.exact ? N | S : N, imp: true };
            }
            case 'calc_operation': return this.mathOp(this.val(p[1], cx), text(p[3]), cx);
            case 'quotient_and_mod': {
                const a = this.val(p[1], cx);
                const b = this.val(p[3], cx);
                const an = this.numOf(a);
                const bn = this.numOf(b);
                // A zero divisor gives NaN or Infinity: only a known non-zero one keeps the result an integer.
                const ints = isInt(a.t) && isInt(b.t) && isI32(b.k) && b.k !== 0;
                if (text(p[5]) === 'QUOTIENT') return { c: `Math.floor(${an} / ${bn})`, t: ints ? I : N };
                const x = this.atom(an, cx, b.imp);
                const y = this.atom(bn, cx, false);
                const pre = [x.pre, y.pre].filter(Boolean).join(', ');
                return { c: `(${pre ? pre + ', ' : ''}${x.c} - ${y.c} * Math.floor(${x.c} / ${y.c}))`, t: ints ? I : N, imp: a.imp || b.imp };
            }

            /* ----- judgement ----- */
            case 'boolean_basic_operator': return this.compare(text(p[1] ?? 'EQUAL'), this.val(p[0], cx), this.val(p[2], cx), cx);
            // The old blocks: texts are compared as texts, numbers as numbers (nothing in between).
            case 'boolean_equal': {
                const a = this.val(p[0], cx);
                const b = this.val(p[2], cx);
                return { c: `(${this.strOf(a)} === ${this.strOf(b)})`, t: B, imp: a.imp || b.imp };
            }
            case 'boolean_bigger': return { c: `(${this.num(p[0], cx)} > ${this.num(p[2], cx)})`, t: B, imp: true };
            case 'boolean_smaller': return { c: `(${this.num(p[0], cx)} < ${this.num(p[2], cx)})`, t: B, imp: true };
            case 'boolean_comparison': {
                const op = text(p[1]);
                return { c: `(${this.num(p[0], cx)} ${op === 'EQUAL' ? '===' : op === 'BIGGER' ? '>' : '<'} ${this.num(p[2], cx)})`, t: B, imp: true };
            }
            case 'boolean_and_or': return this.logic(text(p[1] ?? 'AND') === 'AND', this.truthVal(p[0], cx), this.truthVal(p[2], cx), cx);
            // The old "and" / "or" give back the operand itself (a number, true or false).
            case 'boolean_and': case 'boolean_or': {
                const side = (q) => {
                    const v = this.val(q, cx);
                    return v.t === B ? `(${v.c} ? 1 : 0)` : `${this.hp('bval')}(${v.c})`;
                };
                return { c: `${this.hp(type === 'boolean_and' ? 'land' : 'lor')}(${side(p[0])}, ${side(p[2])})`, t: ANY, imp: true };
            }
            case 'boolean_not': {
                const v = this.val(p[1], cx);
                return { c: `(!${this.boolOf(v)})`, t: B, imp: v.imp };
            }
            case 'is_clicked': return { c: `${this.op('isClicked')}()`, t: B };
            case 'is_object_clicked': return { c: `${this.op('isObjectClicked')}(e)`, t: B };
            case 'is_press_some_key': return { c: `${this.op('isKeyPressed')}(${this.field(p[0], cx)})`, t: B };
            case 'reach_something': return { c: `${this.op('touching')}(e, ${this.field(p[1], cx)})`, t: B };
            case 'is_type': return { c: `${this.hp('isType')}(${this.str(p[0], cx)}, ${this.field(p[2], cx)})`, t: B };
            case 'is_boost_mode': return { c: `${this.op('isBoost')}()`, t: B };
            case 'is_current_device_type': return { c: `${this.op('isDevice')}(${this.field(p[0], cx)})`, t: B };
            case 'is_touch_supported': return { c: `${this.op('isTouch')}()`, t: B };

            /* ----- variables, lists, functions ----- */
            case 'get_variable': {
                const id = text(p[0]);
                const ref = this.varRef(id, cx);
                if (!ref) { this.note('variable:' + id); return { c: '0', t: I, k: 0 }; }
                return { c: ref.c, t: this.typeOf(id) };
            }
            case 'value_of_index_from_list': {
                const ls = this.listRef(text(p[1]), cx);
                const at = this.val(p[3], cx);
                if (!ls) return { c: '0', t: I, k: 0 };
                const et = this.vt.get(ls.id) || 0;
                const t = (et || I) | I;
                if (isNum(at.t) && !this.trace) {
                    const q = this.tmp(cx);
                    const index = isI32(at.k) ? String(at.k - 1) : `${at.c} - 1`;
                    return { c: `((${q} = ${ls.c}[${index}]) !== undefined ? ${q} : ${this.hp('lmiss')}())`, t, imp: at.imp };
                }
                return { c: `${this.hp('lget')}(${ls.c}, ${at.c})`, t, imp: at.imp };
            }
            case 'length_of_list': {
                const ls = this.listRef(text(p[1]), cx);
                return ls ? { c: `${ls.c}.length`, t: I } : { c: '0', t: I, k: 0 };
            }
            case 'is_included_in_list': {
                const ls = this.listRef(text(p[1]), cx);
                const v = this.val(p[3], cx);
                return ls ? { c: `${this.hp('lhas')}(${ls.c}, ${this.strOf(v)})`, t: B, imp: v.imp } : { c: 'false', t: B, k: false };
            }
            case 'get_canvas_input_value': return { c: `${this.op('answer')}()`, t: ANY };
            case 'get_func_variable': {
                const id = text(p[0]);
                if (!cx.fn || !cx.fn.localSet.has(id)) { this.note('get_func_variable'); return { c: '0', t: I, k: 0 }; }
                // (kit) Entry gives `value || 0`: an empty text or NaN in a function's variable is read as 0
                const t = this.typeOf(cx.fn.id + ':' + id);
                return t === I ? { c: `v_${ident(id)}`, t } : { c: `(v_${ident(id)} || 0)`, t: t | I };
            }
            case 'message_cast_wait': return { c: `${this.op('raise')}(${this.field(p[0], cx)})`, t: S, imp: true };

            /* ----- object, mouse, time ----- */
            case 'coordinate_mouse': return { c: text(p[1]) === 'x' ? `${this.op('mouseX')}()` : `${this.op('mouseY')}()`, t: N };
            case 'coordinate_object': {
                const target = text(p[1]);
                const prop = text(p[3]);
                if (target === 'self' && (prop === 'x' || prop === 'y' || prop === 'rotation' || prop === 'direction')) return { c: `e.${prop}`, t: N };
                const numeric = prop !== 'picture_name';
                return { c: `${this.op('objProp')}(e, ${lit(target)}, ${lit(prop)})`, t: numeric ? N : S };
            }
            case 'get_x_coordinate': return { c: 'e.x', t: N };
            case 'get_y_coordinate': return { c: 'e.y', t: N };
            case 'get_angle': return { c: 'parseFloat(e.rotation.toFixed(1))', t: N };
            case 'get_rotation_direction':
                return { c: `parseFloat(e.${text(p[0]).toUpperCase() === 'DIRECTION' ? 'direction' : 'rotation'}.toFixed(1))`, t: N };
            case 'timer_variable': return { c: `${this.op('answer')}()`, t: ANY };
            case 'distance_something': return { c: `${this.op('distanceTo')}(e, ${this.field(p[1], cx)})`, t: N };
            case 'get_project_timer_value': return { c: `${this.op('timerValue')}()`, t: N };
            case 'get_date': return { c: `${this.hp('date')}(${this.field(p[1], cx)})`, t: I };
            case 'get_user_name': return { c: `${this.op('userId')}()`, t: S };
            case 'get_nickname': return { c: `${this.op('nickname')}()`, t: S };
            case 'get_sound_volume': return { c: `${this.op('volume')}()`, t: N };
            case 'get_sound_speed': return { c: `${this.op('speed')}()`, t: N };
            case 'get_sound_duration': return { c: `${this.op('soundDuration')}(e, ${this.field(p[1], cx)})`, t: N };
            case 'get_block_count': return { c: '0', t: I, k: 0 };
            case 'text_read': return { c: `${this.op('readText')}(e, ${this.field(p[0], cx)})`, t: S };

            /* ----- text ----- */
            case 'length_of_string': return { c: `${this.str(p[1], cx)}.length`, t: I };
            case 'reverse_of_string': return { c: `${this.hp('reverse')}(${this.str(p[1], cx)})`, t: S };
            case 'combine_something': {
                const a = this.val(p[1], cx);
                const b = this.val(p[3], cx);
                if (a.k !== undefined && b.k !== undefined) return konstText(String(a.k) + String(b.k));
                return { c: `(${this.strOf(a)} + ${this.strOf(b)})`, t: S, imp: a.imp || b.imp };
            }
            case 'char_at': return { c: `${this.hp('charAt')}(${this.str(p[1], cx)}, ${this.num(p[3], cx)})`, t: S };
            case 'substring': return { c: `${this.hp('substring')}(${this.str(p[1], cx)}, ${this.num(p[3], cx)}, ${this.num(p[5], cx)})`, t: S };
            case 'count_match_string': return { c: `(${this.str(p[0], cx)}.split(${this.str(p[2], cx)}).length - 1)`, t: I };
            case 'index_of_string': return { c: `(${this.str(p[1], cx)}.indexOf(${this.str(p[3], cx)}) + 1)`, t: I };
            case 'replace_string': return { c: `${this.str(p[1], cx)}.split(${this.str(p[3], cx)}).join(${this.str(p[5], cx)})`, t: S };
            case 'change_string_case': return { c: `${this.hp('changeCase')}(${this.str(p[1], cx)}, ${this.field(p[3], cx)})`, t: S };
            case 'change_rgb_to_hex': return { c: `${this.hp('rgbToHex')}(${this.num(p[0], cx)}, ${this.num(p[1], cx)}, ${this.num(p[2], cx)})`, t: S };
            case 'change_hex_to_rgb': return { c: `${this.hp('hexToRgb')}(${this.raw(p[0], cx)}, ${this.field(p[1], cx)})`, t: I };
            case 'get_boolean_value': return { c: `(${this.truthVal(p[0], cx).c} ? 'TRUE' : 'FALSE')`, t: S };
            case 'get_translated_string':
                cx.yielded = true;
                return { c: `(yield* ${this.op('translate')}(${this.field(p[0], cx)}, ${this.str(p[1], cx)}, ${this.field(p[2], cx)}))`, t: S, imp: true };
            case 'check_language':
                cx.yielded = true;
                return { c: `(yield* ${this.op('detectLanguage')}(${this.str(p[0], cx)}))`, t: S, imp: true };

            /* ----- tables ----- */
            case 'get_table_count': return o('tableCount', [this.tableRef(p[0]), this.str(p[1], cx)], N);
            case 'get_value_from_table': return o('tableValue', [this.tableRef(p[0]), this.num(p[1], cx), this.raw(p[2], cx)], ANY);
            case 'get_value_from_last_row': return o('tableLastValue', [this.tableRef(p[0]), this.raw(p[1], cx)], ANY);
            case 'get_value_from_cell': return o('tableCellValue', [this.tableRef(p[0]), this.raw(p[1], cx)], ANY);
            case 'calc_values_from_table': return o('tableCalc', [this.tableRef(p[0]), this.raw(p[1], cx), this.field(p[2], cx)], N);
            case 'get_coefficient': return o('tableCoefficient', [this.tableRef(p[0]), this.raw(p[1], cx), this.raw(p[2], cx)], N);
            case 'get_value_v_lookup': return o('tableLookup', [this.tableRef(p[0]), this.raw(p[1], cx), this.raw(p[2], cx), this.raw(p[3], cx)], ANY);

            default: {
                if (type.startsWith('func_')) return this.call(block, cx, true);
                const slot = cx.fn?.paramIndex.get(type);
                if (slot !== undefined) return { c: `p${slot}`, t: this.pt.get(cx.fn.id)[slot] };
                if (/^(?:stringParam|booleanParam)_/.test(type)) return { c: 'null', t: U, k: null };
                this.note(type);
                return { c: 'null', t: U, k: null };
            }
        }
    }

    call(block, cx, asValue, bare = false) {
        const fn = this.fnById.get(block.type.slice(5));
        const p = block.params ?? [];
        if (!fn || !fn.define) {
            this.note(block.type);
            return { c: asValue ? 'undefined' : '0', t: U, imp: true };
        }
        const types = this.pt.get(fn.id);
        const args = ['e'];
        for (let i = 0; i < fn.params.length; i++) {
            const v = this.valRaw(p[i], cx, fn.id + '#' + i);
            if ((types[i] | v.t) !== types[i]) { types[i] |= v.t; this.changed = true; }
            args.push(v.c);
        }
        const gen = this.fy.get(fn.id);
        if (gen) cx.yielded = true;
        const code = `${fn.name}(${args.join(', ')})`;
        return { c: gen && !bare ? `(yield* ${code})` : code, t: asValue ? this.rt.get(fn.id) : U, imp: true };
    }

    /* ---------------------------------------------------------------------- arithmetic --- */

    arith(op, a, b, cx) {
        const imp = a.imp || b.imp;
        if (op === 'PLUS') {
            const an = isNum(a.t);
            const bn = isNum(b.t);
            if (!an || !bn) {
                // A side that is certainly not a number makes it a concatenation.
                const textSide = (v) => v.k !== undefined && typeof v.k === 'string' && !NUMERIC_RE.test(v.k);
                const t = textSide(a) || textSide(b) ? S : N | S;
                if (a.k !== undefined && b.k !== undefined && typeof a.k !== 'object' && typeof b.k !== 'object') {
                    // both known: let the helper of this mode decide at compile time (see fold)
                    const folded = this.fold('PLUS', a.k, b.k);
                    if (folded !== undefined) return folded;
                }
                // Either side may be text, but in most works both are numbers every time: that case is
                // settled here, as the addition of two numbers below is, without a call.
                if (this.exact && t !== S && (a.t === 0 || (a.t & N)) && (b.t === 0 || (b.t & N))) {
                    const A = this.atom(a.c, cx, b.imp);
                    const Bm = this.atom(b.c, cx, false);
                    const pre = [A.pre, Bm.pre].filter(Boolean).join(', ');
                    const numbers = [];
                    if (!an) numbers.push(`typeof ${A.c} === 'number'`);
                    if (!bn) numbers.push(`typeof ${Bm.c} === 'number'`);
                    const sum = `((${A.c} | 0) === ${A.c} && (${Bm.c} | 0) === ${Bm.c} ? (${A.c} | 0) + (${Bm.c} | 0) : (S[0] = ${A.c}, S[1] = ${Bm.c}, addS(), S[2]))`;
                    return { c: `(${pre ? pre + ', ' : ''}${numbers.join(' && ')} ? ${sum} : ${this.hp('plusA')}(${A.c}, ${Bm.c}))`, t, imp };
                }
                return { c: `${this.hp(this.exact ? 'plusA' : 'plusB')}(${a.c}, ${b.c})`, t, imp };
            }
        }
        const x = this.numArg(a);
        const y = this.numArg(b);
        const ak = a.k !== undefined ? (typeof a.k === 'number' ? a.k || 0 : parseFloat(a.k) || 0) : undefined;
        const bk = b.k !== undefined ? (typeof b.k === 'number' ? b.k || 0 : parseFloat(b.k) || 0) : undefined;
        if (ak !== undefined && bk !== undefined) {
            const folded = this.fold(op, ak, bk);
            if (folded !== undefined) return folded;
        }
        const ints = isInt(a.t) && isInt(b.t);
        const sym = { PLUS: '+', MINUS: '-', MULTI: '*', DIVIDE: '/' }[op] ?? '/';
        const t = sym === '/' ? N : (ints ? I : N);
        if (!this.exact) return { c: `(${x} ${sym} ${y})`, t, imp };
        const A = this.atom(x, cx, b.imp);
        const Bm = this.atom(y, cx, false);
        const pre = [A.pre, Bm.pre].filter(Boolean).join(', ');
        const checks = [];
        if (!isI32(ak)) checks.push(`(${A.c} | 0) === ${A.c}`);
        if (!isI32(bk)) checks.push(`(${Bm.c} | 0) === ${Bm.c}`);
        const kernel = { '+': 'addS', '-': 'subS', '*': 'mulS', '/': 'divS' }[sym];
        const slow = `(S[0] = ${A.c}, S[1] = ${Bm.c}, ${kernel}(), S[2])`;
        let fast;
        if (sym === '/') {
            if (bk !== undefined && dividesPowerOfTen(bk)) fast = `${A.c} / ${Bm.c}`;
            else {
                const q = this.tmp(cx);
                if (bk === undefined) checks.push(`${Bm.c} !== 0`);
                else if (bk === 0) return { c: `(${pre ? pre + ', ' : ''}${slow})`, t, imp };
                checks.push(`((${q} = ${A.c} / ${Bm.c}) | 0) === ${q}`);
                fast = q;
            }
        } else {
            // "| 0" tells V8 what the tests just found out (both are 32-bit integers), which makes the
            // operation an integer one; without it the operands are numbers of any kind to it.
            fast = `${isI32(ak) ? A.c : `(${A.c} | 0)`} ${sym} ${isI32(bk) ? Bm.c : `(${Bm.c} | 0)`}`;
        }
        const cond = checks.length ? checks.join(' && ') : 'true';
        return { c: `(${pre ? pre + ', ' : ''}${cond} ? ${fast} : ${slow})`, t, imp };
    }

    /** Compile-time arithmetic with the helpers of the mode in use (given by the runtime). */
    fold(op, a, b) {
        const H = this.model.helpers;
        if (!H) return undefined;
        let r;
        try {
            if (op === 'PLUS') r = (this.exact ? H.plusA : H.plusB)(a, b);
            else if (typeof a !== 'number' || typeof b !== 'number') return undefined;
            else if (this.exact) r = { MINUS: H.subA, MULTI: H.mulA, DIVIDE: H.divA }[op](a, b);
            else r = op === 'MINUS' ? a - b : op === 'MULTI' ? a * b : a / b;
        } catch { return undefined; }
        if (typeof r === 'number') return { c: numLit(r), t: Number.isInteger(r) ? I : F, k: Object.is(r, -0) || r !== r || !Number.isFinite(r) ? undefined : r };
        if (typeof r === 'string') return { c: lit(r), t: S, k: canonicalNumber(r) === undefined ? r : undefined };
        return undefined;
    }

    mathOp(v, rawOp, cx) {
        // An operator the block does not list rounds (as Entry does).
        let op = MATH_OPS.has(rawOp) ? rawOp : 'round';
        if (op.indexOf('_') > 0) op = op.split('_')[0];
        const x = this.numOf(v);
        const int = isInt(v.t);
        switch (op) {
            case 'square': {
                const a = this.atom(x, cx, false);
                return { c: `(${a.pre ? a.pre + ', ' : ''}${a.c} * ${a.c})`, t: int ? I : N, imp: v.imp };
            }
            case 'root': return { c: `Math.sqrt(${x})`, t: N, imp: v.imp };
            case 'log': return { c: `(Math.log(${x}) / Math.LN10)`, t: N, imp: v.imp };
            case 'ln': return { c: `Math.log(${x})`, t: N, imp: v.imp };
            case 'asin': case 'acos': case 'atan': return { c: `((Math.${op}(${x}) * 180) / Math.PI)`, t: N, imp: v.imp };
            case 'sin': case 'cos': case 'tan': return { c: `${this.hp(op)}(${x})`, t: N, imp: v.imp };
            case 'unnatural': return { c: `${this.hp(this.exact ? 'fracA' : 'fracB')}(${x})`, t: N, imp: v.imp };
            case 'abs': return { c: `Math.abs(${x})`, t: int ? I : N, imp: v.imp };
            case 'floor': return { c: `Math.floor(${x})`, t: I, imp: v.imp };
            case 'ceil': return { c: `Math.ceil(${x})`, t: I, imp: v.imp };
            case 'factorial': return { c: `${this.hp('factorial')}(${x})`, t: N, imp: v.imp };
            default: return { c: `Math.round(${x})`, t: I, imp: v.imp };
        }
    }

    compare(op, a, b, cx) {
        const imp = a.imp || b.imp;
        const side = (v) => {
            if (v.k !== undefined) {
                // Entry turns a text that reads as a number into that number before comparing.
                if (typeof v.k === 'string' && v.k.length) {
                    const n = Number(v.k);
                    if (!Number.isNaN(n)) return numLit(n);
                }
                return v.c;
            }
            if (!maybeText(v.t)) return v.c;
            return `${this.hp('cv')}(${v.c})`;
        };
        const sym = { EQUAL: '===', NOT_EQUAL: '!=', GREATER: '>', LESS: '<', GREATER_OR_EQUAL: '>=', LESS_OR_EQUAL: '<=' }[op] ?? '===';
        return { c: `(${side(a)} ${sym} ${side(b)})`, t: B, imp };
    }

    logic(and, a, b, cx) {
        const truth = (v) => (v.t === B ? v.c : `!!(${v.c})`);
        const sym = and ? '&&' : '||';
        if (!b.imp) return { c: `(${truth(a)} ${sym} ${truth(b)})`, t: B, imp: a.imp };
        // Entry reads both sides before it combines them.
        const x = this.tmp(cx);
        const y = this.tmp(cx);
        return { c: `(${x} = ${truth(a)}, ${y} = ${truth(b)}, ${x} ${sym} ${y})`, t: B, imp: true };
    }
}

/** A text worked out while compiling. The text "0" is not the number 0 where Boolean() reads it, so it stays text. */
function konstText(s) {
    return s === '0' ? { c: '"0"', t: S } : konst(s);
}

export function compileProject(model, opts) {
    const compiler = new Compiler(model, opts);
    const source = compiler.compile();
    return { source, unknown: [...compiler.unknown.entries()], compiler };
}
