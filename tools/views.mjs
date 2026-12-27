// Pictures of a model from all round, drawn while building: `views(model.sphere(1, '#ff8a1c').rough(), { size: 160, turns: 36 })`
// gives the pictures of a sprite, turnTo('id', yaw, tilt) (tools/parts/view.js) shows the right one. The work itself
// calculates nothing, so the model may be round, smooth and finely coloured.
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { colour } from './colour.mjs';
import { pngFile } from './png.mjs';
import { ROOT } from './credit.mjs';

const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 - 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** soft noise 0..1 at a point; g: gets its slope */
function noise(x, y, z, g) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    const a = x - X, b = y - Y, c = z - Z;
    const u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), w = c * c * (3 - 2 * c);
    const n000 = hash(X, Y, Z), n100 = hash(X + 1, Y, Z), n010 = hash(X, Y + 1, Z), n110 = hash(X + 1, Y + 1, Z);
    const n001 = hash(X, Y, Z + 1), n101 = hash(X + 1, Y, Z + 1), n011 = hash(X, Y + 1, Z + 1), n111 = hash(X + 1, Y + 1, Z + 1);
    const k1 = n100 - n000, k2 = n010 - n000, k3 = n001 - n000;
    const k4 = n000 - n100 - n010 + n110, k5 = n000 - n010 - n001 + n011, k6 = n000 - n100 - n001 + n101;
    const k7 = -n000 + n100 + n010 - n110 + n001 - n101 - n011 + n111;
    if (g) {
        g[0] = 6 * a * (1 - a) * (k1 + k4 * v + k6 * w + k7 * v * w);
        g[1] = 6 * b * (1 - b) * (k2 + k4 * u + k5 * w + k7 * u * w);
        g[2] = 6 * c * (1 - c) * (k3 + k5 * v + k6 * u + k7 * u * v);
    }
    return n000 + k1 * u + k2 * v + k3 * w + k4 * u * v + k5 * v * w + k6 * u * w + k7 * u * v * w;
}
/** for .skin((x, y, z) => ...): soft noise, 0 to 1; size: how big its spots are */
export const noise3 = (x, y, z, size = 1) => noise(x / size, y / size, z / size, null);

/** where a point of the finished model was when .skin() or .rough() was called: the inverse of the moves since then */
function backTo(o) {
    const [p, a, b, c] = [o[0], ...[1, 2, 3].map((k) => o[k].map((x, i) => x - o[0][i]))];
    const det = a[0] * (b[1] * c[2] - b[2] * c[1]) - b[0] * (a[1] * c[2] - a[2] * c[1]) + c[0] * (a[1] * b[2] - a[2] * b[1]);
    const m = [[b[1] * c[2] - b[2] * c[1], b[2] * c[0] - b[0] * c[2], b[0] * c[1] - b[1] * c[0]], [c[1] * a[2] - c[2] * a[1], c[2] * a[0] - c[0] * a[2], c[0] * a[1] - c[1] * a[0]], [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]].map((r) => r.map((x) => x / det));
    return { p, m };
}

/** the triangles of a model: corners with the normals of a smooth surface (edges sharper than 45 degrees stay edges) */
function triangles(model) {
    const out = [];
    for (const piece of model.s) {
        const g = piece.hi?.() ?? piece;
        const at = g.v.map(() => []);
        g.f.forEach((f) => f.i.forEach((i) => at[i].push(f.n)));
        const look = piece.look ?? {};
        const how = { skin: look.skin && { f: look.skin.f, ...backTo(look.skin.o) }, rough: look.rough && { ...look.rough, ...backTo(look.rough.o) }, shine: look.shine ?? 0.12 };
        for (const f of g.f) {
            const normals = f.i.map((i) => unit(at[i].reduce((s, n) => (dot(n, f.n) > 0.7 ? [s[0] + n[0], s[1] + n[1], s[2] + n[2]] : s), [0, 0, 0])));
            const c = colour(f.c);
            for (let k = 1; k + 1 < f.i.length; k++) out.push({ v: [0, k, k + 1].map((j) => g.v[f.i[j]]), n: [0, k, k + 1].map((j) => normals[j]), face: f.n, both: g.f.length === 1, c, glow: f.glow, how });
        }
    }
    return out;
}

