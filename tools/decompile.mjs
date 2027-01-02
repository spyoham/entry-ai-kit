// The blocks of an Entry work -> EJS source: ejs.mjs the other way round, for works that were made elsewhere
// (tools/import.mjs brings them in, tools/show.mjs shows what is in them).
// Part of the Entry AI kit. Made by spyoham.
import { NAMES, SHAPES, WORDS, SPOTS } from './blocks.mjs';
import { BUILTINS, KEYS, TEXTS, keyCode } from './builtins.mjs';
import { partIndex } from './parts.mjs';
import { EXTRAS } from './extras.mjs';
import { NATIVE } from './ejs.mjs';
import { silent, isHat, wellFormed } from './exact.mjs';
import * as exact from './runner/exact.js';

export const parsed = (x) => (typeof x === 'string' ? JSON.parse(x || '[]') : x ?? []);
const text = (v) => String(v ?? '');
/** a text as it stands in the code */
export const quoted = (s) => `'${text(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t').replace(/[\u2028\u2029\u0000-\u001f]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))}'`;
/** a text that is written like the number it stands for: '10' but not '1.0', '007' */
export const numeral = (v) => (typeof v === 'number' ? Number.isFinite(v) : typeof v === 'string' && v !== '' && String(Number(v)) === v && Number.isFinite(Number(v)));
/** what is kept in a variable or a list, as it stands in the code */
export const literal = (v) => (numeral(v) ? String(Number(v)) : typeof v === 'boolean' ? String(Number(v)) : quoted(v));

/* ---------------------------------------------------------------- names --- */

const NOT_THESE = ('break case catch class const continue debugger default delete do else enum export extends false finally for function if implements import in instanceof interface let new null package private protected public return static super switch ' +
    'this throw true try typeof var void while with yield await async of get set undefined NaN Infinity arguments eval Math Array Number String Object on rep block raw until paged FPS CHOICE timer answer').split(' ');
/** a name that JavaScript takes: letters, digits and _ */
function tidy(name, other) {
    let s = text(name).normalize('NFC').replace(/[^\p{L}\p{Nd}_]+/gu, '_').replace(/_{2,}/g, '_').replace(/^_+|_+$/g, '');
    if ([...s].length > 30) s = [...s].slice(0, 30).join('').replace(/_+$/, '');
    if (!s) s = other;
    return /^\p{Nd}/u.test(s) ? '_' + s : s;
}
function namer(...avoid) {
    const taken = new Set(avoid.flat());
    return (name, other = '이름') => {
        const base = tidy(name, other);
        let s = taken.has(base) || base.startsWith('M_') ? base + '_' : base;       // (M_…: a macro of the kit)
        for (let i = 2; taken.has(s) || s.startsWith('M_'); i++) s = `${s.startsWith('M_') ? 'f_' : ''}${base}${i}`;
        taken.add(s);
        return s;
    };
}
/** the same names twice get a number behind them */
function numbered() {
    const taken = new Set();
    return (name) => { let s = text(name); for (let i = 2; taken.has(s); i++) s = `${text(name)} (${i})`; taken.add(s); return s; };
}

/* ------------------------------------------------------ what blocks are --- */

/** wait_until_true(not(continue_repeat)): the loop goes round again within the frame */
const isTrick0 = (b) => b?.type === 'wait_until_true' && b.params?.[0]?.type === 'boolean_not' && /^(continue|stop)_repeat$/.test(b.params[0].params?.[1]?.type ?? '');
const LOOPS = new Set(['repeat_basic', 'repeat_inf', 'repeat_while_true']);
/** f(block, parent) for every block of a list, those in its places and inside it too */
export function each(list, f) {
    for (const b of list ?? []) {
        if (!b || typeof b !== 'object' || !b.type) continue;
        f(b);
        each((b.params ?? []).filter((p) => p && typeof p === 'object'), f);
        for (const st of b.statements ?? []) each(st, f);
    }
}
/** the tricks and continue_repeat that belong to the loop with this body */
function jumps(list, out = []) {
    const isTrick = isTrick0;
    for (const b of list ?? []) {
        if (isTrick(b) || b?.type === 'continue_repeat') out.push(b);
        else if (b && !LOOPS.has(b.type)) for (const st of b.statements ?? []) jumps(st, out);
    }
    return out;
}
const sameBlock = (a, b) => (a && b && typeof a === 'object' && typeof b === 'object' ? a.type === b.type && (a.params ?? []).length === (b.params ?? []).length && (a.params ?? []).every((p, i) => sameBlock(p, b.params[i])) : (a ?? null) === (b ?? null));

const P = { atom: 20, unary: 15, mul: 13, add: 12, order: 10, equal: 9, and: 5, or: 4 };
const wrap = (e, p) => (e.p < p ? `(${e.s})` : e.s);
const OPS = { PLUS: ['+', P.add, (a, b) => a + b, exact.add], MINUS: ['-', P.add, (a, b) => a - b, exact.sub], MULTI: ['*', P.mul, (a, b) => a * b, exact.mul], DIVIDE: ['/', P.mul, (a, b) => a / b, exact.div] };
const COMPARE = { EQUAL: ['==', P.equal], NOT_EQUAL: ['!=', P.equal], LESS: ['<', P.order], LESS_OR_EQUAL: ['<=', P.order], GREATER: ['>', P.order], GREATER_OR_EQUAL: ['>=', P.order] };
const MATH = { floor: 'floor', ceil: 'ceil', round: 'round', abs: 'abs', root: 'sqrt', ln: 'log' };
const DEGREES = { sin: (d) => Math.sin(d * Math.PI / 180), cos: (d) => Math.cos(d * Math.PI / 180) };
const EVENTS = { when_run_button_click: 'start', when_scene_start: 'scene', when_clone_start: 'clone', mouse_clicked: 'click', mouse_click_cancled: 'clickEnd', when_object_click: 'objectClick', when_object_click_canceled: 'objectClickEnd' };
const KEY_NAMES = new Map([...'abcdefghijklmnopqrstuvwxyz0123456789'].map((k) => [k.toUpperCase().charCodeAt(0), k]).concat([...";=,-./`[\\]'"].map((k) => [keyCode(k), k]), Object.entries(KEYS).map(([k, v]) => [v, k])));
/** the name of a key for key(…) and on('key:…'), or null when Entry has no such key */
export function keyName(code) {
    const n = Number(code);
    if (KEY_NAMES.has(n)) return KEY_NAMES.get(n);
    try { return String(keyCode(n)); } catch { return null; }
}

