// Land with hills, to fly, drive or walk over in 3D. The heights and colours are worked out here, while building; the
// work draws what the camera sees of them (tools/parts/land.js). Part of the Entry AI kit. Made by spyoham.
import { sprite, pic } from './kit.mjs';
import { colour, mix as blend } from './colour.mjs';

const mix = (a, b, t) => blend(a, b, Math.max(0, Math.min(1, t))).slice(0, 3);
const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const FOGS = 9;           // from clear to all fog

/** what grows where: low to high, the steep places, the trees; how high and how wide the hills are, how the sky looks */
const STYLES = {
    hills: { ground: ['#8fcf5f', '#6fbf4f', '#4f9f45', '#86a35a'], steep: '#8a7458', tree: '#2f7d3c', height: 9, wide: 9, sky: ['#dff1fb', '#8ecbf0', '#4d9fe0'], water: '#3f8fd0', sand: '#e6d8a0' },
    mountains: { ground: ['#6fa554', '#7d8f5c', '#8b8780', '#f4f8fb'], steep: '#6d6762', tree: '#2c6340', height: 26, wide: 11, sky: ['#e3eef6', '#9cc6e8', '#5a93cf'], water: '#3a7fb8', sand: '#b9b19a', ridge: true },
    desert: { ground: ['#e9c983', '#e2b56a', '#d59a55', '#c98550'], steep: '#b06b42', tree: '#5f8a4a', height: 7, wide: 8, sky: ['#fbe9cf', '#f3c98f', '#6fb0dc'], water: '#3fa7a0', sand: '#f0dcae' },
    snow: { ground: ['#eef5fb', '#e2edf7', '#d3e3f1', '#ffffff'], steep: '#8d9db0', tree: '#3f6d62', height: 10, wide: 9, sky: ['#eef4f9', '#bcd6ea', '#7fb0d8'], water: '#7fb7d9', sand: '#dfe9f2' },
};

/**
 * size: squares along a side (even, up to 62); cell: how wide a square is (so the land goes from -size * cell / 2 to size * cell / 2 in x and z);
 * style: hills mountains desert snow; height, wide: of the hills (in units, in squares); water: the height of the water (null: none); island: true: the sea all round;
 * trees: how many; flat: [[x, z, radius], ...] places made level (a start, a runway); far: squares until all is fog (even), fine: near the camera small squares: 1 (walking, driving), 2 farther (nicer, slower), 0 only large ones, four in one (flying: the fastest); sky: [horizon, middle, top];
 * own shapes: heights: (x, z) => y, color: (x, y, z, steep 0..1) => colour or null (as the style has it).
 *   const ground = land({ style: 'hills', trees: 80 });   uses: [ground],   objects: [display, pen, ...ground.objects] (the sky, behind the object that draws)
 */
