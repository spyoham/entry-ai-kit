// Turns what JavaScript has and Entry has no block for into what it has: a return in the middle of
// a function, continue, switch, do ... while, for (const v of LIST), and an inner `let` that hides
// an outer name. Syntax tree in, syntax tree out; the compiler (ejs.mjs) only sees the simple forms.
// Part of the Entry AI kit. Made by spyoham.

const at = (node, loc) => { node.loc = loc; return node; };
const ident = (name, loc) => at({ type: 'Identifier', name }, loc);
const lit = (value, loc) => at({ type: 'Literal', value }, loc);
const setTo = (name, right, loc) => at({ type: 'ExpressionStatement', expression: at({ type: 'AssignmentExpression', operator: '=', left: ident(name, loc), right }, loc) }, loc);
const letTo = (name, init, loc) => at({ type: 'VariableDeclaration', kind: 'let', declarations: [at({ type: 'VariableDeclarator', id: ident(name, loc), init }, loc)] }, loc);
const block = (body, loc) => at({ type: 'BlockStatement', body }, loc);
const iff = (test, yes, no, loc) => at({ type: 'IfStatement', test, consequent: block(yes, loc), alternate: no && no.length ? block(no, loc) : null }, loc);
const is = (name, value, loc) => at({ type: 'BinaryExpression', operator: '==', left: ident(name, loc), right: lit(value, loc) }, loc);
const breakAt = (loc) => at({ type: 'BreakStatement', label: null }, loc);
const call = (name, args, loc) => at({ type: 'CallExpression', callee: ident(name, loc), arguments: args, optional: false }, loc);

// commands whose first argument is a choice in the block itself (a message, a scene, an object), not a value
const CHOICE = new Set(['broadcast', 'broadcastWait', 'scene', 'cloneOf', 'gotoObject', 'lookAt', 'textColor', 'penColor', 'effect', 'addEffect']);
const isLoop = (s) => /^(While|DoWhile|For|ForOf|ForIn)Statement$/.test(s.type);
export const bodyOf = (s) => (!s ? [] : s.type === 'BlockStatement' ? s.body : [s]);

/** every node below (and with) n, functions inside included */
export function visit(n, fn, parent = null) {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { for (const x of n) visit(x, fn, parent); return; }
    if (typeof n.type === 'string') { if (fn(n, parent) === false) return; parent = n; }
    for (const k in n) if (k !== 'loc' && n[k] && typeof n[k] === 'object') visit(n[k], fn, parent);
}

/** Which jumps leave the statement: { ret, cont, brk } (a loop keeps its own continue and break, a switch its break). */
function leaves(s) {
    const r = { ret: false, cont: false, brk: false };
    (function go(n, inLoop, inSwitch) {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) { for (const x of n) go(x, inLoop, inSwitch); return; }
        if (/Function/.test(n.type ?? '')) return;
        if (n.type === 'ReturnStatement') r.ret = true;
        if (n.type === 'ContinueStatement' && !inLoop) r.cont = true;
        if (n.type === 'BreakStatement' && !inLoop && !inSwitch) r.brk = true;
        const loop = inLoop || (n.type && isLoop(n));
        const sw = inSwitch || n.type === 'SwitchStatement';
        for (const k in n) if (k !== 'loc' && n[k] && typeof n[k] === 'object') go(n[k], loop, sw);
    })(s, false, false);
    return r;
}

/** true when nothing after the statements can run */
function ends(stmts) {
    return stmts.some((s) => s.type === 'ReturnStatement' || s.type === 'ContinueStatement' || s.type === 'BreakStatement' ||
        (s.type === 'BlockStatement' && ends(s.body)) ||
        (s.type === 'IfStatement' && s.alternate && ends(bodyOf(s.consequent)) && ends(bodyOf(s.alternate))));
}

