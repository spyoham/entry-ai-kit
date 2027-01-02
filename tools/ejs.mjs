// EJS: a small JavaScript subset compiled to Entry blocks.
// Part of the Entry AI kit. Made by spyoham.
// The language is described in docs/01-언어.md and docs/02-내장-함수.md.
import { acorn } from './need.mjs';
import { expandPagedSource, rewritePaged } from './paged.mjs';
import { lower, cloneValues, visit, bodyOf, writeOut, isNext } from './lower.mjs';
import { startLater } from './order.mjs';
import { countLoops } from './counted.mjs';
import { openNames, ownValues, writeTo } from './names.mjs';
import { BUILTINS, WAITS, TEXTS, keyCode, hintFor } from './builtins.mjs';
import { BLOCKS, WORDS, SPOTS, SHAPES } from './blocks.mjs';
import * as exact from './runner/exact.js';

const ALPHA = 'abcdefghijklmnopqrstuvwxyz0123456789';
/** the first line of a function that was brought in (tools/import.mjs): an empty text in a variable of it is read as 0, as Entry itself does */
export const NATIVE = '엔트리 그대로';

/** All the mistakes of a program at once: list = [{ line, message }]. */
export class CompileErrors extends Error {
    constructor(list) { super(list.map((e) => `line ${e.line}: ${e.message}`).join('\n')); this.list = list; }
}

// JavaScript's Math functions that a part (tools/parts/math.js) does
export const MATH_PARTS = { pow: 'pow', atan2: 'atan2d', hypot: 'hypot', sign: 'sign', trunc: 'trunc', exp: 'expo', log10: 'log10', log2: 'log2', cbrt: 'cbrt' };

const lineAt = (node) => node?.loc?.start?.line ?? 0;
/** drag() of tools/parts/view.js called by several things of a scene: only the first of them in a frame gets the way of the mouse */
function draggedTwice(ast, sceneOf) {
    const calls = (body, names) => { let at = null; visit(body, (n) => { if (n.type === 'CallExpression' && names.has(n.callee.name)) at ??= n; }); return at; };
    const part = ast.body.find((s) => s.type === 'FunctionDeclaration' && s.id.name === 'drag');
    let kits = false;
    if (part) visit(part, (n) => { if (n.type === 'Identifier' && n.name === 'dragLastX') kits = true; });
    if (!kits) return [];
    const names = new Set(['drag', ...ast.body.filter((s) => s.type === 'FunctionDeclaration' && s !== part && calls(s.body, new Set(['drag']))).map((s) => s.id.name)]), by = new Map();
    let first = null;
    for (const st of ast.body) {
        const on = st.type === 'ExpressionStatement' && st.expression.type === 'CallExpression' && st.expression.callee.name === 'on' ? st.expression : null, at = on?.arguments[2] && calls(on.arguments[2], names);
        if (!at) continue;
        first ??= at;
        for (const id of on.arguments[1]?.type === 'ArrayExpression' ? on.arguments[1].elements : [on.arguments[1]]) if (typeof id?.value === 'string') { const k = sceneOf(id.value); by.set(k, (by.get(k) ?? new Set()).add(id.value)); }
    }
    const many = [...by.values()].find((s) => s.size > 1);
    if (!many) return [];
    const [a, b] = many;
    return [{ line: lineAt(first), message: `drag() 는 돌려 보기용이라 한 프레임에 한 번만 셉니다: ${[...many].slice(0, 4).join(', ')}${many.size > 4 ? ` 등 ${many.size}개` : ''} 가 저마다 부르면 먼저 부른 하나만 움직입니다. 물건을 끌게 하는 것은 on('objectClick', ['${a}', '${b}'], function () { dragMe(); … }) (node tools/help.mjs 끌기)` }];
}
/** ['', 'a', 'b']: a list whose place 0 was filled up, as if lists began there */
function filledUp(ast) {
    const lists = [];
    for (const st of ast.body) if (st.type === 'VariableDeclaration') for (const d of st.declarations) if (d.init?.type === 'ArrayExpression' && d.init.elements.length > 2) lists.push([d.id.name, d.init.elements.map((e) => (e?.type === 'Literal' ? e.value : undefined)), d]);
    const shifted = new Set();
    visit(ast, (n) => { if (n.type === 'MemberExpression' && n.computed) visit(n.property, (m) => { if (m.type === 'BinaryExpression' && m.operator === '+' && (m.right.value === 1 || m.left.value === 1)) shifted.add(n.object.name); }); });
    const text = lists.find(([name, v]) => v[0] === '' && v.slice(1).every((x) => typeof x === 'string' && x !== '') && !shifted.has(name));
    if (!text) return [];
    const like = lists.filter(([name, v]) => name !== text[0] && v.length === text[1].length && (v[0] === 0 || v[0] === '') && !shifted.has(name)).map(([name]) => name);
    return [{ line: lineAt(text[2]), message: `리스트는 1번부터입니다: ${text[0]}[1] 이 빈 글 '' 입니다. 0번을 채우려고 넣은 것이면 맨 앞의 '' 를 뺍니다${like.length ? ` (길이가 같은 ${like.slice(0, 5).join(', ')} 의 첫 값도)` : ''}` }];
}

