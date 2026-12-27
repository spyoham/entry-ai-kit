// Is a model a solid: flat faces, normals to the outside, no holes. Part of the Entry AI kit. Made by spyoham.
const sub = (a, b) => a.map((x, i) => x - b[i]);
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** -> null, or what is wrong */
export function validateModel(model) {
    for (const [k, p] of model.s.entries()) {
        const wrong = validatePiece(p, model.s.length > 1);
        if (wrong) return `덩어리 ${k + 1}: ${wrong}`;
    }
    return null;
}
function validatePiece(m, open) {
    const tris = m.f.flatMap((f) => { const p = f.i.map((i) => m.v[i]); return p.length === 4 ? [[p[0], p[1], p[2]], [p[0], p[2], p[3]]] : [p]; });
    const crossings = (o, d) => tris.filter(([a, b, c]) => {
        const e1 = sub(b, a), e2 = sub(c, a), h = cross(d, e2), det = dot(e1, h);
        if (Math.abs(det) < 1e-12) return false;
        const s = sub(o, a), u = dot(s, h) / det, q = cross(s, e1), v = dot(d, q) / det;
        return u >= 0 && v >= 0 && u + v <= 1 && dot(e2, q) / det > 1e-9;
    }).length;
    const total = [0, 0, 0];
    for (const [k, f] of m.f.entries()) {
        const p = f.i.map((i) => m.v[i]);
        if (Math.abs(Math.hypot(...f.n) - 1) > 1e-6) return `면 ${k}의 법선 길이 ${Math.hypot(...f.n)}`;
        if (p.some((q) => Math.abs(dot(f.n, sub(q, p[0]))) > 1e-6)) return `면 ${k}이 평평하지 않음`;
        const area = Math.abs(dot(f.n, cross(sub(p[2], p[0]), sub(p[3] ?? p[1], p[1])))) / 2 * (p[3] ? 1 : 0) || Math.hypot(...cross(sub(p[1], p[0]), sub(p[2], p[0]))) / 2;
        f.n.forEach((n, i) => { total[i] += n * area; });
        const mid = p[0].map((_, i) => (p[0][i] * 0.37 + p[1][i] * 0.31 + p[2][i] * 0.32));
        const ray = [0.5773, 0.6211, 0.5301];
        if (!open && crossings(mid.map((x, i) => x + f.n[i] * 1e-4), ray) % 2) return `면 ${k}의 법선이 안쪽을 봄`;
        if (!open && !(crossings(mid.map((x, i) => x - f.n[i] * 1e-4), ray) % 2)) return `면 ${k}의 안쪽이 비어 있음`;
    }
    for (const f of m.f) if (m.v.some((p) => dot(f.n, sub(p, m.v[f.i[0]])) > 1e-6)) return '볼록하지 않음';
    return !open && Math.hypot(...total) > 1e-6 ? `틈이 있음 (${total.map((x) => x.toFixed(3))})` : null;
}