/**
 * cloneOf('bullet', x, y) and on('clone', 'bullet', function (x, y) { ... }). Entry gives a clone no
 * values of its own, so they wait in lists (one for each value): whoever makes a clone puts them at
 * the end, the clone takes them from the front; clones start in the order they were made.
 * Returns the names of the lists. Runs before anything else looks at the program.
 */
export function cloneValues(ast, fail) {
    const isOn = (st) => st.type === 'ExpressionStatement' && st.expression.type === 'CallExpression' && st.expression.callee.name === 'on' && /Function/.test(st.expression.arguments[2]?.type ?? '');
    const idsOf = (st) => { const o = st.expression.arguments[1]; return (o.type === 'ArrayExpression' ? o.elements : [o]).map((e) => e?.value); };
    const items = (list, name, args, loc) => at({ type: 'CallExpression', callee: at({ type: 'MemberExpression', object: ident(list, loc), property: ident(name, loc), computed: false }, loc), arguments: args, optional: false }, loc);
    const command = (expression, loc) => at({ type: 'ExpressionStatement', expression }, loc);
    const empty = (list, loc) => setTo(list, at({ type: 'ArrayExpression', elements: [] }, loc), loc);

    // who takes values
    const takes = new Map();        // object -> { names, lists }
    ast.body = ast.body.flatMap((st) => {
        const fn = isOn(st) ? st.expression.arguments[2] : null;
        if (!fn || !fn.params.length) return [st];
        if (st.expression.arguments[0].value !== 'clone') { fail(st, "only on('clone', ...) takes values (from cloneOf('id', value, ...)); put a value for other events into a global variable"); return [st]; }
        if (fn.params.some((p) => p.type !== 'Identifier')) { fail(st, "on('clone', ...): plain names only as parameters"); return [st]; }
        return idsOf(st).map((id) => {
            if (takes.has(id)) fail(st, `only one on('clone', '${id}', ...) can take values: put the others into it, or keep the values in ${id}$name variables`);
            const one = structuredClone(st);
            const f = one.expression.arguments[2];
            const loc = st.loc;
            const names = f.params.map((p) => p.name);
            const lists = names.map((n) => `${id}에게_${n}`);
            takes.set(id, { names, lists });
            one.expression.arguments[1] = lit(id, loc);
            f.params = [];
            f.body.body.unshift(...names.map((n) => letTo(n, lit(0, loc), loc)),
                iff(at({ type: 'BinaryExpression', operator: '>', left: at({ type: 'MemberExpression', object: ident(lists[0], loc), property: ident('length', loc), computed: false }, loc), right: lit(0, loc) }, loc),
                    [...names.map((n, i) => setTo(n, at({ type: 'MemberExpression', object: ident(lists[i], loc), property: lit(1, loc), computed: true }, loc), loc)), ...lists.map((l) => command(items(l, 'removeAt', [lit(1, loc)], loc), loc))], null, loc));
            return one;
        });
    });

    // which objects run a function
    const calls = new Map();
    for (const st of ast.body) if (st.type === 'FunctionDeclaration') { const s = new Set(); visit(st.body, (n) => { if (n.type === 'CallExpression') s.add(n.callee.name); }); calls.set(st.id.name, s); }
    const runBy = new Map([...calls.keys()].map((n) => [n, new Set()]));
    for (const st of ast.body) if (isOn(st)) {
        const todo = [];
        const seen = new Set();
        visit(st.expression.arguments[2], (n) => { if (n.type === 'CallExpression') todo.push(n.callee.name); });
        while (todo.length) { const f = todo.pop(); if (!calls.has(f) || seen.has(f)) continue; seen.add(f); for (const id of idsOf(st)) runBy.get(f).add(id); todo.push(...calls.get(f)); }
    }

    // who gives them
    for (const st of ast.body) {
        const own = isOn(st) ? idsOf(st) : st.type === 'FunctionDeclaration' ? [...runBy.get(st.id.name)] : [];
        visit(st, (n) => {
            const c = n.type === 'ExpressionStatement' && n.expression.type === 'CallExpression' ? n.expression : null;
            if (!c) return undefined;
            const name = c.callee.name;
            const loc = n.loc;
            const become = (list) => { delete n.expression; Object.assign(n, block(list, loc)); return false; };
            if (name === 'deleteAllClones' && own.some((id) => takes.has(id))) return become([...own.flatMap((id) => takes.get(id)?.lists ?? []).map((l) => empty(l, loc)), command(c, loc)]);
            if (/^(scene|nextScene|prevScene)$/.test(name) && takes.size) return become([...[...takes.values()].flatMap((t) => t.lists).map((l) => empty(l, loc)), command(c, loc)]);
            if (name !== 'cloneOf' && name !== 'cloneSelf') return undefined;
            const given = c.arguments.slice(name === 'cloneOf' ? 1 : 0);
            const first = c.arguments[0];
            if (name === 'cloneOf' && first?.type === 'ConditionalExpression') {
                if (!given.length) return undefined;
                const way = (o) => command(call('cloneOf', [o, ...structuredClone(given)], loc), loc);
                delete n.expression;
                Object.assign(n, iff(first.test, [way(first.consequent)], [way(first.alternate)], loc));
                return undefined;
            }
            const ids = name === 'cloneOf' ? [first?.value] : own;
            const want = takes.get(ids[0]);
            const drop = () => { c.arguments = c.arguments.slice(0, c.arguments.length - given.length); return undefined; };
            if (!given.length && !ids.some((id) => takes.has(id))) return undefined;
            if (ids.length !== 1) { fail(n, `${name}: this function is run by ${ids.length} objects (${ids.join(', ')}); write cloneOf('id', ...) to give values to a clone`); return drop(); }
            if (!want) { fail(n, `${name} gives ${given.length} value(s), but no on('clone', '${ids[0]}', function (a, b) { ... }) takes them`); return drop(); }
            if (want.names.length !== given.length) { fail(n, `${name}: on('clone', '${ids[0]}', function (${want.names.join(', ')}) ...) takes ${want.names.length} value(s) (here ${given.length})`); return drop(); }
            return become([...given.map((v, i) => command(items(want.lists[i], 'push', [v], loc), loc)), command(call(name, c.arguments.slice(0, c.arguments.length - given.length), loc), loc)]);
        });
    }
    const lists = [...takes.values()].flatMap((t) => t.lists);
    const loc = ast.body[0]?.loc;
    ast.body.unshift(...lists.map((l) => letTo(l, at({ type: 'ArrayExpression', elements: [] }, loc), loc)));
    return lists;
}

