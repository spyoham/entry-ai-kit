// The land with hills: what is painted at points of the stage, against rays that plain JavaScript follows over the same
// heights. Part of the Entry AI kit. Made by spyoham.
import { land } from '../kit.mjs';
import { start } from './parts.mjs';

export function checkLand() {
    return [...look(1), ...look(0).slice(0, 1), ...look(2).slice(0, 1)];
}

function look(fine) {
    const out = [], FOC = 260, rad = Math.PI / 180;
    let seed = 11;
    const rnd = (a, b) => { seed = (seed * 1103515245 + 12345) % 2147483648; return a + (b - a) * (seed / 2147483648); };
    const ground = land({ size: 40, cell: 5, style: 'hills', seed: 5, water: 1.5, height: 14, flat: [[0, 0, 12]], fine }), { LAND_N: N, LAND_CELL: CELL, LAND_FAR: FAR, LAND_NEAR: NEAR, LAND_EDGE: EDGE, LAND_LOW: LOW } = ground.consts, { LAND_H: H, LAND_C: C, LAND_P: P } = ground.data;
    const views = Array.from({ length: 14 }, (_, k) => { const x = rnd(-60, 60), z = rnd(-60, 60), up = [2.5, 3, 6, 12, 25][k % 5]; return [x, ground.y(x, z) + up, z, rnd(0, 360), [-8, 0, -20, -35, 12][(k * 3) % 5]]; }), spots = Array.from({ length: 60 }, () => [rnd(-99, 99), rnd(-99, 99), rnd(0.5, 6)]);
    const flatten = (l, k) => l.map((v) => v[k]);
    const run = start(`let n = 0; let YS = []; let SEEN = [];
on('start', 'o', function () { for (;;) { n += 1; if (n <= CX.length) { begin3(CX[n], CY[n], CZ[n], CW[n], CT[n]); land3(); if (n == 1) { for (let i = 1; i <= SX.length; i++) { YS.push(landY(SX[i], SZ[i])); SEEN.push(landSee(SX[i], landY(SX[i], SZ[i]) + SU[i], SZ[i])); } } } } });
`, { data: { ...ground.data, CX: flatten(views, 0), CY: flatten(views, 1), CZ: flatten(views, 2), CW: flatten(views, 3), CT: flatten(views, 4), SX: flatten(spots, 0), SZ: flatten(spots, 1), SU: flatten(spots, 2) }, consts: ground.consts });
    // the height of the surface that is drawn: small squares near the camera, four in one farther away
    const high = (x, z, step) => { const u = (x + EDGE) / CELL / step, v = (z + EDGE) / CELL / step, i = Math.min(N / step - 1, Math.floor(u)), j = Math.min(N / step - 1, Math.floor(v)), h = (a, b) => H[(b * (N + 1) + a) * step]; if (i < 0 || j < 0) return -1e9; const a = h(i, j) + (h(i + 1, j) - h(i, j)) * (u - i), b = h(i, j + 1) + (h(i + 1, j + 1) - h(i, j + 1)) * (u - i); return a + (b - a) * (v - j); };
    let same = 0, all = 0, worst = '';
    views.forEach(([cx, cy, cz, yaw, pitch], k) => {
        run.frames(1);
        const layer = run.vm.displayList.find((e) => e.kind === 'entity').paintLayer, [SY, CYw, SP, CP] = [Math.sin(yaw * rad), Math.cos(yaw * rad), Math.sin(pitch * rad), Math.cos(pitch * rad)];
        const ci = Math.floor((cx + EDGE) / CELL / 2), cj = Math.floor((cz + EDGE) / CELL / 2), mist = Math.max(FAR * CELL, FAR * CELL * CP + (LOW - cy) * SP) / 8;
        const near = (x, z) => NEAR > 0 && Math.abs(Math.floor((x + EDGE) / CELL / 2) - ci) <= NEAR && Math.abs(Math.floor((z + EDGE) / CELL / 2) - cj) <= NEAR;
        let wrong = 0;
        for (let n = 0; n < 70; n++) {
            const sx = rnd(-232, 232), sy = rnd(-128, 128), Y = sy / FOC, X = sx / FOC, f = CP - Y * SP, dy = SP + Y * CP, dx = X * CYw + f * SY, dz = -X * SY + f * CYw;
            // what is painted there: the last triangle over the point
            let got = null;
            for (let t = layer.count - 1; t >= 0 && got === null; t--) { const o = t * 7, [x1, y1, x2, y2, x3, y3] = layer.f.subarray(o, o + 6), a = (x2 - x1) * (sy - y1) - (y2 - y1) * (sx - x1), b = (x3 - x2) * (sy - y2) - (y3 - y2) * (sx - x2), c = (x1 - x3) * (sy - y3) - (y1 - y3) * (sx - x3); if ((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0)) got = layer.u[o + 6]; }
            // the ray
            let want = null, sure = true;
            for (let t = 0.3; t < FAR * CELL * 1.6; t += 0.04) {
                const x = cx + dx * t, z = cz + dz * t, y = cy + dy * t;
                if (Math.abs(x) >= EDGE || Math.abs(z) >= EDGE) break;
                const step = near(x, z) ? 1 : 2;
                if (y > high(x, z, step)) continue;
                const u = (x + EDGE) / CELL / step, v = (z + EDGE) / CELL / step, i = Math.floor(u), j = Math.floor(v), px = i * CELL * step - EDGE - cx, pz = j * CELL * step - EDGE - cz, d = (H[(j * (N + 1) + i) * step] - cy) * SP + (px * SY + pz * CYw) * CP, level = Math.floor(Math.max(0, d) / mist);
                want = P[C[(step === 2 ? N * N : 0) + j * (N / step) + i] - 1 + level];
                // (close to an edge, or where the fog ends: either is right)
                sure = Math.min(u - i, i + 1 - u, v - j, j + 1 - v) > 0.06 && level < 7;
                break;
            }
            if (!sure) continue;
            all++;
            const said = got === null ? null : '#' + [got & 255, (got >> 8) & 255, (got >> 16) & 255].map((v) => v.toString(16).padStart(2, '0')).join('');
            if (said === want) same++; else wrong++;
        }
        if (wrong > 6 && !worst) worst = `${k + 1}번째 자리에서 ${wrong}곳`;
    });
    const part = (100 * same) / all;
    out.push([`부품 land (fine: ${fine}): ${views.length}곳에서 본 땅 ${all}점 가운데 ${part.toFixed(1)}%가 광선으로 셈한 색과 같음`, run.errors[0] ?? (part < 95 || all < 500 ? worst || '너무 적음' : null)]);
    const ys = run.list('YS').map(Number), off = spots.findIndex(([x, z], i) => Math.abs(ys[i] - ground.y(x, z)) > 1e-6), [cx, cy, cz] = views[0];
    const clear = spots.map(([x, z, up]) => { const y = ground.y(x, z) + up, far = Math.hypot(x - cx, z - cz); if (far > FAR * CELL) return 0; for (let t = 0.02; t < 0.98; t += 0.01) if (ground.y(cx + (x - cx) * t, cz + (z - cz) * t) > cy + (y - cy) * t) return 0; return 1; }), seen = run.list('SEEN').map(Number), differ = clear.filter((v, i) => v !== seen[i]).length;
    out.push(['부품 land: 높이가 만들 때와 같고, 언덕에 가려진 것을 앎', off >= 0 ? `높이 ${ys[off]}` : differ > 3 ? `가려짐이 ${differ}곳 다름` : null]);
    const p = ground.spots(12, { apart: 15 });
    out.push(['land: 놓을 자리는 물도 비탈도 아니고 서로 떨어짐', p.some((a, i) => a.y <= 1.5 || Math.abs(ground.y(a.x, a.z) - a.y) > 0.01 || p.some((b, j) => i !== j && Math.hypot(a.x - b.x, a.z - b.z) < 15)) ? JSON.stringify(p.slice(0, 3)) : null]);
    return out;
}
