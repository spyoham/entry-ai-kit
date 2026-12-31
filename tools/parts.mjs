// The parts: functions written in EJS (tools/parts/*.js) that a work gets by calling them. Only what is
// called, and what that needs, goes into the work.
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { acorn } from './need.mjs';
import { visit } from './lower.mjs';
import { BUILTINS } from './builtins.mjs';
import { MATH_PARTS } from './ejs.mjs';

/** a tilemap of the work declares these itself: the camera's parts then use those */
const SHARED = new Set(['CAM_X', 'CAM_Y']);
const DIR = path.join(path.dirname(url.fileURLToPath(import.meta.url)), 'parts');
let index = null;

/** name -> { file, text, line, uses: [names], params, about, kind: 'function' | 'let' | 'const' } */
export function partIndex() {
    if (index) return index;
    index = new Map();
    for (const file of fs.readdirSync(DIR).filter((f) => f.endsWith('.js')).sort()) {
        const src = fs.readFileSync(path.join(DIR, file), 'utf8').replace(/\r\n/g, '\n');
        const lines = src.split('\n');
        const ast = acorn.parse(src, { ecmaVersion: 2022, sourceType: 'script', locations: true });
        for (const st of ast.body) {
            const uses = new Set();
            visit(st, (n) => { if (n.type === 'Identifier') uses.add(n.name); for (const m of mathCalls(n)) uses.add(m); });
            let above = st.loc.start.line - 2;
            const about = [];
            while (above >= 0 && lines[above].startsWith('//')) about.unshift(lines[above--].slice(2).trim());
            const entry = { file, line: st.loc.start.line, text: src.slice(st.start, st.end), uses: [...uses], about: about.join(' '), kind: st.type === 'FunctionDeclaration' ? 'function' : st.kind };
            if (st.type === 'FunctionDeclaration') { entry.params = st.params.map((p) => (p.type === 'AssignmentPattern' ? `${p.left.name} = ${src.slice(p.right.start, p.right.end)}` : p.name)); index.set(st.id.name, entry); } else for (const d of st.declarations) index.set(d.id.name, { ...entry, key: st.start });
        }
    }
    return index;
}
function mathCalls(n) {
    if (n.type === 'BinaryExpression' && n.operator === '**') return ['pow'];
    if (n.type === 'AssignmentExpression' && n.operator === '**=') return ['pow'];
    if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && n.callee.object.name === 'Math' && Object.hasOwn(MATH_PARTS, n.callee.property.name)) return [MATH_PARTS[n.callee.property.name]];
    return [];
}

/**
 * src: the work's source. given: names work.mjs brings (consts). -> { chunks: [{ file, line, text }], clash: [names] }
 * clash: names the work uses for something else and a part it needs relies on.
 */
export function partsFor(src, given = []) {
    const parts = partIndex();
    const ast = acorn.parse(src, { ecmaVersion: 2022, sourceType: 'script' });
    const own = new Set(given);
    for (const st of ast.body) {
        if (st.type === 'FunctionDeclaration') own.add(st.id.name);
        if (st.type === 'VariableDeclaration') for (const d of st.declarations) if (d.id.type === 'Identifier') own.add(d.id.name);
    }
    const need = new Set();
    const clash = new Set();
    const take = (name, by) => {
        if (need.has(name) || !parts.has(name) || Object.hasOwn(BUILTINS, name)) return;
        if (own.has(name)) { if (by && !SHARED.has(name)) clash.add(`${name} (${by})`); return; }
        need.add(name);
        for (const u of parts.get(name).uses) if (u !== name) take(u, name);
    };
    visit(ast, (n) => {
        if (n.type === 'Identifier') take(n.name, null);
        for (const m of mathCalls(n)) take(m, 'Math');
    });
    const chunks = [];
    const seen = new Set();
    for (const [name, p] of parts) {
        if (!need.has(name)) continue;
        const key = p.file + ':' + (p.key ?? name);
        if (seen.has(key)) continue;
        seen.add(key);
        chunks.push({ file: '부품 ' + p.file, line: p.line, text: p.text });
    }
    return { chunks, clash: [...clash], names: [...need] };
}