/**
 * ast: a parsed program. fail(node, message): notes a mistake (and goes on).
 * lists: the names of the program's lists (for `for (const v of LIST)`). consts: names that stand for a value.
 */
export function lower(ast, { fail, lists = new Set(), consts = new Set() }) {
    const names = new Set();
    visit(ast, (n) => { if (n.type === 'Identifier') names.add(n.name); });
    const fresh = (base) => { let name = base; for (let i = 2; names.has(name); i++) name = base + i; names.add(name); return name; };
    const globals = new Set();
    for (const st of ast.body) {
        if (st.type === 'VariableDeclaration') for (const d of st.declarations) globals.add(d.id.name);
    }

    // broadcast(won ? '이김' : '짐') -> if (won) broadcast('이김') else broadcast('짐')
    visit(ast, (n) => {
        const c = n.type === 'ExpressionStatement' && n.expression.type === 'CallExpression' ? n.expression : null;
        if (!c || !CHOICE.has(c.callee.name) || c.arguments[0]?.type !== 'ConditionalExpression') return;
        const { test, consequent, alternate } = c.arguments[0];
        const say = (first) => at({ type: 'ExpressionStatement', expression: call(c.callee.name, [first, ...structuredClone(c.arguments.slice(1))], n.loc) }, n.loc);
        delete n.expression;
        Object.assign(n, iff(test, [say(consequent)], [say(alternate)], n.loc));
    });

    for (const st of ast.body) {
        if (st.type === 'FunctionDeclaration') {
            scopes(st.body.body, st.params);
            st.body.body = lowerFunction(st);
        } else if (st.type === 'ExpressionStatement' && st.expression.type === 'CallExpression' && st.expression.callee.name === 'on') {
            const fn = st.expression.arguments[2];
            if (!fn || !/Function/.test(fn.type) || fn.body.type !== 'BlockStatement') continue;
            scopes(fn.body.body, []);
            fn.body.body = seq(fn.body.body, { handler: true, loop: false });
        }
    }
    return ast;

    // ---------------------------------------------------------------- names
    // Entry has one set of names for a whole function. A name that an inner block declares again
    // while the outer one (or a global) is in use gets another name.
    function scopes(body, params) {
        const hidden = [];
        const top0 = (from, to) => hidden.push([from, to]);
        for (const p of params) if (consts.has(p.name)) { const n = fresh(p.name); top0(p.name, n); p.name = n; }
        const top = new Map([...params.map((p) => [p.name, p.name]), ...hidden]);
        const taken = new Set([...params.map((p) => p.name), ...consts]);
        const declared = (stmts) => {
            const out = [];
            for (const s of stmts) if (s.type === 'VariableDeclaration') for (const d of s.declarations) if (d.id.type === 'Identifier') out.push(d.id.name);
            return out;
        };
        function enter(stmts, outer, isTop) {
            const map = new Map(outer);
            for (const n of declared(stmts)) map.set(n, (isTop ? taken.has(n) : outer.has(n) || globals.has(n) || consts.has(n)) ? fresh(n) : n);
            return map;
        }
        function statements(stmts, map) { for (const s of stmts) go(s, map); }
        function go(n, map, parent = null, key = null) {
            if (!n || typeof n !== 'object') return;
            if (Array.isArray(n)) { for (const x of n) go(x, map, parent, key); return; }
            if (n.type === 'Identifier') {
                if (parent?.type === 'MemberExpression' && key === 'property' && !parent.computed) return;
                if (parent?.type === 'CallExpression' && key === 'callee') return;
                if (map.has(n.name)) n.name = map.get(n.name);
                return;
            }
            if (n.type === 'BlockStatement') { statements(n.body, enter(n.body, map, false)); return; }
            if (n.type === 'SwitchStatement') {
                go(n.discriminant, map, n, 'discriminant');
                const all = n.cases.flatMap((c) => c.consequent);
                const inner = enter(all, map, false);
                for (const c of n.cases) { go(c.test, inner, c, 'test'); statements(c.consequent, inner); }
                return;
            }
            if (n.type === 'ForStatement' || n.type === 'ForOfStatement') {
                const head = n.type === 'ForStatement' ? n.init : n.left;
                const inner = enter(head && head.type === 'VariableDeclaration' ? [head] : [], map, false);
                for (const k of ['init', 'left', 'right', 'test', 'update', 'body']) go(n[k], inner, n, k);
                return;
            }
            for (const k in n) if (k !== 'loc' && n[k] && typeof n[k] === 'object') go(n[k], map, n, k);
        }
        statements(body, enter(body, top, true));
    }

    // ---------------------------------------------------------------- functions
    function lowerFunction(st) {
        const body = st.body.body;
        const returns = [];
        visit(st.body, (n) => { if (/Function/.test(n.type)) return false; if (n.type === 'ReturnStatement') returns.push(n); });
        const value = returns.some((r) => r.argument);
        const last = body.at(-1);
        // one return, at the very end: nothing to do for it
        if (!returns.length || (returns.length === 1 && last === returns[0] && last.argument)) return [...seq(value ? body.slice(0, -1) : body, { fn: {} }), ...(value ? [last] : [])];
        const fn = { result: value ? fresh('결과') : null, done: null };
        const loc = last?.loc ?? st.loc;
        const out = seq(body, { fn });
        // (a function's variables are 0 when it is called: a declaration without a value makes no block)
        for (const name of [fn.done, fn.result]) if (name) out.unshift(letTo(name, null, st.loc));
        if (value) out.push(at({ type: 'ReturnStatement', argument: ident(fn.result, loc) }, loc));
        return out;
    }

    // ---------------------------------------------------------------- statements
    // cx: { handler: in on(...), loop: inside a loop, skip: the flag a continue sets (or none), flagged: a
    //       return has to set the flag of its function, fn: { result, done }: the names a function uses }
    function doneOf(cx) { return (cx.fn.done ??= fresh('끝남')); }
    function seq(stmts, cx) {
        const out = [];
        for (let i = 0; i < stmts.length; i++) {
            const s = stmts[i];
            const loc = s.loc;
            const rest = () => stmts.slice(i + 1);
            switch (s.type) {
                case 'ReturnStatement':
                    if (cx.handler) {
                        if (s.argument) fail(s, 'on(...) 안에서는 값을 돌려줄 수 없습니다 (return; 만)');
                        out.push(at({ type: 'ExpressionStatement', expression: call('stopThread', [], loc) }, loc));
                        return out;
                    }
                    if (s.argument) out.push(setTo(cx.fn.result, s.argument, loc));
                    if (cx.loop) out.push(setTo(doneOf(cx), lit(1, loc), loc), breakAt(loc));
                    else if (cx.flagged) out.push(setTo(doneOf(cx), lit(1, loc), loc));
                    return out;
                case 'ContinueStatement':
                    if (!cx.loop) fail(s, 'continue 는 반복 안에서만 씁니다');
                    if (cx.skip) out.push(setTo(cx.skip, lit(1, loc), loc));
                    return out;
                case 'BreakStatement':
                    if (!cx.loop) fail(s, 'break 는 반복 안에서만 씁니다');
                    out.push(s);
                    return out;
                case 'BlockStatement': {
                    const e = leaves(s);
                    if (e.cont || (e.ret && !cx.handler)) return [...out, ...seq([...s.body, ...rest()], cx)];
                    out.push(...seq(s.body, cx));
                    break;
                }
                case 'IfStatement': {
                    const yes = bodyOf(s.consequent);
                    const no = bodyOf(s.alternate);
                    const e = leaves(s);
                    const after = rest();
                    // a jump Entry has no block for: what follows moves into the other branch. (Inside a loop
                    // a return is a real break, so there only a continue is one.)
                    const jumps = cx.loop ? e.cont : e.ret && !cx.handler;
                    if (!jumps) { out.push(iffOf(s, seq(yes, cx), seq(no, cx), loc)); break; }
                    if (!after.length) { out.push(iffOf(s, seq(yes, cx), seq(no, cx), loc)); return out; }
                    if (ends(yes)) { out.push(iffOf(s, seq(yes, cx), seq([...no, ...after], cx), loc)); return out; }
                    if (ends(no)) { out.push(iffOf(s, seq([...yes, ...after], cx), seq(no, cx), loc)); return out; }
                    // it only may jump: a flag says whether it did
                    if (cx.loop) {
                        const skip = cx.skip ?? fresh('건너뜀');
                        if (!cx.skip) out.push(letTo(skip, lit(0, loc), loc));
                        out.push(iffOf(s, seq(yes, { ...cx, skip }), seq(no, { ...cx, skip }), loc));
                        out.push(iff(is(skip, 0, loc), seq(after, cx), null, loc));
                        return out;
                    }
                    out.push(iffOf(s, seq(yes, { ...cx, flagged: true }), seq(no, { ...cx, flagged: true }), loc));
                    out.push(iff(is(doneOf(cx), 0, loc), seq(after, cx), null, loc));
                    return out;
                }
                case 'SwitchStatement':
                    return [...out, ...seq([...switchToIf(s), ...rest()], cx)];
                case 'ForInStatement':
                    fail(s, 'for ... in 은 없습니다. for (let i = 1; i <= L.length; i++) 로 씁니다');
                    break;
                case 'WhileStatement': case 'DoWhileStatement': case 'ForStatement': case 'ForOfStatement': {
                    let body = seq(bodyOf(s.body), { ...cx, loop: true, skip: null, flagged: false });
                    let loop = s;
                    if (s.type === 'DoWhileStatement') {
                        body.push(iff(at({ type: 'UnaryExpression', operator: '!', prefix: true, argument: s.test }, loc), [breakAt(loc)], null, loc));
                        loop = { type: 'WhileStatement', test: lit(true, loc) };
                    } else if (s.type === 'ForOfStatement' && s.right.type === 'Identifier' && lists.has(s.right.name)) {
                        // for (const v of LIST) -> an index that counts from 1
                        const i2 = fresh('번째');
                        const v = s.left.type === 'VariableDeclaration' ? s.left.declarations[0].id.name : s.left.name;
                        body = [letTo(v, at({ type: 'MemberExpression', object: ident(s.right.name, loc), property: ident(i2, loc), computed: true }, loc), loc), ...body];
                        loop = { type: 'ForStatement', init: letTo(i2, lit(1, loc), loc),
                            test: at({ type: 'BinaryExpression', operator: '<=', left: ident(i2, loc), right: at({ type: 'MemberExpression', object: ident(s.right.name, loc), property: ident('length', loc), computed: false }, loc) }, loc),
                            update: at({ type: 'UpdateExpression', operator: '++', prefix: false, argument: ident(i2, loc) }, loc) };
                    }
                    out.push(at({ ...loop, body: block(body, loc) }, loc));
                    if (cx.handler || !leaves(s).ret) break;
                    // a return in there left this loop only: leave what is around it too
                    if (cx.loop) { out.push(iff(is(doneOf(cx), 1, loc), [breakAt(loc)], null, loc)); break; }
                    if (rest().length) out.push(iff(is(doneOf(cx), 0, loc), seq(rest(), cx), null, loc));
                    return out;
                }
                default:
                    out.push(s);
            }
        }
        return out;
    }
    function iffOf(s, yes, no, loc) { return at({ type: 'IfStatement', test: s.test, consequent: block(yes, loc), alternate: no.length ? block(no, loc) : null }, loc); }

    // ---------------------------------------------------------------- switch
    function switchToIf(s) {
        const loc = s.loc;
        const out = [];
        let what = s.discriminant;
        if (what.type !== 'Identifier') { const t = fresh('고른값'); out.push(letTo(t, what, loc)); what = ident(t, loc); }
        const groups = [];
        let tests = [];
        let isDefault = false;
        s.cases.forEach((c, i) => {
            if (c.test) tests.push(c.test); else isDefault = true;
            let body = c.consequent;
            if (body.length === 1 && body[0].type === 'BlockStatement') body = body[0].body;
            const lastCase = i === s.cases.length - 1;
            if (!body.length && !lastCase) return;      // case 1: case 2: ... share one body
            if (body.at(-1)?.type === 'BreakStatement') body = body.slice(0, -1);
            else if (!lastCase && !ends(body)) fail(c, 'switch 의 case 는 break; 로 끝나야 합니다 (다음 case 로 이어서 도는 것은 없음)');
            if (body.some((b) => leaves(b).brk)) fail(c, 'switch 의 break 는 case 의 맨 끝에만 씁니다');
            groups.push({ tests, isDefault, body, loc: c.loc });
            tests = []; isDefault = false;
        });
        const other = groups.find((g) => g.isDefault);
        let chain = other ? other.body : [];
        for (const g of groups.filter((x) => !x.isDefault).reverse()) {
            const test = g.tests.map((t) => at({ type: 'BinaryExpression', operator: '==', left: ident(what.name, g.loc), right: t }, g.loc))
                .reduce((a, b) => at({ type: 'LogicalExpression', operator: '||', left: a, right: b }, g.loc));
            chain = [iff(test, g.body, chain, g.loc)];
        }
        return [...out, ...chain];
    }
}
