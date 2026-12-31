// The parts (tools/parts), run as Entry blocks in the kit's runner and compared with JavaScript.
// Part of the Entry AI kit. Made by spyoham.
import { compileProgram } from '../ejs.mjs';
import { partsFor } from '../parts.mjs';
import { Run } from '../check.mjs';
import { model, packModels, tilemap } from '../kit.mjs';
import { validateModel } from './solid.mjs';

export function start(src, { data = {}, consts = {}, nameArgs } = {}) {
    const { chunks } = partsFor(src, [...Object.keys(consts), ...Object.keys(data)]);
    const lists = Object.keys(data).map((k) => `let ${k} = [];`).join('');
    const p = compileProgram([lists + src + chunks.map((c) => c.text).join('\n')], { objects: ['o'], consts, nameArgs });
    for (const [k, items] of Object.entries(data)) { const v = p.variables.find((x) => x.name === k); v.array = items.map((d, i) => ({ id: v.id + i, data: d })); }
    const project = { objects: [{ id: 'o', name: 'o', objectType: 'sprite', rotateMethod: 'free', scene: 's', sprite: { pictures: [], sounds: [] }, script: JSON.stringify(p.objectScripts.o), entity: { x: 0, y: 0, width: 1, height: 1, scaleX: 1, scaleY: 1, visible: true, direction: 90, rotation: 0, regX: 0, regY: 0 } }],
        scenes: [{ id: 's', name: 's' }], variables: p.variables, functions: p.functions, messages: p.messages, speed: 60 };
    return new Run(project, { tessvm: false });
}
const near = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));

