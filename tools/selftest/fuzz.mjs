// Random programs, run twice: as JavaScript, and as Entry blocks in the kit's runner. Both must give the
// same values. They are made of what the compiler has to rebuild: return, break and continue anywhere,
// switch, && and || that guard a list, names declared again in inner blocks, conditions kept as values.
//   node tools/selftest/fuzz.mjs [--programs 200] [--seed 1]
// Part of the Entry AI kit. Made by spyoham.
import path from 'node:path';
import url from 'node:url';
import { compileProgram } from '../ejs.mjs';
import { partsFor } from '../parts.mjs';
import { Run } from '../check.mjs';

function maker(seed) {
    let s = seed >>> 0;
    const next = () => { s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0; let t = Math.imul(s ^ (s >>> 13), 0x297a2d39); t ^= t >>> 16; return (t >>> 0) / 4294967296; };
    const int = (n) => Math.floor(next() * n);
    const pick = (a) => a[int(a.length)];
    let depth = 0, loops = 0, id = 0;
    const names = ['a', 'b', 'c', 'd'];
    const num = (vars) => {
        const k = int(11);
        if (k < 3 || depth > 3) return pick(vars);
        if (k < 5) return String(int(9) - 2);
        depth++;
        const r = k === 5 ? `(${num(vars)} + ${num(vars)})` : k === 6 ? `(${num(vars)} - ${num(vars)})` : k === 7 ? `(${cond(vars)} ? ${num(vars)} : ${num(vars)})`
            : k === 8 ? `Math.${pick(['min', 'max'])}(${num(vars)}, ${num(vars)})` : k === 9 ? `mod(${num(vars)}, 7)` : `clamp(${num(vars)}, -5, ${int(20)})`;
        depth--;
        return r;
    };
    const cond = (vars) => {
        const k = int(9);
        if (k < 3 || depth > 3) return `${num(vars)} ${pick(['<', '>', '<=', '>=', '==', '!='])} ${num(vars)}`;
        depth++;
        const v = pick(vars);
        const r = k === 3 ? `(${cond(vars)} && ${cond(vars)})` : k === 4 ? `(${cond(vars)} || ${cond(vars)})` : k === 5 ? `!(${cond(vars)})`
            : k === 6 ? `(${v} >= 1 && ${v} <= L.length && L[${v}] > ${int(6)})` : k === 7 ? `(${v} < 1 || ${v} > L.length || L[${v}] ${pick(['<', '=='])} ${int(6)})` : `${v}`;
        depth--;
        return r;
    };
    const body = (vars, n, inLoop, value) => { let out = ''; let own = [...vars]; for (let i = 0; i < n; i++) { const [t, v] = stmt(own, inLoop, value); out += t; if (v) own = [...own, v]; } return out; };
    const stmt = (vars, inLoop, value) => {
        const k = int(20);
        const small = depth > 3;
        if (k < 5 || small) return [`${pick(vars)} ${pick(['=', '+=', '-='])} ${num(vars)};\n`];
        if (k < 7) { const v = pick(names); return [`{ let ${v} = ${num(vars.filter((x) => x !== v).length ? vars.filter((x) => x !== v) : ['1'])}; ${v} += 1; T += ${v}; }\n`]; }
        depth++;
        let r;
        if (k < 11) r = `if (${cond(vars)}) {\n${body(vars, 1 + int(3), inLoop, value)}}${int(2) ? ` else {\n${body(vars, 1 + int(2), inLoop, value)}}` : ''}\n`;
        else if (k < 13 && loops < 2) { loops++; const i = pick(['i', 'i', 'j']) + (int(2) ? '' : id++); r = `for (let ${i} = 1; ${i} <= ${1 + int(5)}; ${i}++) {\n${body([...vars.filter((x) => x !== i)], 1 + int(3), true, value)}T += ${i};\n}\n`; loops--; }
        else if (k < 14 && loops < 2) { loops++; const w = 'w' + id++; r = `let ${w} = ${int(5)};\n${int(2) ? `while (${w} > 0 && (${cond(vars)} || ${w} > 1)) {\n${w} -= 1;\n${body(vars, 1 + int(3), true, value)}}\n` : `do {\n${w} -= 1;\n${body(vars, 1 + int(3), true, value)}} while (${w} > 0);\n`}`; loops--; }
        else if (k < 15 && loops < 2) { loops++; const v = 'v' + id++; r = `for (const ${v} of L) {\n${body(vars, 1 + int(2), true, value)}T += ${v};\n}\n`; loops--; }
        else if (k < 17) r = `switch (${num(vars)}) {\ncase 0: ${body(vars, 1, false, value).trim()} break;\ncase 1: case 2: {\n${body(vars, 1 + int(2), false, value)}break; }\n${int(2) ? `case 3: ${value ? `return ${num(vars)};` : 'return;'}\n` : ''}default: T += 1;\n}\n`;
        else if (k < 18 && inLoop) r = `if (${cond(vars)}) { ${pick(['continue', 'continue', 'break'])}; }\n`;
        else if (k < 19) r = `if (${cond(vars)}) { ${value ? `return ${num(vars)};` : 'return;'} }\n`;
        else r = `L[1 + mod(${num(vars)}, L.length)] = ${num(vars)};\n`;
        depth--;
        return [r];
    };
    return () => {
        id = 0;
        const value = `function f(a, b) {\nlet c = ${int(5)};\nlet d = a - b;\n${body(names, 3 + int(4), false, true)}return ${num(names)};\n}\n`;
        const command = `function g(a, b) {\nlet c = ${int(5)};\nlet d = a + b;\n${body(names, 3 + int(4), false, false)}T += d;\n}\n`;
        return `let T = 0;\nlet L = [3, 1, 4, 1, 5];\nlet OUT = [];\nlet done = 0;\n${value}${command}` +
            `on('start', 'o', function () {\nfor (let p = 0; p < 4; p++) {\nfor (let q = -1; q < 3; q++) {\nT = 0;\nlet r = f(p, q);\nOUT.push(r);\nOUT.push(T);\ng(q, p);\nOUT.push(T);\nlet big = T > r && r > 0;\nOUT.push(big);\nif (L.includes(p) || q == 2) { continue; }\nOUT.push(L.indexOf(q));\n}\n}\ndone = 1;\n});\n`;
    };
}

