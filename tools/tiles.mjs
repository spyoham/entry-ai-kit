// The squares of a tile map (tilemap in kit.mjs), drawn in the style of the other pictures: grass, brick, ice, water, spikes …
// Squares that belong together are one shape with round corners, one outline and a cap where nothing is above.
// Part of the Entry AI kit. Made by spyoham.
import { mix } from './colour.mjs';
import { css, svgPicture } from './svg.mjs';
import { dark, light } from './art.mjs';
const r1 = (v) => Math.round(v * 10) / 10;

/** kind: colour, cap (on the upper edge), solid (false: one goes through) */
const KIND = {
    grass: { color: '#a06f47', top: '#62b94b' }, dirt: { color: '#a06f47' }, sand: { color: '#e2bf7d', top: '#f8e6b4' }, snow: { color: '#8a9dbd', top: '#ffffff' },
    stone: { color: '#8f9bb0' }, brick: { color: '#c0654a' }, wood: { color: '#c08a52' }, metal: { color: '#7f8eaa' }, ice: { color: '#a4dff9' },
    candy: { color: '#f79ac6', top: '#fff6fb' }, hedge: { color: '#459c55' }, wall: { color: '#8a9bd6' }, neon: { color: '#151a3d', top: '#29e6ff' }, cloud: { color: '#ffffff' }, crate: { color: '#cb9256' },
    plain: { color: '#8a5a3b' },
    spikes: { color: '#ccd6e4', solid: false }, water: { color: '#3f9bea', solid: false }, lava: { color: '#f3631c', solid: false }, ladder: { color: '#c08a52', solid: false }, floor: { color: '#cbb793', solid: false },
};
export const TILE_KINDS = Object.keys(KIND).filter((k) => k !== 'plain');
/** what stands behind the others */
const BEHIND = ['floor', 'water', 'lava', 'spikes'];
/** the ground that goes with a theme */
const GROUND = { sky: 'grass', candy: 'candy', forest: 'grass', space: 'metal', wood: 'wood', paper: 'dirt', neon: 'neon', castle: 'stone', ocean: 'sand', school: 'brick', sunset: 'grass', clean: 'metal', spooky: 'stone', retro: 'brick' };
export const groundOf = (theme) => GROUND[theme] ?? 'grass';

/** 'brick', { kind: 'brick', color }, { color, top } as in a map of one's own -> all that is needed */
export function tileOf(t, letter) {
    const own = typeof t === 'string' ? { kind: t } : { ...t };
    const kind = own.kind ?? 'plain';
    if (!Object.hasOwn(KIND, kind)) throw new Error(`tilemap: tiles['${letter}'] 의 '${kind}' 은 없습니다 (${TILE_KINDS.join(', ')}, 또는 { color, top, solid, art })`);
    return { ...KIND[kind], ...own, kind, solid: own.solid ?? KIND[kind].solid ?? true };
}

/** numbers 0..1 that are always the same for a square */
function dice(c, r) { let s = (Math.imul(c + 101, 73856093) ^ Math.imul(r + 57, 19349663)) >>> 0; return (a = 1, b = null) => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); const v = ((t ^ (t >>> 14)) >>> 0) / 4294967296; return b === null ? v * a : a + v * (b - a); }; }

/** the edge around squares, with round corners. has(c, r); squares c0..c1, r0..r1 (r from the top) */
function around(has, c0, c1, r0, r9, S, R) {
    const inside = (c, r) => c >= c0 && c <= c1 && r >= r0 && r <= r9 && has(c, r), from = new Map();
    const add = (x, y, X, Y) => { const k = `${x},${y}`; if (!from.has(k)) from.set(k, []); from.get(k).push([X, Y]); };
    for (let r = r0; r <= r9; r++) for (let c = c0; c <= c1; c++) if (inside(c, r)) {
        if (!inside(c, r - 1)) add(c, r, c + 1, r);
        if (!inside(c + 1, r)) add(c + 1, r, c + 1, r + 1);
        if (!inside(c, r + 1)) add(c + 1, r + 1, c, r + 1);
        if (!inside(c - 1, r)) add(c, r + 1, c, r);
    }
    let d = '';
    while (from.size) {
        const [first] = from.keys(), points = [];
        let at = first.split(',').map(Number), way = null;
        for (;;) {
            const k = at.join(','), outs = from.get(k);
            if (!outs) break;
            // (two squares that touch at a corner stay two: turn right)
            const i = way && outs.length > 1 ? Math.max(0, outs.findIndex(([X, Y]) => X - at[0] === -way[1] && Y - at[1] === way[0])) : 0, [to] = outs.splice(i, 1);
            if (!outs.length) from.delete(k);
            const now = [to[0] - at[0], to[1] - at[1]];
            if (!way || now[0] !== way[0] || now[1] !== way[1]) points.push(at);
            way = now;
            at = to;
        }
        const n = points.length, go = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, l * S]; };
        points.forEach((p, i) => {
            const [ax, ay, al] = go(points[(i + n - 1) % n], p), [bx, by, bl] = go(p, points[(i + 1) % n]), hollow = ax * by - ay * bx < 0;
            const q = Math.min(hollow ? R * 0.6 : R, al / 2, bl / 2), x = p[0] * S, y = p[1] * S;
            d += `${i ? 'L' : 'M'}${r1(x - ax * q)} ${r1(y - ay * q)} Q${r1(x)} ${r1(y)} ${r1(x + bx * q)} ${r1(y + by * q)} `;
        });
        d += 'Z ';
    }
    return d;
}