/** something the code cannot say: an object, a signal … that is not there any more, a block of a machine */
class Gone extends Error {}

/* ------------------------------------------------------------ decompile --- */

/**
 * rough: a Set of blocks that have to be written as raw('type', …), because the usual words for them make other blocks (or 'all'). With
 *   it every block is written down, so that the code makes exactly these blocks again (tools/exact.mjs); without it the code only does the same
 * project: as Entry keeps it. native: names of functions that begin with '엔트리 그대로' (see ejs.mjs). -> {
 *   source: the code, names: { name in the code: what the work shows } (work.mjs), objects: [{ id, was, scene, … }], scenes: [names],
 *   variables: [{ code, id, list, raw }], functions: [{ code, id, blocks, line }], scripts: [{ object, event, blocks, line }],
 *   missing: Map(why -> how often), detached: number of blocks that hang nowhere }
 */
export function decompile(project, { header = '', native = new Set(), rough = null } = {}) {
    const isRough = (b) => !!rough && (rough.has(b) || rough.has('all'));
    const clean = (b) => { let hit = true; if (rough?.size) each([b], (x) => { if (isRough(x)) hit = false; }); return hit; };
    const isTrick = (b) => isTrick0(b) && clean(b);
    const missing = new Map(), names = {};
    const lost = (why) => { missing.set(why, (missing.get(why) ?? 0) + 1); };

    // ---- names
    const kit = [...NOT_THESE, ...partIndex().keys(), ...Object.keys(EXTRAS)];
    const nameOne = namer(kit), objectName = namer(['self', 'all', ...Object.values(SPOTS).flat()]), sceneName = numbered(), messageName = numbered(), tableName = numbered();
    const objects = (project.objects ?? []).map((o) => ({ id: objectName(o.name, '오브젝트'), was: o, scripts: parsed(o.script) }));
    const byId = new Map(objects.map((o) => [text(o.was.id), o]));
    const scenes = (project.scenes ?? []).map((s) => ({ id: text(s.id), name: sceneName(s.name) }));
    const sceneById = new Map(scenes.map((s) => [s.id, s.name])), sceneIds = scenes.map((s) => [s.name, s.id]);
    const messages = new Map((project.messages ?? []).map((m) => [text(m.id), messageName(m.name)]));
    const tables = new Map((project.tables ?? []).map((t) => [text(t.id), { name: tableName(t.name), was: t }]));
    const variables = [], variable = new Map();
    for (const v of project.variables ?? []) {
        if (!/^(variable|list|slide)$/.test(v.variableType ?? 'variable')) continue;
        const owner = v.object ? byId.get(text(v.object)) : null, list = v.variableType === 'list';
        if (v.object && !owner) continue;               // (its object was deleted)
        const own = nameOne(v.name, list ? '리스트' : '변수'), code = owner ? `${owner.id}$${own}` : own;
        if (code !== text(v.name)) names[code] = text(v.name);
        const one = { code, id: text(v.id), list, raw: v, owner };
        variables.push(one);
        variable.set(one.id, one);
    }
    // pictures and sounds: those of one name in an object are numbered, as build.mjs does
    const pictureOf = new Map(), soundOf = new Map();
    for (const o of objects) {
        const one = numbered(), two = numbered();
        o.pictures = (o.was.sprite?.pictures ?? []).map((p) => ({ was: p, name: one(p.name) }));
        o.sounds = (o.was.sprite?.sounds ?? []).map((s) => ({ was: s, name: two(s.name) }));
        for (const p of o.pictures) if (!pictureOf.has(text(p.was.id))) pictureOf.set(text(p.was.id), p.name);
        for (const s of o.sounds) if (!soundOf.has(text(s.was.id))) soundOf.set(text(s.was.id), s.name);
    }

    // ---- functions: what stands on them, what they take
    const functions = [], funcs = new Map(), functionName = namer(kit, Object.keys(BUILTINS), variables.map((v) => v.code));
    for (const f of project.functions ?? []) {
        const head = parsed(f.content).find((t) => /^function_create/.test(t?.[0]?.type ?? ''))?.[0];
        if (!head) { lost('내용이 없는 함수'); continue; }
        const parts = [];
        for (let b = head.params?.[0]; b && typeof b === 'object'; b = b.params?.[1]) {
            if (b.type === 'function_field_label') parts.push(text(b.params[0]).trim());
            else if (/^function_field_(string|boolean)$/.test(b.type)) parts.push({ id: text(b.params?.[0]?.type).replace(/^(string|boolean)Param_/, ''), yes: b.type === 'function_field_boolean' });
        }
        const says = parts.filter((p) => typeof p === 'string' && p);
        const one = { id: text(f.id), was: f, head, value: head.type === 'function_create_value', parts, code: functionName(says.join(' '), '함수'), params: new Map(), locals: new Map(), body: head.statements?.[0] ?? [] };
        if (rough && !wellFormed([head])) { one.kept = true; one.body = []; one.value = false; lost('적을 수 없어 원본 그대로 두는 함수'); }
        functions.push(one);
        funcs.set(one.id, one);
    }
    for (const f of functions) {
        const inside = namer(kit, variables.map((v) => v.code), functions.map((g) => g.code));
        const takes = f.parts.filter((p) => typeof p === 'object');
        // (the word right before a place is its name: '이동 x: ( ) y: ( )')
        f.parts.forEach((p, i) => {
            if (typeof p !== 'object') return;
            const before = typeof f.parts[i - 1] === 'string' ? f.parts[i - 1].replace(/[\s:=([{]+$/, '').split(/\s+/) : [], word = before.at(-1) ?? '';
            const good = /^[\p{L}_][\p{L}\p{Nd}_]{0,11}$/u.test(word) && (before.length > 1 || i > 1);
            p.name = inside(good ? word : takes.length === 1 ? '값' : `값${takes.indexOf(p) + 1}`);
            f.params.set(p.id, p);
        });
        for (const v of f.was.localVariables ?? []) f.locals.set(text(v.id), { name: inside(v.name, '임시') });
        each(f.body, (b) => { if (/^[gs]et_func_variable$/.test(b.type) && !f.locals.has(text(b.params?.[0]))) f.locals.set(text(b.params?.[0]), { name: inside('임시') }); });
        const usual = [f.code, ...takes.map((_, i) => `%${i + 1}`)].join(' ');
        let n = 0;
        const shown = f.parts.map((p) => (typeof p === 'object' ? `%${++n}` : p)).filter(Boolean).join(' ');
        if (shown !== usual) names[f.code] = shown || ' ';
    }
    // quiet: works something out and changes nothing (then the right side of && may be left alone when the left is false)
    const QUIET = new Set(['set_func_variable', '_if', 'if_else', 'repeat_basic', 'repeat_while_true', 'stop_repeat', 'continue_repeat', 'wait_until_true', 'boolean_not']);
    const isQuiet = (f) => {
        if (f.quiet !== undefined) return f.quiet;
        f.quiet = true;             // (one that calls itself)
        let quiet = true;
        each([...f.body, f.head.params?.[3]].filter(Boolean), (b) => { const g = b.type.startsWith('func_') ? funcs.get(b.type.slice(5)) : null; if (g ? !isQuiet(g) : SHAPES[b.type]?.kind === 'c' || SHAPES[b.type]?.kind === 'l' || SHAPES[b.type]?.kind === 'w' ? !QUIET.has(b.type) : false) quiet = false; });
        return (f.quiet = quiet);
    };
    const acts = (b) => { let hit = false; each([b], (x) => { if (x.type.startsWith('func_') && funcs.has(x.type.slice(5)) && !isQuiet(funcs.get(x.type.slice(5)))) hit = true; }); return hit; };

    // ---------------------------------------------------------------- values
    // an expression: { s: its text, p: how tightly it binds, t: a text by the look of it, c: a condition by the look of it, k: its value when the compiler works it out }
    const atom = (s, more = {}) => ({ s, p: P.atom, ...more });
    const number = (n) => ({ s: String(n), p: n < 0 || Object.is(n, -0) ? P.unary : P.atom, k: n });
    const lit = (v) => (numeral(v) ? number(Number(v)) : atom(quoted(v), { t: true, k: text(v) }));
    const listOf = (id) => { const v = variable.get(text(id)); if (!v?.list) throw new Gone('지워진 리스트'); return v.code; };
    const varOf = (id) => { const v = variable.get(text(id)); if (!v || v.list) throw new Gone('지워진 변수'); return v.code; };
    const objectOf = (id) => { const o = byId.get(text(id)); if (!o) throw new Gone('지워진 오브젝트'); return o.id; };

    /** what stands in a place for a condition */
    function yes(b, cx) { const e = expr(b, cx); return e.c ? e : atom(`bool(${e.s})`, { c: true }); }
    /** a value in a place of a block */
    function expr(b, cx) {
        if (rough && !b?.type) throw new Gone('빈 자리');
        if (isRough(b) || (rough && SHAPES[b.type] && !/^[vb]$/.test(SHAPES[b.type].kind) && !/^(number|text|angle|color|text_color|True|False)$/.test(b.type))) return rawValue(b, cx);
        if (b === null || b === undefined) return number(0);
        if (typeof b !== 'object') return typeof b === 'boolean' ? atom(String(b), { c: true }) : lit(b);
        try { return known(b, cx); } catch (e) {
            if (!(e instanceof Gone)) throw e;
            if (rough) return rawValue(b, cx);
            lost(e.message);
            return SHAPES[b.type]?.kind === 'b' ? atom('false', { c: true }) : number(0);
        }
    }
    /** raw('type', …): the block with just what is in its places */
    function rawParts(b, cx) {
        return (b.params ?? []).map((p) => (p === null || p === undefined ? 'null' : typeof p === 'string' ? quoted(p) : typeof p !== 'object' ? (typeof p === 'number' ? quoted(p) : `{ raw: ${p} }`) : !p.type ? `{ raw: ${JSON.stringify(p)} }` : p.type === 'text' && !isRough(p) ? rawValue(p, cx).s : expr(p, cx).s));
    }
    const rawValue = (b, cx) => atom(`raw(${[quoted(b.type), ...rawParts(b, cx)].join(', ')})`);
    function known(b, cx) {
        const p = b.params ?? [], t = b.type;
        if (rough) switch (t) {
            case 'number': if (numeral(p[0])) return number(Number(p[0])); return rawValue(b, cx);
            case 'text': return atom(quoted(p[0]), { t: true, k: text(p[0]) });
            case 'angle': return numeral(p[0]) ? number(Number(p[0])) : rawValue(b, cx);
            case 'color': case 'text_color': return rawValue(b, cx);
        }
        switch (t) {
            case 'number': case 'text': case 'angle': case 'color': case 'text_color': return lit(p[0] ?? '');
            case 'True': return atom('true', { c: true });
            case 'False': return atom('false', { c: true });
            case 'get_variable': return atom(varOf(p[0]));
            case 'get_func_variable': { const v = cx.fn?.locals.get(text(p[0])); if (!v) throw new Gone('지워진 지역 변수'); return atom(v.name); }
            case 'get_pictures': return atom(quoted(pictureOf.get(text(p[0])) ?? p[0]), { t: true });
            case 'get_sounds': return atom(quoted(soundOf.get(text(p[0])) ?? p[0]), { t: true });
            case 'calc_basic': {
                const op = OPS[p[1]], a = expr(p[0], cx), c = expr(p[2], cx);
                if (!op || (op[0] === '+' && (a.t || c.t)) || typeof a.k === 'string' || typeof c.k === 'string') break;      // ('+' of texts joins in the code)
                if (a.k !== undefined && c.k !== undefined) {
                    // (the compiler works it out as JavaScript does; Entry counts with decimal numbers: 0.1 + 0.2 is 0.3)
                    const js = op[2](a.k, c.k), entry = op[3](a.k, c.k);
                    if (!Number.isFinite(js)) break;
                    if (!Object.is(js, entry)) { if (rough) break; return number(entry); }
                    return { s: `${wrap(a, op[1])} ${op[0]} ${wrap(c, op[1] + 1)}`, p: op[1], k: js };
                }
                if (op[0] === '-' && a.s === '0') return { s: `-${wrap(c, P.unary + 1)}`, p: P.unary };
                return { s: `${wrap(a, op[1])} ${op[0]} ${wrap(c, op[1] + 1)}`, p: op[1] };
            }
            case 'calc_operation': {
                const f = MATH[p[3]], a = expr(p[1], cx);
                if (f) return atom(`Math.${f}(${a.s})`, typeof a.k === 'number' ? { k: Math[f](a.k) } : {});
                if (DEGREES[p[3]] && typeof a.k === 'number') return atom(`${p[3]}d(${a.s})`, { k: DEGREES[p[3]](a.k) });
                break;
            }
            case 'combine_something': return join(b, cx);
            case 'boolean_basic_operator': {
                const op = COMPARE[p[1]];
                if (!op) break;
                if (rough) { const a = expr(p[0], cx), c = expr(p[2], cx); return { s: `${wrap(a, op[1])} ${op[0]} ${wrap(c, op[1] + 1)}`, p: op[1], c: true }; }
                const [x, y] = [p[0], p[2]], is = (q) => (q?.type === 'True' ? true : q?.type === 'False' ? false : null);
                // (is it raining) = (false)
                if (/EQUAL$/.test(p[1]) && !/_OR_/.test(p[1])) for (const [q, other] of [[x, y], [y, x]]) if (is(q) !== null && is(other) === null) {
                    const e = expr(other, cx);
                    if (e.c) return is(q) === (p[1] === 'EQUAL') ? e : not(e);
                }
                const a = expr(x, cx), c = expr(y, cx);
                return { s: `${wrap(a, op[1] + (a.c ? 1 : 0))} ${op[0]} ${wrap(c, op[1] + 1)}`, p: op[1], c: true };
            }
            case 'boolean_and_or': {
                const and = p[1] === 'AND';
                if (!and && p[1] !== 'OR') break;
                if (!rough && acts(p[2])) break;              // (Entry always looks at both sides)
                const own = and ? P.and : P.or, a = yes(p[0], cx), c = yes(p[2], cx);
                return { s: `${wrap(a, own)} ${and ? '&&' : '||'} ${wrap(c, own + (rough ? 1 : 0))}`, p: own, c: true };
            }
            case 'boolean_not': return not(yes(p[1], cx));
            case 'value_of_index_from_list': return atom(`${listOf(p[1])}[${expr(p[3], cx).s}]`);
            case 'length_of_list': return atom(`${listOf(p[1])}.length`);
            case 'is_included_in_list': return atom(`${listOf(p[1])}.includes(${expr(p[3], cx).s})`, { c: true });
        }
        if (t.startsWith('stringParam_') || t.startsWith('booleanParam_')) {
            const v = cx.fn?.params.get(t.slice(t.indexOf('_') + 1));
            if (!v) throw new Gone('함수 밖의 함수 값');
            return atom(v.name, v.yes ? { c: true } : {});
        }
        if (t.startsWith('func_')) return atom(call(b, cx, true));
        const e = named(b, cx);
        return atom(e.s, { t: TEXTS.has(e.name), c: SHAPES[t]?.kind === 'b' });
    }
    const not = (e) => (!rough && (e.s === 'true' ||  e.s === 'false') ? atom(String(e.s === 'false'), { c: true }) : { s: `!${wrap(e, P.unary)}`, p: P.unary, c: true });
    /** texts put together: `점수 ${n}점` */
    function join(b, cx) {
        if (rough) {
            // (joined from the left, as the code is read: what is joined on its own further right is a text in the text)
            const parts = [];
            let x = b;
            for (; x?.type === 'combine_something' && !isRough(x); x = x.params?.[1]) parts.unshift(x.params?.[3]);
            parts.unshift(x);
            const all = parts.map((y) => ({ ...expr(y, cx), words: y?.type === 'text' && !isRough(y) ? text(y.params?.[0]) : null }));
            const inner = (s) => quoted(s).slice(1, -1).replace(/\\'/g, "'").replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
            if (all.length === 2 && all[0].words === '' && all[1].words === null) return atom(`\`\${${all[1].s}}\``, { t: true });
            if (!all.some((e) => e.words)) return atom(`str(${all.map((e) => e.s).join(', ')})`, { t: true });
            return atom('`' + all.map((e, i) => (e.words && !all[i - 1]?.words ? inner(e.words) : `\${${e.s}}`)).join('') + '`', { t: true });
        }
        const parts = [];
        (function go(x) { if (x?.type === 'combine_something') { go(x.params?.[1]); go(x.params?.[3]); } else parts.push(x); })(b);
        const all = parts.map((x) => expr(x, cx)), fixed = (e) => e.k !== undefined;
        if (!all.some(fixed)) return atom(`str(${all.map((e) => e.s).join(', ')})`, { t: true });
        if (all.every(fixed)) return atom(quoted(all.map((e) => text(e.k)).join('')), { t: true, k: all.map((e) => text(e.k)).join('') });
        return atom('`' + all.map((e) => (fixed(e) ? quoted(e.k).slice(1, -1).replace(/\\'/g, "'").replace(/`/g, '\\`').replace(/\$\{/g, '\\${') : `\${${e.s}}`)).join('') + '`', { t: true });
    }
    /** a call of one of the work's functions */
    function call(b, cx, asValue) {
        const f = funcs.get(b.type.slice(5));
        if (!f) throw new Gone('지워진 함수');
        if (f.value !== asValue) throw new Gone(asValue ? '값이 없는 함수를 값으로 씀' : '값 함수를 명령으로 씀');
        const takes = f.parts.filter((x) => typeof x === 'object');
        return `${f.code}(${takes.map((x, i) => (x.yes ? yes(b.params?.[i], cx) : expr(b.params?.[i], cx)).s).join(', ')})`;
    }

    // ---- blocks that have a name in EJS, and the others as block('type', …)
    const wordFor = (kind, v) => { const hit = Object.entries(WORDS[kind]).find(([, w]) => w === text(v)); if (!hit) throw new Gone(`모르는 값 ${text(v)}`); return kind === 'month' || kind === 'hour' ? hit[0] : quoted(hit[0]); };
    /** what is written in the code for one place of a block. null: this function cannot say it */
    function said(kind, v, b, cx) {
        switch (kind) {
            case 'value': {
                if (rough) return expr(v, cx).s;
                // (a picture or a sound may stand there by its id, written as a text: ids are made anew, names stay)
                const all = b.type === 'change_to_some_shape' ? 'pictures' : /^sound_|^play_bgm$/.test(b.type) ? 'sounds' : null;
                const id = !all ? '' : typeof v === 'string' ? v : v?.type === 'text' ? text(v.params?.[0]) : '';
                const name = !id ? undefined : cx.object?.[all].find((x) => text(x.was.id) === id)?.name ?? (cx.object && typeof v !== 'string' || numeral(id) ? undefined : (all === 'pictures' ? pictureOf : soundOf).get(id));
                return name === undefined ? expr(v, cx).s : quoted(name);
            }
            case 'c': return yes(v, cx).s;
            case 'colour': return v?.type === 'color' && !isRough(v) && !(rough && !text(v.params?.[0])) ? quoted(v.params?.[0]) : null;
            case 'var': return varOf(v);
            case 'list': return listOf(v);
            case 'key': { const k = keyName(v); return k === null ? null : quoted(k); }
            case 'message': { const m = messages.get(text(v)); if (m === undefined) throw new Gone('지워진 신호'); return quoted(m); }
            case 'scene': { const s = sceneById.get(text(v)); if (s === undefined) throw new Gone('지워진 장면'); return quoted(s); }
            case 'self': case 'mouse': case 'touch': case 'object': case 'spot': return SPOTS[kind].includes(v) ? quoted(v) : quoted(objectOf(v));
            case 'count': { const m = /^(object|scene)-(.*)$/s.exec(text(v)); return m ? (m[1] === 'object' ? quoted(objectOf(m[2])) : said('scene', m[2], b, cx)) : quoted(v); }
            case 'sound': { const s = soundOf.get(text(v)); if (s === undefined) throw new Gone('지워진 소리'); return quoted(s); }
            case 'table': { const s = tables.get(text(v)); if (!s) throw new Gone('지워진 테이블'); return quoted(s.name); }
            case 'column': {
                if (v?.type !== 'get_table_fields') return expr(v, cx).s;
                const fields = (tables.get(text(b.params[0]))?.was.fields ?? []).map(text), i = Number(v.params?.[0]) - 1;
                return fields[i] !== undefined && fields.indexOf(fields[i]) === i && !numeral(fields[i]) ? quoted(fields[i]) : String(i + 1);
            }
            case 'chart': { const all = (tables.get(text(b.params[0]))?.was.chart ?? []).map((c) => text(c.title)), i = Number(v); return all[i] && all.indexOf(all[i]) === i && !numeral(all[i]) ? quoted(all[i]) : String(i + 1); }
            case 'area': { if (v?.type !== 'get_korea_area_code') throw new Gone('모르는 지역'); const place = v.params?.[0], sub = text(v.params?.[1] ?? 'all'), at = wordFor('place', typeof place === 'object' && place ? place.params?.[0] : place); return sub === 'all' ? at : quoted(`${at.slice(1, -1)}/${sub}`); }
        }
        return WORDS[kind] ? wordFor(kind, v) : null;
    }
    const LETTERS = { v: 'value', c: 'c', V: 'var', L: 'list', M: 'message', S: 'scene', T: 'table', O: 'spot', N: 'sound' };
    function named(b, cx) {
        const p = b.params ?? [], shape = SHAPES[b.type];
        let gone = null;
        for (const { name, places } of NAMES.get(b.type) ?? []) {
            if (!places.every((q, i) => q.fixed === undefined || q.fixed === 0 || text(q.fixed) === text(p[i]))) continue;
            try {
                const args = [];
                places.forEach((q, i) => { if (q.arg !== undefined) args[q.arg] = q.kind === 'self' && p[i] === 'self' ? undefined : said(q.kind, p[i], b, cx); });
                if (args.includes(null)) continue;
                while (args.length && args.at(-1) === undefined) args.pop();
                if (args.length < BUILTINS[name].min) continue;
                return { name, s: `${name}(${Array.from(args, (a) => a ?? "'self'").join(', ')})` };
            } catch (e) { if (!(e instanceof Gone)) throw e; gone ??= e; }
        }
        if (!shape) throw new Gone(`이 키트에 없는 블록 ${b.type}`);
        if (gone && !/^모르는/.test(gone.message)) throw gone;
        const args = [];
        [...shape.places].forEach((k, i) => {
            if (k === '-') return;
            const v = p[i];
            if (k !== 'd') { args.push(said(LETTERS[k], v, b, cx)); return; }
            if (v && typeof v === 'object') throw new Gone(`블록이 든 목록 자리 (${b.type})`);
            args.push(v === null || v === undefined ? 'null' : lit(v).s);
        });
        while (args.at(-1) === 'null') args.pop();
        return { name: 'block', s: `block(${[quoted(b.type), ...args].join(', ')})` };
    }

    // ------------------------------------------------------------- commands
    // a statement: { s } on a line of its own, or { head, body: [statements], other: [statements] | null }; note: comment lines above it
    const memos = (b) => { const out = []; const add = (x) => { const v = x?.comment?.value; if (typeof v === 'string' && v.trim()) out.push(...v.trim().split(/\r?\n/)); }; add(b); each((b.params ?? []).filter((p) => p && typeof p === 'object'), add); return out; };
    const mentions = (list, id) => { let n = 0; each(list, (b) => { if (/^[gs]et_(func_)?variable$|^change_variable$/.test(b.type) && text(b.params?.[0]) === id) n++; }); return n; };
    const NEXT = () => ({ s: 'nextFrame();' });
    /** the statements of a list; at: { loop: how a round of the loop around ends: 'itself' (for (;;)), 'here' or null outside of loops } */
    function lines(list, cx) {
        const out = [];
        list = (list ?? []).filter((b) => b && typeof b === 'object');
        for (let i = 0; i < list.length; i++) {
            const b = list[i], note = memos(b), counted = counting(b, list[i + 1], cx);
            if (counted) { note.push(...memos(list[++i])); out.push({ ...counted, note }); continue; }
            let made;
            try { made = isRough(b) ? [rawLines(b, cx)] : statement(b, cx, list, i); } catch (e) {
                if (!(e instanceof Gone)) throw e;
                if (rough) { out.push({ ...rawLines(b, cx), note }); continue; }
                lost(e.message);
                made = [{ s: '', note: [`(옮기지 못한 블록: ${e.message})`] }];
            }
            if (made[0] && note.length) made[0] = { ...made[0], note: [...note, ...(made[0].note ?? [])] };
            out.push(...made);
        }
        return out;
    }
    /** the same for a command, with the blocks inside it */
    function rawLines(b, cx) {
        const head = [quoted(b.type), ...rawParts(b, cx)], inside = (b.statements ?? []).filter((s, i, all) => s?.length || all.slice(i + 1).some((x) => x?.length) || (LOOPS.has(b.type) || /^_if$|^if_else$/.test(b.type)));
        if (!inside.length) return { s: `raw(${head.join(', ')});` };
        return { raw: inside.map((s) => lines(s, { ...cx, loop: 'raw' })), head: `raw(${head.join(', ')}` };
    }
    /** let i = 1; while (i <= n) { …; i += 1 } without a frame between the rounds: for (…; …; …) */
    function counting(b, loop, cx) {
        if (!/^set_(func_)?variable$/.test(b.type) || loop?.type !== 'repeat_while_true' || text(loop.params?.[1]) !== 'while') return null;
        const body = loop.statements?.[0] ?? [], id = text(b.params?.[0]), step = body.at(-2);
        if (rough && (isRough(b) || isRough(loop) || isRough(step))) return null;
        if (!isTrick(body.at(-1)) || jumps(body).length !== 1 || !step || step.comment || body.at(-1).comment || !mentions([loop.params[0]], id)) return null;
        if (!/^(set_(func_)?variable|change_variable)$/.test(step.type) || text(step.params?.[0]) !== id || mentions([b.params?.[1]].filter((x) => x && typeof x === 'object'), id)) return null;
        const inner = { ...cx, loop: 'here' };
        let first, test, next;
        try { [first] = statement(b, cx, [], 0); test = yes(loop.params[0], cx).s; [next] = statement(step, inner, [], 0); } catch (e) { if (e instanceof Gone) return null; throw e; }
        if (!/^\S+ [-+]= /.test(next.s)) return null;
        const own = cx.fn?.locals.get(id), all = own && (own.uses ??= mentions(cx.fn.body, id) + mentions([cx.fn.head.params?.[3]].filter((x) => x && typeof x === 'object'), id));
        if (own) { own.within = (own.within ?? 0) + mentions([b, loop], id); (own.loops ??= []).push(b); own.whole = own.within === all; }
        return { head: () => `for (${own?.whole ? 'let ' : ''}${first.s.slice(0, -1)}; ${test}; ${next.s.slice(0, -1).replace(/ \+= 1$/, '++').replace(/ -= 1$/, '--')})`, body: lines(body.slice(0, -2), inner) };
    }
    const put = (name, v, b, cx) => {
        // v = v + 1 -> v += 1 for a local (for a variable that is another block, change_variable)
        const same = (x) => x?.type === 'get_func_variable' && text(x.params?.[0]) === text(b.params[0]);
        if (b.type === 'set_func_variable' && v?.type === 'calc_basic' && same(v.params?.[0]) && OPS[v.params[1]]) { const e = expr(v.params[2], cx); if (!e.t && typeof e.k !== 'string') return `${name} ${OPS[v.params[1]][0]}= ${e.s};`; }
        return `${name} = ${expr(v, cx).s};`;
    };
    function statement(b, cx, list, at) {
        const p = b.params ?? [], t = b.type, inside = b.statements ?? [];
        if (rough && ((/^(_if|if_else)$/.test(t) && inside.some((s) => !s?.length)) || (t === 'if_else' && inside.length < 2))) return [rawLines(b, cx)];
        switch (t) {
            case '_if': {
                if (p[0]?.type === 'False' && !(inside[0] ?? []).length) return [];         // (what keeps an empty function from taking a frame)
                return [{ head: `if (${yes(p[0], cx).s})`, body: branch(inside[0], cx) }];
            }
            case 'if_else': return [{ head: `if (${yes(p[0], cx).s})`, body: branch(inside[0], cx), other: branch(inside[1], cx) }];
            case 'repeat_inf': {
                const body = inside[0] ?? [], tricks = jumps(body).filter(isTrick);
                if (!tricks.length) return [{ head: 'for (;;)', body: lines(body, { ...cx, loop: 'itself' }) }];
                return [{ head: 'while (true)', body: round(body, cx) }];
            }
            case 'repeat_basic': return [{ head: `for (const _ of rep(${expr(p[0], cx).s}))`, body: round(inside[0] ?? [], cx) }];
            case 'repeat_while_true': { const c = yes(p[0], cx); return [{ head: `while (${(text(p[1]) !== 'until' ? c : rough ? atom(`until(${c.s})`) : not(c)).s})`, body: round(inside[0] ?? [], cx) }]; }
            case 'stop_repeat': if (rough && (cx.loop === 'raw' || (p[0] !== null && p[0] !== undefined))) return [rawLines(b, cx)]; return [{ s: cx.loop ? 'break;' : "block('stop_repeat');" }];
            case 'continue_repeat': return !cx.loop || cx.loop === 'raw' ? [{ s: "block('continue_repeat');" }] : cx.loop === 'itself' ? [{ s: 'continue;' }] : [NEXT(), { s: 'continue;' }];
            case 'wait_until_true': {
                if (isTrick(b)) { if (rough && cx.loop !== 'here') return [rawTrick(b, cx)]; if (cx.loop) return [{ s: 'continue;' }]; throw new Gone('반복 밖의 "이번 반복 건너뛰기" 조건'); }
                return [{ s: `waitUntil(${yes(p[0], cx).s});` }];
            }
            case 'wait_second': {
                const e = expr(p[0], cx), speed = Number(project.speed) || 60;
                // (at the end of a round of for (;;) a nextFrame() is left out by the compiler)
                if (e.k === 0) return [cx.loop === 'itself' && (!list[at + 1] || /^continue_repeat$/.test(list[at + 1].type)) ? { s: 'waitSec(0);' } : NEXT()];
                if (speed === 60) return [{ s: `waitSec(${e.s});` }];
                return [{ s: typeof e.k === 'number' ? `waitSec(${exact.div(exact.mul(e.k, 60), speed)});` : `block('wait_second', ${e.s});` }];
            }
            case 'set_variable': return [{ s: put(varOf(p[0]), p[1], b, cx) }];
            case 'set_func_variable': { const v = cx.fn?.locals.get(text(p[0])); if (!v) throw new Gone('지워진 지역 변수'); return [{ s: put(v.name, p[1], b, cx), sets: v, from: b, plain: mentions([p[1]].filter((x) => x && typeof x === 'object'), text(p[0])) === 0 }]; }
            case 'change_variable': { const name = varOf(p[0]), e = expr(p[1], cx); return [{ s: typeof e.k === 'number' && e.k < 0 ? `${name} -= ${literal(-e.k)};` : `${name} += ${e.s};` }]; }
            case 'add_value_to_list': return [{ s: `${listOf(p[1])}.push(${expr(p[0], cx).s});` }];
            case 'remove_value_from_list': {
                const l = listOf(p[1]), i = p[0];
                if (i?.type === 'length_of_list' && text(i.params?.[1]) === text(p[1])) return [{ s: `${l}.pop();` }];
                const e = expr(i, cx);
                return [{ s: e.k === 1 ? `${l}.shift();` : `${l}.removeAt(${e.s});` }];
            }
            case 'insert_value_to_list': { const l = listOf(p[1]), i = expr(p[2], cx), v = expr(p[0], cx).s; return [{ s: i.k === 1 ? `${l}.unshift(${v});` : `${l}.insertAt(${i.s}, ${v});` }]; }
            case 'change_value_list_index': {
                const l = listOf(p[0]), i = expr(p[1], cx).s, v = p[2], old = v?.type === 'calc_basic' && OPS[v.params?.[1]] ? v.params[0] : null;
                if (old?.type === 'value_of_index_from_list' && text(old.params?.[1]) === text(p[0]) && sameBlock(old.params?.[3], p[1]) && !acts(p[1])) { const e = expr(v.params[2], cx); if (!e.t && typeof e.k !== 'string') return [{ s: `${l}[${i}] ${OPS[v.params[1]][0]}= ${e.s};` }]; }
                return [{ s: `${l}[${i}] = ${expr(v, cx).s};` }];
            }
        }
        if (t.startsWith('func_')) return [{ s: call(b, cx, false) + ';' }];
        if (SHAPES[t] && SHAPES[t].kind !== 'c') throw new Gone(`명령이 아닌 블록 ${t}`);
        return [{ s: named(b, cx).s + ';' }];
    }
    const rawTrick = (b) => ({ s: `raw('wait_until_true', raw('boolean_not', null, raw(${quoted(b.params[0].params[1].type)}))${b.params.length > 1 ? '' : ''});` });
    /** an empty branch takes a frame in Entry */
    const branch = (list, cx) => ((list ?? []).length ? lines(list, cx) : [cx.loop === 'itself' ? { s: 'waitSec(0);' } : NEXT()]);
    /** the body of a loop that is not for (;;): a frame passes at the end of a round, unless the trick stands there */
    function round(body, cx) {
        const inner = { ...cx, loop: 'here' };
        return isTrick(body.at(-1)) ? lines(body.slice(0, -1), inner) : [...lines(body, inner), NEXT()];
    }

    // ------------------------------------------------------------ the source
    const out = [];
    const line = () => out.length + 1;
    const simple = (s) => s.head === undefined && !s.note?.length && s.s !== '';
    const headOf = (s) => (typeof s.head === 'function' ? s.head() : s.head);
    function print(list, ind) {
        const pad = '    '.repeat(ind);
        for (const s of list) {
            for (const n of s.note ?? []) out.push(`${pad}// ${n}`.trimEnd());
            if (s.head === undefined) { if (s.s) out.push(pad + s.s); continue; }
            if (s.raw) {
                s.raw.forEach((body, i) => { out.push(`${pad}${i ? '}' : s.head}, function () {`); print(body, ind + 1); });
                out.push(`${pad}});`);
                continue;
            }
            put1(s, pad, ind, headOf(s));
        }
    }
    function put1(s, pad, ind, start) {
        const short = !s.other && !s.raw && s.body.length <= 2 && s.body.every(simple) ? `${start} { ${s.body.map((x) => x.s).join(' ')} }` : null;
        if (short && s.body.length && pad.length + short.length <= (s.body.length === 1 ? 130 : 100)) { out.push(pad + short); return; }
        out.push(`${pad}${start} {`);
        print(s.body, ind + 1);
        if (!s.other) { out.push(`${pad}}`); return; }
        const [only] = s.other;
        if (s.other.length === 1 && !only.raw && typeof only.head === 'string' && only.head.startsWith('if (') && !only.note?.length) { put1(only, pad, ind, `${pad.length ? '' : ''}} else ${only.head}`); return; }
        out.push(`${pad}} else {`);
        print(s.other, ind + 1);
        out.push(`${pad}}`);
    }

    if (header) out.push(...header.split('\n').map((l) => `// ${l}`), '');
    const plain = variables.filter((v) => !v.list), wide = 150;
    const declare = (all) => {
        let row = '';
        for (const one of all) { if (row && row.length + one.length > wide) { out.push(row + ';'); row = ''; } row = row ? `${row}, ${one}` : `let ${one}`; }
        if (row) out.push(row + ';');
    };
    // (Entry starts a variable whose value is '' with 0)
    declare(plain.filter((v) => !v.owner).map((v) => `${v.code} = ${text(v.raw.value) === '' ? 0 : literal(v.raw.value)}`));
    declare(plain.filter((v) => v.owner).map((v) => `${v.code} = ${text(v.raw.value) === '' ? 0 : literal(v.raw.value)}`));
    const data = {};
    for (const v of variables.filter((x) => x.list)) {
        v.items = (v.raw.array ?? []).map((x) => (x && typeof x === 'object' ? x.data : x)).map((x) => (numeral(x) ? Number(x) : typeof x === 'boolean' ? Number(x) : text(x)));
        const here = `let ${v.code} = [${v.items.length > 40 ? '' : v.items.map(literal).join(', ')}];`;
        v.far = v.items.length > 40 || here.length > 200;
        if (v.far) data[v.code] = v.items;
        out.push(v.far ? `let ${v.code} = [];     // (${v.items.length}개: data/lists.json)` : here);
    }

    const size = (list) => { let n = 0; each(list, () => { n++; }); return n; };
    for (const f of functions) {
        const cx = { fn: f, loop: null };
        // (in Entry a function without a block takes a frame)
        const body = f.body.length ? lines(f.body, cx) : [{ s: !rough ? 'nextFrame();' : 'raw();' }], ret = f.value ? [{ s: `return ${rough && !f.head.params?.[3]?.type ? 'raw()' : expr(f.head.params[3], cx).s};` }] : [];
        // a local is declared where it is first set, when that is not inside an if or a loop; else at the top
        const top = [];
        for (const v of f.locals.values()) {
            if (v.whole) continue;          // (declared by its for)
            if (!mentions(f.body, [...f.locals].find(([, x]) => x === v)[0])) { if (f.value && new RegExp(`(^|[^\\p{L}\\p{N}_$])${v.name}($|[^\\p{L}\\p{N}_$])`, 'u').test(ret[0].s)) top.push(v.name); continue; }
            const id = [...f.locals].find(([, x]) => x === v)[0];
            const first = f.body.findIndex((b) => mentions([b], id)), made = body.find((s) => s.sets === v);
            if (first >= 0 && made && made.plain && made.from === f.body[first] && made.s.startsWith(`${v.name} = `)) made.s = `let ${made.s}`;
            else top.push(v.name);
        }
        const takes = f.parts.filter((x) => typeof x === 'object');
        out.push('');
        const note = memos(f.head).filter(Boolean);
        for (const n of note) out.push(`// ${n}`.trimEnd());
        f.line = line();
        f.blocks = size(f.body) + size([f.head.params?.[3]]);
        const all = [...(native.has(f.code) ? [{ s: `${quoted(NATIVE)};` }] : []), ...(top.length ? [{ s: `let ${top.join(', ')};` }] : []), ...body, ...ret], start = `function ${f.code}(${takes.map((x) => x.name + (x.yes ? ' = false' : '')).join(', ')})`;
        put1({ body: all }, '', 0, start);
        f.end = line() - 1;
    }

    const scripts = [], detached = { blocks: 0, pieces: 0 };
    const isCommand = (b) => (SHAPES[b.type] ? !/^[vb]$/.test(SHAPES[b.type].kind) : b.type.startsWith('func_') ? !funcs.get(b.type.slice(5))?.value : !/^(number|text|angle|color|text_color|True|False|get_|stringParam_|booleanParam_)/.test(b.type));
    for (const o of objects) {
        let titled = false;
        for (const thread of o.scripts) {
            const hat = thread?.[0];
            if (rough && thread?.length && !(wellFormed(thread))) lost('적을 수 없어 원본 그대로 두는 코드 묶음');
            if (!hat?.type || (rough && hat.type !== 'comment' && silent(thread))) continue;
            const title = () => { if (!titled) out.push('', `// ════════ ${text(o.was.name).replace(/\s+/g, ' ')} ════════`); titled = true; };
            if (hat.type === 'comment') { const says = text(hat.value ?? hat.comment?.value ?? hat.params?.[0]).trim(); if (says) { title(); out.push('', ...says.split(/\r?\n/).map((l) => `// ${l}`.trimEnd())); } continue; }
            const alone = rough && !isHat(hat.type);
            if (SHAPES[hat.type]?.kind !== 'h' && !rough) { if (/^when_|_clicked$/.test(hat.type) && !SHAPES[hat.type]) lost(`이 키트에 없는 시작 블록 ${hat.type}`); else { detached.pieces++; detached.blocks += size(thread); } continue; }
            if (thread.length < 2 && !rough) continue;
            let event = EVENTS[hat.type];
            const first = scenes.length > 1 && text(o.was.scene) === scenes[0]?.id;
            // (in the kit the first scene's on('scene') runs at the start too, unless the object has an on('start'))
            if (event === 'scene' && (first || scenes.length < 2) && !o.scripts.some((t) => t?.[0]?.type === 'when_run_button_click' && t.length > 1)) event = 'block:when_scene_start';
            const plainHat = () => `raw:${hat.type}${hat.params?.some((p) => p !== null && p !== undefined) ? ':' + JSON.stringify(hat.params) : ''}`;
            if (alone) { event = 'detached'; detached.pieces++; detached.blocks += size(thread); } else if (rough && (isRough(hat) || !SHAPES[hat.type] || (hat.type === 'when_some_key_pressed' && keyName(hat.params?.[1]) === null) || (hat.type === 'when_message_cast' && !messages.has(text(hat.params?.[1]))))) event = plainHat();
            else if (hat.type === 'when_some_key_pressed') { const k = keyName(hat.params?.[1]); if (k === null) { lost('엔트리에 없는 키로 시작하는 코드'); continue; } event = `key:${k}`; }
            else if (hat.type === 'when_message_cast') { const m = messages.get(text(hat.params?.[1])); if (m === undefined) { lost('지워진 신호를 받는 코드'); continue; } event = `msg:${m}`; }
            event ??= `block:${hat.type}`;
            title();
            out.push('');
            if (!alone) for (const n of memos(hat)) out.push(`// ${n}`.trimEnd());
            const from = line(), body = alone && !isCommand(hat) && thread.length === 1 ? [{ s: `${expr(hat, { fn: null, loop: null, object: o }).s};`, note: memos(hat) }] : lines(thread.slice(alone ? 0 : 1), { fn: null, loop: null, object: o });
            out.push(`on(${quoted(event)}, ${quoted(o.id)}, function () {`);
            print(body, 1);
            out.push('});');
            scripts.push({ object: o.id, event, line: from, end: line() - 1, blocks: size(thread), note: memos(hat) });
        }
    }
    return { source: out.join('\n') + '\n', names, sceneIds, objects, scenes: scenes.map((s) => s.name), sceneOf: (o) => sceneById.get(text(o.was.scene)) ?? scenes[0]?.name, tables: [...tables.values()], variables, data, functions, scripts, messages, missing, detached };
}
