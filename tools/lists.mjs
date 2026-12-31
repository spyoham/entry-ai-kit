// What JavaScript does with whole lists and Entry has no block for: sorting, shuffling, copying, joining ...
// `SCORES.sort()` becomes a call of a function made for that list (정렬_SCORES), which goes behind the work's own
// code, and a start value like Array(200).fill(0) is worked out while building. Text in, text out: the lines of
// the source keep their numbers. Part of the Entry AI kit. Made by spyoham.
import { acorn } from './need.mjs';
import { visit } from './lower.mjs';

const loop = (l, body) => `    for (let i = 1; i <= ${l}.length; i++) { ${body} }\n`;
/** method -> [the start of the function's name, how many values it takes at most, its text] */
const METHODS = {
    shuffle: ['섞기', 0, (l, f) => `// 리스트 ${l}를 마구 섞기\nfunction ${f}() {\n    for (let i = ${l}.length; i > 1; i--) {\n        let j = rand(1, i);\n        let v = ${l}[i];\n        ${l}[i] = ${l}[j];\n        ${l}[j] = v;\n    }\n}\n`],
    reverse: ['뒤집기', 0, (l, f) => `// 리스트 ${l}를 거꾸로\nfunction ${f}() {\n    let n = ${l}.length;\n    for (let i = 1; i <= idiv(n, 2); i++) {\n        let v = ${l}[i];\n        ${l}[i] = ${l}[n + 1 - i];\n        ${l}[n + 1 - i] = v;\n    }\n}\n`],
    fill: ['채우기', 1, (l, f) => `// 리스트 ${l}의 모든 칸을 같은 값으로\nfunction ${f}(value) {\n${loop(l, `${l}[i] = value;`)}}\n`],
    sum: ['합', 0, (l, f) => `// 리스트 ${l}의 합\nfunction ${f}() {\n    let sum = 0;\n${loop(l, `sum += ${l}[i];`)}    return sum;\n}\n`],
    join: ['잇기', 1, (l, f) => `// 리스트 ${l}를 한 글로 잇기\nfunction ${f}(between) {\n    let all = '';\n${loop(l, `if (i > 1) { all = str(all, between); } all = str(all, ${l}[i]);`)}    return all;\n}\n`],
    max: ['큰값', 0, (l, f) => `// 리스트 ${l}에서 가장 큰 값 (비었으면 0)\nfunction ${f}() {\n    let best = 0;\n${loop(l, `if (i == 1 || ${l}[i] > best) { best = ${l}[i]; }`)}    return best;\n}\n`],
    min: ['작은값', 0, (l, f) => `// 리스트 ${l}에서 가장 작은 값 (비었으면 0)\nfunction ${f}() {\n    let best = 0;\n${loop(l, `if (i == 1 || ${l}[i] < best) { best = ${l}[i]; }`)}    return best;\n}\n`],
};
/** Shell's way of sorting. order: what is above 0 when a has to stand behind b */
const sorting = (l, f, a, b, order, about) => `// 리스트 ${l}를 차례대로 (${about})
function ${f}() {
    let n = ${l}.length;
    let gap = idiv(n, 2);
    while (gap > 0) {
        for (let i = gap + 1; i <= n; i++) {
            let ${b} = ${l}[i];
            let j = i;
            while (j > gap) {
                let ${a} = ${l}[j - gap];
                if (!(${order} > 0)) { break; }
                ${l}[j] = ${a};
                j -= gap;
            }
            ${l}[j] = ${b};
        }
        if (gap == 2) { gap = 1; } else { gap = idiv(gap * 5, 11); }
    }
}
`;

/**
 * src: the source. data: the lists that it does not declare (data of work.mjs). consts: name -> value.
 * -> { src, chunks: [text of a function], names: of those functions }
 */