const V = [-7.5, -3, -1, -0.25, 0.25, 0.5, 1, 2, 3.7, 12, 300];
const all = (n) => (n === 0 ? [[]] : all(n - 1).flatMap((r) => V.map((v) => [...r, v])));
const U = [0, 0.1, 0.3, 0.5, 0.77, 0.95, 1];
const deg = 180 / Math.PI;
const wrap = (d) => { const m = ((d % 360) + 360) % 360; return m > 180 ? m - 360 : m; };
const MATH = {
    pow: [[[2, 10], [2, -2], [9, 0.5], [3, 0], [-2, 3], [-2, 2], [1.5, 7], [0, 3], [10, 1.5], [7, 1]], Math.pow],
    expo: [[[0], [1], [-1], [2.5], [-6], [10]], Math.exp],
    atan2d: [all(2), (y, x) => Math.atan2(y, x) * deg],
    dist: [all(2).slice(0, 40).map(([a, b]) => [a, b, b + 3, a - 4]), (a, b, c, d) => Math.hypot(a - c, b - d)],
    hypot: [all(2), Math.hypot], sign: [[...all(1), [0]], Math.sign], trunc: [all(1), Math.trunc],
    log10: [[[1], [1000], [0.01], [7]], Math.log10], log2: [[[1], [1024], [0.125], [7]], Math.log2], cbrt: [[[27], [-8], [0], [0.001], [5]], Math.cbrt],
    clamp: [all(1).map(([v]) => [v, -2, 5]), (v, a, b) => Math.min(b, Math.max(a, v))],
    lerp: [U.map((t) => [-4, 10, t]), (a, b, t) => a + (b - a) * t],
    approach: [[[0, 10, 3], [9, 10, 3], [10, -5, 4], [-4, -5, 4], [2, 2, 1]], (v, t, s) => (Math.abs(t - v) <= s ? t : v + Math.sign(t - v) * s)],
    gcd: [[[12, 18], [7, 13], [0, 5], [100, 75], [-12, 8], [1071, 462]], (a, b) => { let m = Math.abs(a), n = Math.abs(b); while (n) [m, n] = [n, m % n]; return m; }],
    lcm: [[[4, 6], [7, 13], [0, 5], [21, 6]], (a, b) => { let m = a, n = b; while (n) [m, n] = [n, m % n]; return a && b ? a * b / m : 0; }],
    isPrime: [[...Array(60).keys(), 97, 91, 121, 7919, 7917, 2.5, -7].map((n) => [n]), (n) => { if (n < 2 || n % 1) return 0; for (let i = 2; i * i <= n; i++) if (n % i === 0) return 0; return 1; }],
    root: [[[27, 3], [16, 4], [2, 2], [-8, 3], [10, 5]], (v, n) => (v < 0 ? -Math.pow(-v, 1 / n) : Math.pow(v, 1 / n))],
    angleDiff: [[[10, 350], [350, 10], [0, 90], [90, 0], [-170, 170], [720, 45]], (a, b) => wrap(b - a)],
    easeIn: [U.map((t) => [t]), null], easeOut: [U.map((t) => [t]), null], easeInOut: [U.map((t) => [t]), null], easeBack: [U.map((t) => [t]), null], easeBounce: [U.map((t) => [t]), null],
};
const TEXT = {
    hsv: [[[0, 100, 100], [120, 100, 50], [210, 60, 90], [359, 5, 97], [60, 0, 40], [-30, 100, 100], [400, 100, 100]], (h, s, v) => {
        const f = (n) => { const k = (n + (((h % 360) + 360) % 360) / 60) % 6; return Math.round((v / 100) * (1 - (s / 100) * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, '0'); };
        return '#' + f(5) + f(3) + f(1);
    }],
    pad: [[[7, 3], [123, 2], [0, 4], [45, 5]], (n, w) => String(n).padStart(w, '0')],
    clock: [[[0], [5], [65], [600], [3599.7]], (s) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`],
    big: [[[0], [9999], [10000], [12345], [123456789], [300000000], [98765432109876]], (n) => { const u = ['', '만', '억', '조'], g = []; for (let v = n; v > 0; v = Math.floor(v / 10000)) g.push(v % 10000); const k = g.length - 1; return k < 1 ? String(n) : `${g[k]}${u[k]}${g[k - 1] ? ` ${g[k - 1]}${u[k - 1]}` : ''}`; }],
    comma: [[[0], [999], [1000], [1234567], [-45000], [100000]], (n) => n.toLocaleString('en-US')],
};

export async function checkParts() {
    const out = [];
    const calls = (table) => Object.entries(table).flatMap(([f, [rows]]) => rows.map((r) => [f, r]));
    const program = (table) => `let OUT = [];\non('start', 'o', function () {\n${calls(table).map(([f, r]) => `OUT.push(${f}(${r.join(', ')}));`).join('\n')}\n});\n`;

    // ---- numbers
    let run = start(program(MATH));
    run.frames(3);
    let got = run.list('OUT').map(Number);
    let wrong = calls(MATH).map(([f, r], i) => {
        const want = MATH[f][1];
        if (!want) return (r[0] === 0 && !near(got[i], 0)) || (r[0] === 1 && !near(got[i], 1)) || got[i] < -0.2 || got[i] > 1.2 ? `${f}(${r}) = ${got[i]}` : null;
        return near(got[i], want(...r)) ? null : `${f}(${r}) = ${got[i]}, 자바스크립트 ${want(...r)}`;
    }).filter(Boolean);
    out.push([`부품 math의 값 ${got.length}개가 자바스크립트와 같음`, run.errors[0] ?? (wrong.length ? `${wrong.length}개 다름: ${wrong.slice(0, 4).join(' | ')}` : null)]);

    // ---- the smallest and the largest, put into a variable, given back, kept in the variable itself
    const EDGES = ['Math.min(a, 0)', 'Math.max((d - 5), Math.min(-1, 3))', 'Math.min(6, Math.min(d, a))', 'Math.min(Math.max(a, 2), d)', 'Math.max((6 - clamp(c, -5, 12)), Math.min((d <= b ? d : a), Math.min(b, c)))', 'Math.min((a == b ? d : a), a)', 'Math.max(Math.max(2, -2), c)',
        'Math.min((a - b), b)', 'clamp(Math.max((a + d), 2), -5, 8)', 'Math.min(5, 3)', 'Math.min(Math.min(a, b), Math.max(c, d))', 'Math.max(a, Math.min(b, a))', 'Math.min(3, a, b, c - 1)', 'Math.max(-3, Math.min(4, a + b))', 'Math.min(up(1), b)', 'Math.max(b, up(1))'];
    const places = [];
    for (let a = -2; a < 7; a += 4) for (let b = -1; b < 6; b += 3) for (let c = -3; c < 14; c += 8) places.push([a, b, c, a - b]);
    run = start(`let OUT = [];\nlet b9 = 0;\nfunction up(n) { b9 += n; return b9; }\n${EDGES.map((e, i) => `function f${i}(a, b, c, d) { b9 = c; let x = ${e}; b9 = c; let y = 1; y = ${e}; b9 = c; b = ${e}; return x * 10000 + y * 100 + b; }\n`).join('')}on('start', 'o', function () {\n${places.map((p) => EDGES.map((e, i) => `OUT.push(f${i}(${p.join(', ')}));`).join('\n')).join('\n')}\n});\n`);
    run.frames(3);
    got = run.list('OUT').map(Number);
    wrong = places.flatMap((p) => EDGES.map((e) => { const v = new Function('a', 'b', 'c', 'd', 'clamp', `let b9 = c; const up = (n) => (b9 += n); return ${e};`)(...p, (v, lo, hi) => Math.min(Math.max(v, lo), hi)); return [e, p, v * 10000 + v * 100 + v]; })).filter(([, , v], i) => got[i] !== v).map(([e, p, v]) => `${e} (${p}): ${v} 이어야 함`);
    out.push([`Math.min 과 Math.max ${got.length}가지가 자바스크립트와 같음`, run.errors[0] ?? (wrong.length ? `${wrong.length}개 다름: ${wrong.slice(0, 3).join(' | ')}` : null)]);

    // ---- text
    run = start(program(TEXT));
    run.frames(3);
    got = run.list('OUT').map(String);
    wrong = calls(TEXT).map(([f, r], i) => (got[i].toLowerCase() === TEXT[f][1](...r).toLowerCase() ? null : `${f}(${r}) = ${got[i]}, ${TEXT[f][1](...r)}이어야 함`)).filter(Boolean);
    out.push([`부품 math의 글자 ${got.length}개`, run.errors[0] ?? (wrong[0] ? wrong.slice(0, 3).join(' | ') : null)]);

    // ---- chance and randf
    run = start(`let n = 0; let lo = 9; let hi = 0;\non('start', 'o', function () {\nfor (let i = 0; i < 3000; i++) {\nif (chance(30)) { n += 1; }\nlet r = randf(2, 5);\nlo = Math.min(lo, r);\nhi = Math.max(hi, r);\n}\n});\n`);
    run.frames(3);
    out.push(['부품 chance, randf', run.errors[0] ?? (Math.abs(run.get('n') / 3000 - 0.3) < 0.04 && run.get('lo') >= 2 && run.get('lo') < 2.05 && run.get('hi') <= 5 && run.get('hi') > 4.95 ? null : `${run.get('n')} / 3000, ${run.get('lo')}..${run.get('hi')}`)]);

    // ---- the map: a box walks at random and is never inside a solid square; compared with small steps
    const map = tilemap(['#......#', '#..==..#', '........', '##..#..#', '####.###'], { size: 20, tiles: { '=': {} } });
    run = start(`let X = 50; let Y = 50; let bad = 0; let hits = 0; let far = 0;\non('start', 'o', function () {\nfor (let i = 0; i < 4000; i++) {\nlet dx = randf(-9, 9);\nlet dy = randf(-9, 9);\nlet nx = tileMoveX(X, Y, 6, 8, dx);\nif (TILE_HIT == 1) { hits += 1; } else { if (nx != X + dx) { far += 1; } }\nX = nx;\nlet ny = tileMoveY(X, Y, 6, 8, dy);\nif (TILE_HIT == 1) { hits += 1; }\nY = ny;\n` +
        `if (tileSolid(X - 5.9, Y - 7.9) || tileSolid(X + 5.9, Y - 7.9) || tileSolid(X - 5.9, Y + 7.9) || tileSolid(X + 5.9, Y + 7.9)) { bad += 1; }\nif (Y < 0 || Y > 100) { X = 50; Y = 50; }\n}\n});\n`, { data: map.data, consts: map.consts });
    run.frames(3);
    out.push(['부품 tile: 4000걸음 동안 벽에 박히지 않음', run.errors[0] ?? (run.get('bad') || run.get('far') || !(run.get('hits') > 200) ? `박힘 ${run.get('bad')}, 어긋남 ${run.get('far')}, 닿음 ${run.get('hits')}` : null)]);

    // ---- 3D: the solids are closed and face outward; a point put on the screen is found again by the mouse
    const solids = { torus: model.torus(1, 0.3, '#ff0000'), rings: model.torus(1, 0.4, ['#ff0000', '#ffffff'], { sides: 9, round: 5 }), tube: model.tube(1, 0.6, 2, '#ff0000'), dome: model.dome(1, '#ff0000'), capsule: model.capsule(0.4, 1.8, '#ff0000'), pill: model.capsule(0.5, 1, '#ff0000'), pyramid: model.pyramid(2, 1.5, '#ff0000'), wedge: model.wedge(1, 1, 3, '#ff0000'), stairs: model.stairs(2, 1, 3, '#ff0000'), box: model.box(1, 2, 3, '#ff0000'), lathe: model.lathe([[0, 0], [1, 0.4], [0.7, 1.5], [0, 2]], '#00ff00'), cylinder: model.cylinder(1, 2, '#ff0000'), cone: model.cone(1, 2, '#ff0000'), vase: model.lathe([[1, 0], [0.4, 1], [0.8, 2]], '#ff0000'), actor: model.actor('a', { round: true }).a_body, sphere: model.sphere(1, '#ff0000'), prism: model.prism([[0, 0], [2, 0], [2, 1], [1, 2], [0, 2]], 1, '#ff0000'), turned: model.box(1, 2, 3, '#ff0000').turn(30, 20, 50).scale(2, 1, 1).at(3, 1, 2) };
    const holes = Object.entries(solids).map(([n, m]) => { const p = validateModel(m); return p ? `${n}: ${p}` : null; }).filter(Boolean);
    out.push(['모델: 면이 바깥을 보고 틈이 없음', holes[0] ?? null]);
    const packed = packModels({ ...model.actor('man'), car: model.car(), tree: model.tree() });
    run = start(`let bad = 0; let n = 0; let faces = 0;\non('start', 'o', function () {\nfor (let i = 0; i < 300; i++) {\nbegin3(randf(-5, 5), randf(1, 6), randf(-5, 5), randf(0, 360), randf(-50, 30));\nlet x = randf(-20, 20);\nlet z = randf(-20, 20);\nproject3(x, 0, z);\nif (P3Z > 0.5) {\nn += 1;\nlet sx = P3X;\nlet sy = P3Y;\nif (pickGround3(sx, sy, 0) == 0) { bad += 1; }\nif (Math.abs(P3X - x) > 0.001 || Math.abs(P3Z - z) > 0.001) { bad += 1; }\n}\n}\n` +
        `look3(0, 2, -4, 0, 1, 0);\nmesh('car', 0, 0, 0, 30, 1);\nactor('man', -1, 0, 1, 90, 20, 1);\nmeshTurned('car', 3, 0, 3, 10, 20, 30, 0.5);\nmesh('tree', 0, 0, -3.9, 0, 1);\nball3(1, 1, 1, 0.3, '#ffffff', '');\nend3();\nfaces = N3Q;\n});\n`, packed);
    run.frames(3);
    out.push([`부품 3d: 화면에 놓은 점을 마우스로 다시 찾음, 모델을 그림`, run.errors[0] ?? (run.get('bad') || !(run.get('n') > 50) || run.get('faces') < 14 || run.object('o').fills < 30 ? `틀림 ${run.get('bad')} / ${run.get('n')}, 덩어리 ${run.get('faces')}, 채우기 ${run.object('o').fills}` : null)]);
    return out;
}
