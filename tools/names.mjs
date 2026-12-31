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

const VALUES = { key: '눌렸나', x: 'x좌표', y: 'y좌표', rotation: '방향값', direction: '이동방향값', size: '크기값', costumeIndex: '모양번호', costumeName: '모양이름', textOf: '글읽기', touching: '닿았나', distanceTo: '거리값' };
const COMMANDS = { gotoObject: '거기로가기', lookAt: '거기보기', scene: '장면으로', broadcast: '신호보내기', cloneOf: '복제하기' };
const SPOTS = { touching: ['mouse', 'wall', 'wall_up', 'wall_down', 'wall_left', 'wall_right'], distanceTo: ['mouse'], gotoObject: ['mouse'], lookAt: ['mouse'] };
/** colours that are worked out have a block of their own */
const HEX = { textColor: 'textColorHex', penColor: 'penColorHex' };
const ALL_KEYS = [...Object.keys(KEYS), ...'abcdefghijklmnopqrstuvwxyz0123456789'];

/**
 * Changes the calls of ast in place and adds the functions they need. consts: Set of names that stand for a value;
 * objects: ids, scenes: names, data: what work.mjs gives (its texts can be names too)
 */
export function openNames(ast, { consts, objects, scenes, data }) {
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
        const name = n.callee.name, arg = n.arguments[0];
        if (!(Object.hasOwn(VALUES, name) || Object.hasOwn(COMMANDS, name) || Object.hasOwn(HEX, name)) || fixed(arg)) continue;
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
        else {
            const mine = name === 'cloneOf' ? objects.filter((o) => clones.get(o) === n.arguments.length - 1) : objects, all = [...mine, ...(SPOTS[name] ?? [])];
            can = namesFor(arg, all, texts);
            if (!can.length && mine.length <= 40) can = mine;
        }
        if (!can.length || can.length > 120) continue;               // (the compiler tells what is wrong with it)
        const many = n.arguments.length, id = `${name} ${many}`;
        let f = made.get(id);
        if (!f) {
            let as = VALUES[name] ?? COMMANDS[name] + (many > 1 ? many - 1 : '');
            while (used.has(as)) as += '_';
            used.add(as);
            made.set(id, f = { as, name, more: Array.from({ length: many - 1 }, (_, i) => `값${i + 1}`), can: new Set(), loc: n.loc });
        }
        for (const c of can) f.can.add(c);
        n.callee.name = f.as;
    }
    for (const { as, name, more, can, loc } of made.values()) {
        const text = (s) => JSON.stringify(s), use = (c) => `${name}(${[text(c), ...more].join(', ')})`;
        const lines = [...can].map((c) => (Object.hasOwn(COMMANDS, name) ? `if (이름 == ${text(c)}) { ${use(c)}; }` : name === 'key' || name === 'touching' ? `if (이름 == ${text(c)} && ${use(c)}) { v = 1; }` : `if (이름 == ${text(c)}) { v = ${use(c)}; }`));
        const body = Object.hasOwn(COMMANDS, name) ? lines.join('\n') : `let v = 0;\n${lines.join('\n')}\nreturn v;`;
        const [f] = acorn.parse(`function ${as}(${['이름', ...more].join(', ')}) {\n${body}\n}`, { ecmaVersion: 2022, sourceType: 'script', locations: true }).body;
        visit(f, (x) => { x.loc = loc; });
        f.loc = loc;
        ast.body.push(f);
    }
}
