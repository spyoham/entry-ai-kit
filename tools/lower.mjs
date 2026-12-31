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

/** for (;;): a round of it gives the frame up by itself */
export const forever = (s) => s.type === 'ForStatement' && !s.init && !s.test && !s.update;
export const isNext = (s) => s?.type === 'ExpressionStatement' && s.expression.type === 'CallExpression' && s.expression.callee.name === 'nextFrame';
/**
 * The body of a for (;;) without the nextFrame() at the end of a round (or right before a continue): with it a round would
 * take two frames, and nobody means that. told: the calls that were left out
 */
export function withoutLastFrame(list, told = [], tail = true) {
    const out = [], inside = (b, t) => ({ type: 'BlockStatement', body: withoutLastFrame(bodyOf(b), told, t), loc: b.loc });
    list.forEach((s, i) => {
        const t = tail && i === list.length - 1;
        if (isNext(s) && (t || list[i + 1]?.type === 'ContinueStatement')) told.push(s);
        else if (s.type === 'IfStatement') out.push({ ...s, consequent: inside(s.consequent, t), alternate: s.alternate ? inside(s.alternate, t) : null });
        else if (s.type === 'BlockStatement') out.push(inside(s, t));
        else out.push(s);
    });
    return out;
}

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
    let leaves = null;              // (a scene that is left takes its clones along: one function empties what waits for them)
    const EMPTY = calls.has('넘길값_비우기') ? '넘길값_비우기_' : '넘길값_비우기';
    for (const st of ast.body) {
        const own = isOn(st) ? idsOf(st) : st.type === 'FunctionDeclaration' ? [...runBy.get(st.id.name)] : [];
        visit(st, (n) => {
            const c = n.type === 'ExpressionStatement' && n.expression.type === 'CallExpression' ? n.expression : null;
            if (!c) return undefined;
            const name = c.callee.name;
            const loc = n.loc;
            const become = (list) => { delete n.expression; Object.assign(n, block(list, loc)); return false; };
            if (name === 'deleteAllClones' && own.some((id) => takes.has(id))) return become([...own.flatMap((id) => takes.get(id)?.lists ?? []).map((l) => empty(l, loc)), command(c, loc)]);
            if (/^(scene|nextScene|prevScene)$/.test(name) && takes.size) { leaves ??= loc; return become([command(call(EMPTY, [], loc), loc), command(c, loc)]); }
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
    if (leaves) ast.body.push(at({ type: 'FunctionDeclaration', id: ident(EMPTY, leaves), params: [], body: block(lists.map((l) => empty(l, leaves)), leaves) }, leaves));
    ast.body.unshift(...lists.map((l) => letTo(l, at({ type: 'ArrayExpression', elements: [] }, loc), loc)));
    return lists;
}

/** node n becomes another one, at the same place of the program */
function become(n, to) {
    const { loc } = n;
    for (const k of Object.keys(n)) delete n[k];
    Object.assign(n, structuredClone(to), { loc });
}

/**
 * Items that are written out: for (const k of ['z', 'x']) { if (key(k)) ... }: the body once for every item, with the item in the place
 * of the name. So it can be a key, an object or a scene, which a block wants written in it. Round on(...) too, where the
 * loop may also count (for (let i = 1; i <= 5; i++)) or go over a list whose items are known, and where names can be put together: `b${i}`.
 * ast: a parsed program. consts: names that stand for a value; values: the constants and lists of work.mjs
 */
export function writeOut(ast, { fail, consts = new Set(), values = {} }) {
    const fixed = (n) => n && (n.type === 'Literal' || (n.type === 'UnaryExpression' && n.argument.type === 'Literal') || (n.type === 'Identifier' && consts.has(n.name)));
    const swap = (body, put) => visit(body, (m, parent) => {
        if (m.type !== 'Identifier' || !put.has(m.name) || (parent?.type === 'MemberExpression' && parent.property === m && !parent.computed) || (parent?.type === 'CallExpression' && parent.callee === m)) return;
        become(m, put.get(m.name));
    });
    // 'abc': its letters
    const letters = (n) => (n?.type === 'Literal' && typeof n.value === 'string' ? [...n.value].map((c) => lit(c, n.loc)) : null);
    const itemsOf = (n) => {
        if (n.type !== 'ArrayExpression') return letters(n);
        const out = n.elements.map((e) => (e?.type === 'SpreadElement' ? letters(e.argument) : [e]));
        return out.every(Boolean) ? out.flat() : null;
    };
    const copiesOf = (n, left, items) => {
        const into = left.type === 'ArrayPattern' ? left.elements : [left];
        if (items.length > 120) { fail(n, `이 반복은 항목마다 펼쳐 쓰입니다: 항목 ${items.length}개는 너무 많습니다 (120개까지). 리스트에 담고 for (const v of L) 로 씁니다`); return []; }
        const e = leaves({ type: 'BlockStatement', body: bodyOf(n.body) });
        if (e.cont || e.brk) fail(n, '적어 놓은 항목을 도는 반복은 항목마다 펼쳐 쓰이므로 그 안에서 break 와 continue 를 쓸 수 없습니다: if 로 감쌉니다');
        return items.map((item) => {
            const given = left.type === 'ArrayPattern' ? item?.elements ?? [] : [item];
            const body = structuredClone(bodyOf(n.body)), first = [], put = new Map();
            into.forEach((id, i) => {
                if (id?.type !== 'Identifier') return;
                if (fixed(given[i])) put.set(id.name, given[i]); else first.push(letTo(id.name, given[i] ?? lit(0, n.loc), n.loc));
            });
            swap(body, put);
            return Object.assign(block([...first, ...body], n.loc), { written: true });
        });
    };
    const leftOf = (n) => (n.type === 'VariableDeclaration' ? n.declarations[0].id : n);

    // ---- the outermost place: what is known there, and its loops, which run while building
    const known = new Map(Object.entries(values));
    const told = (n) => {
        switch (n?.type) {
            case 'Literal': return n.value;
            case 'Identifier': { const v = known.get(n.name); return typeof v === 'object' ? undefined : v; }
            case 'UnaryExpression': { const v = told(n.argument); return n.operator === '-' && typeof v === 'number' ? -v : undefined; }
            case 'TemplateLiteral': { const parts = n.expressions.map(told); return parts.includes(undefined) ? undefined : n.quasis.map((q, i) => q.value.cooked + (i < parts.length ? parts[i] : '')).join(''); }
            case 'BinaryExpression': {
                const a = told(n.left), b = told(n.right);
                if (a === undefined || b === undefined) return undefined;
                switch (n.operator) { case '+': return a + b; case '-': return a - b; case '*': return a * b; case '/': return a / b; case '%': return a - b * Math.floor(a / b); }
            }
        }
        return undefined;
    };
    for (const st of ast.body) if (st.type === 'VariableDeclaration') for (const d of st.declarations) {
        if (d.id.type !== 'Identifier' || !d.init || Object.hasOwn(values, d.id.name)) continue;      // (a list of data is declared empty)
        const v = d.init.type === 'ArrayExpression' ? itemsOf(d.init)?.map(told) : st.kind === 'const' ? told(d.init) : undefined;
        if (v !== undefined && !(Array.isArray(v) && v.includes(undefined))) known.set(d.id.name, v);
    }
    // for (let i = 1; i <= 5; i++): 1 2 3 4 5
    const counted = (n) => {
        const d = n.init?.type === 'VariableDeclaration' && n.init.declarations.length === 1 ? n.init.declarations[0] : null, t = n.test, u = n.update, name = d?.id.name;
        if (!d || t?.type !== 'BinaryExpression' || t.left.name !== name || (u?.argument ?? u?.left)?.name !== name) return null;
        const to = told(t.right), step = u.type === 'UpdateExpression' ? (u.operator === '++' ? 1 : -1) : u.operator === '+=' ? told(u.right) : u.operator === '-=' ? -told(u.right) : NaN;
        const on = { '<': (i) => i < to, '<=': (i) => i <= to, '>': (i) => i > to, '>=': (i) => i >= to, '!=': (i) => i !== to, '!==': (i) => i !== to }[t.operator], out = [];
        if (!on || !step || ![told(d.init), to, step].every(Number.isFinite)) return null;
        for (let i = told(d.init); on(i) && out.length < 121; i += step) out.push(lit(i, n.loc));
        return out;
    };
    const outer = (st) => {
        if (st.type === 'BlockStatement' && st.written) {
            // (const id = `b${i}`: its value in the place of the name)
            for (let i = 0; i < st.body.length; i++) {
                const d = st.body[i];
                if (d.type !== 'VariableDeclaration' || d.kind !== 'const' || !d.declarations.every((x) => x.id.type === 'Identifier' && told(x.init) !== undefined)) continue;
                swap(st.body.slice(i + 1), new Map(d.declarations.map((x) => [x.id.name, lit(told(x.init), d.loc)])));
                st.body.splice(i--, 1);
            }
            return st.body.flatMap(outer);
        }
        const list = st.type === 'ForOfStatement' && st.right.type === 'Identifier' ? known.get(st.right.name) : null;
        const items = st.type === 'ForStatement' ? counted(st) : st.type !== 'ForOfStatement' ? null : Array.isArray(list) ? list.map((v) => lit(v, st.loc)) : itemsOf(st.right);
        return items ? copiesOf(st, leftOf(st.type === 'ForStatement' ? st.init : st.left), items).flatMap(outer) : [st];
    };
    ast.body = ast.body.flatMap(outer);
    for (const st of ast.body) {
        const c = st.type === 'ExpressionStatement' && st.expression.type === 'CallExpression' && st.expression.callee.name === 'on' ? st.expression : null;
        for (const a of c?.arguments.slice(0, 2) ?? []) {
            if (a.type === 'Identifier' && Array.isArray(known.get(a.name))) become(a, { type: 'ArrayExpression', elements: known.get(a.name).map((v) => lit(v, a.loc)) });
            for (const e of a.type === 'ArrayExpression' ? a.elements : [a]) if (e && e.type !== 'Literal' && told(e) !== undefined) become(e, lit(told(e)));
        }
    }

    // ---- inside functions
    visit(ast, (n) => {
        const items = n.type === 'ForOfStatement' ? itemsOf(n.right) : null;
        if (items) become(n, Object.assign(block(copiesOf(n, leftOf(n.left), items), n.loc), { written: true }));
        return undefined;       // (a loop like this inside it is written out next)
    });
    // `b${3}` is 'b3'
    (function join(n) {
        if (!n || typeof n !== 'object') return;
        for (const k in n) if (k !== 'loc' && n[k] && typeof n[k] === 'object') join(n[k]);
        const parts = n.type === 'TemplateLiteral' ? n.expressions : n.type === 'BinaryExpression' && n.operator === '+' && [n.left, n.right].some((x) => typeof x.value === 'string') ? [n.left, n.right] : null;
        if (parts?.every((x) => x.type === 'Literal' && /^(string|number)$/.test(typeof x.value))) { const value = told(n); become(n, { type: 'Literal', value, raw: JSON.stringify(value) }); }
    })(ast.body);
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
                    let body = seq(forever(s) ? withoutLastFrame(bodyOf(s.body)) : bodyOf(s.body), { ...cx, loop: true, skip: null, flagged: false });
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