const LIGHT = unit([-0.5, 0.68, 0.6]);

function render(tris, { size, yaw, tilt, mid, radius }) {
    const S = size * 2, far = radius * 6, zoom = (S / 2 - 1.5) * Math.sqrt(far * far - radius * radius) / radius;
    const [ca, sa, cb, sb] = [yaw, tilt].flatMap((d) => [Math.cos(d * Math.PI / 180), Math.sin(d * Math.PI / 180)]);
    // seen from the front (z towards the viewer, so x is mirrored); yaw: the near side goes right, tilt: it goes up
    const R = [[-ca, 0, sa], [sa * sb, cb, ca * sb], [sa * cb, -sb, ca * cb]];
    const turn = (p) => R.map((r) => dot(r, p));
    const back = (p) => [0, 1, 2].map((k) => R[0][k] * p[0] + R[1][k] * p[1] + R[2][k] * p[2]);
    const light = back(LIGHT), eye = back([0, 0, 1]), up = back([0, 1, 0]), half = unit([light[0] + eye[0], light[1] + eye[1], light[2] + eye[2]]);
    const near = new Float64Array(S * S), who = new Int32Array(S * S).fill(-1);
    const flat = [];
    tris.forEach((t, k) => {
        const p = t.v.map((q) => turn([q[0] - mid[0], q[1] - mid[1], q[2] - mid[2]]));
        const n = turn(t.face);
        if (!t.both && n[0] * -p[0][0] + n[1] * -p[0][1] + n[2] * (far - p[0][2]) <= 0) return;
        const q = p.map((c) => { const w = 1 / (far - c[2]); return [S / 2 + c[0] * zoom * w, S / 2 - c[1] * zoom * w, w]; });
        const [a, b, c] = q;
        const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        if (Math.abs(area) < 1e-9) return;
        flat[k] = { q, area };
        const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(S - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
        const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(S - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            const X = x + 0.5, Y = y + 0.5;
            const wb = ((X - a[0]) * (c[1] - a[1]) - (Y - a[1]) * (c[0] - a[0])) / area, wc = ((b[0] - a[0]) * (Y - a[1]) - (b[1] - a[1]) * (X - a[0])) / area;
            if (wb < 0 || wc < 0 || wb + wc > 1) continue;
            const w = a[2] + wb * (b[2] - a[2]) + wc * (c[2] - a[2]);
            const o = y * S + x;
            if (w > near[o]) { near[o] = w; who[o] = k; }
        }
    });
    const slope = [0, 0, 0];
    const shade = (k, X, Y) => {
        const t = tris[k], { q: [a, b, c], area } = flat[k];
        let wb = ((X - a[0]) * (c[1] - a[1]) - (Y - a[1]) * (c[0] - a[0])) / area, wc = ((b[0] - a[0]) * (Y - a[1]) - (b[1] - a[1]) * (X - a[0])) / area;
        let wa = (1 - wb - wc) * a[2]; wb *= b[2]; wc *= c[2];
        const w = wa + wb + wc; wa /= w; wb /= w; wc /= w;
        const mix = (l, i) => l[0][i] * wa + l[1][i] * wb + l[2][i] * wc;
        const p = [mix(t.v, 0), mix(t.v, 1), mix(t.v, 2)];
        let n = unit([mix(t.n, 0), mix(t.n, 1), mix(t.n, 2)]);
        let rgb = t.c;
        const { skin, rough, shine } = t.how;
        if (skin) { const d = [p[0] - skin.p[0], p[1] - skin.p[1], p[2] - skin.p[2]]; const own = skin.f(dot(skin.m[0], d), dot(skin.m[1], d), dot(skin.m[2], d)); if (own) rgb = colour(own); }
        if (t.glow) return rgb;
        if (rough) {
            const d = [p[0] - rough.p[0], p[1] - rough.p[1], p[2] - rough.p[2]], m = rough.m, s = rough.size;
            noise(dot(m[0], d) / s, dot(m[1], d) / s, dot(m[2], d) / s, slope);
            const g = [0, 1, 2].map((i) => m[0][i] * slope[0] + m[1][i] * slope[1] + m[2][i] * slope[2]), along = dot(g, n);
            n = unit(n.map((x, i) => x - rough.amount * (g[i] - along * n[i])));
        }
        if (t.both && dot(n, eye) < 0) n = n.map((x) => -x);
        const facing = Math.max(0, dot(n, eye));
        const lit = (0.36 + 0.78 * Math.max(0, dot(n, light)) + 0.07 * dot(n, up)) * (0.72 + 0.28 * facing);
        const spark = shine * 230 * Math.max(0, dot(n, half)) ** (14 + 60 * shine);
        return [rgb[0] * lit + spark, rgb[1] * lit + spark, rgb[2] * lit + 10 * (1 - Math.min(1, lit)) + spark];
    };
    const rgba = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const o = (y * 2) * S + x * 2;
        const at = [o, o + 1, o + S, o + S + 1];
        let r = 0, g = 0, b = 0, n = 0;
        for (let i = 0; i < 4; i++) {
            const k = who[at[i]];
            if (k < 0 || at.slice(0, i).some((q) => who[q] === k)) continue;
            // one colour for all of the pixel's points on the same triangle
            let X = 0, Y = 0, m = 0;
            for (let j = i; j < 4; j++) if (who[at[j]] === k) { X += x * 2 + (j & 1) + 0.5; Y += y * 2 + (j >> 1) + 0.5; m++; }
            const c = shade(k, X / m, Y / m);
            r += Math.min(255, Math.max(0, c[0])) * m; g += Math.min(255, Math.max(0, c[1])) * m; b += Math.min(255, Math.max(0, c[2])) * m; n += m;
        }
        if (n) rgba.set([r / n, g / n, b / n, n === 4 ? 255 : n * 64], (y * size + x) * 4);
    }
    return rgba;
}