export function expandLists(src, { data = {}, consts = {} } = {}) {
    const ast = acorn.parse(src, { ecmaVersion: 2022, sourceType: 'script' });
    const isText = (v) => typeof v === 'string' && Number.isNaN(Number(v));
    const names = new Set(Object.keys(data)), texts = new Set(Object.keys(data).filter((l) => data[l].some(isText))), known = { ...consts }, edits = [], made = new Map();
    const text = (n) => src.slice(n.start, n.end);
    const put = (from, to, s) => edits.push([from, to, s + '\n'.repeat(Math.max(0, src.slice(from, to).split('\n').length - s.split('\n').length))]);
    /** works a start value out as JavaScript does; undefined when it cannot be known now */
    const work = (n) => { try { return new Function(...Object.keys(known), `"use strict"; return (${text(n)});`)(...Object.values(known)); } catch { return undefined; } };
    const plain = (n) => n && (n.type === 'Literal' || (n.type === 'UnaryExpression' && n.argument.type === 'Literal') || n.type === 'Identifier');
    for (const st of ast.body) if (st.type === 'VariableDeclaration') for (const d of st.declarations) {
        if (d.id.type !== 'Identifier' || !d.init) continue;
        if (d.init.type === 'ArrayExpression' && d.init.elements.every(plain)) { names.add(d.id.name); if (d.init.elements.some((e) => isText(e.value))) texts.add(d.id.name); continue; }
        if (/^(ArrayExpression|CallExpression|NewExpression)$/.test(d.init.type)) {
            const v = work(d.init);
            if (Array.isArray(v)) {
                names.add(d.id.name);
                if (v.some(isText)) texts.add(d.id.name);
                // (a list in a list stays as it is: the compiler says what to do instead)
                if (!v.some((x) => x && typeof x === 'object')) put(d.init.start, d.init.end, '[' + Array.from(v, (x) => JSON.stringify(typeof x === 'boolean' ? Number(x) : x ?? 0)).join(', ') + ']');
                continue;
            }
        }
        if (st.kind === 'const') { const v = work(d.init); if (typeof v === 'number' || typeof v === 'string') known[d.id.name] = v; }
    }

    const make = (base, l, build) => {
        let f = `${base}_${l}`;
        for (let i = 2; made.has(f) && made.get(f) !== build(f); i++) f = `${base}_${l}${i}`;
        made.set(f, build(f));
        return f;
    };
    const isList = (n) => n?.type === 'Identifier' && names.has(n.name);
    const isArray = (n) => /^(Call|New)Expression$/.test(n?.type) && n.callee.type === 'Identifier' && n.callee.name === 'Array' && n.arguments.length === 1;
    visit(ast, (n) => {
        // L = something whole
        if (n.type === 'AssignmentExpression' && n.operator === '=' && isList(n.left)) {
            const l = n.left.name, r = n.right, call = r.type === 'CallExpression' && r.callee.type === 'MemberExpression' ? r.callee : null;
            const from = r.type === 'ArrayExpression' && r.elements.length === 1 && r.elements[0]?.type === 'SpreadElement' ? r.elements[0].argument : call?.property.name === 'slice' && !r.arguments.length ? call.object : null;
            if (isList(from) && from.name !== l) {
                const f = make('베끼기', l, (g) => `// 리스트 ${from.name}를 ${l}에 그대로 옮겨 적기\nfunction ${g}() {\n    ${l} = [];\n${loop(from.name, `${l}.push(${from.name}[i]);`)}}\n`);
                put(n.start, n.end, `${f}()`);
                return false;
            }
            if (call?.property.name === 'fill' && isArray(call.object) && r.arguments.length === 1) {
                const f = make('새로', l, (g) => `// 리스트 ${l}를 비우고 같은 값 count개로 채우기\nfunction ${g}(count, value) {\n    ${l} = [];\n    for (let i = 0; i < count; i++) { ${l}.push(value); }\n}\n`);
                const count = call.object.arguments[0], value = r.arguments[0];
                put(n.start, count.start, `${f}(`);
                put(count.end, value.start, ', ');
                put(value.end, n.end, ')');
                return undefined;
            }
            // Array.from({ length: n }, (_, i) => ...)
            const [shape, each] = call?.object.name === 'Array' && call.property.name === 'from' ? r.arguments : [];
            const length = shape?.type === 'ObjectExpression' ? shape.properties.find((p) => p.key?.name === 'length')?.value : null;
            if (length && each?.type === 'ArrowFunctionExpression' && each.body.type !== 'BlockStatement') {
                const i = each.params[1]?.name ?? 'i';
                const f = make('새로', l, (g) => `// 리스트 ${l}를 비우고 새로 채우기\nfunction ${g}(count) {\n    ${l} = [];\n    for (let ${i} = 0; ${i} < count; ${i}++) { ${l}.push(${text(each.body)}); }\n}\n`);
                put(n.start, n.end, `${f}(${text(length)})`);
                return false;
            }
        }
        if (n.type !== 'CallExpression') return undefined;
        // Math.max(...L)
        if (n.callee.type === 'MemberExpression' && n.callee.object.name === 'Math' && /^(max|min)$/.test(n.callee.property.name)) {
            const [base, , build] = METHODS[n.callee.property.name];
            for (const a of n.arguments) if (a.type === 'SpreadElement' && isList(a.argument)) put(a.start, a.end, make(base, a.argument.name, (g) => build(a.argument.name, g)) + '()');
            return undefined;
        }
        if (n.callee.type !== 'MemberExpression' || n.callee.computed || !isList(n.callee.object)) return undefined;
        const l = n.callee.object.name, m = n.callee.property.name;
        if (m === 'sort') {
            const by = n.arguments[0];
            const good = !by || (by.type === 'ArrowFunctionExpression' && by.params.length === 2 && by.params.every((p) => p.type === 'Identifier') && by.body.type !== 'BlockStatement');
            if (!good || (!by && texts.has(l))) return undefined;        // (the compiler tells)
            const [a, b] = by ? by.params.map((p) => p.name) : ['a', 'b'], order = by ? `(${text(by.body)})` : '(a - b)';
            const f = make('정렬', l, (g) => sorting(l, g, a, b, order.replace(/\s*\n\s*/g, ' '), !by || /^\(a - b\)$/.test(order) ? '작은 것부터' : /^\(b - a\)$/.test(order) ? '큰 것부터' : `${a}, ${b} 가운데 ${order} 가 0보다 크면 ${b}가 먼저`));
            put(n.start, n.end, `${f}()`);
            return false;
        }
        if (Object.hasOwn(METHODS, m) && n.arguments.length <= METHODS[m][1]) {
            const [base, , build] = METHODS[m];
            const f = make(base, l, (g) => build(l, g));
            put(n.callee.start, n.callee.end, f);
            if (m === 'join' && !n.arguments.length) put(n.end - 1, n.end, "',')");
            if (m === 'fill' && !n.arguments.length) put(n.end - 1, n.end, '0)');
        }
        return undefined;
    });
    for (const [from, to, s] of edits.sort((a, b) => b[0] - a[0] || b[1] - a[1])) src = src.slice(0, from) + s + src.slice(to);
    return { src, chunks: [...made.values()], names: [...made.keys()] };
}