const box = (x, y, w, h, fill, o = 1, rx = 0) => `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" fill="${fill}"${o < 1 ? ` opacity="${r1(o * 10) / 10}"` : ''}${rx ? ` rx="${r1(rx)}"` : ''}/>`;
const stroke = (d, color, w, o = 1) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${r1(w)}" stroke-linecap="round"${o < 1 ? ` opacity="${o}"` : ''}/>`;
const egg = (x, y, a, b, fill, o = 1) => `<ellipse cx="${r1(x)}" cy="${r1(y)}" rx="${r1(a)}" ry="${r1(b)}" fill="${fill}"${o < 1 ? ` opacity="${o}"` : ''}/>`;

/** what is seen on a square: (x, y) its upper left corner, S its size, d its dice, t the tile, deep: squares above it */
const pebbles = (x, y, S, d, t) => { let s = ''; for (let i = 0; i < 2; i++) { const up = d() > 0.5; s += egg(x + d(4, S - 4), y + d(S * 0.4, S - 3), d(1.6, 3.4), d(1.1, 2), up ? light(t.color, 0.28) : dark(t.color, 0.24), 0.8); } return s; };
/** courses of blocks: n to a square, wide: how long a block is */
const blocks = (n, wide) => (x, y, S, d, t, deep, c, r) => {
    const h = S / n;
    let s = '';
    for (let k = 0; k < n; k++) {
        const off = (r * n + k) % 2 ? wide * S * 0.5 : 0, yy = y + k * h;
        for (let i = -1; i * wide < 1; i++) { const xx = x + off + i * wide * S, v = d(); if (xx >= x + S - 0.1) continue; const a = Math.max(xx, x), b = Math.min(xx + wide * S, x + S); if (b <= a) continue; if (v > 0.62) s += box(a, yy, b - a, h, v > 0.82 ? '#fff' : '#000', 0.09); if (xx >= x) s += stroke(`M${r1(xx)} ${r1(yy + 0.6)} v${r1(h - 1.2)}`, dark(t.color, 0.38), 1.3); }
        s += stroke(`M${r1(x)} ${r1(yy)} h${r1(S)}`, dark(t.color, 0.38), 1.3) + stroke(`M${r1(x)} ${r1(yy + 1.6)} h${r1(S)}`, '#ffffff', 1.1, 0.2);
    }
    return s;
};
const ON = {
    plain: (x, y, S, d, t) => (d() > 0.6 ? egg(x + d(4, S - 4), y + d(S * 0.4, S - 3), 2.6, 1.6, light(t.color, 0.2), 0.7) : ''),
    grass: pebbles, dirt: pebbles, snow: pebbles,
    sand: (x, y, S, d, t) => stroke(`M${r1(x + d(2, 6))} ${r1(y + d(S * 0.55, S * 0.75))} q${r1(S * 0.18)} -3 ${r1(S * 0.36)} 0`, dark(t.color, 0.18), 1.3, 0.6) + egg(x + d(3, S - 3), y + d(S * 0.4, S - 2), 1.1, 1, dark(t.color, 0.22), 0.7) + egg(x + d(3, S - 3), y + d(S * 0.4, S - 2), 1.1, 1, light(t.color, 0.4), 0.8),
    stone: blocks(2, 1), brick: blocks(3, 0.5),
    wood: (x, y, S, d, t) => { const h = S / 2; let s = ''; for (let k = 0; k < 2; k++) { const yy = y + k * h, v = d(); if (v > 0.6) s += box(x, yy, S, h, v > 0.8 ? '#fff' : '#000', 0.07); s += stroke(`M${r1(x)} ${r1(yy + h)} h${r1(S)}`, dark(t.color, 0.42), 1.4) + stroke(`M${r1(x)} ${r1(yy + 1.6)} h${r1(S)}`, '#ffffff', 1.2, 0.22) + stroke(`M${r1(x + d(1, S * 0.4))} ${r1(yy + h * d(0.4, 0.65))} q${r1(S * 0.15)} ${r1(d(-2, 2))} ${r1(S * d(0.25, 0.5))} 0`, dark(t.color, 0.24), 1.1, 0.7); if (d() > 0.72) { const xx = x + d(3, S - 3); s += stroke(`M${r1(xx)} ${r1(yy + 0.8)} v${r1(h - 1.6)}`, dark(t.color, 0.42), 1.3) + egg(xx + 2.8, yy + h / 2, 0.9, 0.9, dark(t.color, 0.5)) + egg(xx - 2.8, yy + h / 2, 0.9, 0.9, dark(t.color, 0.5)); } } return s; },
    metal: (x, y, S, d, t) => box(x + 1.6, y + 1.6, S - 3.2, S - 3.2, d() > 0.7 ? light(t.color, 0.1) : dark(t.color, 0.06), 1, 3) + stroke(`M${r1(x + 3.4)} ${r1(y + S - 4)} V${r1(y + 3.4)} H${r1(x + S - 4)}`, '#ffffff', 1.3, 0.35) + stroke(`M${r1(x)} ${r1(y)} h${r1(S)} M${r1(x)} ${r1(y)} v${r1(S)}`, dark(t.color, 0.42), 1.2) + [[5, 5], [S - 5, 5], [5, S - 5], [S - 5, S - 5]].map(([a, b]) => egg(x + a, y + b, 1.1, 1.1, dark(t.color, 0.45))).join(''),
    ice: (x, y, S, d) => stroke(`M${r1(x + S * 0.2)} ${r1(y + S * 0.62)} L${r1(x + S * 0.55)} ${r1(y + S * 0.24)} M${r1(x + S * 0.38)} ${r1(y + S * 0.74)} l${r1(S * 0.14)} ${r1(-S * 0.15)}`, '#ffffff', 2.2, d(0.5, 0.9)) + (d() > 0.6 ? stroke(`M${r1(x + S * 0.6)} ${r1(y + S * 0.9)} l${r1(S * 0.2)} ${r1(-S * 0.24)} l${r1(S * 0.1)} ${r1(S * 0.06)}`, '#4f9fd0', 1.1, 0.5) : ''),
    candy: (x, y, S, d, t, deep, c, r) => `<path d="M${r1(x)} ${r1(y + S)} L${r1(x + S / 2)} ${r1(y + S)} L${r1(x + S)} ${r1(y + S / 2)} V${r1(y)} z" fill="#fff" opacity=".22"/>` + ((c + r) % 3 ? '' : egg(x + S * 0.3, y + S * 0.62, 2.2, 2.2, '#fff', 0.5)),
    hedge: (x, y, S, d, t) => { let s = ''; for (let i = 0; i < 5; i++) { const xx = x + d(1, S - 1), yy = y + d(1, S - 1), v = d(3, 5.4); s += egg(xx, yy + 1.2, v, v, dark(t.color, 0.2), 0.5) + egg(xx, yy, v, v, light(t.color, d(0.08, 0.24)), 0.85); } return s + (d() > 0.8 ? egg(x + S / 2, y + S / 2, 1.8, 1.8, '#ff6b8a') + egg(x + S / 2 - 0.5, y + S / 2 - 0.5, 0.6, 0.6, '#fff') : ''); },
    wall: (x, y, S, d, t) => (d() > 0.55 ? box(x + d(2, 6), y + d(3, S * 0.4), S * d(0.25, 0.5), 2, '#ffffff', 0.16, 1) : ''),
    neon: (x, y, S, d, t) => stroke(`M${r1(x)} ${r1(y)} h${r1(S)} M${r1(x)} ${r1(y)} v${r1(S)}`, css(t.top), 1, 0.16) + (d() > 0.8 ? box(x + S * 0.3, y + S * 0.3, S * 0.4, S * 0.4, css(t.top), 0.14, 2) : ''),
    cloud: (x, y, S, d) => stroke(`M${r1(x + S * 0.15)} ${r1(y + S * 0.72)} q${r1(S * 0.3)} ${r1(d(3, 6))} ${r1(S * 0.6)} 0`, '#b9d2ee', 1.8, 0.8),
};
/** a band along the upper edge from x to X; hang: how far it hangs down in waves, long: longer drops here and there */
function cap(x, X, y, S, t, d, openLeft, openRight) {
    const flat = t.kind === 'plain' || t.kind === 'sand', deep = S * (flat ? 0.24 : 0.3), l = x - (openLeft ? 1.6 : 0), r = X + (openRight ? 1.6 : 0), step = S / 3, fill = css(t.top), line = t.kind === 'snow' ? '#7f93b8' : t.kind === 'candy' ? '#d8729f' : dark(t.top, 0.42);
    let p = `M${r1(l + (openLeft ? 3 : 0))} ${r1(y - 1.2)} H${r1(r - (openRight ? 3 : 0))}${openRight ? ` q3 0 3 3` : ''} V${r1(y + deep)}`;
    const n = Math.max(1, Math.round((r - l) / step)), w = (r - l) / n;
    if (flat) p += ` H${r1(l)}`;
    else for (let i = 0; i < n; i++) p += ` q${r1(-w / 2)} ${r1((t.kind === 'grass' ? 1 : 1.5) * d(3, d() > 0.7 ? S * 0.36 : S * 0.2))} ${r1(-w)} 0`;
    p += `${openLeft ? ` V${r1(y + 1.8)} q0 -3 3 -3` : ' z'}`;
    let more = stroke(`M${r1(l + 3.4)} ${r1(y + 1.4)} H${r1(r - 3.4)}`, '#ffffff', 1.8, t.kind === 'snow' ? 0.9 : 0.42);
    if (t.kind === 'candy') for (let xx = x + 4; xx < X - 3; xx += d(5, 9)) more += stroke(`M${r1(xx)} ${r1(y + d(2, deep))} l${r1(d(-1.6, 1.6))} 1.6`, ['#ff5d8f', '#37b5f0', '#ffc93c', '#5cc96b'][Math.floor(d(4))], 1.7);
    return `<path d="${p}" fill="${fill}" stroke="${line}" stroke-width="1.7"/>${more}`;
}

