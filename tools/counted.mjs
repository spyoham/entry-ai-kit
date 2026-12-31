// for (let i = 1; i <= n; i++) as Entry's "repeat n times": Entry looks up the number of rounds instead of comparing a
// variable every round (a sixth faster), and a counter that nobody reads is left out (twice as fast, and easier to read).
// Only where it is the same thing: the counter is a whole number that nothing else changes, and the end stays where it is
// while the loop runs. Syntax tree in, syntax tree out, after lower.mjs. Part of the Entry AI kit. Made by spyoham.
import { visit, bodyOf, forever, isNext } from './lower.mjs';
import { WAITS } from './builtins.mjs';

const READS = /^(includes|indexOf|join|sum|max|min|at|slice)$/;          // what a list is asked without changing it
const WHOLE = new Set(['idiv', 'strlen', 'indexOf', 'countOf', 'sign', 'trunc', 'gcd', 'lcm', 'costumeIndex', 'dateYear', 'dateMonth', 'dateDay', 'dateHour', 'dateMin', 'dateSec', 'key', 'mouseDown', 'touching']);
const IF_ALL = new Set(['mod', 'clamp', 'rand', 'sqr', 'abs', 'max', 'min']);           // whole numbers of whole numbers
const at = (node, loc) => { node.loc = loc; return node; };