export function land({ size = 40, cell = 5, style = 'hills', seed = 1, height = null, wide = null, water = null, island = false, trees = 0, flat = [], far = 10, fine = 1, sky = null, fog = null, heights = null, color = null, scene = null, id = 'land' } = {}) {
    const look = STYLES[style];
    if (!look) throw new Error(`land({ style: '${style}' }): ${Object.keys(STYLES).join(' ')}`);
    if (size % 2 || size < 8 || size > 62) throw new Error(`land({ size: ${size} }): 8에서 62 사이의 짝수`);
    if (![0, 1, 2, 3].includes(fine)) throw new Error(`land({ fine: ${fine} }): 0 1 2 3`);
    if (far % 2 || far < 6 || far > 24) throw new Error(`land({ far: ${far} }): 6에서 24 사이의 짝수 (10이면 보통, 클수록 느림)`);
    const tall = height ?? look.height, broad = wide ?? look.wide, n = size, half = n / 2;
    let state = (seed * 7919 + 17) >>> 0;
    const rnd = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
    // ---- smooth noise, 0..1
    const lattice = new Map(), at = (i, j, o) => { const k = `${o},${i},${j}`; let v = lattice.get(k); if (v === undefined) { let h = Math.imul(i + 1013, 374761393) ^ Math.imul(j + 2027, 668265263) ^ Math.imul(o + seed * 31 + 7, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); v = ((h ^ (h >>> 16)) >>> 0) / 4294967296; lattice.set(k, v); } return v; };
    const soft = (t) => t * t * (3 - 2 * t), noise = (x, y, o) => { const i = Math.floor(x), j = Math.floor(y), u = soft(x - i), v = soft(y - j); return (at(i, j, o) * (1 - u) + at(i + 1, j, o) * u) * (1 - v) + (at(i, j + 1, o) * (1 - u) + at(i + 1, j + 1, o) * u) * v; };
    const shape = (i, j) => {
        let v = 0, w = 0;
        for (let o = 0, k = 1; o < 3; o++, k *= 0.42) { const s = noise((i / broad) * 2 ** o, (j / broad) * 2 ** o, o); v += (look.ridge ? 1 - Math.abs(2 * s - 1) : s) * k; w += k; }
        return Math.max(0, (v / w - 0.22) / 0.62) ** (look.ridge ? 1.6 : 1.25);
    };
    const H = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
        let y = heights ? Number(heights((i - half) * cell, (j - half) * cell)) : shape(i, j) * tall;
        if (!Number.isFinite(y)) throw new Error('land({ heights: (x, z) => y }): 수가 아닌 높이');
        if (island) { const r = Math.hypot(i - half, j - half) / half; y = y * soft(Math.max(0, Math.min(1, (1 - r) * 2.6))) - Math.max(0, r - 0.72) * tall * 0.8; }
        H.push(y);
    }
    const sea = water ?? (island ? tall * 0.08 : null), corner = (i, j) => j * (n + 1) + i;
    for (const [x, z, r] of flat) {
        const u = x / cell + half, v = z / cell + half, w = r / cell, y = Math.max(H[corner(Math.round(Math.max(0, Math.min(n, u))), Math.round(Math.max(0, Math.min(n, v))))], sea === null ? -Infinity : sea + 0.4);
        for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const d = Math.hypot(i - u, j - v), k = soft(Math.max(0, Math.min(1, (w + 3 - d) / 3))); if (d < w + 3) H[corner(i, j)] += (y - H[corner(i, j)]) * k; }
    }
    if (sea !== null) for (let k = 0; k < H.length; k++) H[k] = Math.max(H[k], sea);
    for (let k = 0; k < H.length; k++) H[k] = Math.round(H[k] * 100) / 100;
    const low = Math.min(...H), high = Math.max(...H);
    // ---- a colour for every square: by height and slope, in the light (from the left, high), a little uneven
    const mist = fog ?? (sky ?? look.sky)[0], sun = [0.45, 0.8, -0.4], palette = new Map(), C = [], T = [], shown = [], ink = (c) => { const key = hex(step(c)); if (!palette.has(key)) palette.set(key, palette.size); return palette.get(key) * FOGS + 1; }, y4 = (i, j) => [H[corner(i, j)], H[corner(i + 1, j)], H[corner(i, j + 1)], H[corner(i + 1, j + 1)]];
    const step = (c) => c.map((v) => Math.max(0, Math.min(255, Math.round(v / 6) * 6)));
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const [a, b, c, d] = y4(i, j), gx = (b + d - a - c) / 2 / cell, gz = (c + d - a - b) / 2 / cell, long = Math.hypot(gx, 1, gz), mid = (a + b + c + d) / 4, steep = Math.min(1, Math.hypot(gx, gz) / 1.1);
        const wet = sea !== null && Math.max(a, b, c, d) <= sea + 0.001, k = high > low ? (mid - low) / (high - low) : 0, t = k * (look.ground.length - 1), g = Math.min(look.ground.length - 2, Math.floor(t));
        let base = wet ? mix(look.water, '#ffffff', noise(i / 2.3, j / 2.3, 9) * 0.14) : mix(mix(look.ground[g], look.ground[g + 1], t - g), look.steep, (steep - 0.45) * 2.2);
        if (!wet && sea !== null && mid < sea + tall * 0.05 + 0.15) base = mix(base, look.sand, 0.8);
        const own = color?.((i + 0.5 - half) * cell, mid, (j + 0.5 - half) * cell, steep);
        if (own) base = colour(own).slice(0, 3);
        const lit = wet ? 1 : 0.62 + 0.52 * Math.max(0, (-gx * sun[0] + sun[1] - gz * sun[2]) / long / Math.hypot(...sun)) + (at(i, j, 77) - 0.5) * 0.06;
        shown.push(base.map((v) => v * lit));
        C.push(ink(shown.at(-1)));
        T.push(wet ? -1 : steep > 0.6 ? -2 : 0);
    }
    // (four squares in one, for what is far away; their list goes on behind the small ones)
    const four = (i, j) => [j * 2 * n + i * 2, j * 2 * n + i * 2 + 1, (j * 2 + 1) * n + i * 2, (j * 2 + 1) * n + i * 2 + 1], free = T.map((t) => t === 0), big = Array(half * half).fill(0);
    for (let j = 0; j < half; j++) for (let i = 0; i < half; i++) C.push(ink([0, 1, 2].map((k) => four(i, j).reduce((sum, c) => sum + shown[c][k], 0) / 4)));
    if (palette.size * FOGS > 5000) throw new Error('land: 색이 너무 많습니다 (color 가 주는 색을 줄입니다)');
    const near = (i, j) => flat.some(([x, z, r]) => Math.hypot((i + 0.5 - half) * cell - x, (j + 0.5 - half) * cell - z) < r + cell);
    for (let k = 0, tries = 0; k < trees && tries < trees * 40; tries++) {
        const i = Math.floor(rnd() * n), j = Math.floor(rnd() * n), c = j * n + i;
        // (they stand in woods, not evenly)
        const b = Math.floor(j / 2) * half + Math.floor(i / 2);
        if (T[c] !== 0 || big[b] || near(i, j) || noise(i / 5, j / 5, 5) < 0.42 + rnd() * 0.2) continue;
        T[c] = big[b] = (c + 1) * 100 + 37 + Math.floor(rnd() * 31); free[c] = false; k++;      // (its square and how tall it is, in fiftieths of a square)
    }
    const fogged = (c) => Array.from({ length: FOGS }, (_, k) => hex(mix(c, mist, (k / (FOGS - 1)) ** 1.35 * 0.97)));
    const y = (x, z) => { const u = Math.max(0, Math.min(n - 1e-4, x / cell + half)), v = Math.max(0, Math.min(n - 1e-4, z / cell + half)), i = Math.floor(u), j = Math.floor(v), [a, b, c, d] = y4(i, j); return (a + (b - a) * (u - i)) * (1 - v + j) + (c + (d - c) * (u - i)) * (v - j); };
    // the sky: a picture whose middle is the horizon, fog below it, as high as the camera may look up or down
    const [horizon, middle, top] = [...(sky ?? look.sky), ...(sky ?? look.sky).slice(-1), ...(sky ?? look.sky).slice(-1)], air = [[0, mist], [0.02, mist], [0.05, horizon], [0.19, middle], [0.45, top], [1, top]];
    const heaven = (t) => { const k = air.findIndex(([a]) => a >= t); return k < 1 ? colour(mist).slice(0, 3) : mix(air[k - 1][1], air[k][1], (t - air[k - 1][0]) / (air[k][0] - air[k - 1][0])); };
    const back = sprite(id + '_sky', { name: '하늘', scene, pictures: [pic.gradient(484, 1080, Array.from({ length: 55 }, (_, k) => (k < 28 ? hex(heaven((27 - k) / 27)) : hex(colour(mist)))), { name: 'sky' })] });
    const source = `// 하늘: 지평선에 맞춰 오르내림\non('${scene === null ? 'start' : 'scene'}', '${id}_sky', function () { for (;;) { setY(clamp(0 - FOC3 * C3SP / Math.max(C3CP, 0.01), -400, 400)); } });\n`;
    return {
        objects: [back], source,
        data: { LAND_H: H, LAND_C: C, LAND_T: [...T.map((t) => Math.max(0, t)), ...big], LAND_P: [...palette.keys()].flatMap(fogged), LAND_G: [...fogged(look.tree), ...fogged(hex(mix(look.tree, '#000000', 0.28)))] },
        consts: { LAND_N: n, LAND_CELL: cell, LAND_FAR: far, LAND_NEAR: fine, LAND_ROOM: Math.max(far + 2, fine * 4 + 3), LAND_LOW: low, LAND_HIGH: high, LAND_EDGE: half * cell, LAND_WATER: sea ?? -1000 },
        /** the height at a place, as landY(x, z) gives it while the work runs */
        y,
        /** count places on dry, not steep land without a tree, at least `apart` from each other: [{ x, y, z }] */
        spots(count, { apart = cell * 3, inside = 0.85, from = [] } = {}) {
            const out = [], all = [...from];
            for (let tries = 0; out.length < count && tries < count * 400; tries++) {
                const i = Math.floor(half + (rnd() - 0.5) * n * inside), j = Math.floor(half + (rnd() - 0.5) * n * inside), x = (i + 0.5 - half) * cell, z = (j + 0.5 - half) * cell;
                if (free[j * n + i] && all.every((p) => Math.hypot(p.x - x, p.z - z) >= apart)) { const p = { x, y: Math.round(y(x, z) * 100) / 100, z }; out.push(p); all.push(p); }
            }
            if (out.length < count) throw new Error(`land(...).spots(${count}): ${out.length}곳밖에 없습니다 (apart 를 줄입니다)`);
            return out;
        },
        /** the land from above, north (+z) up; size: pixels a square */
        plan({ size: s = 2, name = 'plan' } = {}) {
            const c = [...palette.keys()], m = 2;
            return pic.paint(n * s + m * 2, n * s + m * 2, (px, py) => { const i = Math.floor((px - m) / s), j = n - 1 - Math.floor((py - m) / s); return i < 0 || j < 0 || i >= n || j >= n || px < m || py < m ? '#ffffffcc' : T[j * n + i] > 0 ? look.tree : c[(C[j * n + i] - 1) / FOGS]; }, { name });
        },
    };
}