// options
//   consts        names the sources may use as constants
//   objects       ids of the work's objects, scenes: { name: id }
//   info          { objectId: { kind, scene, first (is in the first scene), pictures: [names], sounds: [names], soundIds: { name: id } } } for the warnings
//   tables        { name: { id, columns: [names], charts: [{ title }] } }
//   names         { name in the source: what the work shows } for variables and lists; for a function what stands on its block: 'move %1 by %2'
//   nameArgs      { functionName: { index, names: { name: number }, what } }: an argument given by name, a number in the work
//   comments      false: leave the source's comments out of the blocks
//   speed         frames a second of the work: Entry's wait block waits 60 / speed times too long, waitSec makes up for it
//   tessvm        true: shape the blocks for the tessvm runner (numbers made by `- 0`, x + 3 as x - (-3))
//   asIs          true for a work that came from elsewhere (tools/import.mjs): what Entry can do and a new work should not is only told,
//                 and x += 1 is Entry's own block for it (change_variable) where a new work gets x = x + 1
//   original      what a work was brought in with (tools/exact.mjs): its functions and scripts are written down as they stand, with the ids they had
//   loose         names of variables that others change too (the person with a slider, other players)
//   inner         from this line on the scripts are the kit's own (0: all): those that run on and on become functions
//   fastPlus, constPool, skipZeroInit, funcWeights: see docs/06-최적화.md
export function compileProgram(sources, { inner = Infinity, opener = {}, through = null, consts: extConsts = {}, funcWeights = {}, tessvm = false, fastPlus = false, constPool = false, plainNumbers = !tessvm, skipZeroInit = false, objects = null, scenes = {}, info = {}, tables = {}, names = {}, nameArgs = {}, comments = true, nameOf = (id) => id, speed = 60, blankLists = [], data = {}, loose = [], asIs = false, original = null } = {}) {
    const errors = [];
    const warnings = [];
    const keep = original?.ids ?? null;
    const lineOf = (node) => node?.loc?.start?.line ?? 0;
    // (a line inside a loop that is written out makes the same mistake with other numbers and names: told once)
    const alike = (m) => m.replace(/\d+/g, '#').replace(/'[^']*'/g, "''");
    const note = (line, message) => { if (!errors.some((e) => e.line === line && (e.message === message || (/\d/.test(message) && alike(e.message) === alike(message))))) errors.push({ line, message }); };
    const err = (node, msg) => { const e = new Error(msg); e.line = lineOf(node) || curLine; throw e; };
    const warn = (node, message) => { const line = lineOf(node); if (!warnings.some((w) => w.line === line && w.message === message)) warnings.push({ line, message }); };
    /** runs f; a mistake in it is noted and the rest of the program still looked at */
    const guard = (node, f) => {
        try { return f(); } catch (e) {
            if (e instanceof CompileErrors) throw e;
            note(e.line ?? (lineOf(node) || curLine), e.line !== undefined ? e.message : 'could not read this statement (' + e.message + ')');
            return undefined;
        }
    };
    let curLine = 0;
    const objectId = (node, v, extra = []) => { if (objects && !objects.includes(v) && !extra.includes(v)) err(node, `unknown object '${v}' (objects: ${objects.join(', ')})`); return keep && objects?.includes(v) ? keep.objects[v] ?? v : v; };
    const sceneId = (node, v) => { if (!(v in scenes)) err(node, `unknown scene '${v}' (scenes: ${Object.keys(scenes).join(', ')})`); return scenes[v]; };
    const { src, paged } = expandPagedSource(sources.join('\n'));
    const found = [];
    const ast = rewritePaged(acorn.parse(src, { ecmaVersion: 2022, sourceType: 'script', locations: true, onComment: found }), paged);
    // (what the steps from here on write differently is still needed as it stands)
    if (original) for (const st of ast.body) if (st.type !== 'VariableDeclaration' && lineOf(st) < inner) Object.defineProperty(st, 'plain', { value: structuredClone(st), enumerable: false });
    // function f(a, b = 1): what a call leaves out is filled in
    // (one that is true / false when it is left out is a yes / no of the function: a condition, not a number)
    const defaults = new Map(), yesNo = new Map();
    for (const st of ast.body) if (st.type === 'FunctionDeclaration' && st.params.some((p) => p.type === 'AssignmentPattern')) {
        defaults.set(st.id.name, st.params.map((p) => (p.type === 'AssignmentPattern' ? p.right : null)));
        yesNo.set(st.id.name, st.params.map((p) => typeof p.right?.value === 'boolean'));
        st.params = st.params.map((p) => (p.type === 'AssignmentPattern' ? p.left : p));
    }
    if (defaults.size) visit(ast, (n) => {
        if (n.type !== 'CallExpression' || !defaults.has(n.callee.name)) return;
        const rest = defaults.get(n.callee.name).slice(n.arguments.length);
        if (rest.length && rest.every(Boolean)) n.arguments.push(...rest.map((d) => { const c = structuredClone(d); visit(c, (x) => { x.loc = n.loc; }); return c; }));
    });
    const constNames = new Set([...Object.keys(extConsts), ...ast.body.flatMap((st) => (st.type === 'VariableDeclaration' && st.kind === 'const' ? st.declarations.map((d) => d.id.name) : []))]);
    writeOut(ast, { fail: (node, message) => note(lineOf(node), message), consts: constNames, values: { ...data, ...extConsts } });
    const boxes = asIs ? {} : Object.fromEntries(Object.entries(info).filter(([, o]) => o.kind === 'textBox').map(([id, o]) => [id, o.text ?? '']));
    openNames(ast, { consts: constNames, objects: objects ?? [], boxes: Object.keys(boxes), scenes: Object.keys(scenes), data });
    if (!asIs) { writeTo(ast, boxes, { fail: (node, message) => note(lineOf(node), message) }); ownValues(ast, objects ?? []); }
    // face(v): with the way of turning 'left - right' (build.mjs sets it) a direction of 270 shows the picture mirrored
    visit(ast, (n) => {
        const c = n.type === 'ExpressionStatement' && n.expression.type === 'CallExpression' && n.expression.callee.name === 'face' && !ast.body.some((s) => s.type === 'FunctionDeclaration' && s.id.name === 'face') ? n.expression : null;
        if (!c || !c.arguments[0]) return;
        const { loc } = n, lit = (value) => ({ type: 'Literal', value, raw: String(value), loc }), is = (operator, a) => ({ type: 'BinaryExpression', operator, left: a, right: lit(0), loc });
        const v = c.arguments[0], turn = (d) => ({ type: 'ExpressionStatement', loc, expression: { type: 'CallExpression', callee: { type: 'Identifier', name: 'setDirection', loc }, arguments: [lit(d)], loc } });
        const when = (test, d, other = null) => ({ type: 'IfStatement', test, consequent: { type: 'BlockStatement', body: [turn(d)], loc }, alternate: other, loc });
        delete n.expression;
        Object.assign(n, when(is('<', v), 270, when(is('>', structuredClone(v)), 90)));
    });
    // the stopwatch of Entry goes only after it was started: timerReset() alone leaves it at 0
    if (!asIs) {
        const resets = [];
        let read = null, started = false;
        visit(ast, (n) => {
            const name = n.type === 'CallExpression' && n.callee.type === 'Identifier' ? n.callee.name : '';
            if (name === 'timer') read ??= n;
            if (name === 'timerStart' || (name === 'block' && /timer/.test(n.arguments[0]?.value ?? ''))) started = true;
            if (n.type === 'ExpressionStatement' && n.expression.type === 'CallExpression' && n.expression.callee.name === 'timerReset') resets.push(n);
        });
        if (read && !started) {
            if (!resets.length) warnings.push({ line: lineOf(read), message: "timer() 는 timerStart() 를 부른 뒤부터 갑니다. 어디에도 없어 늘 0입니다: 재기 시작하는 곳에 timerReset(); timerStart();" });
            for (const n of resets) { const { loc, expression } = n; delete n.expression; Object.assign(n, { type: 'BlockStatement', body: [{ type: 'ExpressionStatement', loc, expression }, { type: 'ExpressionStatement', loc, expression: { type: 'CallExpression', loc, callee: { type: 'Identifier', name: 'timerStart', loc }, arguments: [], optional: false } }] }); }
        }
    }
    if (!asIs) warnings.push(...draggedTwice(ast, (id) => info[id]?.scene ?? ''), ...filledUp(ast));
    // on('start', ['a', 'b'], ...) with cloneSelf(values) in it: one for each object, so that each gives its own clones their values
    ast.body = ast.body.flatMap((st) => {
        const call = st.type === 'ExpressionStatement' && st.expression.type === 'CallExpression' && st.expression.callee.name === 'on' ? st.expression : null, ids = call?.arguments[1];
        if (ids?.type !== 'ArrayExpression' || ids.elements.length < 2) return [st];
        let gives = false;
        visit(call.arguments[2], (n) => { if (n.type === 'CallExpression' && n.callee.name === 'cloneSelf' && n.arguments.length) gives = true; });
        return gives ? ids.elements.map((id) => { const one = structuredClone(st); one.expression.arguments[1] = id; return one; }) : [st];
    });
    const notes = comments ? commentLines(found, src) : new Map();
    const passed = cloneValues(ast, (node, message) => note(lineOf(node), message));

    // ---------------- ids ----------------
    const used = new Set(original?.used);
    const newId = (n = 4) => { let id; do { id = Array.from({ length: n }, () => ALPHA[Math.floor(Math.random() * 36)]).join(''); } while (used.has(id) || /^\d/.test(id)); used.add(id); return id; };

    // ---------------- collect declarations ----------------
    const consts = { ...extConsts };
    const globals = new Map();   // name -> { id, init }
    const lists = new Map();     // name -> { id, init }
    const funcs = new Map();     // name -> { id, node, params, value, locals, paramIds }
    const handlers = [];         // { event, object, body }
    const DEG = { sind: (d) => Math.sin(d * Math.PI / 180), cosd: (d) => Math.cos(d * Math.PI / 180) };
    const evalConst = (node) => {
        switch (node.type) {
            case 'Literal': return node.value;
            case 'Identifier': if (Object.hasOwn(consts, node.name)) return consts[node.name]; err(node, 'not a constant: ' + node.name);
            case 'MemberExpression': if (node.object.name === 'Math' && typeof Math[node.property.name] === 'number') return Math[node.property.name]; break;
            case 'TemplateLiteral': return node.quasis.map((q, i) => q.value.cooked + (node.expressions[i] ? evalConst(node.expressions[i]) : '')).join('');
            case 'UnaryExpression': { const v = evalConst(node.argument); if (node.operator === '-') return -v; if (node.operator === '+') return +v; if (node.operator === '!') return !v; break; }
            case 'BinaryExpression': {
                const a = evalConst(node.left), b = evalConst(node.right);
                switch (node.operator) { case '+': return a + b; case '-': return a - b; case '*': return a * b; case '/': return a / b; case '%': return a - b * Math.floor(a / b); case '**': return a ** b; }
                break;
            }
            case 'CallExpression':
                if (node.callee.type === 'MemberExpression' && node.callee.object.name === 'Math' && node.callee.property.name !== 'random') return Math[node.callee.property.name](...node.arguments.map(evalConst));
                if (DEG[node.callee.name]) return DEG[node.callee.name](evalConst(node.arguments[0]));
                break;
        }
        err(node, 'not a constant expression');
    };
    const isConstExpr = (node) => { try { evalConst(node); return true; } catch { return false; } };

    // Entry starts a variable whose value is '' with 0: the foremost object of the first scene, whose scripts run
    // before all others, puts the empty text in
    const empty = [];
    const first = (objects ?? []).find((id) => info[id]?.first ?? true) ?? null;
    /** those of the names that something is put into */
    const assignedIn = (body, names) => { const r = new Set(); visit(body, (n) => { const t = n.type === 'AssignmentExpression' ? n.left : n.type === 'UpdateExpression' ? n.argument : null; if (t?.type === 'Identifier' && names.includes(t.name)) r.add(t.name); }); return r; };
    const reserved = (node, name) => { if (Object.hasOwn(BUILTINS, name) && !BUILTINS[name].soft) err(node, `'${name}' is the name of a built-in function: choose another name`); };
    for (const st of ast.body) guard(st, () => {
        if (st.type !== 'VariableDeclaration') return;
        for (const d of st.declarations) guard(d, () => {
            if (d.id.type !== 'Identifier') err(d, 'one name for each variable (no { } or [ ] on the left)');
            const name = d.id.name;
            if (Object.hasOwn(consts, name) || globals.has(name) || lists.has(name)) err(d, `'${name}' is declared twice`);
            if (d.init && d.init.type === 'ArrayExpression') {
                if (d.init.elements.some((e) => e?.type === 'ArrayExpression')) err(d, `리스트에는 수와 글만 들어갑니다 (리스트 안의 리스트 없음). 짝은 두 리스트로 나누거나 (const DX = [1, 0], DY = [0, 1]; … DX[k], DY[k], 첫 항목이 1번), 적어 놓고 돕니다: for (const [dx, dy] of [[1, 0], [0, 1]]) { … }. 표는 한 줄로: ${name}[(줄 - 1) * 너비 + 칸]`);
                // (`let rock$items = []` belongs to the object rock, every clone has its own)
                const owner = name.includes('$') && !name.startsWith('$') ? name.slice(0, name.indexOf('$')) : null;
                if (owner) objectId(d, owner);
                lists.set(name, { id: keep?.variables[name] ?? newId(), init: d.init.elements.map(evalConst), object: owner });
                return;
            }
            const constant = (init) => { try { return evalConst(init); } catch (e) { e.message = `the first value of a global has to be a constant (${e.message}); set it in on('start', ...)`; throw e; } };
            if (st.kind === 'const') { consts[name] = 0; consts[name] = constant(d.init); return; }
            // `let obj$name` is a variable of object `obj` alone: every
            // clone of it gets its own copy (Entry's object-scoped variable)
            const object = name.includes('$') && !name.startsWith('$') ? name.slice(0, name.indexOf('$')) : null;
            globals.set(name, { id: keep?.variables[name] ?? newId(), init: 0, object });
            if (object) objectId(d, object);
            if (d.init) { const v = constant(d.init); globals.get(name).init = typeof v === 'boolean' ? Number(v) : v; if (v === '') { if (first && !object) empty.push([name, d]); else warn(d, `${name} = '': Entry starts it with 0, not an empty text; set it in on('start', ...)`); } }
        });
    });
    lower(ast, { fail: (node, message) => note(lineOf(node), message), lists: new Set(lists.keys()), consts: new Set(Object.keys(consts)) });
    // (a work that was brought in keeps the loops it has)
    if (!asIs && !errors.length) countLoops(ast, { consts, lists: new Set(lists.keys()), data, loose, skip: (fn) => fn.body.body[0]?.type === 'ExpressionStatement' && fn.body.body[0].expression.value === NATIVE });
    for (const st of ast.body) guard(st, () => {
        if (st.type === 'VariableDeclaration') return;
        if (st.type === 'FunctionDeclaration') {
            const name = st.id.name;
            const body = st.body.body;
            const last = body[body.length - 1];
            const value = !!(last && last.type === 'ReturnStatement' && last.argument);
            if (funcs.has(name)) err(st, `function '${name}' is written twice`);
            if (st.params.some((p) => p.type !== 'Identifier')) err(st, `function ${name}: plain names only as parameters`);
            const params = st.params.map((p) => p.name), bools = params.map((_, i) => yesNo.get(name)?.[i] ?? false), shadow = assignedIn(st.body, params);
            if (bools.some(Boolean)) visit(st.body, (n) => { if (n.type === 'Identifier' && !shadow.has(n.name) && bools[params.indexOf(n.name)]) n.yes = true; });
            const known = keep?.functions[name];
            funcs.set(name, { id: known?.id ?? newId(), name, native: !!known || (body[0]?.type === 'ExpressionStatement' && body[0].expression.value === NATIVE), node: st, params, bools, shadow, paramIds: params.map((_, i) => known?.params[i] ?? newId(4)), value, locals: new Map() });
            reserved(st, name);
        } else if (st.type === 'ExpressionStatement' && st.expression.type === 'CallExpression' && st.expression.callee.name === 'on') {
            const [ev, obj, fn] = st.expression.arguments;
            const ids = obj && obj.type === 'ArrayExpression' ? obj.elements : [obj];
            const evs = ev && ev.type === 'ArrayExpression' ? ev.elements : [ev];
            if (obj && /Function/.test(obj.type) && !fn) err(st, `on('${ev.value ?? '…'}', …): 어느 오브젝트의 코드인지 둘째에 적습니다: on('${ev.value ?? 'start'}', '오브젝트 id', function () { … }). 장면이 바뀌면 그 장면에 있던 오브젝트의 코드는 모두 멈추므로, 어느 장면에서나 돌아야 하면 장면마다 하나씩 적습니다: on('scene', ['bg1', 'bg2'], function () { … })`);
            if (!ev || !fn || !evs.every((e) => e && e.type === 'Literal') || !ids.every((o) => o && o.type === 'Literal') || !/Function/.test(fn.type) || fn.body.type !== 'BlockStatement') err(st, "on('event', 'object', function () { ... })");
            // (an event that never comes to this object, of several: 'start' for one that is not in the first scene)
            for (const o of ids) for (const e of evs) guard(st, () => { objectId(st, o.value); if (evs.length > 1 && e.value === 'start' && info[o.value] && !info[o.value].first) return; handlers.push({ event: String(e.value), object: o.value, body: evs.length > 1 ? structuredClone(fn.body.body) : fn.body.body, node: st }); });
        } else if (st.type !== 'EmptyStatement') err(st, 'unsupported top-level statement ' + st.type + ": only const, let, function and on(...) here; code that runs goes into on('start', ...)");
    });

    // The first scene begins when the work starts, and Entry has no event for that: on('scene', ...) of an object of the first
    // scene runs then too, unless the object has an on('start') of its own (on(['start', 'scene'], ...) is none: buttons are made with it)
    // (and only then, when nothing leads back to it)
    const same = (a, event) => handlers.some((o) => o.event === event && o.object === a.object && o.node === a.node), alone = new Set(handlers.filter((k) => k.event === 'start' && !same(k, 'scene')).map((k) => k.object));
    let back1 = false;
    visit(ast.body, (n) => { if (n.type === 'CallExpression' && (n.callee.name === 'prevScene' || (n.callee.name === 'scene' && !(n.arguments[0] && isConstExpr(n.arguments[0]) && scenes[evalConst(n.arguments[0])] !== Object.values(scenes)[0])))) back1 = true; });
    for (const h of handlers.filter((k) => k.event === 'scene' && info[k.object]?.first && !alone.has(k.object) && !same(k, 'start'))) handlers.splice(handlers.indexOf(h), back1 ? 0 : 1, { ...h, event: 'start', body: structuredClone(h.body) });
    if (empty.length) handlers.unshift({ event: 'start', object: first, node: empty[0][1], body: empty.map(([name, d]) => ({ type: 'ExpressionStatement', loc: d.loc, expression: { type: 'AssignmentExpression', operator: '=', loc: d.loc, left: { type: 'Identifier', name, loc: d.loc }, right: { type: 'Literal', value: '', loc: d.loc } } })) });

    // (effects lie over everything for a moment, and Entry gives a click only to what is in front: they hand it on, extras.mjs)
    if (through) for (const h of handlers.filter((k) => k.event === 'objectClick' && through.ids.has(k.object) && !/^fx\d+_/.test(k.object))) {
        const { loc } = h.node;
        handlers.push({ ...h, handed: true, event: 'msg:' + through.message, body: [{ type: 'IfStatement', loc, test: { type: 'CallExpression', loc, callee: { type: 'Identifier', name: 'touching', loc }, arguments: [{ type: 'Literal', value: 'mouse', raw: "'mouse'", loc }] }, consequent: { type: 'BlockStatement', loc, body: structuredClone(h.body) }, alternate: null }] });
    }

    // ---------------- what the functions do ----------------
    // yields: gives up the frame; risky: may stop the work or change something when it is evaluated
    const calledIn = (node) => { const r = []; visit(node, (n) => { if (n.type === 'CallExpression' && n.callee.type === 'Identifier') r.push(n); }); return r; };
    const waitsHere = (node) => {
        let hit = null;
        visit(node, (n) => {
            if (hit) return false;
            if (n.type === 'ForStatement' && !n.init && !n.test && !n.update) hit = n;
            if (n.type === 'CallExpression' && !funcs.has(n.callee.name) && (WAITS.has(n.callee.name) || ((n.callee.name === 'block' || n.callee.name === 'raw') && SHAPES[n.arguments[0]?.value]?.waits))) hit = n;
            return undefined;
        });
        return hit;
    };
    for (const f of funcs.values()) f.yields = waitsHere(f.node.body);
    for (let again = true; again;) {
        again = false;
        for (const f of funcs.values()) if (!f.yields) { const c = calledIn(f.node.body).find((n) => funcs.get(n.callee.name)?.yields); if (c) { f.yields = c; again = true; } }
    }
    for (const f of funcs.values()) if (f.value && f.yields) (asIs ? (l, m) => warnings.push({ line: l, message: m }) : note)(lineOf(f.yields), `function ${f.name} gives a value, so it cannot wait in here (for (;;), waitSec, waitUntil, ask, sayFor, glide, soundWait)`);
    const yieldsIn = (body) => !!waitsHere(body) || calledIn(body).some((n) => funcs.get(n.callee.name)?.yields);
    const later = asIs ? [] : startLater(handlers, { order: objects ?? [], sceneOf: (id) => info[id]?.scene, names: new Set([...globals.keys(), ...lists.keys()]), funcs: new Map([...funcs].map(([n, f]) => [n, f.node.body.body])), waits: yieldsIn }).map(({ node, ...l }) => ({ ...l, line: lineOf(node) }));
    // the objects that ever have clones
    const cloned = new Set();
    for (const n of calledIn(ast.body)) if (n.callee.name === 'cloneOf' && n.arguments[0]?.type === 'Literal') cloned.add(n.arguments[0].value);
    const selfIn = (body) => calledIn(body).some((n) => n.callee.name === 'cloneSelf');
    for (const h of handlers) if (selfIn(h.body) || calledIn(h.body).some((n) => funcs.has(n.callee.name) && selfIn(funcs.get(n.callee.name).node.body))) cloned.add(h.object);

    // ---------------- scripts that run as functions ----------------
    // A variable of a function is set in a fifth of the time that Entry needs for another one, and a clone does not bring a copy
    // of it along: what runs on and on with variables of its own becomes a function of the work, called where it stood.
    const moved = new Map();        // name of the function -> the scripts whose body it is
    for (const h of handlers) {
        if (!(lineOf(h.node) >= inner) || !yieldsIn(h.body)) continue;
        let own = false;
        visit(h.body, (n) => { if (n.type === 'VariableDeclaration') own = true; });
        if (!own) continue;
        const { loc } = h.node, twin = [...moved].find(([, list]) => list[0].node === h.node && list[0].object === h.object), name = twin?.[0] ?? `$run${moved.size + 1}`;
        if (!twin) {
            const nth = [...moved.values()].filter(([k]) => k.object === h.object).length;
            funcs.set(name, { id: newId(), name, says: `하는 일: ${nameOf(h.object)}${nth ? ' ' + (nth + 1) : ''}`, object: h.object, native: false, node: { type: 'FunctionDeclaration', loc, body: { type: 'BlockStatement', loc, body: h.body } }, params: [], bools: [], shadow: new Set(), paramIds: [], value: false, locals: new Map(), yields: true });
            moved.set(name, []);
        }
        moved.get(name).push(h);
        h.kept = h.body;
        h.body = [{ type: 'ExpressionStatement', loc, expression: { type: 'CallExpression', loc, callee: { type: 'Identifier', name, loc }, arguments: [], optional: false } }];
    }

    const OPS = { '+': 'PLUS', '-': 'MINUS', '*': 'MULTI', '/': 'DIVIDE' };
    const CMP = { '==': 'EQUAL', '===': 'EQUAL', '!=': 'NOT_EQUAL', '!==': 'NOT_EQUAL', '<': 'LESS', '<=': 'LESS_OR_EQUAL', '>': 'GREATER', '>=': 'GREATER_OR_EQUAL' };

    // ---------------- texts that may be empty ----------------
    // Entry reads a variable of a function as `value || 0`: an empty text in it comes back as 0. The variables that may
    // hold one are kept outside the function instead (hidden, one for the whole work).
    // blank: names of globals and lists, 'f:name' for the variables and parameters of a function f, 'f@' for what it gives
    const blank = new Set();
    const keyIn = (f, name) => (f?.names.has(name) ? `${f.name}:${name}` : name);
    function mayBeEmpty(n, f) {
        const go = (x) => mayBeEmpty(x, f);
        switch (n?.type) {
            case 'Literal': return n.value === '';
            case 'TemplateLiteral': return n.quasis.every((q) => !q.value.cooked) && n.expressions.every(go);
            case 'Identifier': return consts[n.name] === '' || blank.has(keyIn(f, n.name));
            case 'ConditionalExpression': return go(n.consequent) || go(n.alternate);
            case 'LogicalExpression': return !(isCond(n.left) && isCond(n.right)) && (go(n.right) || (n.operator === '&&' && go(n.left)));
            case 'BinaryExpression': return n.operator === '+' && go(n.left) && go(n.right);
            case 'MemberExpression': return n.computed && blank.has(n.object.name);
            case 'CallExpression': {
                const name = n.callee.name;
                if (n.callee.type === 'MemberExpression') return /^(pop|shift|at)$/.test(n.callee.property.name) && blank.has(n.callee.object.name);
                if (funcs.has(name)) return blank.has(name + '@');
                return /^(replace|textOf|answer)$/.test(name) || (/^(upper|lower|reverse|str)$/.test(name) && n.arguments.every(go));
            }
        }
        return false;
    }
    const findBlank = () => {
    blank.clear();
    for (const n of [...empty.map(([n]) => n), ...blankLists, ...[...lists].filter(([, l]) => l.init.includes('')).map(([n]) => n)]) blank.add(n);
    for (const f of funcs.values()) { f.names = new Set(f.params); visit(f.node.body, (n) => { if (n.type === 'VariableDeclaration') for (const d of n.declarations) f.names.add(d.id.name); }); f.texts = new Map(); }
    for (let size = -1; size !== blank.size;) {
        size = blank.size;
        const look = (body, f) => visit(body, (n) => {
            const put = (key, v) => { if (!(key.includes(':') && funcs.get(key.slice(0, key.indexOf(':')))?.native) && mayBeEmpty(v, f)) blank.add(key); };
            if (n.type === 'VariableDeclaration') for (const d of n.declarations) put(keyIn(f, d.id.name), d.init);
            if (n.type === 'AssignmentExpression' && n.operator === '=') {
                if (n.left.type === 'Identifier') for (const v of n.right.type === 'ArrayExpression' ? n.right.elements : [n.right]) put(keyIn(f, n.left.name), v);
                else if (n.left.type === 'MemberExpression') put(n.left.object.name, n.right);
            }
            if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && lists.has(n.callee.object.name)) for (const v of n.arguments) put(n.callee.object.name, v);
            if (n.type === 'CallExpression' && funcs.has(n.callee.name)) { const g = funcs.get(n.callee.name); n.arguments.forEach((v, i) => { if (g.params[i]) put(`${g.name}:${g.params[i]}`, v); }); }
            if (n.type === 'ReturnStatement' && f) put(f.name + '@', n.argument);
        });
        for (const f of funcs.values()) look(f.node.body, f);
        for (const h of handlers) look(h.body, null);
    }
    };
    findBlank();
    // (a script of clones or of several events that keeps such a text stays a script: each of them has its own there)
    const stay = [...moved].filter(([name, [h, more]]) => (more || h.event === 'clone' || cloned.has(h.object)) && [...funcs.get(name).names].some((n) => blank.has(`${name}:${n}`)));
    for (const [name, list] of stay) { funcs.delete(name); for (const h of list) h.body = h.kept; }
    if (stay.length) findBlank();
    // a function that calls itself, or that waits and runs for several at once, would mix them up
    for (const f of funcs.values()) {
        const held = [...f.names].filter((n) => blank.has(`${f.name}:${n}`) && !f.params.includes(n));
        if (!held.length) continue;
        const reach = new Set(), go = (body) => { for (const c of calledIn(body)) if (funcs.has(c.callee.name) && !reach.has(c.callee.name)) { reach.add(c.callee.name); go(funcs.get(c.callee.name).node.body); } };
        go(f.node.body);
        if (reach.has(f.name)) warn(f.node, `function ${f.name} calls itself and keeps a text that may be empty in ${held.join(', ')}: Entry has no such variable, all calls share one. Give the text on as a parameter`);
        if (!f.yields) continue;
        const users = handlers.filter((h) => { reach.clear(); go(h.body); return reach.has(f.name); });
        if (users.length > 1 || users.some((h) => cloned.has(h.object))) warn(f.node, `function ${f.name} waits and keeps a text that may be empty in ${held.join(', ')}: when it runs for several at the same time they share it. Use a variable of the object (${users[0].object}$${held[0]})`);
    }

    // ---------------- block builders ----------------
    const blockLines = {}, ifs = new Set();         // (ifs: the blocks that an "if" of the source became, not those a ?: or Math.min is made into)
    const B = (type, params = [], statements = []) => { const id = newId(); blockLines[id] = curLine; return { id, x: 0, y: 0, type, params, statements, movable: null, deletable: 1, emphasized: false, readOnly: null, copyable: true, assemble: true, extensions: [] }; };
    const num = (v) => B('number', [String(v)]);
    // tessvm reads a work through its own source language, and its decompiler takes a text that is
    // exactly true or false (any case) for the yes / no value: 'true' in the code became a boolean,
    // == 'true' never held and 'false' printed as FALSE. Such a text is made of two halves instead.
    const txt = (v) => /^(true|false)$/i.test(String(v))
        ? B('combine_something', [null, B('text', [String(v).slice(0, 2)]), null, B('text', [String(v).slice(2)]), null])
        : B('text', [String(v)]);
    const isNumLit = (b) => b && b.type === 'number' && /^-?\d+(\.\d+)?$/.test(String(b.params[0]));
    const negLit = (b) => num(-Number(b.params[0]));
    const calc = (a, op, b) => {
        // x + 3 -> x - (-3): tessvm reads a PLUS operand as text first (it
        // may be a join) but a MINUS operand as a number; same value for numbers
        if (tessvm && op === 'PLUS' && isNumLit(b)) return B('calc_basic', [a, 'MINUS', negLit(b)]);
        if (tessvm && op === 'PLUS' && isNumLit(a)) return B('calc_basic', [b, 'MINUS', negLit(a)]);
        // a + b*c -> a - (0 - b)*c, a + b -> a - (0 - b): a PLUS costs tessvm about twice a MINUS
        // (it first asks whether either side is text). Numbers only: `fastPlus` is off for joins
        if (op === 'PLUS' && fastPlus) {
            if (b.type === 'calc_basic' && b.params[1] === 'MULTI') {
                const [p, , q] = b.params;
                if (isNumLit(p)) return B('calc_basic', [a, 'MINUS', B('calc_basic', [negLit(p), 'MULTI', q])]);
                if (isNumLit(q)) return B('calc_basic', [a, 'MINUS', B('calc_basic', [p, 'MULTI', negLit(q)])]);
                return B('calc_basic', [a, 'MINUS', B('calc_basic', [B('calc_basic', [num(0), 'MINUS', p]), 'MULTI', q])]);
            }
            return B('calc_basic', [a, 'MINUS', B('calc_basic', [num(0), 'MINUS', b])]);
        }
        return B('calc_basic', [a, op, b]);
    };
    // see above: a number literal that would be kept as text
    // plainNumbers: a number stays the number block it is. In plain Entry that is the
    // cheapest thing there is; what tessvm loses by reading its text is little next to that.
    const numify = (b) => (isNumLit(b) && !plainNumbers ? B('calc_basic', [b, 'MINUS', num(0)]) : b);
    function poolConst(b, scope, cmpSlot = false) {
        if (!isNumLit(b) || plainNumbers) return b;
        if (!scope.fn) return numify(b);
        // nor in a function without a loop: each number is read once there
        if (!constPool || scope.fn.noPool) return cmpSlot ? b : numify(b);
        const name = '$k' + String(b.params[0]).replace('-', 'm').replace('.', 'p');
        declareLocal(scope, name, null);
        (scope.fn.pool ||= new Map()).set(name, Number(b.params[0]));
        return getRef(localRef(scope, name));
    }
    const trick = () => B('wait_until_true', [B('boolean_not', [null, B('continue_repeat', [null]), null]), null]);

    // ---------------- per-scope compile ----------------
    // scope: { fn (func record or null), handlerKey, temps }
    let tempCounter = 0;
    function compileBody(stmts, scope) {
        const out = [], line = curLine;
        for (const s of stmts) compileStmt(s, scope, out);
        curLine = line;         // (what goes round the body stands on its own line)
        return out;
    }
    function localRef(scope, name) {
        if (scope.fn) {
            const f = scope.fn;
            if (f.texts.has(name)) return { kind: 'global', id: f.texts.get(name) };
            if (f.locals.has(name)) return { kind: 'local', id: f.locals.get(name) };
            const pi = f.params.indexOf(name);
            if (pi >= 0) return { kind: 'param', id: f.paramIds[pi], bool: f.bools[pi] };
        } else if (scope.hlocals && scope.hlocals.has(name)) {
            return { kind: 'global', id: scope.hlocals.get(name) };
        }
        if (globals.has(name)) return { kind: 'global', id: globals.get(name).id };
        return null;
    }
    function declareLocal(scope, name, node) {
        if (scope.fn) {
            if (scope.fn.params.includes(name) && !(scope.shadow && scope.shadow.has(name))) err(node, 'local shadows param ' + name);
            if (blank.has(`${scope.fn.name}:${name}`)) {
                if (scope.fn.texts.has(name)) return;
                const g = { id: newId(), init: 0, hidden: true, object: null, shown: name.startsWith('$t') ? `임시글${Number(name.slice(2)) + 1}` : name, at: scope.fn.name, line: curLine };
                globals.set(`${scope.fn.name}$${name}`, g);
                scope.fn.texts.set(name, g.id);
                return;
            }
            // the function's id and the local's number in it (Entry finds the function by the part
            // before the _; four random letters each made the work 0.1 MB larger)
            if (!scope.fn.locals.has(name)) scope.fn.locals.set(name, localId(scope.fn, name, scope.fn.locals));
        } else {
            if (!scope.hlocals.has(name)) {
                // the values a statement needs on its way are not kept over a frame: one set for all
                const temp = name.startsWith('$t');
                const gname = temp ? name : `${scope.handlerKey}$${name}`;
                if (!globals.has(gname)) globals.set(gname, { id: newId(), init: 0, hidden: true, object: temp ? null : scope.own, shown: temp ? `임시${Number(name.slice(2)) + 1}` : name, at: scope.object, line: node ? lineOf(node) : 0 });
                scope.hlocals.set(name, globals.get(gname).id);
            }
        }
    }
    function localId(f, name, locals) {
        const known = keep?.functions[f.name]?.locals, taken = known && new Set(Object.values(known));
        if (known && Object.hasOwn(known, name)) return known[name];
        for (let i = locals.size; ; i++) { const id = `${f.id}_${i.toString(36)}`; if (!taken?.has(id)) return id; }
    }
    function newTemp(scope, text = false) {
        const name = `$t${tempCounter++}${text && scope.fn ? 0 : ''}`;    // (counted anew for every statement)
        if (text && scope.fn && !scope.fn.native) blank.add(`${scope.fn.name}:${name}`);
        declareLocal(scope, name, null);
        return name;
    }
    function setRef(ref, valueBlock, node, scope) {
        if (!ref) err(node, 'unknown variable');
        if (!valueBlock) err(node, 'no value');
        valueBlock = scope ? poolConst(valueBlock, scope) : numify(valueBlock);
        if (ref.kind === 'local') return B('set_func_variable', [ref.id, valueBlock, null]);
        if (ref.kind === 'global') return B('set_variable', [ref.id, valueBlock, null]);
        err(node, 'cannot assign to a parameter');
    }
    function getRef(ref) {
        if (ref.kind === 'local') return B('get_func_variable', [ref.id, null]);
        if (ref.kind === 'param') return B(`${ref.bool ? 'boolean' : 'string'}Param_${ref.id}`, []);
        return B('get_variable', [ref.id, null]);
    }
    const MATH1 = { floor: 'floor', ceil: 'ceil', round: 'round', abs: 'abs', sqrt: 'root', log: 'ln' };
    const isNumber = (t) => t !== '' && !Number.isNaN(Number(t));

    // expression -> block; pre-statements pushed to `pre`
    function expr(node, scope, pre) {
        if (scope.plain) return plainValue(node, scope);
        switch (node.type) {
            case 'Literal':
                if (typeof node.value === 'number') return num(node.value);
                if (typeof node.value === 'string') return txt(node.value);
                if (typeof node.value === 'boolean') return B(node.value ? 'True' : 'False', []);
                err(node, 'bad literal');
            case 'TemplateLiteral': {
                // `a${x}b` -> combine chain
                let acc = null;
                const push = (b) => { acc = acc ? B('combine_something', [null, acc, null, b, null]) : b; };
                if (node.expressions.length && !node.quasis[0].value.cooked && node.expressions.length === 1 && !node.quasis[1].value.cooked) push(txt(''));
                node.quasis.forEach((q, i) => {
                    if (q.value.cooked) push(txt(q.value.cooked));
                    if (i < node.expressions.length) push(value(node.expressions[i], scope, pre));
                });
                return acc || txt('');
            }
            case 'Identifier': {
                if (Object.hasOwn(consts, node.name)) { const v = consts[node.name]; return typeof v === 'string' ? txt(v) : num(Number(v)); }
                const r = localRef(scope, node.name);
                if (!r && lists.has(node.name)) err(node, `${node.name} is a list: use ${node.name}[i] or ${node.name}.length (a list cannot be passed on or copied whole)`);
                if (!r) err(node, 'unknown identifier ' + node.name + hintFor(node.name, [...globals.keys(), ...lists.keys(), ...Object.keys(consts), ...(scope.fn ? [...scope.fn.locals.keys(), ...scope.fn.params] : scope.hlocals.keys())].filter((n) => !/^h\d+\$|^\$t/.test(n))));
                return getRef(r);
            }
            case 'UnaryExpression':
                if (isConstExpr(node)) { const v = evalConst(node); return typeof v === 'number' ? num(v) : txt(v); }
                if (node.operator === '-') return calc(num(0), 'MINUS', value(node.argument, scope, pre));
                if (node.operator === '+') return value(node.argument, scope, pre);
                if (node.operator === '!') return B('boolean_not', [null, cond(node.argument, scope, pre), null]);
                err(node, 'unary ' + node.operator);
            case 'BinaryExpression': {
                if (isConstExpr(node)) { const v = evalConst(node); return typeof v === 'number' ? num(v) : txt(v); }
                const op = node.operator;
                // text on either side: JavaScript joins, Entry's + would add when both read as numbers
                if (op === '+' && (isText(node.left) || isText(node.right))) return B('combine_something', [null, value(node.left, scope, pre), null, value(node.right, scope, pre), null]);
                if (OPS[op]) return calc(value(node.left, scope, pre), OPS[op], value(node.right, scope, pre));
                if (op === '%') return B('quotient_and_mod', [null, value(node.left, scope, pre), null, value(node.right, scope, pre), null, 'MOD']);
                if (CMP[op]) return B('boolean_basic_operator', [poolConst(value(node.left, scope, pre), scope, true), CMP[op], poolConst(value(node.right, scope, pre), scope, true)]);
                if (op === '**') {
                    if (isConstExpr(node.right)) {
                        const n = evalConst(node.right);
                        if (n === 2) return B('calc_operation', [null, value(node.left, scope, pre), null, 'square']);
                        if (n === 0.5) return B('calc_operation', [null, value(node.left, scope, pre), null, 'root']);
                    }
                    return callExpr({ ...node, type: 'CallExpression', callee: { type: 'Identifier', name: 'pow' }, arguments: [node.left, node.right] }, scope, pre, true);
                }
                err(node, 'operator ' + op + ' is not there');
            }
            case 'LogicalExpression':
                return logic(node, scope, pre);
            case 'MemberExpression': {
                const obj = node.object.name;
                if (node.computed) {
                    if (!lists.has(obj)) err(node, node.object.type !== 'Identifier' ? 'one [ ] only: a list holds numbers and texts, not lists. Keep a table as one list and use T[row * WIDTH + col + 1]' : 'unknown list ' + obj + (localRef(scope, obj) ? ` (it is a variable: a letter of a text is charAt(${obj}, i))` : hintFor(obj, lists.keys())));
                    return B('value_of_index_from_list', [null, lists.get(obj).id, null, poolConst(value(node.property, scope, pre), scope), null]);
                }
                if (node.property.name === 'length' && lists.has(obj)) return B('length_of_list', [null, lists.get(obj).id, null]);
                if (obj === 'Math') { if (isConstExpr(node)) return num(evalConst(node)); err(node, 'unknown Math.' + node.property.name); }
                err(node, node.property.name === 'length' ? `unknown list ${obj} (the length of a text is strlen(${obj ?? 's'}))` : `.${node.property.name} is not there: EJS has no objects, only variables and lists`);
            }
            case 'CallExpression': return callExpr(node, scope, pre, true);
            case 'ConditionalExpression': {
                // hoisted: t = b; if (c) t = a
                const t = newTemp(scope, mayBeEmpty(node, scope.fn)); const r = localRef(scope, t);
                pre.push(B('if_else', [cond(node.test, scope, pre), null, null], [
                    withPre(scope, (p2) => setRef(r, value(node.consequent, scope, p2))),
                    withPre(scope, (p2) => setRef(r, value(node.alternate, scope, p2))),
                ]));
                return getRef(r);
            }
            case 'AssignmentExpression': case 'UpdateExpression': err(node, 'an assignment (=, +=, ++) is a statement of its own here, not part of an expression');
            case 'ArrayExpression': err(node, 'a list is made at the top of the file: let L = [];');
            case 'ObjectExpression': case 'NewExpression': err(node, 'EJS has no objects: use variables and lists (one list for each field)');
            case 'ArrowFunctionExpression': case 'FunctionExpression': err(node, 'a function cannot be a value: write it at the top of the file');
        }
        err(node, 'unsupported expression ' + node.type);
    }
    /** true / false from the look of it */
    function isCond(node) {
        switch (node.type) {
            case 'Literal': return typeof node.value === 'boolean';
            case 'Identifier': return !!node.yes;
            case 'UnaryExpression': return node.operator === '!';
            case 'BinaryExpression': return node.operator in CMP;
            case 'LogicalExpression': return true;
            case 'CallExpression':
                if (node.callee.type === 'MemberExpression') return node.callee.property.name === 'includes';
                return !funcs.has(node.callee.name) && (node.callee.name === 'block' || node.callee.name === 'raw' ? SHAPES[node.arguments[0]?.value]?.kind === 'b' : BUILTINS[node.callee.name]?.kind === 'b');
        }
        return false;
    }
    /** text from the look of it */
    function isText(node) {
        switch (node.type) {
            case 'Literal': return typeof node.value === 'string';
            case 'TemplateLiteral': return true;
            case 'Identifier': return typeof consts[node.name] === 'string';
            case 'BinaryExpression': return node.operator === '+' && (isText(node.left) || isText(node.right));
            case 'ConditionalExpression': return isText(node.consequent) || isText(node.alternate);
            case 'CallExpression': return !funcs.has(node.callee.name) && TEXTS.has(node.callee.name);
        }
        return false;
    }
    /** An expression where a number or a text is wanted: true is 1, false is 0. */
    function value(node, scope, pre) {
        if (!node) err(null, 'something is missing here');
        if (scope.plain) return plainValue(node, scope);
        if (node.type === 'Literal' && typeof node.value === 'boolean') return num(node.value ? 1 : 0);
        if (!isCond(node)) return expr(node, scope, pre);
        const t = newTemp(scope, node.type === 'LogicalExpression' && (mayBeEmpty(node.left, scope.fn) || mayBeEmpty(node.right, scope.fn))); const r = localRef(scope, t);
        if (node.type === 'LogicalExpression' && !(isCond(node.left) && isCond(node.right))) {
            // a || b is the value of a or of b
            pre.push(setRef(r, value(node.left, scope, pre)));
            const full = isFull(() => getRef(r), mayBeEmpty(node.left, scope.fn));
            pre.push(B('_if', [node.operator === '&&' ? full : B('boolean_not', [null, full, null]), null], [withPre(scope, (p2) => setRef(r, value(node.right, scope, p2)))]));
            return getRef(r);
        }
        pre.push(B('if_else', [cond(node, scope, pre), null, null], [[setRef(r, num(1))], [setRef(r, num(0))]]));
        return getRef(r);
    }
    /** An expression where a condition is wanted: a number is true when it is not 0. */
    function cond(node, scope, pre) {
        if (scope.plain) return plainCond(node, scope);
        if (isCond(node)) return node.type === 'Literal' ? B(node.value ? 'True' : 'False', []) : expr(node, scope, pre);
        if (isConstExpr(node)) return B(evalConst(node) ? 'True' : 'False', []);
        if (isText(node)) return B('boolean_basic_operator', [B('length_of_string', [null, value(node, scope, pre), null]), 'GREATER', num(0)]);
        if (mayBeEmpty(node, scope.fn)) { const v = value(node, scope, pre); return isFull(() => cloneBlocks([v])[0], true); }
        return B('boolean_basic_operator', [value(node, scope, pre), 'NOT_EQUAL', num(0)]);
    }
    /** not 0 and (when it may be a text) not empty. Entry: '' and a number block's 0 are not equal */
    const isFull = (get, text) => {
        const some = B('boolean_basic_operator', [get(), 'NOT_EQUAL', num(0)]);
        return text ? B('boolean_and_or', [some, 'AND', B('boolean_basic_operator', [B('length_of_string', [null, get(), null]), 'GREATER', num(0)])]) : some;
    };
    /** Could evaluating it stop the work (a list or a letter out of range) or do something? */
    function risky(node) {
        let hit = false;
        visit(node, (n) => {
            if (n.type === 'MemberExpression' && n.computed) hit = true;
            if (n.type === 'CallExpression' && (n.callee.name === 'charAt' || n.callee.name === 'substr' || funcs.has(n.callee.name))) hit = true;
        });
        return hit;
    }
    // Entry works out both sides of "and" / "or" always. When the right side may stop the work, it is
    // put behind an if, so that it is looked at only when JavaScript would.
    function logic(node, scope, pre) {
        const and = node.operator === '&&';
        const left = cond(node.left, scope, pre);
        const p2 = [];
        const right = cond(node.right, scope, p2);
        if (!p2.length && !risky(node.right)) return B('boolean_and_or', [left, and ? 'AND' : 'OR', right]);
        const t = newTemp(scope); const r = localRef(scope, t);
        pre.push(setRef(r, num(0)));
        const look = [...p2, B('_if', [right, null], [[setRef(r, num(1))]])];
        pre.push(and ? B('_if', [left, null], [look]) : B('if_else', [left, null, null], [[setRef(r, num(1))], look]));
        return B('boolean_basic_operator', [getRef(r), 'EQUAL', num(1)]);
    }
    // what a list can do -> how many values it takes
    const LIST_DOES = { push: 1, removeAt: 1, insertAt: 2, includes: 1, indexOf: 1, pop: 0, shift: 0, unshift: 1 };
    /** a plain name or number: may be read twice */
    const simple = (node) => node.type === 'Literal' || node.type === 'Identifier' || isConstExpr(node);
    /**
     * Math.min / Math.max (one inside the other, too) of one worked-out value and others that are plain names or numbers:
     * { core, limits: [[operator, node], ...] } from the inside out, or null. Then one variable is enough: r = core; if (r > 100) r = 100.
     * target: the variable it is put into, when that is known (best = Math.max(best, score) needs no copy at all).
     */
    function bounds(node, target = null) {
        const m = node.type === 'CallExpression' && node.callee.type === 'MemberExpression' && !node.callee.computed && node.callee.object.name === 'Math' ? node.callee.property.name : '';
        if ((m !== 'min' && m !== 'max') || !node.arguments.length || node.arguments.some((a) => a.type === 'SpreadElement')) return null;
        const args = node.arguments, hard = args.filter((a) => !simple(a));
        if (hard.length > 1) return null;
        let core = hard[0] ?? args.find((a) => a.type === 'Identifier' && a.name === target) ?? args.find((a) => !isConstExpr(a)) ?? args[0], limits = [];
        const rest = args.filter((a) => a !== core), inside = hard.length ? bounds(core, target) : null;
        if (inside) ({ core, limits } = inside);
        limits = [...limits, ...rest.map((a) => [m === 'min' ? 'GREATER' : 'LESS', a])];
        // (a function that is called for the core could change a name that is looked at after it)
        let calls = false;
        visit(core, (n) => { if (n.type === 'CallExpression' && funcs.has(n.callee.name)) calls = true; });
        const named = limits.filter(([, a]) => !isConstExpr(a));
        return named.length && (calls || named.some(([, a]) => a.name === target)) ? null : { core, limits };
    }
    /** what puts the value of `right` into r, when bounds() can say it; else null */
    function boundInto(r, name, right, node, scope) {
        const b = r && bounds(right, name);
        if (!b?.limits.length) return null;
        const pre = [], v = value(b.core, scope, pre);
        return [...pre, ...(b.core.type === 'Identifier' && b.core.name === name ? [] : [setRef(r, v, node, scope)]), ...b.limits.map((l) => limit(r, l, scope))];
    }
    const limit = (r, [op, a], scope) => { const v = () => (isConstExpr(a) ? num(evalConst(a)) : value(a, scope, [])); return B('_if', [B('boolean_basic_operator', [getRef(r), op, v()]), null], [[setRef(r, v())]]); };
    // compile one statement-producing callback with its own pre list, return [..pre, stmt]
    function withPre(scope, f) { const p = []; const s = f(p); return [...p, ...(Array.isArray(s) ? s : [s])]; }

    function callExpr(node, scope, pre, asValue) {
        const c = node.callee;
        const args = node.arguments;
        const A = (i) => value(args[i], scope, pre);
        if (args.some((a) => a.type === 'SpreadElement')) err(node, '... is not there');
        if (c.type === 'MemberExpression' && !c.computed) {
            const o = c.object.name, m = c.property.name;
            if (o === 'Math') {
                if (!asValue) err(node, `Math.${m}(...) gives a value: it does nothing as a statement`);
                if (!args.length && m !== 'random') err(node, `Math.${m} needs a value`);
                if (m === 'random') return B('calc_basic', [B('calc_rand', [null, num(0), null, num(999999), null]), 'DIVIDE', num(1000000)]);
                if (m === 'sin' || m === 'cos' || m === 'tan') return B('calc_operation', [null, B('calc_basic', [A(0), 'MULTI', num(180 / Math.PI)]), null, m]);     // radians, as in JavaScript
                if (m === 'asin' || m === 'acos' || m === 'atan') return B('calc_basic', [B('calc_operation', [null, A(0), null, m + '_radian']), 'MULTI', num(Math.PI / 180)]);
                if (m === 'hypot' && args.length === 2) return B('calc_operation', [null, calc(B('calc_operation', [null, A(0), null, 'square']), 'PLUS', B('calc_operation', [null, A(1), null, 'square'])), null, 'root']);
                if (MATH_PARTS[m]) {
                    const b = callExpr({ ...node, callee: { type: 'Identifier', name: MATH_PARTS[m] } }, scope, pre, true);
                    return m === 'atan2' ? B('calc_basic', [b, 'MULTI', num(Math.PI / 180)]) : b;
                }
                if (MATH1[m]) return B('calc_operation', [null, A(0), null, MATH1[m]]);
                if (m === 'min' || m === 'max') {
                    const b = bounds(node);
                    if (b) {
                        const r = localRef(scope, newTemp(scope));
                        pre.push(setRef(r, value(b.core, scope, pre)));
                        for (const l of b.limits) pre.push(limit(r, l, scope));
                        return getRef(r);
                    }
                    const t = newTemp(scope); const r = localRef(scope, t);
                    pre.push(setRef(r, A(0)));
                    for (let i = 1; i < args.length; i++) {
                        if (simple(args[i])) { pre.push(B('_if', [B('boolean_basic_operator', [A(i), m === 'min' ? 'LESS' : 'GREATER', getRef(r)]), null], [[setRef(r, A(i))]])); continue; }
                        const bi = A(i);
                        // if (b < t) t = b   (value evaluated twice; fine for simple operands)
                        const t2 = newTemp(scope); const r2 = localRef(scope, t2);
                        pre.push(setRef(r2, bi));
                        pre.push(B('_if', [B('boolean_basic_operator', [getRef(r2), m === 'min' ? 'LESS' : 'GREATER', getRef(r)]), null], [[setRef(r, getRef(r2))]]));
                    }
                    return getRef(r);
                }
                err(node, 'unknown Math.' + m);
            }
            if (lists.has(o)) {
                const lid = lists.get(o).id;
                const last = () => B('length_of_list', [null, lid, null]);
                if (m === 'at' && asValue && args.length === 1 && isConstExpr(args[0]) && evalConst(args[0]) === -1) return B('value_of_index_from_list', [null, lid, null, last(), null]);
                if ((m === 'pop' || m === 'shift') && asValue && !args.length) {
                    const r = localRef(scope, newTemp(scope, blank.has(o))), at = () => (m === 'pop' ? last() : num(1));
                    pre.push(setRef(r, B('value_of_index_from_list', [null, lid, null, at(), null])), B('remove_value_from_list', [at(), lid, null]));
                    return getRef(r);
                }
                const gives = m === 'includes' || m === 'indexOf';
                if (gives !== asValue && m in LIST_DOES) err(node, gives ? `.${m}(...) gives a value: it does nothing as a statement` : `.${m}(...) gives no value: write it as a statement of its own`);
                const want = LIST_DOES[m];
                if (want !== undefined && want !== args.length && m !== 'push') err(node, `.${m} takes ${want} (here ${args.length})`);
                if (m === 'push' && args.length !== 1) { for (let i = 0; i < args.length - 1; i++) pre.push(B('add_value_to_list', [poolConst(A(i), scope), lid, null])); return B('add_value_to_list', [poolConst(A(args.length - 1), scope), lid, null]); }
                if (m === 'pop') return B('remove_value_from_list', [B('length_of_list', [null, lid, null]), lid, null]);
                if (m === 'indexOf') {
                    // the first place that holds it (from 1), 0 when none does
                    const what = newTemp(scope), at = newTemp(scope);
                    const w = localRef(scope, what), i = localRef(scope, at);
                    const len = () => B('length_of_list', [null, lid, null]);
                    pre.push(setRef(w, A(0)), setRef(i, num(0)), B('_if', [B('is_included_in_list', [null, lid, null, getRef(w), null]), null], [[
                        setRef(i, num(1)),
                        B('repeat_while_true', [B('boolean_basic_operator', [getRef(i), 'LESS', len()]), 'while', null], [[
                            B('_if', [B('boolean_basic_operator', [B('value_of_index_from_list', [null, lid, null, getRef(i), null]), 'EQUAL', getRef(w)]), null], [[B('stop_repeat', [null])]]),
                            setRef(i, calc(getRef(i), 'PLUS', num(1))), trick()]]),
                    ]]));
                    return getRef(i);
                }
                if (m === 'push') return B('add_value_to_list', [poolConst(A(0), scope), lid, null]);
                if (m === 'shift') return B('remove_value_from_list', [num(1), lid, null]);
                if (m === 'unshift') return B('insert_value_to_list', [A(0), lid, num(1), null]);
                if (m === 'removeAt') return B('remove_value_from_list', [A(0), lid, null]);
                if (m === 'insertAt') return B('insert_value_to_list', [A(1), lid, A(0), null]);
                if (m === 'includes') return B('is_included_in_list', [null, lid, null, A(0), null]);
                if (m === 'sort' && !args.length) err(node, `${o} holds texts: Entry can put only numbers in order. Keep the texts and a list of numbers side by side and sort by the numbers: ${o}_ORDER.sort((a, b) => POINTS[a] - POINTS[b])`);
                if (m === 'sort') err(node, `${o}.sort() (smallest first), ${o}.sort((a, b) => b - a) or ${o}.sort((a, b) => KEY[a] - KEY[b]): one line behind the =>`);
                err(node, `list method .${m} is not there (push, pop, shift, unshift, insertAt, removeAt, includes, indexOf, fill, sort, shuffle, reverse, join, sum, max, min, length). Go over the list with for (const v of ${o}) or for (let i = 1; i <= ${o}.length; i++)`);
            }
            if (localRef(scope, o)) err(node, `${o}.${m}(...) is not there: texts have functions instead (strlen, charAt, substr, indexOf, replace, upper, lower)`);
            err(node, `${o ?? '?'}.${m}(...) is not there` + hintFor(`${o}.${m}`));
        }
        const name = c.name;
        if (funcs.has(name)) {
            const f = funcs.get(name);
            if (asValue && !f.value) err(node, `function ${name} has no value`);
            if (args.length !== f.params.length) err(node, `${name}(${f.params.join(', ')}) takes ${f.params.length} (here ${args.length})`);
            const named = nameArgs[name];
            return B(`func_${f.id}`, [...args.map((a, i) => {
                if (named && named.index === i && a.type === 'Literal' && typeof a.value === 'string') {
                    if (!Object.hasOwn(named.names, a.value)) err(a, `unknown ${named.what} '${a.value}' (${Object.keys(named.names).join(', ') || 'work.mjs has none'})`);
                    return num(named.names[a.value]);
                }
                return f.bools[i] ? cond(a, scope, pre) : poolConst(A(i), scope);
            }), null]);
        }
        if (c.type !== 'Identifier') err(node, 'this cannot be called');
        if (name === 'block') return rawBlock(node, scope, pre, asValue);
        if (name === 'raw') return asItIs(node, scope, pre);
        const known = Object.hasOwn(BUILTINS, name) ? BUILTINS[name] : null;
        if (!known && (Object.hasOwn(consts, name) || globals.has(name) || lists.has(name))) err(node, `'${name}' 은(는) 이 작품의 변수 이름이라 ${name}(…) 로 부를 수 없습니다 (키트의 함수와 이름이 겹치면 변수의 이름을 바꿉니다)`);
        if (!known) err(node, `unknown function ${name}` + (hintFor(name, [...Object.keys(BUILTINS), ...funcs.keys()]) || ' (node tools/help.mjs lists them)'));
        if (args.length < known.min || args.length > known.max) err(node, `${name}(${known.params}) takes ${known.min}${known.max === known.min ? '' : known.max === Infinity ? ' or more' : '-' + known.max} (here ${args.length})`);
        if (asValue && known.kind === 'c') err(node, `${name}(...) gives no value: write it as a statement of its own`);
        if (!asValue && known.kind !== 'c') err(node, `${name}(...) gives a value: it does nothing as a statement`);
        lint(name, node, scope);
        if (name === 'scene' && isConstExpr(args[0])) { const at = openedBy(evalConst(args[0]), scope); if (at) return at; }
        switch (name) {
            case 'str': { let acc = A(0); for (let i = 1; i < args.length; i++) acc = B('combine_something', [null, acc, null, A(i), null]); return acc; }
            case 'bool': return expr(args[0], scope, pre);
            case 'until': return B('boolean_not', [null, cond(args[0], scope, pre), null]);
            case 'nextFrame': return B('wait_second', [num(0), null]);
            case 'waitSec': return B('wait_second', [speed === 60 ? A(0) : value({ type: 'BinaryExpression', operator: '*', left: args[0], right: { type: 'Literal', value: speed / 60, raw: String(speed / 60), start: node.start, end: node.end }, start: node.start, end: node.end }, scope, pre), null]);
            case 'waitUntil': {
                const p2 = [];
                const c2 = cond(args[0], scope, p2);
                if (!p2.length) return B('wait_until_true', [c2, null]);
                // the condition needs statements: ask anew every frame
                return B('repeat_inf', [null, null], [[...p2, B('_if', [c2, null], [[B('stop_repeat', [null])]])]]);
            }
        }
        return B(BLOCKS[name].type, BLOCKS[name].places.map((p) => fill(p, node, scope, pre)));
    }
    /** what stands in one place of a block (tools/blocks.mjs says what each place takes) */
    function fill(p, node, scope, pre) {
        if (p.fixed !== undefined) return p.fixed;
        if (p.arg === undefined) return null;
        const a = node.arguments[p.arg], name = node.callee.name;
        switch (p.kind) {
            case 'value': return value(a, scope, pre);
            case 'c': return cond(a, scope, pre);
            case 'colour': return isConstExpr(a) ? B('color', [String(evalConst(a))]) : value(a, scope, pre);
            case 'var': case 'list': {
                const v = (p.kind === 'var' ? globals : lists).get(a?.name);
                if (!v) err(node, p.kind === 'var' && lists.has(a?.name) ? `${a.name} is a list: ${name === 'varShow' ? 'listShow' : 'listHide'}` : `unknown ${p.kind === 'var' ? 'variable' : 'list'} ${a?.name}`);
                return v.id;
            }
            case 'key':
                if (!isConstExpr(a)) err(node, "key(...): which keys can that be? Write them in the code or in a list ('a', 'left' ...), or go through them: for (const [k, n] of [['a', 1], ['s', 2]]) { if (key(k)) { ... } }");
                return String(keyOf(node, evalConst(a)));
            case 'column': {
                const t = tables[evalConst(node.arguments[0])], c = isConstExpr(a) ? evalConst(a) : null, i = t?.columns.indexOf(String(c)) ?? -1;
                if (typeof c === 'string' && i < 0 && !isNumber(c)) err(node, `${name}: 테이블에 '${c}' 열이 없습니다 (${t?.columns.join(', ') ?? '없음'})`);
                return i >= 0 ? B('get_table_fields', [i + 1]) : value(a, scope, pre);
            }
        }
        if (a && !isConstExpr(a)) err(a, `${name}(...): ${p.arg + 1}번째는 코드에 그대로 적습니다 (계산한 값은 넣을 수 없는 자리입니다)`);
        const v = a ? evalConst(a) : 'self';
        switch (p.kind) {
            case 'self': case 'mouse': case 'touch': case 'object': case 'spot': return objectId(node, v, SPOTS[p.kind]);
            case 'scene': return sceneId(node, v);
            case 'message': if (!sent.has(v)) sent.set(v, node); return messageId(v);
            case 'count': return SPOTS.count.includes(v) ? v : v in scenes ? 'scene-' + scenes[v] : 'object-' + objectId(node, v);
            case 'sound': {
                const has = (scope.fn ? Object.values(info) : [info[scope.object]]).filter((o) => o?.soundIds && Object.hasOwn(o.soundIds, v));
                if (!has.length) err(node, `${name}('${v}'): 그런 이름의 소리가 없습니다`);
                return has[0].soundIds[v];
            }
            case 'table': if (!Object.hasOwn(tables, v)) err(node, `테이블 '${v}' 이(가) 없습니다 (${Object.keys(tables).join(', ') || "work.mjs 의 tables: { 이름: { columns: ['열1', '열2'], rows: [[1, 2]] } } 에 적습니다"})`); return tables[v].id;
            case 'chart': { const i = typeof v === 'number' ? v - 1 : (tables[evalConst(node.arguments[0])]?.charts ?? []).findIndex((c) => c.title === v); if (i < 0) err(node, `${name}: 차트 '${v}' 이(가) 없습니다`); return i; }
            case 'area': { const [place, sub = 'all'] = String(v).split('/'); return B('get_korea_area_code', [word('place', place, node, a), sub]); }
        }
        return word(p.kind, v, node, a);
    }
    /** one of the words a place takes (WORDS of tools/blocks.mjs), or what the block holds for it */
    function word(kind, v, node, at) {
        const words = WORDS[kind], t = String(v);
        if (Object.hasOwn(words, t)) return words[t];
        if (Object.values(words).includes(t)) return t;
        return err(at ?? node, `${node.callee.name}(${BUILTINS[node.callee.name]?.params ?? '…'}): '${t}' 은(는) 없습니다 (${Object.keys(words).join(', ')})`);
    }
    const RAW = { v: 'value', c: 'c', V: 'var', L: 'list', M: 'message', S: 'scene', T: 'table', O: 'spot', N: 'sound' };
    /** block('type', …): a block of Entry that has no name of its own here. What is left out is what the editor puts there */
    function rawBlock(node, scope, pre, asValue) {
        const [t] = node.arguments, type = t && isConstExpr(t) ? String(evalConst(t)) : '', shape = SHAPES[type];
        if (!shape) err(node, `block('${type}'): 그런 블록이 없습니다` + hintFor(type, Object.keys(SHAPES)));
        if (/[hlw]/.test(shape.kind)) err(node, shape.kind === 'h' ? `${type} 은(는) 시작 블록입니다: on('block:${type}', '오브젝트', function () { … })` : `${type} 은(는) 안에 블록이 들어가는 블록입니다: while, for, if 로 씁니다`);
        if (asValue !== (shape.kind !== 'c')) err(node, asValue ? `block('${type}') gives no value: write it as a statement of its own` : `block('${type}') gives a value: it does nothing as a statement`);
        const places = [...shape.places], takes = places.filter((k) => k !== '-').length;
        if (node.arguments.length - 1 > takes) err(node, `block('${type}', …): 자리는 ${takes}개입니다 (${shape.text})`);
        let n = 0;
        return B(type, places.map((k, i) => {
            if (k === '-') return null;
            const a = node.arguments[++n], choices = shape.choices[i] || null;
            if (!a || (a.type === 'Literal' && a.value === null)) return k === 'O' ? 'self' : choices?.[0][1] ?? null;
            if (k === 'v' && isCond(a)) return expr(a, scope, pre);
            if (k !== 'd') return fill({ arg: n, kind: RAW[k] }, node, scope, pre);
            if (!isConstExpr(a)) err(a, `block('${type}', …): ${n}번째는 코드에 그대로 적습니다${choices ? ' (' + choices.map((c) => `'${c[1]}' ${c[0]}`).join(', ') + ')' : ''}`);
            const v = evalConst(a), hit = choices?.find((c) => String(c[1]) === String(v) || c[0] === String(v));
            if (choices && !hit) warn(a, `block('${type}', …): '${v}' 은(는) 엔트리의 목록에 없습니다 (${choices.map((c) => `'${c[1]}' ${c[0]}`).join(', ')})`);
            return hit ? hit[1] : v;
        }));
    }
    /** raw('type', …): a block with just these things in its places. A text is the place itself, a number, a call … a block in it, function () { … } the blocks inside. raw(): nothing */
    function asItIs(node, scope, pre) {
        const [t, ...rest] = node.arguments;
        if (!t) return null;
        if (t.type !== 'Literal' || typeof t.value !== 'string') err(node, "raw('블록 이름', …)");
        const params = [], statements = [];
        for (const a of rest) {
            if (/Function/.test(a.type)) statements.push(scope.plain ? plainBody(a.body.body, scope, 'raw') : compileBody(a.body.body, scope));
            else if (a.type === 'Literal' && (a.value === null || typeof a.value === 'string')) params.push(a.value);
            else if (a.type === 'ObjectExpression') params.push(jsonOf(a.properties[0]?.value ?? err(a, 'raw(…): { raw: … }')));
            else params.push(isCond(a) ? expr(a, scope, pre) : value(a, scope, pre));
        }
        return B(t.value, params, statements);
    }
    function jsonOf(n) {
        if (n.type === 'ArrayExpression') return n.elements.map(jsonOf);
        if (n.type === 'ObjectExpression') return Object.fromEntries(n.properties.map((p) => [p.key.name ?? p.key.value, jsonOf(p.value)]));
        return evalConst(n);
    }
    const keyOf = (node, k) => { try { return keyCode(k); } catch (e) { return err(node, e.message); } };
    const sent = new Map();         // signal -> where it is first sent
    // calls that are fine for the compiler and still will not do what was meant
    function lint(name, node, scope) {
        const a = node.arguments[0];
        const text = a && isConstExpr(a) ? evalConst(a) : undefined;
        const ids = scope.fn ? Object.keys(info) : [scope.object];
        const here = ids.map((id) => info[id]).filter(Boolean);
        if (!here.length) return;
        if (name === 'costume' && typeof text === 'string' && !/^\d+$/.test(text) && !here.some((o) => o.pictures.includes(text))) warn(node, `costume('${text}'): ${scope.fn ? 'no object has' : `object '${scope.object}' has no`} picture of that name${scope.fn ? '' : ` (${here[0].pictures.join(', ') || 'none'})`}`);
        if ((name === 'sound' || name === 'soundWait') && typeof text === 'string' && !here.some((o) => o.sounds.includes(text))) warn(node, `${name}('${text}'): ${scope.fn ? 'no object has' : `object '${scope.object}' has no`} sound of that name${scope.fn ? '' : ` (${here[0].sounds.join(', ') || 'none'})`} - it stays silent`);
        if (!asIs && !scope.fn && here[0].kind === 'textBox' && /^(effect|addEffect)$/.test(name)) err(node, `${name}(...) in '${scope.object}': a text box has no effects, and Entry stops the whole work here. Large letters as a picture can: sprite('…', { pictures: [pic.text('글', { size: 30 })] }); letters(...) fade by themselves; or show() / hide()`);
        if (!scope.fn && here[0].kind !== 'textBox' && /^(write|append|textColor|textColorHex)$/.test(name)) warn(node, `${name}(...) in '${scope.object}', which is not a text box: nothing is written. In work.mjs: textBox('${scope.object}', { text: '…', x, y, fontSize: 18, plate: { width: 460 } }) in place of sprite(…)`);
    }
    // scene('게임') where the scene may be 게임 already: its first object is asked to open it (see extrasFor)
    const callers = new Map(), openings = new Map();        // function -> the scenes it runs in; scene to open -> the scenes it is opened from
    for (const h of handlers) {
        const here = info[h.object]?.scene, seen = new Set();
        const go = (node) => { for (const c of calledIn(node)) { const f = funcs.get(c.callee.name); if (f && !seen.has(f.name)) { seen.add(f.name); (callers.get(f.name) ?? callers.set(f.name, new Set()).get(f.name)).add(here); go(f.node.body); } } };
        go(h.body);
    }
    function openedBy(name, scope) {
        const from = scope.fn ? callers.get(scope.fn.name) ?? new Set() : new Set([info[scope.object]?.scene]);
        if (!from.has(name) || !opener[name] || scope.fn?.value) return null;
        const all = openings.get(name) ?? openings.set(name, new Set()).get(name);
        for (const s of from) all.add(s);
        return B('message_cast_wait', [messageId(`장면 다시 열기: ${name}`), null]);
    }
    const messages = new Map();
    function messageId(name) { if (!messages.has(name)) messages.set(name, keep?.messages[name] ?? newId()); return messages.get(name); }

    function compileStmt(s, scope, out) {
        if (s.loc) curLine = s.loc.start.line;
        const from = out.length;
        guard(s, () => statement(s, scope, out));
        const text = s.loc && notes.get(s.loc.start.line);
        if (text && out.length > from && !out[from].comment) { out[from].comment = memo(text); notes.delete(s.loc.start.line); }
    }
    function statement(s, scope, out) {
        tempCounter = 0;
        switch (s.type) {
            case 'VariableDeclaration':
                for (const d of s.declarations) {
                    if (d.id.type !== 'Identifier') err(d, 'one name for each variable (no { } or [ ] on the left)');
                    if (d.init?.type === 'ArrayExpression') err(d, `a list is made at the top of the file (let ${d.id.name} = [];), not inside a function or on(...)`);
                    declareLocal(scope, d.id.name, d);
                    if (!d.init && scope.fn?.texts.has(d.id.name)) out.push(setRef(localRef(scope, d.id.name), num(0), d, scope));
                    if (d.init && !(d.zeroSkip && !scope.fn?.texts.has(d.id.name))) {
                        const bound = boundInto(localRef(scope, d.id.name), d.id.name, d.init, d, scope);
                        if (bound) { out.push(...bound); continue; }
                        const pre = []; const v = value(d.init, scope, pre); out.push(...pre, setRef(localRef(scope, d.id.name), v, d, scope));
                    }
                }
                return;
            case 'ExpressionStatement': {
                const e = s.expression;
                if (e.type === 'AssignmentExpression' || e.type === 'UpdateExpression') { out.push(...assign(e, scope)); return; }
                if (e.type === 'CallExpression') {
                    // a value block cannot stand as a statement in Entry (the project fails to
                    // load, or the block never runs): what a value function gives goes to a variable
                    const pre = [];
                    if (e.callee.type === 'Identifier' && funcs.get(e.callee.name)?.value) {
                        const v = value(e, scope, pre);
                        out.push(...pre, setRef(localRef(scope, newTemp(scope)), v, s, scope));
                        return;
                    } const b = callExpr(e, scope, pre, false); out.push(...pre, ...(b ? [b] : [])); return;
                }
                if (e.type === 'SequenceExpression') { for (const x of e.expressions) statement({ type: 'ExpressionStatement', expression: x, loc: s.loc }, scope, out); return; }
                if (e.type === 'Literal' && typeof e.value === 'string') return;      // 'use strict'
                if (e.type === 'AwaitExpression') err(s, 'no await: waitSec(...) waits by itself');
                err(s, 'this statement does nothing (' + e.type + ')');
            }
            case 'IfStatement': {
                const pre = [];
                if (!s.alternate) {
                    // if (a && b): what may stop the work goes into an if of its own
                    const parts = [];
                    (function split(n) { if (n.type === 'LogicalExpression' && n.operator === '&&') { split(n.left); split(n.right); } else parts.push(n); })(s.test);
                    const groups = [[]];
                    for (const p of parts) { if (groups.at(-1).length && risky(p) && isOwn(parts, p)) groups.push([p]); else groups.at(-1).push(p); }
                    const build = (k) => {
                        if (k === groups.length) return compileBody(bodyOf(s.consequent), scope);
                        const p2 = [];
                        const test = groups[k].reduce((a, b) => ({ type: 'LogicalExpression', operator: '&&', left: a, right: b, loc: s.loc }));
                        const c = cond(test, scope, p2);
                        return [...p2, ...ifBlocks(c, build(k + 1), [])];
                    };
                    out.push(...build(0));
                    return;
                }
                const c = cond(s.test, scope, pre);
                const th = compileBody(bodyOf(s.consequent), scope);
                const el = compileBody(bodyOf(s.alternate), scope);
                out.push(...pre, ...ifBlocks(c, th, el));
                return;
            }
            case 'WhileStatement': {
                const pre = [];
                const c = cond(s.test, scope, pre);
                const list = bodyOf(s.body), plain = !pre.length && isNext(list.at(-1));
                const body = compileBody(plain ? list.slice(0, -1) : list, scope);
                out.push(...pre, B('repeat_while_true', [c, 'while', null], [plain ? body : [...body, ...cloneBlocks(pre), trick()]]));
                return;
            }
            case 'ForOfStatement': {
                // for (const _ of rep(n)) { ... }: counted loop, n evaluated once
                const r = s.right;
                if (!(r.type === 'CallExpression' && r.callee.name === 'rep')) err(s, 'for ... of goes over a list (for (const v of L)) or counts (for (const _ of rep(n)))');
                const pre = [];
                const cnt = value(r.arguments[0], scope, pre);
                const list = bodyOf(s.body), plain = isNext(list.at(-1));
                const body = compileBody(plain ? list.slice(0, -1) : list, scope);
                out.push(...pre, B('repeat_basic', [cnt, null], [plain ? body : [...body, trick()]]));
                return;
            }
            case 'ForStatement': {
                if (!s.init && !s.test && !s.update) {  // for (;;) -> repeat_inf (yields)
                    out.push(B('repeat_inf', [null, null], [compileBody(bodyOf(s.body), scope)]));
                    return;
                }
                if (s.init) {
                    if (s.init.type === 'VariableDeclaration') compileStmt(s.init, scope, out);
                    else out.push(...assign(s.init, scope));
                }
                const pre = [];
                const c = s.test ? cond(s.test, scope, pre) : B('True', []);
                const body = compileBody(bodyOf(s.body), scope);
                const upd = s.update ? assign(s.update, scope) : [];
                out.push(...pre, B('repeat_while_true', [c, 'while', null], [[...body, ...upd, ...cloneBlocks(pre), trick()]]));
                return;
            }
            case 'BreakStatement': out.push(B('stop_repeat', [null])); return;
            case 'BlockStatement': out.push(...compileBody(s.body, scope)); return;
            case 'ReturnStatement': err(s, 'return only allowed inside a function');
            case 'FunctionDeclaration': err(s, 'a function is written at the top of the file, not inside another');
            case 'TryStatement': case 'ThrowStatement': err(s, 'there is no try / throw: check the range first');
            case 'EmptyStatement': return;
        }
        err(s, 'unsupported statement ' + s.type);
    }
    // Entry gives up the frame when it goes into an empty branch: none is ever made
    function ifBlocks(c, yes, no) {
        const made = (b) => { ifs.add(b.id); return [b]; };
        if (yes.length && no.length) return made(B('if_else', [c, null, null], [yes, no]));
        if (yes.length) return made(B('_if', [c, null], [yes]));
        if (!no.length) return [];
        const flip = { EQUAL: 'NOT_EQUAL', NOT_EQUAL: 'EQUAL' };
        const not = c.type === 'boolean_basic_operator' && flip[c.params[1]] ? { ...c, params: [c.params[0], flip[c.params[1]], c.params[2]] } : c.type === 'boolean_not' ? c.params[1] : B('boolean_not', [null, c, null]);
        return made(B('_if', [not, null], [no]));
    }
    const isOwn = (parts, p) => parts.length > 1 && parts.includes(p);
    function cloneBlocks(bs) { return JSON.parse(JSON.stringify(bs), (k, v) => (k === 'comment' ? undefined : k === 'id' && typeof v === 'string' ? again(v) : v)); }
    function again(id) { const n = newId(); blockLines[n] = blockLines[id]; return n; }

    function assign(e, scope) {
        // `A = []` empties a list: the last item off until none is left (Entry has no clear block)
        if (e.type === 'AssignmentExpression' && e.operator === '=' && e.left.type === 'Identifier' && lists.has(e.left.name) && e.right.type === 'ArrayExpression' && e.right.elements.length === 0) {
            const lid = lists.get(e.left.name).id;
            const len = () => B('length_of_list', [null, lid, null]);
            return [asIs ? B('repeat_while_true', [B('boolean_basic_operator', [len(), 'GREATER', num(0)]), 'while', null], [[B('remove_value_from_list', [len(), lid, null]), trick()]]) : B('repeat_basic', [len(), null], [[B('remove_value_from_list', [len(), lid, null]), trick()]])];
        }
        if (e.type === 'SequenceExpression') return e.expressions.flatMap((x) => assign(x, scope));
        if (e.type === 'CallExpression') { const p = []; const b = callExpr(e, scope, p, false); return [...p, b]; }
        if (e.type !== 'AssignmentExpression' && e.type !== 'UpdateExpression') err(e, 'an assignment is expected here');
        // L = [a, b]: emptied, then filled; L.length = 0: emptied
        if (e.type === 'AssignmentExpression' && e.operator === '=' && e.left.type === 'Identifier' && lists.has(e.left.name)) {
            if (e.right.type !== 'ArrayExpression') err(e, `a list is set whole only like this: ${e.left.name} = [], [a, b], [...OTHER] (a copy) or Array(n).fill(v); else empty it and push what it should hold`);
            const pre = [];
            const items = e.right.elements.map((x) => B('add_value_to_list', [poolConst(value(x, scope, pre), scope), lists.get(e.left.name).id, null]));
            return [...pre, ...assign({ ...e, right: { type: 'ArrayExpression', elements: [] } }, scope), ...items];
        }
        if (e.left?.type === 'MemberExpression' && !e.left.computed && e.left.property.name === 'length' && lists.has(e.left.object.name) && e.operator === '=' && e.right.value === 0) return assign({ ...e, left: e.left.object, right: { type: 'ArrayExpression', elements: [] } }, scope);
        if (e.type === 'AssignmentExpression' && e.operator === '=' && e.left.type === 'Identifier') {
            const bound = boundInto(localRef(scope, e.left.name), e.left.name, e.right, e, scope);
            if (bound) return bound;
        }
        const pre = [];
        let target = e.type === 'UpdateExpression' ? e.argument : e.left;
        let op = e.type === 'UpdateExpression' ? (e.operator === '++' ? '+=' : '-=') : e.operator;
        const joins = op === '+=' && !!e.right && isText(e.right);
        let rhs = e.type === 'UpdateExpression' ? num(1) : value(e.right, scope, pre);
        const apply = (cur, bop) => (joins ? B('combine_something', [null, cur, null, rhs, null]) : op === '%=' ? B('quotient_and_mod', [null, cur, null, rhs, null, 'MOD']) : calc(cur, bop, rhs));
        if (target.type === 'Identifier') {
            const r = localRef(scope, target.name);
            if (!r && Object.hasOwn(consts, target.name)) err(e, `${target.name} is a const: declare it with let to change it`);
            if (!r) err(e, 'unknown variable ' + target.name + (hintFor(target.name, [...globals.keys()].filter((n) => !/^h\d+\$|^\$t/.test(n))) || ' (let ' + target.name + ' = 0; first)'));
            if (op === '=') return [...pre, setRef(r, rhs, e, scope)];
            const bop = { '+=': 'PLUS', '-=': 'MINUS', '*=': 'MULTI', '/=': 'DIVIDE' }[op];
            if (!bop && op !== '%=') err(e, `${op} is not there (=, +=, -=, *=, /=, %=)`);
            // (a work that was brought in keeps Entry's own block for it: its result has as many decimals as the two numbers)
            const by = !asIs || r.kind !== 'global' ? null : op === '+=' ? rhs : op === '-=' && typeof e.right?.value === 'number' ? num(-e.right.value) : null;
            if (by) return [...pre, B('change_variable', [r.id, by, null])];
            return [...pre, setRef(r, apply(getRef(r), bop), e)];
        }
        if (target.type === 'MemberExpression' && target.computed) {
            const l = lists.get(target.object.name);
            if (!l) err(e, target.object.type !== 'Identifier' ? 'one [ ] only: a list holds numbers and texts, not lists. Keep a table as one list and use T[row * WIDTH + col + 1]' : 'unknown list ' + target.object.name + hintFor(target.object.name, lists.keys()));
            const idx = poolConst(value(target.property, scope, pre), scope);
            if (op === '=') return [...pre, B('change_value_list_index', [l.id, idx, poolConst(rhs, scope), null])];
            const bop = { '+=': 'PLUS', '-=': 'MINUS', '*=': 'MULTI', '/=': 'DIVIDE' }[op];
            if (!bop && op !== '%=') err(e, `${op} is not there (=, +=, -=, *=, /=, %=)`);
            const cur = B('value_of_index_from_list', [null, l.id, null, cloneBlocks([idx])[0], null]);
            return [...pre, B('change_value_list_index', [l.id, idx, apply(cur, bop), null])];
        }
        err(e, 'nothing can be put in there (a variable or L[i] goes on the left)');
    }

    // ---------------- as it stands ----------------
    // A work that was brought in: every form of the code is one form of blocks, nothing is worked out, left out or put in. What has
    // no such form (an early return, ?:, a let in on(...)) is left to the functions above: both do the same when the work runs.
    // scope.plain: 'all' or 'safe' (an && whose right side may stop the work is then left to them: JavaScript would not look at it)
    class NotPlain extends Error {}
    const no = () => { throw new NotPlain(); };
    const draft = !!original?.draft;
    const written = new WeakMap();          // number and text blocks that are a literal in the code -> its value
    /** while a work is being brought in: what cannot be said becomes a block that is like none, so that the place is found */
    const tried = (f) => { if (!draft) return f(); try { return f(); } catch (e) { if (!(e instanceof NotPlain) && e.line === undefined) throw e; return B('?'); } };
    const plainValue = (n, scope) => tried(() => plainValue1(n, scope));
    function plainValue1(n, scope) {
        const literal = (b, v) => { written.set(b, v); return b; }, words = (s) => literal(B('text', [s]), s);
        switch (n.type) {
            case 'Literal':
                if (typeof n.value === 'number') return literal(num(n.value), n.value);
                if (typeof n.value === 'string') return words(n.value);
                return typeof n.value === 'boolean' ? B(n.value ? 'True' : 'False', []) : no();
            case 'TemplateLiteral': {
                let all = null;
                const put = (b) => { all = all ? B('combine_something', [null, all, null, b, null]) : b; };
                if (n.expressions.length === 1 && !n.quasis[0].value.cooked && !n.quasis[1].value.cooked) put(words(''));
                n.quasis.forEach((q, i) => { if (q.value.cooked) put(words(q.value.cooked)); if (i < n.expressions.length) put(plainValue(n.expressions[i], scope)); });
                return all ?? words('');
            }
            case 'Identifier': {
                if (Object.hasOwn(consts, n.name)) { const v = consts[n.name]; return typeof v === 'string' ? words(v) : num(Number(v)); }
                const r = localRef(scope, n.name);
                return r ? getRef(r) : no();
            }
            case 'UnaryExpression':
                if (n.operator === '!') return B('boolean_not', [null, plainCond(n.argument, scope), null]);
                if (n.operator !== '-') return no();
                if (n.argument.type === 'Literal' && typeof n.argument.value === 'number') return literal(num(-n.argument.value), -n.argument.value);
                return B('calc_basic', [num(0), 'MINUS', plainValue(n.argument, scope)]);
            case 'BinaryExpression': {
                const op = OPS[n.operator], is = CMP[n.operator];
                if (n.operator === '+' && (isText(n.left) || isText(n.right))) return no();
                if (!op && !is && n.operator !== '%') return no();
                const a = plainValue(n.left, scope), b = plainValue(n.right, scope);
                return op ? B('calc_basic', [a, op, b]) : is ? B('boolean_basic_operator', [a, is, b]) : B('quotient_and_mod', [null, a, null, b, null, 'MOD']);
            }
            case 'LogicalExpression':
                if ((n.operator !== '&&' && n.operator !== '||') || (scope.plain === 'safe' && risky(n.right))) return no();
                return B('boolean_and_or', [plainCond(n.left, scope), n.operator === '&&' ? 'AND' : 'OR', plainCond(n.right, scope)]);
            case 'MemberExpression': {
                const l = lists.get(n.object.name);
                if (!l) return no();
                if (n.computed) return B('value_of_index_from_list', [null, l.id, null, plainValue(n.property, scope), null]);
                return n.property.name === 'length' ? B('length_of_list', [null, l.id, null]) : no();
            }
            case 'CallExpression': return plainCall(n, scope, true);
        }
        return no();
    }
    const plainCond = (n, scope) => tried(() => {
        if (n.type === 'CallExpression' && n.callee.name === 'bool' && n.arguments.length === 1) return plainValue(n.arguments[0], scope);
        if (n.type === 'CallExpression' && n.callee.name === 'raw') return plainCall(n, scope, true);
        return isCond(n) ? plainValue(n, scope) : no();
    });
    // places where the editor puts a dial for the angle
    const DIALS = { rotate_relative: 0, rotate_absolute: 0, direction_relative: 0, direction_absolute: 0, rotate_by_time: 1, direction_relative_duration: 1, move_to_angle: 0, rotate_by_angle: 0, see_angle: 0, rotate_by_angle_time: 1 };
    function plainCall(n, scope, asValue) {
        const c = n.callee, args = n.arguments, A = (i) => plainValue(args[i], scope);
        if (args.some((a) => a.type === 'SpreadElement')) return no();
        if (c.type === 'MemberExpression' && !c.computed) {
            const m = c.property.name, l = lists.get(c.object.name);
            if (c.object.name === 'Math') return asValue && MATH1[m] && args.length === 1 ? B('calc_operation', [null, A(0), null, MATH1[m]]) : no();
            if (!l || (m === 'includes') !== asValue || LIST_DOES[m] !== args.length) return no();
            switch (m) {
                case 'includes': return B('is_included_in_list', [null, l.id, null, A(0), null]);
                case 'push': return B('add_value_to_list', [A(0), l.id, null]);
                case 'pop': return B('remove_value_from_list', [B('length_of_list', [null, l.id, null]), l.id, null]);
                case 'shift': return B('remove_value_from_list', [num(1), l.id, null]);
                case 'removeAt': return B('remove_value_from_list', [A(0), l.id, null]);
                case 'unshift': return B('insert_value_to_list', [A(0), l.id, num(1), null]);
                case 'insertAt': return B('insert_value_to_list', [A(1), l.id, A(0), null]);
            }
            return no();
        }
        const name = c.name, f = funcs.get(name);
        if (c.type !== 'Identifier') return no();
        if (f) return f.value === asValue && args.length === f.params.length && !nameArgs[name] ? B(`func_${f.id}`, [...args.map((a, i) => (f.bools[i] ? plainCond(a, scope) : A(i))), null]) : no();
        if (name === 'raw') return asItIs(n, scope, []);
        const known = Object.hasOwn(BUILTINS, name) ? BUILTINS[name] : null;
        let b;
        if (name === 'block') b = rawBlock(n, scope, [], asValue);
        else if (!known || args.length < known.min || args.length > known.max || asValue !== (known.kind !== 'c')) return no();
        else if (name === 'str') { b = A(0); for (let i = 1; i < args.length; i++) b = B('combine_something', [null, b, null, A(i), null]); return b; }
        else if (name === 'bool') return A(0);
        else if (name === 'nextFrame') return B('wait_second', [num(0), null]);
        else if (name === 'waitSec') { const v = args[0]; return B('wait_second', [speed === 60 ? A(0) : v.type === 'Literal' && typeof v.value === 'number' ? num(exact.div(exact.mul(v.value, speed), 60)) : no(), null]); }
        else if (name === 'waitUntil') return B('wait_until_true', [plainCond(args[0], scope), null]);
        else if (!Object.hasOwn(BLOCKS, name)) return no();
        else b = B(BLOCKS[name].type, BLOCKS[name].places.map((p) => fill(p, n, scope, [])));
        // the editor keeps an angle, a picture and a sound in blocks of their own
        const dial = b.params[DIALS[b.type]], first = b.params[0], says = written.get(first);
        if (dial && typeof written.get(dial) === 'number') dial.type = 'angle';
        const kind = typeof says !== 'string' ? null : b.type === 'change_to_some_shape' ? 'pictures' : /^sound_(something|from_to)|^play_bgm$/.test(b.type) ? 'sounds' : null;
        if (kind && keep) {
            const own = scope.fn ? undefined : keep[kind][scope.object], id = own && Object.hasOwn(own, says) ? own[says] : Object.values(keep[kind]).find((o) => Object.hasOwn(o, says))?.[says];
            if (id !== undefined) b.params[0] = B(kind === 'pictures' ? 'get_pictures' : 'get_sounds', [id]);
        }
        return b;
    }
    function plainAssign(e, scope) {
        const up = e.type === 'UpdateExpression', op = up ? (e.operator === '++' ? '+=' : '-=') : e.operator, to = up ? e.argument : e.left;
        const put = { '+=': 'PLUS', '-=': 'MINUS', '*=': 'MULTI', '/=': 'DIVIDE' }[op];
        if ((op !== '=' && !put) || (op === '+=' && !up && isText(e.right)) || e.right?.type === 'ArrayExpression') return no();
        const v = () => (up ? num(1) : plainValue(e.right, scope));
        if (to.type === 'MemberExpression' && to.computed) {
            const l = lists.get(to.object.name), at = () => plainValue(to.property, scope);
            if (!l) return no();
            return B('change_value_list_index', [l.id, at(), put ? B('calc_basic', [B('value_of_index_from_list', [null, l.id, null, at(), null]), put, v()]) : v(), null]);
        }
        const r = to.type === 'Identifier' ? localRef(scope, to.name) : null;
        if (!r || r.kind === 'param') return no();
        if (r.kind === 'local') return B('set_func_variable', [r.id, put ? B('calc_basic', [getRef(r), put, v()]) : v(), null]);
        if (!put) return B('set_variable', [r.id, v(), null]);
        if (op === '-=' && typeof (up ? 1 : e.right.value) === 'number') return B('change_variable', [r.id, num(up ? -1 : -e.right.value), null]);
        return op === '+=' ? B('change_variable', [r.id, v(), null]) : no();
    }
    /** loop: what goes round these statements: 'itself' (for (;;)), 'here' (the others), 'raw', or null */
    function plainBody(list, scope, loop) {
        const out = [];
        for (let i = 0; i < list.length; i++) {
            const s = list[i], from = out.length;
            curLine = s.loc.start.line;
            const line = curLine;
            if (isNext(s) && list[i + 1]?.type === 'ContinueStatement' && loop === 'here') { out.push(B('continue_repeat', [null])); i++; } else {
                const made = tried(() => plainStatement(s, scope, loop));
                out.push(...(Array.isArray(made) ? made : [made]));
            }
            if (notes.has(line) && out.length > from && !out[from].comment && !scope.told.has(line)) { out[from].comment = memo(notes.get(line)); scope.told.add(line); }
        }
        return out;
    }
    const plainRound = (s, scope) => { const list = bodyOf(s.body); return isNext(list.at(-1)) ? plainBody(list.slice(0, -1), scope, 'here') : [...plainBody(list, scope, 'here'), trick()]; };
    function plainStatement(s, scope, loop) {
        switch (s.type) {
            case 'VariableDeclaration':
                if (!scope.fn) return no();
                return s.declarations.flatMap((d) => {
                    if (d.id.type !== 'Identifier' || scope.fn.params.includes(d.id.name) || scope.fn.locals.has(d.id.name) || globals.has(d.id.name) || lists.has(d.id.name) || Object.hasOwn(consts, d.id.name)) return no();
                    const v = d.init ? plainValue(d.init, scope) : null;
                    scope.fn.locals.set(d.id.name, localId(scope.fn, d.id.name, scope.fn.locals));
                    return v ? [B('set_func_variable', [scope.fn.locals.get(d.id.name), v, null])] : [];
                });
            case 'ExpressionStatement': {
                const e = s.expression;
                if (e.type === 'AssignmentExpression' || e.type === 'UpdateExpression') return plainAssign(e, scope);
                if (e.type === 'Literal' && e.value === NATIVE) return [];
                // (a value that lies there alone)
                if (scope.loose && s === scope.loose) return e.type === 'CallExpression' && e.callee.name === 'bool' ? plainCond(e, scope) : isCond(e) ? plainCond(e, scope) : plainValue(e, scope);
                return e.type === 'CallExpression' ? plainCall(e, scope, false) ?? [] : no();
            }
            case 'IfStatement': {
                const yes = bodyOf(s.consequent), other = bodyOf(s.alternate);
                if (!yes.length || (s.alternate && !other.length)) return no();         // (Entry waits a frame there)
                const c = plainCond(s.test, scope), a = plainBody(yes, scope, loop);
                return s.alternate ? B('if_else', [c, null, null], [a, plainBody(other, scope, loop)]) : B('_if', [c, null], [a]);
            }
            case 'ForStatement': {
                if (!s.init && !s.test && !s.update) return isNext(bodyOf(s.body).at(-1)) ? no() : B('repeat_inf', [null, null], [plainBody(bodyOf(s.body), scope, 'itself')]);
                if (!s.init || !s.test || !s.update) return no();
                const first = s.init.type === 'VariableDeclaration' ? plainStatement(s.init, scope, loop) : [plainAssign(s.init, scope)], c = plainCond(s.test, scope), body = plainBody(bodyOf(s.body), scope, 'here');
                let goes = false;
                visit(s.body, (n) => { if (n.type === 'ContinueStatement') goes = true; });
                return goes ? no() : [...first, B('repeat_while_true', [c, 'while', null], [[...body, plainAssign(s.update, scope), trick()]])];
            }
            case 'ForOfStatement': return s.right.type === 'CallExpression' && s.right.callee.name === 'rep' ? B('repeat_basic', [plainValue(s.right.arguments[0], scope), null], [plainRound(s, scope)]) : no();
            case 'WhileStatement': {
                if (s.test.type === 'Literal' && s.test.value === true) return B('repeat_inf', [null, null], [plainRound(s, scope)]);
                const until = s.test.type === 'CallExpression' && s.test.callee.name === 'until' ? s.test.arguments[0] : null;
                return B('repeat_while_true', [plainCond(until ?? s.test, scope), until ? 'until' : 'while', null], [plainRound(s, scope)]);
            }
            case 'BreakStatement': return B('stop_repeat', [null]);
            case 'ContinueStatement': return loop === 'itself' ? B('continue_repeat', [null]) : loop === 'here' ? trick() : no();
            case 'EmptyStatement': return [];
        }
        return no();
    }
    /** statements of a function (f) or a script (object) as they stand: { body, back, locals, told }, or null when they have to be compiled. fits(body, back): is it what the file had? */
    function asItStands({ f = null, object = null, list, back = null, loose = null, fits }) {
        for (const plain of ['all', 'safe']) {
            const fn = f && { ...f, locals: new Map(), texts: new Map() }, scope = { fn, hlocals: new Map(), object, plain, loose, told: new Set() }, line = curLine;
            try {
                const body = plainBody(list, scope, null), gives = back ? plainCall1(back, scope) : null;
                if (draft || plain === 'safe' || fits(body, gives)) return { body, back: gives, locals: fn?.locals, told: scope.told };
            } catch (e) {
                if (!(e instanceof NotPlain) && e.line === undefined) throw e;
                return null;            // (a mistake in the code is told by the functions above)
            } finally { curLine = line; }
        }
        return null;
    }
    // (return raw(): nothing stands there)
    const plainCall1 = (n, scope) => (n.type === 'CallExpression' && n.callee.name === 'raw' && !n.arguments.length ? null : plainValue(n, scope));

    // ---------------- usage weights (Entry finds variables/locals linearly) ----------------
    const use = new Map();
    const LOOPS = new Set(['repeat_while_true', 'repeat_basic', 'repeat_inf']);
    const LISTSLOT = { value_of_index_from_list: 1, length_of_list: 1, add_value_to_list: 1, remove_value_from_list: 1, insert_value_to_list: 1, change_value_list_index: 0, is_included_in_list: 1 };
    function weigh(b, w) {
        if (!b || typeof b !== 'object') return;
        if (Array.isArray(b)) { for (const x of b) weigh(x, w); return; }
        const t = b.type;
        if (t === 'get_func_variable' || t === 'set_func_variable' || t === 'get_variable' || t === 'set_variable' || t === 'change_variable') use.set(b.params[0], (use.get(b.params[0]) || 0) + w);
        if (t in LISTSLOT) use.set(b.params[LISTSLOT[t]], (use.get(b.params[LISTSLOT[t]]) || 0) + w);
        if (b.params) for (const p of b.params) if (p && typeof p === 'object') weigh(p, w);
        if (b.statements) for (const st of b.statements) weigh(st, LOOPS.has(t) ? w * 8 : w);
    }

    // ---------------- functions ----------------
    const outFunctions = [];
    for (const f of funcs.values()) guard(f.node, () => {
        curLine = lineOf(f.node);
        const about = f.says ? null : notes.get(curLine);
        if (!f.says) notes.delete(curLine);
        // parameters that get assigned are copied to a local of the same name
        const { shadow } = f;
        f.noPool = !/"type":"(While|For|ForOf)Statement"/.test(JSON.stringify(f.node.body, (k, v) => (k === 'loc' ? undefined : v)));
        const scope = { fn: f, shadow };
        const pre0 = [];
        for (const nm of shadow) {
            const at = f.params.indexOf(nm), given = getRef({ kind: 'param', id: f.paramIds[at], bool: f.bools[at] });
            declareLocal(scope, nm, null);
            const r = localRef(scope, nm);
            pre0.push(f.bools[at] ? B('if_else', [given, null, null], [[setRef(r, num(1))], [setRef(r, num(0))]]) : setRef(r, given));
        }
        let plain = null;
        if (f.node.plain && keep.functions[f.name] && f.name) {
            const p = f.node.plain.body, last = p.body.at(-1), gives = last?.type === 'ReturnStatement' && !!last.argument;
            visit(p, (n) => { if (n.type === 'Identifier' && f.bools[f.params.indexOf(n.name)]) n.yes = true; });
            if (gives === f.value && !shadow.size) plain = asItStands({ f, list: gives ? p.body.slice(0, -1) : p.body, back: gives ? last.argument : null, fits: (b, v) => original.isFunction(f.name, b, v) });
        }
        if (plain) { f.locals = plain.locals; for (const l of plain.told) notes.delete(l); }
        const body = plain ? [] : f.node.body.body;
        const stmts = f.value && !plain ? body.slice(0, -1) : body;
        // a function's locals start at 0 on every call in Entry and tessvm: `let x = 0` at
        // the top of the body needs no block
        if (skipZeroInit) for (const st of stmts) if (st.type === 'VariableDeclaration') for (const d of st.declarations) if (d.init && d.init.type === 'Literal' && d.init.value === 0) d.zeroSkip = true;
        const bodyBlocks = compileBody(stmts, scope);
        let retBlock = plain?.back ?? null;
        if (f.value && !plain) guard(body[body.length - 1], () => { tempCounter = 0; curLine = lineOf(body[body.length - 1]); const pre = []; retBlock = value(body[body.length - 1].argument, scope, pre); bodyBlocks.push(...pre); });
        // the numbers this function compares with, made once on entry
        const poolInit = [...(f.pool || new Map())].map(([nm, v]) => B('set_func_variable', [f.locals.get(nm), B('calc_basic', [num(v), 'MINUS', num(0)]), null]));
        const blocks = plain ? plain.body : [...pre0, ...poolInit, ...bodyBlocks];
        // an Entry function whose body is empty does not finish in the frame
        // it is called (a value function then costs a whole frame): keep one
        // statement in it
        if (!blocks.length && !plain) blocks.push(B('_if', [B('False', []), null], [[]]));
        // parameter chain
        // (names: { shoot: '%1 쪽으로 %2 만큼 쏘기' } says how it reads; else its name and then what it takes)
        const says = names[f.name] ?? f.says ?? f.name, parts = says.split(/%(\d+)/).map((t, i) => (i % 2 ? Number(t) - 1 : t.trim()));
        for (let i = 0; i < f.params.length; i++) if (!parts.includes(i)) parts.push(i);
        const order = parts.filter((p) => typeof p === 'number');
        if (order.some((p, i) => p !== i)) err(f.node, `names.${f.name}: %1 … %${f.params.length} 은(는) 하나씩 차례대로 적습니다 ('${says}')`);
        const fixed = { copyable: false, assemble: false };
        const label = { ...parts.filter((p, i) => p !== '' || !i).reduceRight((next, p) => (typeof p === 'number'
            ? { ...B(f.bools[p] ? 'function_field_boolean' : 'function_field_string', [B(`${f.bools[p] ? 'boolean' : 'string'}Param_${f.paramIds[p]}`, []), next]), ...fixed }
            : { ...B('function_field_label', [p, next]), ...fixed }), null) };
        label.assemble = true;
        const header = B(f.value ? 'function_create_value' : 'function_create', f.value ? [label, null, null, retBlock] : [label, null], [blocks]);
        header.x = 50; header.y = 30;
        if (about) header.comment = memo(about);
        weigh(header, funcWeights[f.name] || 1);
        const locs = [...f.locals.entries()].sort((a, b) => (use.get(b[1]) || 0) - (use.get(a[1]) || 0));
        outFunctions.push({
            id: f.id, type: f.value ? 'value' : 'normal',
            localVariables: locs.map(([name, id]) => ({ name: name.startsWith('$t') ? `임시${Number(name.slice(2)) + 1}` : name, value: 0, id })),
            useLocalVariables: f.locals.size > 0,
            content: JSON.stringify([[header]]),
        });
    });

    // ---------------- handlers ----------------
    const objectScripts = {};   // object -> [thread...]
    const below = {};           // object -> where its next script goes
    const received = new Set(), bare = [];
    handlers.forEach((h, i) => guard(h.node, () => {
        curLine = lineOf(h.node);
        // clones run this at the same time, over many frames: what it keeps belongs to each of them
        const clones = h.event === 'clone' || (cloned.has(h.object) && h.event !== 'start' && h.event !== 'scene');
        const scope = { fn: null, handlerKey: `h${i}`, hlocals: new Map(), object: h.object, own: clones && yieldsIn(h.body) ? h.object : null };
        let hat = null;
        if (original && h.event === 'detached') hat = null;
        else if (original && h.event.startsWith('raw:')) { const [, type, more] = /^raw:([^:]*):?(.*)$/s.exec(h.event); hat = B(type, more ? JSON.parse(more) : [null]); }
        else if (h.event === 'start') hat = B('when_run_button_click', [null]);
        else if (h.event === 'scene') hat = B('when_scene_start', [null]);
        else if (h.event === 'clone') hat = B('when_clone_start', [null]);
        else if (h.event === 'click') hat = B('mouse_clicked', [null]);
        else if (h.event === 'clickEnd') hat = B('mouse_click_cancled', [null]);
        else if (h.event === 'objectClick') {
            hat = B('when_object_click', [null]);
            if (!asIs && !h.handed && info[h.object]?.clear && !(lineOf(h.node) >= inner)) bare.push(h);
        }
        else if (h.event === 'objectClickEnd') hat = B('when_object_click_canceled', [null]);
        else if (/^h-+$/.test((SHAPES[h.event.slice(6)]?.kind ?? '') + SHAPES[h.event.slice(6)]?.places) && h.event.startsWith('block:')) hat = B(h.event.slice(6), [...SHAPES[h.event.slice(6)].places].map(() => null));
        else if (h.event.startsWith('key:')) hat = B('when_some_key_pressed', [null, String(keyOf(h.node, h.event.slice(4)))]);
        else if (h.event.startsWith('msg:')) { received.add(h.event.slice(4)); hat = B('when_message_cast', [null, messageId(h.event.slice(4))]); }
        else err(h.node, `unknown event '${h.event}' (start, scene, clone, click, clickEnd, objectClick, objectClickEnd, key:space, msg:name)`);
        if (h.event === 'start' && info[h.object] && !info[h.object].first) warn(h.node, `on('start', '${h.object}') never runs: the object is in scene '${info[h.object].scene}', which is not the first. Use on('scene', ...)`);
        if (h.event === 'clone' && !cloned.has(h.object)) warn(h.node, `on('clone', '${h.object}') never runs: nothing makes a clone of it`);
        const about = hat && notes.get(curLine);
        if (about) { hat.comment = memo(about); notes.delete(curLine); } else if (h.handed) hat.comment = memo('이 위에 뜬 글이나 조각을 눌러도 누른 것으로 침');
        const own = h.node.plain?.expression.arguments[2].body.body, head = hat ? [hat] : [];
        const plain = own && asItStands({ object: h.object, list: own, loose: hat || own.length !== 1 ? null : own[0], fits: (b) => original.isScript(h.object, [...head, ...b]) });
        if (plain) for (const l of plain.told) notes.delete(l);
        const list = [...head, ...(plain ? plain.body : compileBody(h.body, scope))];
        if (!list.length) return;
        weigh(list.slice(head.length), 1);
        list[0].x = 50; list[0].y = below[h.object] ?? 30;
        below[h.object] = list[0].y + tall(list) + 40;
        (objectScripts[h.object] ||= []).push(list);
    }));
    for (const [name, from] of openings) for (const s of from) {
        const id = opener[s], hat = B('when_message_cast', [null, messageId(`장면 다시 열기: ${name}`)]);
        hat.comment = memo('같은 장면을 다시 열 때는 맨 앞의 오브젝트가 엽니다: 그래야 모든 오브젝트의 코드가 앞에서부터 차례로 시작합니다');
        hat.x = 50; hat.y = below[id] ?? 30;
        const body = [B('start_scene', [scenes[name], null])];
        below[id] = hat.y + tall([hat, ...body]) + 40;
        (objectScripts[id] ||= []).push([hat, ...body]);
    }
    if (bare.length) warn(bare[0].node, `on('objectClick', ${[...new Set(bare.map((h) => `'${h.object}'`))].join(', ')}, ...): a text box without a background is only clicked on its letters: use button(...), or give it a bgColor`);
    // back in the first scene, 'start' does not come again
    const back = calledIn(ast.body).find((n) => (n.callee.name === 'scene' && scenes[n.arguments[0]?.value] === Object.values(scenes)[0]) || n.callee.name === 'prevScene');
    if (back && Object.keys(scenes).length > 1) {
        const lost = [...new Set(handlers.filter((h) => h.event === 'start' && h.object !== 'thumbnail_' && info[h.object]?.first && h.node !== empty[0]?.[1] && !handlers.some((k) => k.object === h.object && k.event === 'scene')).map((h) => h.object))];
        if (lost.length) warn(back, `back in the first scene, on('start') of ${lost.join(', ')} does not run again: on(['start', 'scene'], '${lost[0]}', ...) runs both times`);
    }
    for (const [m, node] of sent) if (!received.has(m)) warn(node, `broadcast('${m}'): no on('msg:${m}', ...) receives it`);
    for (const h of handlers) if (h.event.startsWith('msg:') && !sent.has(h.event.slice(4)) && !/^msg:\$(SCROLL|FILE)$/.test(h.event)) warn(h.node, `on('${h.event}', ...): nothing broadcasts '${h.event.slice(4)}'`);
    if (errors.length) throw new CompileErrors(errors.sort((a, b) => a.line - b.line));

    const variables = [];
    // the names the work shows: a variable of an on(...) has its own name when no other thing has it
    const shown = new Set([...globals].filter(([, g]) => !g.hidden).map(([n]) => n).concat([...lists.keys()]));
    const labels = new Map();
    for (const [n, g] of globals) if (g.hidden) {
        let label = g.shown;
        if (shown.has(label)) label = `${g.shown}_${nameOf(g.at)}`;
        for (let i = 2; shown.has(label); i++) label = `${g.shown}_${nameOf(g.at)}${i}`;
        shown.add(label);
        labels.set(n, label);
    }
    const entryName = (n) => labels.get(n) ?? names[n] ?? n;
    for (const n of Object.keys(names)) if (!globals.has(n) && !lists.has(n) && !funcs.has(n)) warnings.push({ line: 0, message: `names.${n}: 그런 변수, 리스트, 함수가 없습니다` });
    // (a start value or list item of exactly true / false would come back a boolean in tessvm: see txt)
    if (!asIs) for (const [name, g] of globals) if (/^(true|false)$/i.test(String(g.init))) throw new Error(`${name}: a start value of true / false reads as a boolean in tessvm`);
    if (!asIs) for (const [name, l] of lists) if (l.init.some(v => /^(true|false)$/i.test(String(v)))) throw new Error(`${name}: an item true / false reads as a boolean in tessvm`);
    for (const [name, g] of globals) variables.push({ name: entryName(name), id: g.id, value: g.init, variableType: 'variable', visible: false, isCloud: false, isRealTime: false, cloudDate: false, object: (keep && keep.objects[g.object]) || g.object || null, x: 0, y: 0 });
    for (const [name, l] of lists) variables.push({ name: entryName(name), id: l.id, value: 0, variableType: 'list', visible: false, isCloud: false, isRealTime: false, cloudDate: false, object: (keep && keep.objects[l.object]) || l.object || null, x: 0, y: 0, width: 100, height: 120,
        array: l.init.map((v, i) => ({ id: `${l.id}_${i}`, data: v })) });
    variables.sort((a, b) => (use.get(b.id) || 0) - (use.get(a.id) || 0));
    return {
        warnings, later, hidden: [...labels.values()], passed, texts: [...funcs.values()].filter((f) => f.texts.size).map((f) => f.name), linesOfHidden: [...labels].map(([n, label]) => [label, globals.get(n).line ?? 0, n]),
        blockLines, ifs, srcLines: src.split(String.fromCharCode(10)),
        use: (name) => use.get((globals.get(name) || lists.get(name) || {}).id) || 0,
        variables, functions: outFunctions, objectScripts,
        messages: [...messages.entries()].map(([name, id]) => ({ id, name })),
        ownNames: Object.fromEntries([...globals, ...lists].filter(([n]) => entryName(n) !== n).map(([n, v]) => [v.id, n])),
        listIdOf: (n) => lists.get(n).id, varIdOf: (n) => globals.get(n).id, consts,
        stats: { globals: globals.size, lists: lists.size, functions: funcs.size, handlers: handlers.length },
    };
}