/** 255 colours that serve all the pictures (halving the widest box of colours until there are enough) */
function palette(images) {
    const count = new Map();
    for (const p of images) for (let i = 0; i < p.length; i += 4) if (p[i + 3]) { const k = ((p[i + 3] >> 6) << 18) | ((p[i] >> 2) << 12) | ((p[i + 1] >> 2) << 6) | (p[i + 2] >> 2); count.set(k, (count.get(k) ?? 0) + 1); }
    const part = (k, c) => (c === 3 ? (k >> 18) * 24 : (k >> (12 - 6 * c)) & 63);
    const box = (keys) => { const w = [0, 1, 2, 3].map((c) => { let lo = 99, hi = 0; for (const k of keys) { const v = part(k, c); if (v < lo) lo = v; if (v > hi) hi = v; } return hi - lo; }); const c = w.indexOf(Math.max(...w)); return { keys, c, wide: w[c], n: keys.reduce((s, k) => s + count.get(k), 0) }; };
    const boxes = [box([...count.keys()])];
    while (boxes.length < 255) {
        let best = -1, most = 0;
        boxes.forEach((b, i) => { const v = b.wide * Math.sqrt(b.n); if (b.keys.length > 1 && v > most) { most = v; best = i; } });
        if (best < 0) break;
        const [b] = boxes.splice(best, 1);
        b.keys.sort((p, q) => part(p, b.c) - part(q, b.c));
        // where the value changes, as near to the middle as there is
        let sum = 0, cut = 1, off = Infinity;
        for (let i = 1; i < b.keys.length; i++) { sum += count.get(b.keys[i - 1]); const d = Math.abs(sum - b.n / 2); if (d < off && part(b.keys[i], b.c) !== part(b.keys[i - 1], b.c)) { off = d; cut = i; } }
        boxes.push(box(b.keys.slice(0, cut)), box(b.keys.slice(cut)));
    }
    const index = new Map();
    const colours = [[0, 0, 0, 0], ...boxes.map((b, i) => { const s = [0, 0, 0, 0]; for (const k of b.keys) { index.set(k, i + 1); const n = count.get(k); s[0] += part(k, 0) * 4.05 * n; s[1] += part(k, 1) * 4.05 * n; s[2] += part(k, 2) * 4.05 * n; s[3] += [32, 64, 128, 255][k >> 18] * n; } return s.map((x) => Math.round(x / b.n)); })];
    return { colours, of: (p, i) => (p[i + 3] ? index.get(((p[i + 3] >> 6) << 18) | ((p[i] >> 2) << 12) | ((p[i + 1] >> 2) << 6) | (p[i + 2] >> 2)) : 0) };
}