/** ast: a program after lower(). consts: { name: value }. lists: the names of its lists. data: what is put into lists later. loose: variables others set too. skip(function): leave it alone */
export function countLoops(ast, { consts = {}, lists = new Set(), data = {}, loose = [], skip = () => false } = {}) {
    const isOn = (st) => st.type === 'ExpressionStatement' && st.expression.type === 'CallExpression' && st.expression.callee.name === 'on' && /Function/.test(st.expression.arguments[2]?.type ?? '');
    const scopes = [], byName = new Map(), names = new Set();
    visit(ast, (n) => { if (n.type === 'Identifier') names.add(n.name); });
    for (const st of ast.body) {
        const node = st.type === 'FunctionDeclaration' ? st : isOn(st) ? st.expression.arguments[2] : null;
        if (!node) continue;
        const own = new Set(node.params.map((p) => p.name));
        visit(node.body, (n) => { if (n.type === 'VariableDeclaration') for (const d of n.declarations) own.add(d.id.name); });
        const s = { node, own, id: st.type === 'FunctionDeclaration' ? st.id.name : `on${scopes.length}`, params: node.params.map((p) => p.name), handler: node !== st };
        scopes.push(s);
        if (!s.handler) byName.set(s.id, s);
    }

    // ---- what a piece of code changes: { own names, names outside, waits (others may run meanwhile) }
    const effects = (nodes, scope) => {
        const own = new Set(), out = new Set(), calls = new Set();
        let waits = false;
        const put = (n) => { const name = n?.type === 'MemberExpression' ? n.object.name : n?.name; if (name) (scope.own.has(name) ? own : out).add(name); };
        visit(nodes, (n) => {
            if (n.type === 'AssignmentExpression') put(n.left);
            else if (n.type === 'UpdateExpression') put(n.argument);
            else if (n.type === 'VariableDeclaration') for (const d of n.declarations) put(d.id);
            else if (n.type === 'ForStatement' && forever(n)) waits = true;
            else if (n.type === 'CallExpression') {
                const c = n.callee;
                if (c.type === 'MemberExpression') { if (lists.has(c.object.name) && !READS.test(c.property.name)) out.add(c.object.name); } else if (byName.has(c.name)) calls.add(c.name); else if (WAITS.has(c.name) || c.name === 'block') waits = true;
            }
        });
        return { own, out, calls, waits };
    };
    const whole = new Map([...byName].map(([k, s]) => [k, effects(s.node.body, s)]));
    for (let again = true; again;) {
        again = false;
        for (const e of whole.values()) for (const c of e.calls) {
            const f = whole.get(c);
            if (f.waits && !e.waits) { e.waits = true; again = true; }
            for (const n of f.out) if (!e.out.has(n)) { e.out.add(n); again = true; }
        }
    }
    const changes = (nodes, scope) => {
        const e = effects(nodes, scope);
        for (const c of e.calls) { const f = whole.get(c); if (f.waits) e.waits = true; for (const n of f.out) e.out.add(n); }
        return e;
    };

    // ---- numbers that are known here
    const known = (n) => {
        if (n.type === 'Literal') return typeof n.value === 'number' ? n.value : undefined;
        if (n.type === 'Identifier') return typeof consts[n.name] === 'number' ? consts[n.name] : undefined;
        if (n.type === 'UnaryExpression' && n.operator === '-') { const v = known(n.argument); return v === undefined ? v : -v; }
        if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && n.callee.object.name === 'Math' && /^(floor|ceil|round|min|max|abs)$/.test(n.callee.property.name)) { const v = n.arguments.map(known); return v.includes(undefined) ? undefined : Math[n.callee.property.name](...v); }
        if (n.type !== 'BinaryExpression') return undefined;
        const a = known(n.left), b = known(n.right);
        if (a === undefined || b === undefined) return undefined;
        switch (n.operator) { case '+': return a + b; case '-': return a - b; case '*': return a * b; case '/': return a / b; case '%': return a - b * Math.floor(a / b); }
        return undefined;
    };

    // ---- which variables only ever hold whole numbers: all do, until something else is put into one
    const broken = new Set([...loose, ...Object.entries(data).filter(([, v]) => Array.isArray(v) && !v.every(Number.isInteger)).map(([n]) => n + '[]')]);
    const keyOf = (name, scope) => (scope.own.has(name) ? `${scope.id}:${name}` : name);
    const isWhole = (n, scope) => {
        const go = (x) => isWhole(x, scope), v = known(n);
        if (v !== undefined) return Number.isInteger(v);
        switch (n.type) {
            case 'Literal': return typeof n.value === 'boolean';
            case 'Identifier': return !Object.hasOwn(consts, n.name) && !broken.has(keyOf(n.name, scope));
            case 'UnaryExpression': return n.operator === '!' || go(n.argument);
            case 'BinaryExpression': return /^([=!]==?|[<>]=?)$/.test(n.operator) || (/^[-+*%]$/.test(n.operator) && go(n.left) && go(n.right));
            case 'LogicalExpression': return go(n.left) && go(n.right);
            case 'ConditionalExpression': return go(n.consequent) && go(n.alternate);
            case 'MemberExpression': return n.computed ? !broken.has(`${n.object.name}[]`) : n.property.name === 'length';
            case 'CallExpression': {
                const c = n.callee, name = c.type === 'MemberExpression' ? c.property.name : c.name;
                if (c.type === 'MemberExpression' && c.object.name !== 'Math') return /^(indexOf|includes)$/.test(name) || (/^(pop|shift|at|max|min|sum)$/.test(name) && !broken.has(`${c.object.name}[]`));
                if (c.type !== 'MemberExpression' && byName.has(name)) return !broken.has(`${name}@`);
                if (c.type === 'MemberExpression' && /^(floor|ceil|round|trunc|sign)$/.test(name)) return true;
                return (c.type !== 'MemberExpression' && WHOLE.has(name)) || (IF_ALL.has(name) && n.arguments.every(go));
            }
        }
        return false;
    };
    for (const st of ast.body) if (st.type === 'VariableDeclaration') for (const d of st.declarations) {
        if (d.init?.type === 'ArrayExpression') { if (!d.init.elements.every((e) => e && Number.isInteger(known(e)))) broken.add(`${d.id.name}[]`); } else if (d.init && !Number.isInteger(known(d.init)) && typeof d.init.value !== 'boolean') broken.add(d.id.name);
    }
    for (let size = -1; size !== broken.size;) {
        size = broken.size;
        for (const s of scopes) visit(s.node.body, (n) => {
            const put = (key, ok) => { if (!ok) broken.add(key); };
            if (n.type === 'VariableDeclaration') for (const d of n.declarations) put(keyOf(d.id.name, s), !d.init || isWhole(d.init, s));
            else if (n.type === 'AssignmentExpression') {
                const t = n.left, right = n.right.type === 'ArrayExpression' ? n.right.elements.every((e) => e && e.type !== 'SpreadElement' && isWhole(e, s)) : isWhole(n.right, s);
                if (t.type === 'MemberExpression') put(`${t.object.name}[]`, right && n.operator !== '/=' && n.operator !== '**='); else if (lists.has(t.name)) put(`${t.name}[]`, right); else put(keyOf(t.name, s), right && n.operator !== '/=' && n.operator !== '**=');
            } else if (n.type === 'CallExpression') {
                const c = n.callee;
                if (c.type === 'MemberExpression' && lists.has(c.object.name)) { const given = c.property.name === 'insertAt' ? n.arguments.slice(1) : c.property.name === 'removeAt' ? [] : n.arguments; put(`${c.object.name}[]`, READS.test(c.property.name) || given.every((a) => a.type !== 'SpreadElement' && isWhole(a, s))); } else if (byName.has(c.name)) byName.get(c.name).params.forEach((p, i) => put(`${c.name}:${p}`, !n.arguments[i] || isWhole(n.arguments[i], s)));
            } else if (n.type === 'ReturnStatement' && n.argument && !s.handler) put(`${s.id}@`, isWhole(n.argument, s));
        });
    }

    // ---- the end of a loop: the same whenever it is looked at?
    const still = (n, scope, e) => {
        const go = (x) => still(x, scope, e);
        if (known(n) !== undefined) return true;
        switch (n.type) {
            case 'Identifier': return scope.own.has(n.name) ? !e.own.has(n.name) : !lists.has(n.name) && !e.waits && !e.out.has(n.name);
            case 'UnaryExpression': return n.operator === '-' && go(n.argument);
            case 'BinaryExpression': return /^[-+*/%]$/.test(n.operator) && go(n.left) && go(n.right);
            case 'MemberExpression': return lists.has(n.object.name) && !e.waits && !e.out.has(n.object.name) && (n.computed ? go(n.property) : n.property.name === 'length');
            case 'CallExpression': return (n.callee.type === 'MemberExpression' ? n.callee.object.name === 'Math' && /^(floor|ceil|round|abs|sqrt|min|max)$/.test(n.callee.property.name) : /^(idiv|mod|sqr|strlen)$/.test(n.callee.name) && !byName.has(n.callee.name)) && n.arguments.every(go);
        }
        return false;
    };

    // ---- sums: { terms: [[1 or -1, node]], c }
    const sum = (n, sign = 1, out = { terms: [], c: 0 }) => {
        const v = known(n);
        if (v !== undefined) out.c += sign * v;
        else if (n.type === 'BinaryExpression' && /^[-+]$/.test(n.operator)) { sum(n.left, sign, out); sum(n.right, n.operator === '-' ? -sign : sign, out); } else if (n.type === 'UnaryExpression' && n.operator === '-') sum(n.argument, -sign, out); else out.terms.push([sign, n]);
        return out;
    };
    const lit = (value, loc) => (value < 0 ? at({ type: 'UnaryExpression', operator: '-', prefix: true, argument: lit(-value, loc) }, loc) : at({ type: 'Literal', value, raw: String(value) }, loc));
    const bin = (left, operator, right, loc) => at({ type: 'BinaryExpression', operator, left, right }, loc);
    const written = ({ terms, c }, loc) => {
        const all = [...terms].sort((a, b) => b[0] - a[0]);
        if (!all.length) return lit(c, loc);
        const begins = all[0][0] < 0, rest = begins ? 0 : c;           // (5 - n: the number comes first)
        let node = begins ? lit(c, loc) : structuredClone(all.shift()[1]);
        for (const [s, t] of all) node = bin(node, s < 0 ? '-' : '+', structuredClone(t), loc);
        return rest ? bin(node, rest < 0 ? '-' : '+', lit(Math.abs(rest), loc), loc) : node;
    };
    const fresh = (base) => { let name = base; for (let i = 2; names.has(name) || lists.has(name); i++) name = base + i; names.add(name); return name; };
    const plain = (n) => n.type === 'Literal' || n.type === 'Identifier' || (n.type === 'MemberExpression' && !n.computed);

    /** the statements in place of a loop, or null when it stays as it is */
    function counted(s, scope) {
        const { loc, test, update: u } = s;
        if (forever(s) || !s.init || test?.type !== 'BinaryExpression' || !/^[<>]=?$/.test(test.operator) || !u) return null;
        // the counter, where it begins, and by how much it goes on
        const declared = s.init.type === 'VariableDeclaration', name = (u.argument ?? u.left)?.name;
        const first = declared ? s.init.declarations.find((d) => d.id.name === name)?.init : s.init.type === 'AssignmentExpression' && s.init.operator === '=' && s.init.left.name === name ? s.init.right : null;
        if (!name || !first) return null;
        const by = u.type === 'UpdateExpression' ? (u.operator === '++' ? 1 : -1) : u.operator === '+=' ? known(u.right) : u.operator === '-=' ? -known(u.right)
            : u.operator === '=' && u.right.type === 'BinaryExpression' && u.right.left.name === name ? { '+': 1, '-': -1 }[u.right.operator] * known(u.right.right) : NaN;
        if (!Number.isInteger(by) || !by) return null;
        const mine = test.left.name === name, limit = mine ? test.right : test.left;
        if (!mine && test.right.name !== name) return null;
        const op = mine ? test.operator : { '<': '>', '<=': '>=', '>': '<', '>=': '<=' }[test.operator], up = by > 0, strict = op.length === 1;
        if (up !== (op[0] === '<')) return null;                                    // (runs away, or never runs)
        let used = !declared, itself = false;
        visit([limit, first], (n) => { if (n.type === 'Identifier' && n.name === name) itself = true; });
        visit(s.body, (n, parent) => { if (n.type === 'Identifier' && n.name === name && !(parent?.type === 'MemberExpression' && parent.property === n && !parent.computed)) used = true; });
        if (itself || !isWhole(first, scope)) return null;
        const e = changes(s.body, scope);
        // (the counter itself: only the loop goes on with it)
        if (scope.own.has(name) ? e.own.has(name) : e.waits || e.out.has(name)) return null;
        if (!still(limit, scope, e)) return null;
        const small = (n) => plain(n) || (n.type === 'BinaryExpression' && plain(n.left) && plain(n.right));
        const begin = known(first) !== undefined || (still(first, scope, e) && (!used || small(first))) ? structuredClone(first) : used ? at({ type: 'Identifier', name }, loc) : null;
        if (!begin) return null;
        // the rounds: (end - begin + step) / step. Entry leaves out what is behind the decimal point by itself, so an end that
        // may have something there is made whole first (from 1 to n: n is the number of rounds as it is)
        const step = Math.abs(by), one = up ? 1 : -1, rounds = known(begin) === 1 && up && !strict && step === 1;
        const cut = { type: 'MemberExpression', object: at({ type: 'Identifier', name: 'Math' }, loc), property: at({ type: 'Identifier', name: up !== strict ? 'floor' : 'ceil' }, loc), computed: false };
        const to = isWhole(limit, scope) ? limit : at({ type: 'CallExpression', callee: at(cut, loc), arguments: [structuredClone(limit)], optional: false }, loc);
        const t = sum(begin, -one, sum(rounds ? limit : to, one));
        t.c += strict ? step - 1 : step;
        const count = !t.terms.length ? lit(Math.floor(t.c / step), loc) : rounds ? structuredClone(limit) : step === 1 ? written(t, loc) : bin(written(t, loc), '/', lit(step, loc), loc);
        if (!t.terms.length && t.c < step) return declared ? [] : [at({ type: 'ExpressionStatement', expression: s.init }, loc)];        // (never runs)
        // is it surely not below 0? "repeat -1 times" stops the work
        const sure = count.type === 'Literal' || (t.c >= 0 && t.terms.length === 1 && t.terms[0][0] > 0 && t.terms[0][1].type === 'MemberExpression' && !t.terms[0][1].computed);
        const out = [], more = scope.handler && small(count);
        const init = declared ? { ...s.init, declarations: used ? s.init.declarations : s.init.declarations.filter((d) => d.id.name !== name) } : at({ type: 'ExpressionStatement', expression: s.init }, loc);
        if (!declared || init.declarations.length) out.push(init);
        let times = count, kept = false;
        const inside = [];
        // (Entry works the number out anew every round, and throws it away: anything longer is worked out once)
        if (!plain(count) && !more) { const n = fresh('횟수'); kept = true; out.push(at({ type: 'VariableDeclaration', kind: 'let', declarations: [at({ type: 'VariableDeclarator', id: at({ type: 'Identifier', name: n }, loc), init: count }, loc)] }, loc)); scope.own.add(n); times = at({ type: 'Identifier', name: n }, loc); }
        const list = bodyOf(s.body).slice(), last = isNext(list.at(-1)) ? [list.pop()] : [];
        if (used) list.push(at({ type: 'ExpressionStatement', expression: u }, loc));
        inside.push(at({ type: 'ForOfStatement', await: false, left: at({ type: 'VariableDeclaration', kind: 'const', declarations: [at({ type: 'VariableDeclarator', id: at({ type: 'Identifier', name: '_' }, loc), init: null }, loc)] }, loc),
            right: at({ type: 'CallExpression', callee: at({ type: 'Identifier', name: 'rep' }, loc), arguments: [times], optional: false }, loc), body: at({ type: 'BlockStatement', body: [...list, ...last] }, loc) }, loc));
        if (sure) return [...out, ...inside];
        const cond = kept ? bin(structuredClone(times), '>', lit(0, loc), loc) : known(begin) !== undefined ? bin(structuredClone(limit), { '<': '>', '<=': '>=', '>': '<', '>=': '<=' }[op], begin, loc) : bin(begin, op, structuredClone(limit), loc);
        return [...out, at({ type: 'IfStatement', test: cond, consequent: at({ type: 'BlockStatement', body: inside }, loc), alternate: null }, loc)];
    }
    // the inner loops first
    for (const scope of scopes) if (!skip(scope.node)) (function go(n) {
        if (!n || typeof n !== 'object') return;
        for (const k in n) if (k !== 'loc' && n[k] && typeof n[k] === 'object') go(n[k]);
        if (n.type !== 'ForStatement') return;
        const body = counted(n, scope);
        if (!body) return;
        const { loc } = n;
        for (const k of Object.keys(n)) delete n[k];
        Object.assign(n, { type: 'BlockStatement', body, loc });
    })(scope.node.body);
    return ast;
}