/** the squares c0.., r0.. of a map (w x h of them) as one picture, MARGIN wider on every side so that no gap is seen beside the next one. at(c, r): the letter, tiles: letter -> tileOf */
export const MARGIN = 2;
const paving = (c, r, x, y, S, color) => box(x, y, S, S, css(color)) + ((c + r) % 2 ? box(x, y, S, S, '#000', 0.06) : '') + stroke(`M${x} ${y} h${S} M${x} ${y} v${S}`, dark(color, 0.3), 0.8, 0.35);
export function drawTiles({ at, tiles, floor = null, c0, r0, w, h, S, name = 'map' }) {
    const kindOf = (c, r) => tiles[at(c, r)], solid = (c, r) => { const t = kindOf(c, r); return !!t && t.solid && !t.art; };
    const x9 = c0 + w, y9 = r0 + h, order = [...BEHIND, null, 'ladder'];
    const letters = Object.keys(tiles).filter((k) => !tiles[k].art), rank = (k) => { const i = order.indexOf(tiles[k].kind); return i < 0 ? BEHIND.length : i; };
    let out = '', n = 0;
    if (floor) for (let r = r0 - 1; r <= y9; r++) for (let c = c0 - 1; c <= x9; c++) if (!solid(c, r) && r >= 0) out += paving(c, r, c * S, r * S, S, typeof floor === 'string' ? floor : floor.color ?? KIND.floor.color);
    for (const letter of letters.sort((a, b) => rank(a) - rank(b))) {
        const t = tiles[letter], has = (c, r) => at(c, r) === letter, cells = [];
        for (let r = r0 - 1; r <= y9; r++) for (let c = c0 - 1; c <= x9; c++) if (has(c, r)) cells.push([c, r]);
        if (!cells.length) continue;
        const each = (f) => cells.map(([c, r]) => f(c, r, c * S, r * S, dice(c, r))).join('');
        /** how far the next open square is, 0..3 */
        const depth = (c, r) => { for (let k = 1; k <= 3; k++) for (let j = -k; j <= k; j++) if (!solid(c + j, r - k) || !solid(c + j, r + k) || !solid(c - k, r + j) || !solid(c + k, r + j)) return k - 1; return 3; };
        /** squares side by side in a row for which ok holds: f(first, behind the last, r) */
        const runs = (ok, f) => { let s = ''; for (let r = r0 - 1; r <= y9; r++) for (let c = c0 - 1; c <= x9; c++) if (has(c, r) && ok(c, r) && !(c > c0 - 1 && has(c - 1, r) && ok(c - 1, r))) { let e = c; while (e <= x9 && has(e, r) && ok(e, r)) e++; s += f(c, e, r); } return s; };
        if (t.kind === 'floor') { out += each((c, r, x, y) => paving(c, r, x, y, S, t.color)); continue; }
        if (t.kind === 'spikes') {
            const line = dark(t.color, 0.6), one = S / 3, up = S * 0.8;
            out += each((c, r, x, y) => { const turn = solid(c, r + 1) ? 0 : solid(c, r - 1) ? 180 : solid(c - 1, r) ? 90 : solid(c + 1, r) ? 270 : 0; let s = ''; for (let i = 0; i < 3; i++) s += `<path d="M${r1(x + i * one + 0.6)} ${r1(y + S + 1)} L${r1(x + (i + 0.5) * one)} ${r1(y + S - up)} L${r1(x + (i + 1) * one - 0.6)} ${r1(y + S + 1)} z" fill="${css(t.color)}" stroke="${line}" stroke-width="1.6"/><path d="M${r1(x + (i + 0.5) * one)} ${r1(y + S - up + 3)} L${r1(x + (i + 1) * one - 1.6)} ${r1(y + S)} H${r1(x + (i + 0.5) * one)} z" fill="#000" opacity=".16"/>`; return `<g transform="rotate(${turn} ${r1(x + S / 2)} ${r1(y + S / 2)})">${s}</g>`; });
            continue;
        }
        if (t.kind === 'water' || t.kind === 'lava') {
            const hot = t.kind === 'lava', top = S * 0.2, open = (c, r) => !has(c, r - 1), glow = hot ? '#ffd23f' : '#ffffff';
            out += runs(() => true, (a, b, r) => { let s = ''; for (let c = a; c < b; c++) if (!open(c, r)) s += box(c * S, r * S - 0.1, S, S + 0.1, css(t.color), hot ? 1 : 0.8); return s; });
            out += runs(open, (a, b, r) => { const x = a * S, y = r * S + top, k = (b - a) * 2; let wave = `M${x} ${r1(y)}`; for (let i = 0; i < k; i++) wave += ` q${r1(S / 4)} ${i % 2 ? 3.4 : -3.4} ${r1(S / 2)} 0`; return (hot ? `<path d="${wave} v-7 H${x} z" fill="#ff9a3c" opacity=".35"/>` : '') + `<path d="${wave} V${(r + 1) * S} H${x} z" fill="${css(t.color)}"${hot ? '' : ' opacity=".8"'}/>` + stroke(wave, glow, 2.4, hot ? 1 : 0.85); });
            out += each((c, r, x, y, d) => (hot ? egg(x + d(5, S - 5), y + d(S * 0.5, S - 3), d(2.5, 5), d(1.4, 2.4), '#ff9d3a', 0.9) + egg(x + d(4, S - 4), y + d(S * 0.5, S - 3), 1.3, 1, '#ffe27a') : (d() > 0.55 ? egg(x + d(4, S - 4), y + d(S * 0.45, S - 4), 1.7, 1.7, '#fff', 0.4) : stroke(`M${r1(x + d(2, S * 0.4))} ${r1(y + d(S * 0.5, S * 0.85))} h${r1(d(4, S * 0.4))}`, '#ffffff', 1.4, 0.25))));
            continue;
        }
        if (t.kind === 'ladder') { out += each((c, r, x, y) => { const rail = `M${r1(x + S * 0.2)} ${r1(y)} v${S} M${r1(x + S * 0.8)} ${r1(y)} v${S}`, rung = [1, 3, 5].map((k) => `M${r1(x + S * 0.2)} ${r1(y + (S * k) / 6)} h${r1(S * 0.6)}`).join(' '); return stroke(rung, dark(t.color, 0.5), 5) + stroke(rail, dark(t.color, 0.5), 5.6) + stroke(rung, light(t.color, 0.12), 2.4) + stroke(rail, css(t.color), 3); }); continue; }
        if (t.kind === 'crate') { out += each((c, r, x, y) => `<rect x="${r1(x + 1)}" y="${r1(y + 1)}" width="${S - 2}" height="${S - 2}" rx="3" fill="${dark(t.color, 0.16)}" stroke="${dark(t.color, 0.55)}" stroke-width="2"/>` + stroke(`M${r1(x + 5)} ${r1(y + 5)} L${r1(x + S - 5)} ${r1(y + S - 5)}`, dark(t.color, 0.5), 5.4) + stroke(`M${r1(x + 5)} ${r1(y + 5)} L${r1(x + S - 5)} ${r1(y + S - 5)}`, css(t.color), 3.2) + `<rect x="${r1(x + 3.4)}" y="${r1(y + 3.4)}" width="${r1(S - 6.8)}" height="${r1(S - 6.8)}" rx="1.5" fill="none" stroke="${light(t.color, 0.14)}" stroke-width="3"/>`); continue; }

        // ---- ground: one shape
        const cloud = t.kind === 'cloud', neon = t.kind === 'neon', shape = around(has, c0 - 1, x9, r0 - 1, y9, S, S * (cloud ? 0.48 : t.kind === 'hedge' ? 0.4 : t.kind === 'wall' || t.kind === 'brick' || t.kind === 'metal' ? 0.14 : 0.24)), id = `m${++n}`;
        const line = neon ? css(t.top) : cloud ? '#8fb3dc' : dark(t.color, 0.56), openUp = (c, r) => !solid(c, r - 1), openDown = (c, r) => !solid(c, r + 1);
        if (t.kind === 'wall' || t.kind === 'hedge') out += runs(openDown, (a, b, r) => box(a * S, (r + 1) * S, (b - a) * S, S * 0.2, '#000', 0.2));       // its shadow on the floor
        out += `<clipPath id="${id}"><path d="${shape}"/></clipPath><path d="${shape}" fill="${css(t.color)}"${t.kind === 'ice' ? ' opacity=".94"' : ''}/><g clip-path="url(#${id})">`;
        out += each((c, r, x, y, d) => { const deep = depth(c, r); return (deep && !neon && !cloud && t.kind !== 'wall' && t.kind !== 'hedge' ? box(x - 0.05, y - 0.05, S + 0.1, S + 0.1, '#000', 0.05 * deep) : '') + (ON[t.kind] ?? ON.plain)(x, y, S, d, t, deep, c, r); });
        // (light from above, shade under the cap and at the lower edge)
        if (!t.top && !neon) out += runs(openUp, (a, b, r) => box(a * S, r * S, (b - a) * S, 3.2, '#ffffff', cloud ? 0 : 0.34));
        if (t.top && !neon) out += runs(openUp, (a, b, r) => box(a * S, r * S, (b - a) * S, S * 0.3 + 4.5, '#000', 0.16));
        if (t.kind !== 'wall' && !neon) out += runs(openDown, (a, b, r) => box(a * S, (r + 1) * S - 4, (b - a) * S, 4, cloud ? '#7fa8d8' : '#000', cloud ? 0.35 : 0.16));
        // a wall seen from above shows its front where nothing stands before it
        if (t.kind === 'wall') out += runs(openDown, (a, b, r) => { const y = (r + 0.52) * S, H = S * 0.48; let s = box(a * S, y, (b - a) * S, H, dark(t.color, 0.42)) + stroke(`M${a * S} ${r1(y + H / 2)} H${b * S}`, dark(t.color, 0.62), 1.2) + stroke(`M${a * S} ${r1(y)} H${b * S}`, light(t.color, 0.35), 1.8); for (let c = a; c < b; c++) s += stroke(`M${r1((c + 0.25) * S)} ${r1(y + 1)} v${r1(H / 2 - 1)} M${r1((c + 0.75) * S)} ${r1(y + H / 2)} v${r1(H / 2)}`, dark(t.color, 0.62), 1.2); return s; });
        out += `</g>${neon ? `<path d="${shape}" fill="none" stroke="${line}" stroke-width="4" opacity=".35" filter="url(#blur)"/>` : ''}<path d="${shape}" fill="none" stroke="${line}" stroke-width="${neon ? 2 : 2.2}"/>`;
        if (t.top && !neon) out += runs(openUp, (a, b, r) => cap(a * S, b * S, r * S, S, t, dice(a, r + 31), !solid(a - 1, r), !solid(b, r)));
    }
    const W = w * S + MARGIN * 2, H = h * S + MARGIN * 2;
    return svgPicture(W, H, `<g transform="translate(${r1(MARGIN - c0 * S)} ${r1(MARGIN - r0 * S)})">${out}</g>`, { name });
}
