// key(KEYS[i]), x(who), scene(next): Entry's blocks take such a name from a list and cannot be given one that is
// worked out. A call like that becomes a call of a small function that goes through the names it can be:
//   function 눌렸나(이름) { let v = 0; if (이름 == 'z' && key('z')) { v = 1; } ... return v; }
// Part of the Entry AI kit. Made by spyoham.
import { acorn } from './need.mjs';
import { visit } from './lower.mjs';
import { KEYS } from './builtins.mjs';

/** every text of a program: those in its code (not what on('start', 'id', …) begins with) and those in its data */
export function textsOf(ast, data = {}) {
    const out = new Set(), heads = new Set();
    visit(ast, (n) => { if (n.type === 'CallExpression' && n.callee.name === 'on') visit(n.arguments.slice(0, 2), (x) => { heads.add(x); }); });
    visit(ast, (n) => { if (heads.has(n)) return; if (n.type === 'Literal' && typeof n.value === 'string') out.add(n.value); if (n.type === 'TemplateElement' && n.value.cooked) out.add(n.value.cooked); });
    (function walk(v) { if (typeof v === 'string') out.add(v); else if (v && typeof v === 'object') Object.values(v).forEach(walk); })(data);
    out.delete('');
    return out;
}

/** a text put together: its pieces, null for what is not known before the work runs. `적${n}` -> ['적', null] */
function pieces(n) {
    if (n?.type === 'Literal') return [String(n.value)];
    if (n?.type === 'TemplateLiteral') return n.quasis.flatMap((q, i) => [...(q.value.cooked ? [q.value.cooked] : []), ...(n.expressions[i] ? pieces(n.expressions[i]) : [])]);
    if (n?.type === 'BinaryExpression' && n.operator === '+') return [...pieces(n.left), ...pieces(n.right)];
    if (n?.type === 'CallExpression' && n.callee.name === 'str') return n.arguments.flatMap(pieces);
    return [null];
}

/** the names (of all there are) that node can become: those that fit its fixed pieces, or else those the program's texts hold. [] when nothing tells */
export function namesFor(node, all, texts) {
    const p = pieces(node);
    if (p.some((x) => x !== null)) {
        const r = new RegExp(`^${p.map((x) => (x === null ? '(.+)' : x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('')}$`, 'su');
        return all.filter((n) => r.test(n));
    }
    return all.filter((n) => texts.has(n));
}

/**
 * write('score', text) from anywhere. In Entry only the scripts of a text box can write it: so the text goes into a variable, and
 * a script of that box writes what has changed. In a script of the box itself it is write(text). ast is changed in place.
 * boxes: { id: the text it begins with }
 */
export function writeTo(ast, boxes, { fail }) {
    const own = new Set(ast.body.filter((s) => s.type === 'FunctionDeclaration').map((s) => s.id.name)), used = new Set(), asked = new Map();
    if (own.has('write')) return;
    visit(ast, (n) => { if (n.type === 'Identifier') used.add(n.name); });
    for (const st of ast.body) {
        const call = st.type === 'ExpressionStatement' && st.expression.type === 'CallExpression' && st.expression.callee.name === 'on' ? st.expression : null, who = call?.arguments[1];
        const ids = who ? (who.type === 'ArrayExpression' ? who.elements : [who]).map((x) => x?.value) : [];
        visit(st, (n) => {
            if (n.type !== 'CallExpression' || n.callee.name !== 'write' || n.arguments.length !== 2) return;
            const [to, text] = n.arguments, id = to.type === 'Literal' ? to.value : null;
            if (!Object.hasOwn(boxes, id ?? '')) { n.arguments.shift(); if (id !== null) fail(n, `write('${id}', …): '${id}' 은(는) 글상자가 아닙니다${Object.keys(boxes).length ? ` (글상자: ${Object.keys(boxes).slice(0, 12).join(', ')})` : ''}`); return; }
            if (ids.length === 1 && ids[0] === id) { n.arguments.shift(); return; }
            if (!asked.has(id)) { let name = id + '_글'; while (used.has(name)) name += '_'; used.add(name); asked.set(id, { name, loc: n.loc }); }
            const { loc } = n, { name } = asked.get(id);
            delete n.callee;
            delete n.arguments;
            Object.assign(n, { type: 'AssignmentExpression', operator: '=', left: { type: 'Identifier', name, loc }, right: text });
        });
    }
    for (const [id, { name, loc }] of asked) {
        const made = acorn.parse(`let ${name} = ${JSON.stringify(boxes[id])};
on(['start', 'scene'], '${id}', function () { let was = ${JSON.stringify(boxes[id])}; for (;;) { if (${name} != was) { was = ${name}; write(was); } } });`, { ecmaVersion: 2022, sourceType: 'script', locations: true }).body;
        visit(made, (x) => { x.loc = loc; });
        for (const s of made) s.loc = loc;
        ast.body.unshift(made[0]);
        ast.body.push(made[1]);
    }
}