/** The program as JavaScript, lists counted from 1 and strict about their range. */
function asJavaScript(src) {
    const list = (init) => {
        const items = init.slice();
        return new Proxy(items, {
            get: (t, k) => {
                if (k === 'length') return t.length;
                if (k === 'push') return (v) => t.push(v);
                if (k === 'includes') return (v) => t.includes(v);
                if (k === 'indexOf') return (v) => t.indexOf(v) + 1;
                if (k === Symbol.iterator) return function* () { for (let i = 0; i < t.length; i++) yield t[i]; };
                if (typeof k === 'string' && !(Number(k) >= 1 && Number(k) <= t.length)) throw new Error('range ' + k);
                return t[Number(k) - 1];
            },
            set: (t, k, v) => { if (!(Number(k) >= 1 && Number(k) <= t.length)) throw new Error('range ' + String(k)); t[Number(k) - 1] = v; return true; },
        });
    };
    const js = src.replace(/let (\w+) = (\[[^\]]*\]);/g, 'let $1 = list($2);');
    let steps = 0;
    const run = new Function('list', 'mod', 'clamp', 'on', 'tick', js.replace(/^((?:for|while|do)\b.*\{)\n/gm, '$1 tick();\n') + '\nreturn OUT;');
    const out = run(list, (a, b) => a - Math.floor(a / b) * b, (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v) > hi ? hi : Math.min(Math.max(v, lo), hi), (e, o, fn) => fn(), () => { if (++steps > 200000) throw new Error('long'); });
    return Array.from({ length: out.length }, (_, i) => Number(out[i + 1]) + 0);
}

function asBlocks(src) {
    const { chunks } = partsFor(src);
    const p = compileProgram([src + chunks.map((c) => c.text).join('\n')], { objects: ['o'] });
    const project = { objects: [{ id: 'o', name: 'o', objectType: 'sprite', rotateMethod: 'free', scene: 's', sprite: { pictures: [], sounds: [] }, script: JSON.stringify(p.objectScripts.o), entity: { x: 0, y: 0, width: 1, height: 1, scaleX: 1, scaleY: 1, visible: true, direction: 90, rotation: 0, regX: 0, regY: 0 } }],
        scenes: [{ id: 's', name: 's' }], variables: p.variables, functions: p.functions, messages: p.messages, speed: 60 };
    const run = new Run(project, { tessvm: false });
    run.frames(3);
    if (run.errors.length) throw new Error('stopped: ' + run.errors[0]);
    if (run.get('done') !== 1) throw new Error('did not end');
    return run.list('OUT').map(Number);
}

/** -> { ran, failures: [{ seed, why, src }] } */
export function fuzz({ programs = 200, seed = 1 } = {}) {
    const failures = [];
    let ran = 0;
    for (let i = 0; i < programs; i++) {
        const src = maker(seed * 100003 + i * 7919)();
        let want;
        try { want = asJavaScript(src); } catch (e) { if (/long|call stack/.test(e.message)) continue; failures.push({ seed: i, why: 'JavaScript: ' + e.message, src }); continue; }
        ran++;
        try {
            const got = asBlocks(src);
            const at = want.findIndex((v, k) => v !== got[k]);
            if (at >= 0 || got.length !== want.length) failures.push({ seed: i, why: `value ${at}: ${got[at]}, JavaScript: ${want[at]} (${got.length} and ${want.length} values)`, src });
        } catch (e) { failures.push({ seed: i, why: e.message, src }); }
    }
    return { ran, failures };
}

if (process.argv[1] && import.meta.url === url.pathToFileURL(path.resolve(process.argv[1])).href) {
    const opt = (k, d) => { const i = process.argv.indexOf('--' + k); return i >= 0 ? Number(process.argv[i + 1]) : d; };
    const r = fuzz({ programs: opt('programs', 200), seed: opt('seed', 1) });
    console.log(`${r.ran} programs, ${r.failures.length} differ`);
    for (const f of r.failures.sort((a, b) => a.src.length - b.src.length).slice(0, 2)) console.log(`--- ${f.seed}: ${f.why}\n${f.src}`);
    process.exit(r.failures.length ? 1 : 0);
}
