// 3D shapes for work.mjs: `models: { tree: model.tree(), wall: model.box(4, 2, 0.3, '#c8553d') }`, drawn by the
// functions of tools/parts/3d.js (mesh, actor). x right, y up, z forward; about one unit = one metre.
// Part of the Entry AI kit. Made by spyoham.
import { colour } from './colour.mjs';

const LEVELS = 8;           // shades of one colour, dark to light
const LIST_MAX = 5000;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export class Model {
    /**
     * s: convex pieces { v: [[x, y, z]], f: [{ i: [3 or 4 indices], n: outward normal, c: colour, glow }] };
     * for views(...) also hi: () => the same piece finer, look: { skin, rough, shine }
     */
    constructor(s = []) { this.s = s; }
    each(change, look = (l) => l) { return new Model(this.s.map((p) => ({ ...change(p), ...(p.hi && { hi: once(() => change(p.hi())) }), look: look(p.look ?? {}) }))); }
    map(point, normal = (n) => n) {
        const moved = (l) => Object.fromEntries(Object.entries(l).map(([k, x]) => [k, x.o ? { ...x, o: x.o.map(point) } : x]));
        return this.each((p) => ({ v: p.v.map(point), f: p.f.map((x) => ({ ...x, i: [...x.i], n: normal(x.n) })) }), moved);
    }
    /** moved by (x, y, z) */
    at(x = 0, y = 0, z = 0) { return this.map((p) => [p[0] + x, p[1] + y, p[2] + z]); }
    /** turned, in degrees: yaw to the right, pitch front up, roll sideways */
    turn(yaw = 0, pitch = 0, roll = 0) {
        const [cy, sy, cp, sp, cr, sr] = [yaw, pitch, roll].flatMap((d) => [Math.cos(d * Math.PI / 180), Math.sin(d * Math.PI / 180)]);
        const r = ([x, y, z]) => {
            const x1 = x * cr - y * sr, y1 = x * sr + y * cr;
            const y2 = y1 * cp + z * sp, z2 = -y1 * sp + z * cp;
            return [x1 * cy + z2 * sy, y2, -x1 * sy + z2 * cy];
        };
        return this.map(r, r);
    }
    /** made larger: one number, or one for each axis */
    scale(x, y = x, z = x) {
        if (!(x > 0 && y > 0 && z > 0)) throw new Error('model.scale: sizes above 0');
        return this.map((p) => [p[0] * x, p[1] * y, p[2] * z], (n) => { const m = [n[0] / x, n[1] / y, n[2] / z]; const l = Math.hypot(...m); return m.map((c) => c / l); });
    }
    /** all in one colour, or f(old colour, middle of the face, normal) -> colour */
    paint(c) { return this.each((p) => ({ v: p.v, f: p.f.map((x) => ({ ...x, c: typeof c === 'function' ? c(x.c, middle(p.v, x), x.n) : c })) })); }
    /** gives light: no shade on it */
    glow() { return this.each((p) => ({ v: p.v, f: p.f.map((x) => ({ ...x, glow: true })) })); }
    /** views(...) only: a colour for every point, f(x, y, z) -> colour (or null: as it was), in the model's place at this moment */
    skin(f) { return this.each((p) => p, (l) => ({ ...l, skin: { f, o: PLACE } })); }
    /** views(...) only: an uneven surface; amount: how deep (0.1 soft, 0.5 strong), size: how big the bumps are, in units of the model */
    rough(amount = 0.25, size = 0.08) { return this.each((p) => p, (l) => ({ ...l, rough: { amount, size, o: PLACE } })); }
    /** views(...) only: how much it shines, 0 (cloth) to 1 (glass); without it 0.12 */
    shine(k = 0.6) { return this.each((p) => p, (l) => ({ ...l, shine: k })); }
}
const PLACE = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]];
const once = (f) => { let v; return () => (v ??= f()); };
const middle = (v, face) => { const m = [0, 0, 0]; for (const i of face.i) for (let k = 0; k < 3; k++) m[k] += v[i][k] / face.i.length; return m; };