/** hero$vy = 3 without a let hero$vy: a value of that object, 0 at first */
export function ownValues(ast, objects) {
    const known = new Set(), set = new Map();
    for (const s of ast.body) if (s.type === 'VariableDeclaration') for (const d of s.declarations) known.add(d.id.name);
    visit(ast, (n) => { const to = n.type === 'AssignmentExpression' ? n.left : n.type === 'UpdateExpression' ? n.argument : null; if (to?.type === 'Identifier' && to.name.includes('$') && objects.includes(to.name.split('$')[0])) set.set(to.name, set.get(to.name) ?? to.loc); });
    for (const [name, loc] of set) {
        if (known.has(name)) continue;
        const [s] = acorn.parse(`let ${name} = 0;`, { ecmaVersion: 2022, sourceType: 'script', locations: true }).body;
        visit(s, (x) => { x.loc = loc; });
        s.loc = loc;
        ast.body.unshift(s);
    }
}

const VALUES = { key: '눌렸나', x: 'x좌표', y: 'y좌표', rotation: '방향값', direction: '이동방향값', size: '크기값', costumeIndex: '모양번호', costumeName: '모양이름', textOf: '글읽기', touching: '닿았나', distanceTo: '거리값' };
const COMMANDS = { gotoObject: '거기로가기', lookAt: '거기보기', scene: '장면으로', broadcast: '신호보내기', cloneOf: '복제하기' };
/** the same for the text box that write('a' + i, text) writes */
const WRITES = '글상자에쓰기';
const SPOTS = { touching: ['mouse', 'wall', 'wall_up', 'wall_down', 'wall_left', 'wall_right'], distanceTo: ['mouse'], gotoObject: ['mouse'], lookAt: ['mouse'] };
/** colours that are worked out have a block of their own */
const HEX = { textColor: 'textColorHex', penColor: 'penColorHex', fillColor: 'fillColorHex' };
const ALL_KEYS = [...Object.keys(KEYS), ...'abcdefghijklmnopqrstuvwxyz0123456789'];

/**
 * Changes the calls of ast in place and adds the functions they need. consts: Set of names that stand for a value;
 * objects: ids, boxes: those of text boxes, scenes: names, data: what work.mjs gives (its texts can be names too)
 */
