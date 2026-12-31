// Part of the Entry AI kit. Made by spyoham.
// Land with hills (land({...}) in work.mjs): begin3(...) or look3(...), then land3(), then mesh(...) and the rest, end3().
// The squares are drawn far to near; only those the camera can see are looked at.
let LAND_SX = [], LAND_SY = [], LAND_SD = [];       // 이번 프레임의 꼭짓점: 화면 자리와 (FOC3 ÷ 깊이)
let LAND_FROM = 0, LAND_TO = 0;                     // 보이는 첫 줄과 끝 줄
let LAND_A = [], LAND_B = [], LAND_F = [];          // 꼭짓점 줄마다 보이는 첫 칸과 끝 칸, 카메라 뒤의 점이 있는지

// 그 자리의 땅 높이
function landY(x, z) {
    let u = clamp(x / LAND_CELL + LAND_N / 2, 0, LAND_N - 0.0001);
    let v = clamp(z / LAND_CELL + LAND_N / 2, 0, LAND_N - 0.0001);
    let k = Math.floor(v) * (LAND_N + 1) + Math.floor(u) + 1;
    u = frac(u);
    let y = LAND_H[k] + (LAND_H[k + 1] - LAND_H[k]) * u;
    k += LAND_N + 1;
    return y + (LAND_H[k] + (LAND_H[k + 1] - LAND_H[k]) * u - y) * frac(v);
}
// 카메라에서 (x, y, z)가 언덕에 가려지지 않고 보이는지: 보이면 1. 땅 위에 놓는 것은 이것을 묻고 그림
function landSee(x, y, z) {
    let far = dist(x, z, C3X, C3Z);
    if (far > LAND_FAR * LAND_CELL) { return 0; }
    let n = Math.ceil(far / LAND_CELL * 1.5);
    for (let i = 1; i < n; i++) {
        if (landY(C3X + (x - C3X) * i / n, C3Z + (z - C3Z) * i / n) > C3Y + (y - C3Y) * i / n) { return 0; }
    }
    return 1;
}
// 땅과 나무를 그림 (하늘은 land가 만든 뒤쪽 오브젝트의 그림)
function land3() {
    if (LAND_SX.length == 0) {
        for (const _ of rep(LAND_ROOM * LAND_ROOM)) { LAND_SX.push(0); LAND_SY.push(0); LAND_SD.push(0); }
        for (const _ of rep(LAND_ROOM)) { LAND_A.push(0); LAND_B.push(0); LAND_F.push(0); }
    }
    // 안개 한 단계의 깊이 (높은 데서 내려다보면 더 멀리까지 맑게)를 LAND_SD처럼 거꾸로
    let mist = FOC3 * 8 / Math.max(LAND_FAR * LAND_CELL, LAND_FAR * LAND_CELL * C3CP + (LAND_LOW - C3Y) * C3SP);
    // 멀리는 네 칸을 하나로, 가까이(카메라가 있는 큰 칸에서 LAND_NEAR칸까지)는 한 칸씩
    let ci = Math.floor(C3X / LAND_CELL / 2 + LAND_N / 4);
    let cj = Math.floor(C3Z / LAND_CELL / 2 + LAND_N / 4);
    landPass(2, ci, cj, ci - LAND_FAR / 2, cj - LAND_FAR / 2, LAND_FAR + 1, LAND_NEAR - 1, mist);
    if (LAND_NEAR > 0) { landPass(1, Math.floor(C3X / LAND_CELL + LAND_N / 2), Math.floor(C3Z / LAND_CELL + LAND_N / 2), (ci - LAND_NEAR) * 2, (cj - LAND_NEAR) * 2, LAND_NEAR * 4 + 2, -1, mist); }
}
// (i0, j0)에서 가로세로 span칸을 먼 줄부터, 한 줄에서는 양끝에서 카메라(ci, cj) 쪽으로. hole: 카메라에서 그만큼까지는 비워 둠
function landPass(step, ci, cj, i0, j0, span, hole, mist) {
    landPoints(step, i0, j0, span);
    let a = LAND_FROM;
    let b = LAND_TO - 1;
    while (a <= b) {
        let j = a;
        if (b - cj > cj - a) {
            j = b;
            b -= 1;
        } else { a += 1; }
        let r = j - j0 + 1;
        let lo = Math.max(LAND_A[r], LAND_A[r + 1]);
        let hi = Math.min(LAND_B[r], LAND_B[r + 1]) - 1;
        if (lo <= hi) {
            let row = (r - 1) * LAND_ROOM - i0 + 1;             // 칸 i의 첫 꼭짓점은 row + i 번째
            let same = j * LAND_N / step + 1 - row;             // 꼭짓점 번호에 더하면 칸 번호 (큰 칸은 작은 칸들 뒤에)
            if (step == 2) { same += LAND_N * LAND_N; }
            let m1 = ci;
            let m2 = ci;
            if (Math.abs(j - cj) <= hole) {
                m1 = ci - hole - 1;
                m2 = ci + hole;
            }
            if (LAND_F[r] + LAND_F[r + 1] > 0) {
                landBehind(row + lo, Math.min(m1, hi) - lo + 1, 1, same, mist);
                landBehind(row + hi, hi - Math.max(m2, lo - 1), -1, same, mist);
            } else {
                landRow(row + lo, Math.min(m1, hi) - lo + 1, 1, same, mist);
                landRow(row + hi, hi - Math.max(m2, lo - 1), -1, same, mist);
            }
        }
    }
}
// 이어진 칸 n개를 k번째 꼭짓점부터 go쪽으로 칠함
function landRow(k, n, go, same, mist) {
    while (n > 0) {
        let u = k + LAND_ROOM;
        let v = idiv(mist, LAND_SD[k]);
        goto(LAND_SX[k], LAND_SY[k]);
        fillColorHex(LAND_P[LAND_C[k + same] + v]);
        fillStart();
        goto(LAND_SX[k + 1], LAND_SY[k + 1]);
        goto(LAND_SX[u + 1], LAND_SY[u + 1]);
        goto(LAND_SX[u], LAND_SY[u]);
        fillStop();
        if (LAND_T[k + same] > 0) { landTree(LAND_T[k + same], v + 1); }
        k += go;
        n -= 1;
    }
}
// 카메라 뒤로 넘어가는 꼭짓점이 있는 줄: 네 꼭짓점이 모두 뒤인 칸은 건너뜀
function landBehind(k, n, go, same, mist) {
    while (n > 0) {
        if (LAND_SD[k] + LAND_SD[k + 1] + LAND_SD[k + LAND_ROOM] + LAND_SD[k + LAND_ROOM + 1] > 0) {
            if (LAND_SD[k] == 0) { LAND_SD[k] = FOC3 / NEAR3; }
            landRow(k, 1, 1, same, mist);
        }
        k += go;
        n -= 1;
    }
}
// 보이는 꼭짓점을 화면으로. 보이는 곳은 화면의 왼쪽 끝, 오른쪽 끝, 안개까지의 세 직선 안: 줄이 바뀔 때 직선 위의 자리는 똑같이 늘어남
function landPoints(step, i0, j0, span) {
    let wide = LAND_CELL * step;
    let last = LAND_N / step;
    let side = 240 / FOC3 * C3CP;
    let more = wide * 1.95 + 240 / FOC3 * Math.max(0, (LAND_LOW - C3Y) * C3SP);
    // 세 직선이 만나는 점들로 줄의 처음과 끝을 앎
    let z1 = 0 - more / Math.max(side, 0.05) * C3CY;
    let z2 = LAND_FAR * LAND_CELL * C3CY;
    let z3 = Math.abs((side * LAND_FAR * LAND_CELL + more) * C3SY);
    let j = Math.max(Math.ceil((C3Z + LAND_EDGE + Math.min(z1, z2 - z3)) / wide), Math.max(j0, 0));
    let end = Math.min(Math.floor((C3Z + LAND_EDGE + Math.max(z1, z2 + z3)) / wide), Math.min(j0 + span, last));
    LAND_FROM = j;
    LAND_TO = end;
    let z = j * wide - LAND_EDGE - C3Z;
    let a1 = C3CY - side * C3SY;
    let a2 = 0 - C3CY - side * C3SY;
    let a3 = C3SY;
    if (Math.abs(a1) < 0.0001) { a1 = 0.0001; }
    if (Math.abs(a2) < 0.0001) { a2 = 0.0001; }
    if (Math.abs(a3) < 0.0001) { a3 = 0.0001; }
    let base = (C3X + LAND_EDGE) / wide;
    let v1 = base + (z * (C3SY + side * C3CY) + more) / a1 / wide;
    let v2 = base + (z * (side * C3CY - C3SY) + more) / a2 / wide;
    let v3 = base + (LAND_FAR * LAND_CELL - z * C3CY) / a3 / wide;
    let s1 = (C3SY + side * C3CY) / a1;
    let s2 = (side * C3CY - C3SY) / a2;
    let s3 = 0 - C3CY / a3;
    let gs = wide * C3CY;
    let gd = wide * C3SY * C3CP;
    let gh = wide * C3SY * C3SP;
    while (j <= end) {
        let lo = Math.max(i0, 0);
        let hi = Math.min(i0 + span, last);
        if (a1 > 0) { if (v1 < hi) { hi = v1; } } else { if (v1 > lo) { lo = v1; } }
        if (a2 > 0) { if (v2 < hi) { hi = v2; } } else { if (v2 > lo) { lo = v2; } }
        if (a3 > 0) { if (v3 < hi) { hi = v3; } } else { if (v3 > lo) { lo = v3; } }
        lo = Math.ceil(lo);
        hi = Math.floor(hi);
        let r = j - j0 + 1;
        LAND_A[r] = lo;
        LAND_B[r] = hi;
        let behind = 0;
        if (lo <= hi) {
            let x = lo * wide - LAND_EDGE - C3X;
            let sx = x * C3CY - z * C3SY;
            let f = x * C3SY + z * C3CY;
            let k = (r - 1) * LAND_ROOM + lo - i0 + 1;
            let p = (j * (LAND_N + 1) + lo) * step + 1 - k * step;
            // 깊이 = 땅 높이 × C3SP + far, 화면의 높이 = (땅 높이 × C3CP - down) ÷ 깊이
            let far = f * C3CP - C3Y * C3SP;
            let down = f * C3SP + C3Y * C3CP;
            let last3 = far + (hi - lo) * gd;
            hi += k - lo;
            if (Math.min(far, last3) + Math.min(LAND_LOW * C3SP, LAND_HIGH * C3SP) < NEAR3) {
                behind = 1;                          // 카메라 뒤의 점은 바로 앞에 있는 것으로 침 (LAND_SD는 0)
                while (k <= hi) {
                    let y = LAND_H[k * step + p];
                    let q = y * C3SP + far;
                    if (q < NEAR3) {
                        LAND_SD[k] = 0;
                        q = FOC3 / NEAR3;
                    } else {
                        q = FOC3 / q;
                        LAND_SD[k] = q;
                    }
                    LAND_SX[k] = sx * q;
                    LAND_SY[k] = (y * C3CP - down) * q;
                    sx += gs;
                    far += gd;
                    down += gh;
                    k += 1;
                }
            }
            while (k <= hi) {
                let y = LAND_H[k * step + p];
                let q = FOC3 / (y * C3SP + far);
                LAND_SD[k] = q;
                LAND_SX[k] = sx * q;
                LAND_SY[k] = (y * C3CP - down) * q;
                sx += gs;
                far += gd;
                down += gh;
                k += 1;
            }
        }
        LAND_F[r] = behind;
        z += wide;
        v1 += s1;
        v2 += s2;
        v3 += s3;
        j += 1;
    }
}
// 나무 하나: t는 (선 칸의 번호 × 100 + 키). 밝은 세모 위에 어두운 반쪽
function landTree(t, v) {
    let c = idiv(t, 100) - 1;
    let i = mod(c, LAND_N);
    let j = idiv(c, LAND_N);
    let p = c + j + 1;
    project3((i + 0.5) * LAND_CELL - LAND_EDGE, (LAND_H[p] + LAND_H[p + LAND_N + 2]) / 2, (j + 0.5) * LAND_CELL - LAND_EDGE);
    if (P3Z > 1 && v < 8) {
        let h = mod(t, 100) / 50 * LAND_CELL * FOC3 / P3Z;
        let w = h * 0.3;
        let y = P3Y + h * 0.12;
        let x = P3X;
        let top = P3Y + h;
        if (v < 4) { fillQuad(x - w * 0.18, P3Y - h * 0.04, x + w * 0.18, P3Y - h * 0.04, x + w * 0.18, y, x - w * 0.18, y, '#6b4a30'); }
        goto(x - w, y);
        fillColorHex(LAND_G[v]);
        fillStart();
        w += x;
        goto(w, y);
        goto(x, top);
        fillStop();
        goto(x, y);
        fillColorHex(LAND_G[v + 9]);
        fillStart();
        goto(w, y);
        goto(x, top);
        fillStop();
    }
}