/** The comments of a source by the line of the statement they belong to: those right above it, or behind it on its line. */
function commentLines(found, src) {
    const lines = src.split('\n');
    const out = new Map();
    const clean = (t) => t.split('\n').map((l) => l.replace(/^\s*\*? ?/, '').replace(/[-=*~]{4,}/g, '').trimEnd()).join('\n').trim();
    let open = null;        // comment lines that go on
    const add = (line, text) => { if (text) out.set(line, out.has(line) ? out.get(line) + '\n' + text : text); };
    for (const c of found) {
        const alone = lines[c.loc.start.line - 1].slice(0, c.loc.start.column).trim() === '';
        if (!alone) { add(c.loc.start.line, clean(c.value)); continue; }
        const text = clean(c.value);
        if (open && open.next === c.loc.start.line) { open.text += (open.text && text ? '\n' : '') + text; open.next = c.loc.end.line + 1; } else { if (open) add(open.next, open.text); open = { text, next: c.loc.end.line + 1 }; }
    }
    if (open) add(open.next, open.text);
    return out;
}

/** A folded memo on a block, as Entry keeps it. */
function memo(text) {
    const rows = text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 16)), 0);
    return { width: 200, height: Math.min(260, 50 + rows * 16), value: text, readOnly: false, visible: true, display: true, movable: true, isOpened: false, deletable: 1 };
}

/** About how many pixels a script takes in the editor, so that the next one can stand below it. */
function tall(blocks) {
    let h = 0;
    for (const b of blocks) {
        h += 30;
        for (const [i, st] of (b.statements ?? []).entries()) h += (i ? 28 : 0) + Math.max(14, tall(st)) + (i === b.statements.length - 1 ? 18 : 0);
    }
    return h;
}
