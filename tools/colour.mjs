// Colours as work.mjs writes them.
// Part of the Entry AI kit. Made by spyoham.
/** '#rgb', '#rrggbb', '#rrggbbaa' or [r, g, b, a] -> [r, g, b, a] */
export function colour(c) {
    if (Array.isArray(c)) return [c[0], c[1], c[2], c[3] ?? 255];
    if (c === null || c === undefined || c === 'transparent') return [0, 0, 0, 0];
    let s = String(c).replace('#', '');
    if (s.length === 3 || s.length === 4) s = [...s].map((x) => x + x).join('');
    if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(s)) throw new Error('colour: ' + c);
    return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16), s.length === 8 ? parseInt(s.slice(6, 8), 16) : 255];
}
/** two colours mixed: t 0..1 */
export function mix(a, b, t) { const p = colour(a), q = colour(b); return p.map((v, k) => v + (q[k] - v) * t); }