/** faces of a convex body: every normal is turned away from its middle */
function convex(v, faces) {
    const mid = [0, 1, 2].map((k) => v.reduce((a, p) => a + p[k], 0) / v.length);
    const f = [];
    for (const { i, c } of faces) {
        let n = cross(sub(v[i[1]], v[i[0]]), sub(v[i[2]], v[i[0]]));
        const l = Math.hypot(...n);
        if (l < 1e-9) continue;
        n = n.map((x) => x / l);
        if (dot(n, sub(middle(v, { i }), mid)) < 0) n = n.map((x) => -x);
        f.push({ i, c, n });
    }
    return new Model([{ v, f }]);
}

const box = (w, h, d, color) => {
    const side = (k) => (color && typeof color === 'object' && !Array.isArray(color) ? color[k] ?? color.side ?? color.all ?? '#cccccc' : color);
    const v = [];
    for (const y of [0, h]) for (const [x, z] of [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]) v.push([x, y, z]);
    return convex(v, [{ i: [0, 1, 2, 3], c: side('bottom') }, { i: [4, 5, 6, 7], c: side('top') }, { i: [0, 1, 5, 4], c: side('back') },
        { i: [1, 2, 6, 5], c: side('right') }, { i: [2, 3, 7, 6], c: side('front') }, { i: [3, 0, 4, 7], c: side('left') }]);
};
/** a shape turned round the y axis: profile [[radius, y], ...] from the bottom up; color one, or one for each step. smooth: views(...) draws a curve through the points */
const lathe = (profile, color, { sides = 10, cap = true, turn = 0, smooth = false } = {}) => {
    const runs = [];                        // [first, last] of the profile
    const bend = (a, b, c) => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);     // above 0: turns inward
    for (let i = 0, from = 0; i < profile.length; i++) if (i === profile.length - 1 || (i > from && bend(profile[i - 1], profile[i], profile[i + 1]) < -1e-9)) { if (i > from) runs.push([from, i]); from = i; }
    const m = new Model(runs.map(([a, b]) => ring(profile.slice(a, b + 1), color, { sides, turn, from: a, all: profile.length, low: cap && a === 0, high: cap && b === profile.length - 1 })));
    // (few sides are meant as they are: a pyramid, a six-sided bar)
    if (sides >= 8) m.s.forEach((p, i) => { const [a, b] = runs[i]; p.hi = once(() => ring(profile.slice(a, b + 1), color, { sides: FINE, few: sides, turn: (turn * FINE) / sides, from: a, all: profile.length, low: cap && a === 0, high: cap && b === profile.length - 1 })); });
    if (smooth) {
        const [line, step] = [curve(profile), 6], list = Array.isArray(color) && typeof color[0] !== 'number';
        const c = list ? line.map((_, s) => color[Math.floor(s / step) % color.length]) : typeof color === 'function' ? (s, k) => color(Math.floor(s / step), k) : color;
        m.s.forEach((p, i) => { p.hi = i ? () => ({ v: [], f: [] }) : once(() => ring(line, c, { sides: FINE, few: sides, turn: (turn * FINE) / sides, from: 0, all: line.length, low: cap, high: cap })); });
    }
    return m;
};
/** six pieces for each step of a profile, on a curve through its points (it does not go inside the axis) */
const curve = (p) => p.flatMap((b, i) => {
    if (i === p.length - 1) return [b];
    const [a, c, d] = [p[i - 1] ?? b, p[i + 1], p[i + 2] ?? p[i + 1]];
    return Array.from({ length: 6 }, (_, j) => { const t = j / 6; return [0, 1].map((k) => { const v = 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3); return k ? v : Math.max(0, v); }); });
});
const FINE = 48;
const ring = (profile, color, { sides, few = sides, turn, from, all, low, high }) => {
    const v = [], f = [], rings = [];
    for (const [r, y] of profile) {
        if (r < 1e-6) { rings.push([v.length]); v.push([0, y, 0]); continue; }
        rings.push(Array.from({ length: sides }, (_, k) => { const a = ((k + turn) / sides) * Math.PI * 2; v.push([Math.cos(a) * r, y, Math.sin(a) * r]); return v.length - 1; }));
    }
    const col = (s, k) => { const c = Array.isArray(color) && typeof color[0] !== 'number' ? color[s % color.length] : color; return typeof c === 'function' ? c(s, Math.floor((k * few) / sides)) : c; };
    for (let s = 0; s + 1 < rings.length; s++) {
        const [a, b] = [rings[s], rings[s + 1]];
        const [r0, y0] = profile[s], [r1, y1] = profile[s + 1];
        const l = Math.hypot(y1 - y0, r1 - r0);
        if (l < 1e-9 || (a.length === 1 && b.length === 1)) continue;
        for (let k = 0; k < sides; k++) {
            const j = (k + 1) % sides;
            const t = ((k + 0.5 + turn) / sides) * Math.PI * 2;
            // outward: the profile goes up, the outside is on its right
            const slope = Math.cos(Math.PI / sides);
            let n = [Math.cos(t) * (y1 - y0), -(r1 - r0) * slope, Math.sin(t) * (y1 - y0)];
            const nl = Math.hypot(...n); n = n.map((x) => x / nl);
            const i = a.length === 1 ? [a[0], b[j], b[k]] : b.length === 1 ? [a[k], a[j], b[0]] : [a[k], a[j], b[j], b[k]];
            f.push({ i, n, c: col(from + s, k) });
        }
    }
    for (const [ring, up, on] of [[rings[0], -1, low], [rings.at(-1), 1, high]]) {
        if (ring.length < 3 || !on) continue;
        // a flat end: strips of four corners
        const c = col(up > 0 ? all - 2 : 0, 0);
        for (let a = 0, b = ring.length - 1; b - a >= 2; a++, b--) f.push({ i: b - a === 2 ? [ring[a], ring[a + 1], ring[b]] : [ring[a], ring[a + 1], ring[b - 1], ring[b]], n: [0, up, 0], c });
    }
    return { v, f };
};
const cylinder = (r, h, color, { top = r, ...rest } = {}) => lathe([[r, 0], [top, h]], color, rest);
const cone = (r, h, color, opts) => lathe([[r, 0], [0, h]], color, opts);
/** its middle is at (0, 0, 0); color may be a list: one for each ring from the bottom up */
const sphere = (r, color, { rings = 6, sides = 10 } = {}) => {
    const outline = (n) => Array.from({ length: n + 1 }, (_, k) => { const a = (k / n - 0.5) * Math.PI; return [k === 0 || k === n ? 0 : Math.cos(a) * r, Math.sin(a) * r]; });
    const m = lathe(outline(rings), color, { sides });
    const step = Math.ceil(24 / rings), list = Array.isArray(color) && typeof color[0] !== 'number';
    for (const p of m.s) p.hi = once(() => ring(outline(rings * step), list ? Array.from({ length: rings * step }, (_, s) => color[Math.floor(s / step) % color.length]) : color, { sides: FINE, few: sides, turn: 0, from: 0, all: rings * step + 1, low: true, high: true }));
    return m;
};
/** a flat floor seen from above, nx x nz pieces (color2: chequered) */
const plane = (w, d, color, { nx = 1, nz = 1, color2 = color } = {}) => {
    const s = [], X = (i) => (i / nx - 0.5) * w, Z = (j) => (j / nz - 0.5) * d;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) s.push({ v: [[X(i), 0, Z(j)], [X(i + 1), 0, Z(j)], [X(i + 1), 0, Z(j + 1)], [X(i), 0, Z(j + 1)]], f: [{ i: [0, 1, 2, 3], n: [0, 1, 0], c: (i + j) % 2 ? color2 : color }] });
    return new Model(s);
};
/** a convex outline [[x, y], ...] pulled out along z (d deep, the middle at z = 0) */
const prism = (points, d, color, side = color) => {
    const v = [...points.map(([x, y]) => [x, y, -d / 2]), ...points.map(([x, y]) => [x, y, d / 2])];
    const n = points.length, faces = [];
    const turns = points.map((p, k) => { const q = points[(k + 1) % n], r = points[(k + 2) % n]; return Math.sign((q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0])); }).filter(Boolean);
    if (new Set(turns).size > 1) throw new Error('model.prism: 오목한 모양은 볼록한 것 여럿으로 나눠 model.join 으로 합칩니다');
    for (let k = 0; k < n; k++) faces.push({ i: [k, (k + 1) % n, n + (k + 1) % n, n + k], c: side });
    for (const o of [0, n]) for (let a = 0, b = n - 1; b - a >= 1; a++, b--) if (b - a >= 2) faces.push({ i: b - a === 2 ? [o + a, o + a + 1, o + b] : [o + a, o + a + 1, o + b - 1, o + b], c: color });
    return convex(v, faces);
};
/** a convex outline [[radius, y], ...] (not over the axis) led once round the y axis, in as many pieces as sides; color may be a list: one for each piece */
const around = (outline, color, sides, fine = outline) => {
    const c = (k, n) => (Array.isArray(color) && typeof color[0] !== 'number' ? color[Math.floor((k * sides) / n) % color.length] : color);
    const part = (o, k, n) => {
        const v = [k, k + 1].flatMap((j) => { const a = (j / n) * Math.PI * 2; return o.map(([r, y]) => [Math.cos(a) * r, y, Math.sin(a) * r]); }), m = o.length;
        return convex(v, o.map((_, i) => ({ i: [i, (i + 1) % m, m + ((i + 1) % m), m + i], c: c(k, n) }))).s[0];
    };
    const s = Array.from({ length: sides }, (_, k) => part(outline, k, sides));
    s.forEach((p, i) => {
        p.hi = i ? () => ({ v: [], f: [] }) : once(() => { const v = [], f = []; for (let k = 0; k < FINE; k++) { const q = part(fine, k, FINE); f.push(...q.f.map((x) => ({ ...x, i: x.i.map((j) => j + v.length) }))); v.push(...q.v); } return { v, f }; });
    });
    return new Model(s);
};
/** a ring (tyre, doughnut, hoop) lying flat, its middle at (0, 0, 0): R to the middle of the tube, r how thick the tube is */
const torus = (R, r, color, { sides = 12, round = 6 } = {}) => {
    if (!(r < R)) throw new Error('model.torus(큰 반지름, 굵기, 색): 굵기는 큰 반지름보다 작아야 합니다');
    const outline = (n) => Array.from({ length: n }, (_, k) => { const a = ((k + 0.5) / n) * Math.PI * 2; return [R + Math.cos(a) * r, Math.sin(a) * r]; });
    return around(outline(round), color, sides, outline(24));
};
/** a pipe, a well, a cup without a bottom: hollow, stands on y = 0 */
const tube = (r, inner, h, color, { sides = 10 } = {}) => { if (!(inner > 0 && inner < r)) throw new Error('model.tube(바깥 반지름, 안쪽 반지름, 높이, 색)'); return around([[inner, 0], [r, 0], [r, h], [inner, h]], color, sides); };
const quarter = (r, n, from = 0) => Array.from({ length: n + 1 }, (_, k) => { const a = (k / n) * (Math.PI / 2); return [k === n ? 0 : Math.cos(a) * r, from + Math.sin(a) * r]; });
/** half a ball on the ground */
const dome = (r, color, { rings = 3, sides = 10 } = {}) => lathe(quarter(r, rings), color, { sides });
/** a pill standing on y = 0, h high in all */
const capsule = (r, h, color, { rings = 2, sides = 8 } = {}) => {
    if (h < r * 2) throw new Error('model.capsule(반지름, 전체 높이, 색): 높이는 반지름의 두 배보다 작을 수 없습니다');
    return lathe([...quarter(r, rings).map(([x, y]) => [x, r - y]).reverse(), ...quarter(r, rings, h - r).slice(h - r > r ? 0 : 1)], color, { sides });
};
/** four sides that meet in a point: w wide, d deep, h high */
const pyramid = (w, h, color, { d = w, bottom = color } = {}) => convex([[-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [w / 2, 0, d / 2], [-w / 2, 0, d / 2], [0, h, 0]],
    [{ i: [0, 1, 2, 3], c: bottom }, ...[0, 1, 2, 3].map((k) => ({ i: [k, (k + 1) % 4, 4], c: color }))]);
/** a slope that rises toward +z: w wide, h high, d long */
const wedge = (w, h, d, color, { side = color } = {}) => convex([[-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [w / 2, 0, d / 2], [-w / 2, 0, d / 2], [w / 2, h, d / 2], [-w / 2, h, d / 2]],
    [{ i: [0, 1, 2, 3], c: side }, { i: [0, 1, 4, 5], c: color }, { i: [3, 2, 4, 5], c: side }, { i: [1, 2, 4], c: side }, { i: [0, 3, 5], c: side }]);
/** stairs that rise toward +z */
const stairs = (w, h, d, color, { steps = 5, side = color } = {}) => join(...Array.from({ length: steps }, (_, k) => box(w, (h * (k + 1)) / steps, d / steps, { top: color, side }).at(0, 0, (d * (k + 0.5)) / steps - d / 2)));
const join = (...models) => new Model(models.flat().flatMap((m) => m.s));

/**
 * The three pieces of a person who can walk (actor, actorPose): { name_body, name_arm, name_leg }. 1.8 high.
 * detail: hands and shoes (11 boxes to draw instead of 7). round: a round head and chest as well (three times the work).
 */
const actor = (name, { shirt = '#3a86ff', pants = '#2b2d42', skin = '#f2c79b', hair = '#3d2b1f', shoes = '#1b1b1f', sleeve = shirt, detail = false, round = false } = {}) => ({
    [name + '_body']: round ? join(
        lathe([[0.2, 0.8], [0.24, 1.2], [0.27, 1.42], [0.09, 1.52]], shirt, { sides: 8, turn: 0.5 }).scale(1, 1, 0.72),
        sphere(0.15, [skin, skin, skin, hair, hair], { rings: 5, sides: 8 }).at(0, 1.66, 0),
        box(0.05, 0.05, 0.05, skin).at(0, 1.62, 0.155)) : join(
        box(0.44, 0.67, 0.25, shirt).at(0, 0.8, 0), box(0.25, 0.27, 0.25, skin).at(0, 1.48, 0), box(0.28, 0.1, 0.28, hair).at(0, 1.71, -0.01)),
    [name + '_arm']: detail || round ? join(box(0.12, 0.28, 0.13, sleeve).at(0, -0.26, 0), box(0.09, 0.3, 0.1, skin).at(0, -0.56, 0)) : box(0.12, 0.58, 0.13, sleeve).at(0, -0.56, 0),
    [name + '_leg']: detail || round ? join(box(0.16, 0.74, 0.18, pants).at(0, -0.74, 0), box(0.16, 0.1, 0.3, shoes).at(0, -0.84, 0.05)) : box(0.17, 0.84, 0.19, pants).at(0, -0.84, 0),
});
const tree = ({ trunk = '#7a5230', leaves = '#3f9b4f', height = 3 } = {}) => join(cylinder(0.14, height * 0.35, trunk, { sides: 6, cap: false }),
    cone(height * 0.32, height * 0.45, leaves, { sides: 7 }).at(0, height * 0.3, 0), cone(height * 0.24, height * 0.4, leaves, { sides: 7 }).at(0, height * 0.6, 0));
const rock = (r = 0.5, color = '#8d99ae') => lathe([[r * 0.8, 0], [r, r * 0.35], [r * 0.7, r * 0.8], [0, r]], color, { sides: 6 });
const house = ({ wall = '#f1e3c6', roof = '#c8553d', door = '#7a5230', w = 4, d = 4, h = 2.6 } = {}) => join(box(w, h, d, wall),
    prism([[-w * 0.6, h], [w * 0.6, h], [0, h + w * 0.42]], d * 1.1, roof), box(w * 0.2, h * 0.62, 0.08, door).at(0, 0, d / 2 + 0.02));
const car = (color = '#e63946') => join(box(1.7, 0.5, 3.9, color).at(0, 0.3, 0), prism([[-0.95, 0.8], [1.35, 0.8], [0.85, 1.35], [-0.55, 1.35]], 1.45, '#20303f', color).turn(90),
    ...[[-0.8, 1.2], [0.8, 1.2], [-0.8, -1.2], [0.8, -1.2]].map(([x, z]) => cylinder(0.34, 0.24, '#1b1b1f', { sides: 7 }).at(0, -0.12, 0).turn(0, 0, 90).at(x, 0.34, z)));

export const model = { box, lathe, cylinder, cone, sphere, dome, capsule, torus, tube, pyramid, wedge, stairs, plane, prism, join, actor, tree, rock, house, car, Model };

/** models of a work -> the lists tools/parts/3d.js reads */
export function packModels(models) {
    const L = Object.fromEntries(['M3S0', 'M3SN', 'M3R', 'M3KX', 'M3KY', 'M3KZ', 'M3KR', 'M3HX', 'M3HY', 'M3HZ', 'M3V0', 'M3VN', 'M3F0', 'M3FN', 'M3X', 'M3Y', 'M3Z', 'M3A', 'M3B', 'M3C', 'M3D', 'M3NX', 'M3NY', 'M3NZ', 'M3ND', 'M3K', 'C3'].map((k) => [k, []]));
    const ramps = new Map();
    const names = {};
    const round = (x, k = 10000) => Math.round(x * k) / k + 0;
    const ramp = (c, glow) => {
        const key = JSON.stringify([c, glow]);
        if (!ramps.has(key)) {
            ramps.set(key, L.C3.length + 1);
            const rgb = colour(c);
            for (let i = 0; i < LEVELS; i++) {
                const k = glow ? 1 : 0.46 + 0.62 * (i / (LEVELS - 1)), cold = glow ? 0 : 10 * (1 - i / (LEVELS - 1));
                L.C3.push('#' + [0, 1, 2].map((j) => Math.max(0, Math.min(255, Math.round(rgb[j] * k + (j === 2 ? cold : 0)))).toString(16).padStart(2, '0')).join(''));
            }
        }
        return ramps.get(key);
    };
    for (const [name, m] of Object.entries(models)) {
        if (!(m instanceof Model)) throw new Error(`models.${name}: model.box(...) 같은 것이 와야 합니다`);
        names[name] = L.M3S0.push(L.M3V0.length + 1);
        L.M3SN.push(m.s.length);
        L.M3R.push(round(Math.max(0, ...m.s.flatMap((p) => p.v.map((q) => Math.hypot(...q))))));
        for (const { v, f } of m.s) {
            const lo = [0, 1, 2].map((k) => Math.min(...v.map((p) => p[k]))), hi = [0, 1, 2].map((k) => Math.max(...v.map((p) => p[k])));
            const mid = lo.map((x, k) => (x + hi[k]) / 2);
            // a box along the axes has a cheaper way: its faces in the order of box()
            const order = [[0, -1, 0], [0, 1, 0], [0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]].map((n) => f.find((x) => dot(x.n, n) > 0.999999));
            const isBox = v.length === 8 && f.length === 6 && order.every(Boolean) && v.every((p) => p.every((x, k) => Math.min(x - lo[k], hi[k] - x) < 1e-6));
            [L.M3KX, L.M3KY, L.M3KZ].forEach((l, k) => l.push(round(mid[k])));
            [L.M3HX, L.M3HY, L.M3HZ].forEach((l, k) => l.push(isBox ? round((hi[k] - lo[k]) / 2) : 0));
            L.M3KR.push(round(Math.max(...v.map((p) => Math.hypot(...sub(p, mid))))));
            if (v.length > 200) throw new Error(`models.${name}: 덩어리 하나의 꼭짓점은 200개까지입니다 (${v.length}개): sides 나 rings 를 줄입니다`);
            L.M3VN.push(v.length); L.M3V0.push(L.M3X.length + 1); L.M3F0.push(L.M3A.length + 1); L.M3FN.push(f.length);
            for (const p of v) [L.M3X, L.M3Y, L.M3Z].forEach((l, k) => l.push(round(p[k] - round(mid[k]))));
            for (const x of isBox ? order : f) {
                [L.M3A, L.M3B, L.M3C].forEach((l, k) => l.push(x.i[k] + 1));
                L.M3D.push(x.i.length > 3 ? x.i[3] + 1 : 0);
                [L.M3NX, L.M3NY, L.M3NZ].forEach((l, k) => l.push(round(x.n[k])));
                L.M3ND.push(round(dot(x.n, sub(v[x.i[0]], mid))));
                L.M3K.push(ramp(x.c, x.glow));
            }
        }
    }
    for (const [k, l] of Object.entries(L)) if (l.length > LIST_MAX) throw new Error(`모델이 너무 큽니다: ${k} ${l.length}개 (모든 모델의 꼭짓점과 면은 합쳐서 ${LIST_MAX}개까지)`);
    const what = '모델';
    const people = Object.fromEntries(Object.keys(names).filter((n) => n.endsWith('_body') && n.slice(0, -5) + '_arm' in names).map((n) => [n.slice(0, -5), names[n]]));
    return { data: L, consts: {}, names, nameArgs: { mesh: { index: 0, names, what }, meshTurned: { index: 0, names, what }, actor: { index: 0, names: people, what: '사람 (model.actor)' }, actorPose: { index: 0, names: people, what: '사람 (model.actor)' } } };
}