export function openNames(ast, { consts, objects, scenes, data, boxes = [] }) {
    const own = new Set(ast.body.filter((s) => s.type === 'FunctionDeclaration').map((s) => s.id.name)), used = new Set();
    const fixed = (n) => n.type === 'Literal' || (n.type === 'UnaryExpression' && fixed(n.argument)) || (n.type === 'Identifier' && consts.has(n.name)) || (n.type === 'BinaryExpression' && fixed(n.left) && fixed(n.right));
    const calls = [];
    visit(ast, (n) => {
        if (n.type === 'Identifier') used.add(n.name);
        // (a text in ` ` with nothing worked out in it is an ordinary one)
        if (n.type === 'TemplateLiteral' && !n.expressions.length) { const value = n.quasis[0].value.cooked; delete n.quasis; delete n.expressions; Object.assign(n, { type: 'Literal', value, raw: JSON.stringify(value) }); }
        if (n.type === 'CallExpression' && n.callee.type === 'Identifier' && !own.has(n.callee.name) && n.arguments[0]) calls.push(n);
    });
    // id -> how many values its clones take
    const clones = new Map();
    visit(ast, (n) => {
        if (n.type !== 'CallExpression' || n.callee.name !== 'on' || n.arguments[0]?.value !== 'clone') return;
        for (const o of n.arguments[1]?.type === 'ArrayExpression' ? n.arguments[1].elements : [n.arguments[1]]) if (o) clones.set(o.value, Math.max(clones.get(o.value) ?? 0, n.arguments[2]?.params?.length ?? 0));
    });
    let texts = null, messages = null;
    const made = new Map();
    for (const n of calls) {
        const name = n.callee.name, arg = n.arguments[0], writes = name === 'write' && n.arguments.length === 2;
        if (!(Object.hasOwn(VALUES, name) || Object.hasOwn(COMMANDS, name) || Object.hasOwn(HEX, name) || writes) || fixed(arg)) continue;
        if (Object.hasOwn(HEX, name)) { n.callee.name = HEX[name]; continue; }
        texts ??= textsOf(ast, data);
        let can;
        if (name === 'key') {
            can = namesFor(arg, ALL_KEYS, texts);
            // charAt('zsxdc', i): its letters
            let apart = false;
            visit(arg, (x) => { if (x.type === 'CallExpression' && /^(charAt|substr)$/.test(x.callee.name)) apart = true; });
            if (apart) can = [...new Set([...can, ...[...texts].filter((t) => /^[a-z0-9]{2,}$/.test(t)).flatMap((t) => [...t])])];
        } else if (name === 'scene') can = scenes;
        else if (name === 'broadcast') {
            if (!messages) { messages = new Set(); visit(ast, (x) => { if (x.type === 'CallExpression' && x.callee.name === 'on') visit([x.arguments[0]], (h) => { if (h.type === 'Literal' && String(h.value).startsWith('msg:')) messages.add(h.value.slice(4)); }); }); }
            can = [...messages];
        }
        else if (writes) { can = namesFor(arg, boxes, texts); if (!can.length && boxes.length <= 40) can = boxes; }
        else {
            const mine = name === 'cloneOf' ? objects.filter((o) => clones.get(o) === n.arguments.length - 1) : objects, all = [...mine, ...(SPOTS[name] ?? [])];
            can = namesFor(arg, all, texts);
            if (!can.length && mine.length <= 40) can = mine;
        }
        if (!can.length || can.length > 120) continue;               // (the compiler tells what is wrong with it)
        const many = n.arguments.length, id = `${name} ${many}`;
        let f = made.get(id);
        if (!f) {
            let as = writes ? WRITES : VALUES[name] ?? COMMANDS[name] + (many > 1 ? many - 1 : '');
            while (used.has(as)) as += '_';
            used.add(as);
            made.set(id, f = { as, name, more: Array.from({ length: many - 1 }, (_, i) => `값${i + 1}`), can: new Set(), loc: n.loc });
        }
        for (const c of can) f.can.add(c);
        n.callee.name = f.as;
    }
    for (const { as, name, more, can, loc } of made.values()) {
        const text = (s) => JSON.stringify(s), use = (c) => `${name}(${[text(c), ...more].join(', ')})`;
        const does = Object.hasOwn(COMMANDS, name) || name === 'write';
        const lines = [...can].map((c) => (does ? `if (이름 == ${text(c)}) { ${use(c)}; }` : name === 'key' || name === 'touching' ? `if (이름 == ${text(c)} && ${use(c)}) { v = 1; }` : `if (이름 == ${text(c)}) { v = ${use(c)}; }`));
        const body = does ? lines.join('\n') : `let v = 0;\n${lines.join('\n')}\nreturn v;`;
        const [f] = acorn.parse(`function ${as}(${['이름', ...more].join(', ')}) {\n${body}\n}`, { ecmaVersion: 2022, sourceType: 'script', locations: true }).body;
        visit(f, (x) => { x.loc = loc; });
        f.loc = loc;
        ast.body.push(f);
    }
}