const SELF = createHash('sha1').update(fs.readFileSync(url.fileURLToPath(import.meta.url))).digest('hex');
/** what decides the pictures; a colour function is asked at many points, for what it uses from outside may change */
function keyOf(model, o) {
    const h = createHash('sha1').update(SELF + JSON.stringify(o));
    for (const p of model.s) {
        const g = p.hi?.() ?? p;
        h.update(JSON.stringify([g.v, g.f, p.look]));
        const f = p.look?.skin?.f;
        if (f) for (let i = 0; i < 600; i++) h.update(String(f((hash(i, 1, 0) - 0.5) * 3, (hash(i, 2, 0) - 0.5) * 3, (hash(i, 3, 0) - 0.5) * 3)));
    }
    return h.digest('hex');
}

/**
 * A model as pictures for a sprite, from `turns` sides and `tilts` heights: sprite('ball', { pictures: views(model, { size: 160, turns: 36, tilts: 5 }) }),
 * in the code turnTo('ball', yaw, tilt). tilts 1: always seen at `tilt` degrees (-20: a little from above); more: from low to high.
 */
export function views(model, { size = 160, turns = 36, tilts = 1, tilt = -20, low = -60, high = 60, name = 'view' } = {}) {
    if (!model?.s?.length) throw new Error('views: 첫 인자는 모델입니다 (model.sphere(...), model.join(...) …)');
    if (!(size >= 8 && size <= 480)) throw new Error(`views: size 는 8에서 480까지입니다 (${size})`);
    if (turns * tilts > 400) throw new Error(`views: 그림이 ${turns * tilts}장입니다. 400장까지: turns 나 tilts 를 줄입니다`);
    const v = model.s.flatMap((p) => (p.hi?.() ?? p).v);
    const mid = [0, 1, 2].map((k) => { let lo = Infinity, hi = -Infinity; for (const p of v) { lo = Math.min(lo, p[k]); hi = Math.max(hi, p[k]); } return (lo + hi) / 2; });
    const o = { size: Math.round(size), turns, tilts, tilt, low, high };
    const file = path.join(ROOT, 'out', '.cache', `views-${keyOf(model, o)}.json.gz`);
    let bufs;
    try { bufs = JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString()).map((b) => Buffer.from(b, 'base64')); } catch {
        const radius = Math.max(...v.map((p) => Math.hypot(p[0] - mid[0], p[1] - mid[1], p[2] - mid[2])));
        const tris = triangles(model);
        const images = [];
        for (let r = 0; r < tilts; r++) for (let k = 0; k < turns; k++) images.push(render(tris, { size: o.size, yaw: (k * 360) / turns, tilt: tilts > 1 ? low + ((high - low) * r) / (tilts - 1) : tilt, mid, radius }));
        const { colours, of } = palette(images);
        bufs = images.map((p) => { const px = new Uint8Array(o.size * o.size); for (let i = 0; i < px.length; i++) px[i] = of(p, i * 4); return pngFile(o.size, o.size, px, colours); });
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, zlib.gzipSync(JSON.stringify(bufs.map((b) => b.toString('base64')))));
        // the 20 newest are kept
        const old = fs.readdirSync(path.dirname(file)).filter((f) => /^views-\w+\.json\.gz$/.test(f)).map((f) => path.join(path.dirname(file), f)).map((f) => [fs.statSync(f).mtimeMs, f]).sort((a, b) => b[0] - a[0]).slice(20);
        for (const [, f] of old) fs.rmSync(f, { force: true });
    }
    const all = bufs.map((buf, i) => ({ name: `${name}_${i + 1}`, buf, w: o.size, h: o.size }));
    all[0].views = { turns, tilts, low, high };
    return all;
}
