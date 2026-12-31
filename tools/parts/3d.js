// Part of the Entry AI kit. Made by spyoham.
// 3D with the pen: shapes made in work.mjs (`models`), drawn far to near. x right, y up, z forward;
// yaw 0 looks along +z and grows to the right, pitch grows upward. Draw a frame like this:
//   begin3(...) or look3(...);  sky3(...);  flat3(...), shadow3(...);  mesh(...), actor(...), ball3(...);  end3();
// A model is made of convex pieces: the pieces are put in order by their middle, the faces of one piece
// need no order. What does not move belongs to another object that draws it once (docs/07-3D.md).
let FOC3 = 260;         // 클수록 망원 (260이면 가로 약 85도)
let NEAR3 = 0.2;        // 이보다 가까운 것은 잘라 냄
let C3X = 0;
let C3Y = 0;
let C3Z = 0;
let C3YAW = 0;
let C3SY = 0;
let C3CY = 1;
let C3SP = 0;
let C3CP = 1;
let L3X = 1.52;         // 빛이 오는 쪽 (길이 3.99)
let L3Y = 3.2;
let L3Z = -1.84;
let N3I = 0;            // 이번 프레임에 놓은 모델과 덩어리의 수
let N3Q = 0;
let D3LO = 0;           // 가장 가까운 덩어리의 깊이
let I3XA = [], I3XB = [], I3XC = [];        // 놓은 모델: 모델의 세 축이 화면에서 가리키는 쪽
let I3YA = [], I3YB = [], I3YC = [];
let I3ZA = [], I3ZB = [], I3ZC = [];
let I3X = [], I3Y = [];                     // 자리
let I3S = [];                               // 크기
let I3LX = [], I3LY = [], I3LZ = [];        // 모델에서 본 빛과 눈
let I3EX = [], I3EY = [], I3EZ = [];
let Q3Z = [], Q3S = [], Q3I = [], Q3L = []; // 그릴 덩어리: 깊이, 번호(0이면 공), 놓은 모델, 같은 통의 다음 것
let Q3C = [], Q3D = [];                     // 공의 색과 반짝임
let H3 = [];                                // 깊이 통
let V3X = [], V3Y = [], V3Z = [];           // 덩어리 하나의 꼭짓점
let G3X = [0, 0, 0, 0, 0];
let G3Y = [0, 0, 0, 0, 0];
let G3Z = [0, 0, 0, 0, 0];
let K3X = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
let K3Y = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
let P3X = 0;            // project3의 결과: 화면 자리와 깊이
let P3Y = 0;
let P3Z = 0;

function setup3() {
    for (const _ of rep(200)) {
        I3XA.push(0); I3XB.push(0); I3XC.push(0); I3YA.push(0); I3YB.push(0); I3YC.push(0); I3ZA.push(0); I3ZB.push(0); I3ZC.push(0);
        I3X.push(0); I3Y.push(0); I3S.push(0); I3LX.push(0); I3LY.push(0); I3LZ.push(0); I3EX.push(0); I3EY.push(0); I3EZ.push(0);
        V3X.push(0); V3Y.push(0); V3Z.push(0);
    }
    for (const _ of rep(600)) { Q3Z.push(0); Q3S.push(0); Q3I.push(0); Q3L.push(0); Q3C.push(''); Q3D.push(''); H3.push(0); }
}
// 새 프레임: 카메라 자리와 보는 방향. 이 오브젝트가 그린 것을 지움
function begin3(cx, cy, cz, yaw, pitch) {
    if (H3.length == 0) { setup3(); }
    eraseAll();
    C3X = cx;
    C3Y = cy;
    C3Z = cz;
    C3YAW = yaw;
    C3SY = sind(yaw);
    C3CY = cosd(yaw);
    C3SP = sind(pitch);
    C3CP = cosd(pitch);
    N3I = 0;
    N3Q = 0;
    D3LO = 100000;
}
// 새 프레임: (cx, cy, cz)에서 (tx, ty, tz)를 바라봄
function look3(cx, cy, cz, tx, ty, tz) {
    begin3(cx, cy, cz, atan2d(tx - cx, tz - cz), atan2d(ty - cy, dist(cx, cz, tx, tz)));
}
// 하늘과 땅: 지평선 위아래를 칠함
function sky3(sky, ground) {
    let h = clamp(0 - FOC3 * C3SP / Math.max(C3CP, 0.01), -136, 136);
    if (h < 136) { fillQuad(-241, h, 241, h, 241, 136, -241, 136, sky); }
    if (h > -136) { fillQuad(-241, -136, 241, -136, 241, h, -241, h, ground); }
}
// 점이 화면의 어디인가: P3X, P3Y, P3Z(깊이, 0 이하면 뒤쪽)
function project3(x, y, z) {
    let dx = x - C3X;
    let dy = y - C3Y;
    let dz = z - C3Z;
    let f = dx * C3SY + dz * C3CY;
    let d = dy * C3SP + f * C3CP;
    P3Z = d;
    if (d < NEAR3) { d = NEAR3; }
    P3X = (dx * C3CY - dz * C3SY) * FOC3 / d;
    P3Y = (dy * C3CP - f * C3SP) * FOC3 / d;
}
// 화면의 점(마우스)이 가리키는 땅(높이 y)의 자리: P3X, P3Z. 하늘을 가리키면 0을 돌려줌
function pickGround3(sx, sy, y) {
    let f = FOC3 * C3CP - sy * C3SP;
    let dy = sy * C3CP + FOC3 * C3SP;
    if ((y - C3Y) * dy <= 0) { return 0; }
    let k = (y - C3Y) / dy;
    P3X = C3X + (sx * C3CY + f * C3SY) * k;
    P3Y = y;
    P3Z = C3Z + (f * C3CY - sx * C3SY) * k;
    return 1;
}
// 화면의 점(마우스)이 가리키는 세로 벽(앞쪽으로 z인 곳)의 자리: P3X, P3Y
function pickWall3(sx, sy, z) {
    let f = FOC3 * C3CP - sy * C3SP;
    let dz = f * C3CY - sx * C3SY;
    if ((z - C3Z) * dz <= 0) { return 0; }
    let k = (z - C3Z) / dz;
    P3X = C3X + (sx * C3CY + f * C3SY) * k;
    P3Y = C3Y + (sy * C3CP + FOC3 * C3SP) * k;
    P3Z = z;
    return 1;
}
function point3(i, x, y, z) {
    let dx = x - C3X;
    let dy = y - C3Y;
    let dz = z - C3Z;
    let f = dx * C3SY + dz * C3CY;
    G3X[i] = dx * C3CY - dz * C3SY;
    G3Y[i] = dy * C3CP - f * C3SP;
    G3Z[i] = dy * C3SP + f * C3CP;
}
// G3의 n각형에서 앞쪽만 남겨 화면 자리 K3로: 남은 꼭짓점 수
function clip3(n) {
    let out = 0;
    let j = n;
    for (let i = 1; i <= n; i++) {
        let zi = G3Z[i] - NEAR3;
        let zj = G3Z[j] - NEAR3;
        if (zi * zj < 0) {
            let t = zj / (zj - zi);
            out += 1;
            K3X[out] = (G3X[j] + (G3X[i] - G3X[j]) * t) * FOC3 / NEAR3;
            K3Y[out] = (G3Y[j] + (G3Y[i] - G3Y[j]) * t) * FOC3 / NEAR3;
        }
        if (zi >= 0) {
            out += 1;
            K3X[out] = G3X[i] * FOC3 / G3Z[i];
            K3Y[out] = G3Y[i] * FOC3 / G3Z[i];
        }
        j = i;
    }
    return out;
}
function paint3(n, color) {
    if (n >= 3) {
        goto(K3X[1], K3Y[1]);
        fillColorHex(color);
        fillStart();
        for (let i = 2; i <= n; i++) { goto(K3X[i], K3Y[i]); }
        goto(K3X[1], K3Y[1]);
        fillStop();
    }
}
// 땅에 놓인 네모 (운동장, 길, 선): 부른 순서대로 바로 그림
function flat3(x1, z1, x2, z2, y, color) {
    point3(1, x1, y, z1);
    point3(2, x2, y, z1);
    point3(3, x2, y, z2);
    point3(4, x1, y, z2);
    paint3(clip3(4), color);
}
// 땅에 놓인 원 (그림자): 바로 그림
function shadow3(x, y, z, r, color) {
    project3(x, y, z);
    if (P3Z > r + NEAR3) {
        let w = r * FOC3 / P3Z;
        fillEllipse(P3X, P3Y, w, w * Math.min(1, Math.abs(C3Y - y) / P3Z), color);
    }
}
// 공 (어디서 보아도 원). shine: 반짝이는 점의 색, 없으면 ''
function ball3(x, y, z, r, color, shine) {
    project3(x, y, z);
    if (P3Z > r + NEAR3 && N3Q < 600 && N3I < 200) {
        N3I += 1;
        N3Q += 1;
        I3X[N3I] = P3X;
        I3Y[N3I] = P3Y;
        I3S[N3I] = r * FOC3 / P3Z;
        Q3Z[N3Q] = P3Z;
        Q3S[N3Q] = 0;
        Q3I[N3Q] = N3I;
        Q3C[N3Q] = color;
        Q3D[N3Q] = shine;
        if (P3Z < D3LO) { D3LO = P3Z; }
    }
}
// 모델 그리기: 이름, 자리, 방향(도), 크기(1이 원래)
function mesh(m, x, y, z, yaw, s) {
    let dx = x - C3X;
    let dz = z - C3Z;
    let dy = y - C3Y;
    let f = dx * C3SY + dz * C3CY;
    let tz = dy * C3SP + f * C3CP;
    let far = M3R[m] * s;
    if (tz + far > NEAR3) {
        let tx = dx * C3CY - dz * C3SY;
        if ((Math.abs(tx) - far * 1.4) * FOC3 < 240 * Math.max(tz, 0)) {
            let c = cosd(yaw);
            let n = sind(yaw);
            let cs = cosd(yaw - C3YAW) * s;
            let sn = sind(yaw - C3YAW) * s;
            put3(m, tx, dy * C3CP - f * C3SP, tz, cs, 0, sn, sn * C3SP, s * C3CP, 0 - cs * C3SP, 0 - sn * C3CP, s * C3SP, cs * C3CP,
                c * L3X - n * L3Z, L3Y, n * L3X + c * L3Z, (n * dz - c * dx) / s, 0 - dy / s, 0 - (n * dx + c * dz) / s, s);
        }
    }
}
// pitch: 앞을 드는 각, roll: 옆으로 기울이는 각
function meshTurned(m, x, y, z, yaw, pitch, roll, s) {
    let dx = x - C3X;
    let dy = y - C3Y;
    let dz = z - C3Z;
    let f = dx * C3SY + dz * C3CY;
    let tz = dy * C3SP + f * C3CP;
    if (tz + M3R[m] * s > NEAR3) {
        let cy = cosd(yaw);
        let sy = sind(yaw);
        let cp = cosd(pitch);
        let sp = sind(pitch);
        let cr = cosd(roll);
        let sr = sind(roll);
        // 모델의 x, y, z 축이 세상에서 가리키는 쪽
        let ax = cr * cy - sr * sp * sy;
        let ay = sr * cp;
        let az = 0 - cr * sy - sr * sp * cy;
        let bx = 0 - sr * cy - cr * sp * sy;
        let by = cr * cp;
        let bz = sr * sy - cr * sp * cy;
        let cx = cp * sy;
        let cz = cp * cy;
        // 모델에서 카메라로
        let fa = (ax * C3SY + az * C3CY) * s;
        let fb = (bx * C3SY + bz * C3CY) * s;
        let fc = (cx * C3SY + cz * C3CY) * s;
        put3(m, dx * C3CY - dz * C3SY, dy * C3CP - f * C3SP, tz,
            (ax * C3CY - az * C3SY) * s, (bx * C3CY - bz * C3SY) * s, (cx * C3CY - cz * C3SY) * s,
            ay * s * C3CP - fa * C3SP, by * s * C3CP - fb * C3SP, sp * s * C3CP - fc * C3SP,
            ay * s * C3SP + fa * C3CP, by * s * C3SP + fb * C3CP, sp * s * C3SP + fc * C3CP,
            ax * L3X + ay * L3Y + az * L3Z, bx * L3X + by * L3Y + bz * L3Z, cx * L3X + sp * L3Y + cz * L3Z,
            0 - (ax * dx + ay * dy + az * dz) / s, 0 - (bx * dx + by * dy + bz * dz) / s, 0 - (cx * dx + sp * dy + cz * dz) / s, s);
    }
}
// 카메라에서 본 자리(t), 축(x, y, z의 a, b, c), 모델에서 본 빛(l)과 눈(e)을 적고, 덩어리들을 그릴 줄에 세움
function put3(m, tx, ty, tz, xa, xb, xc, ya, yb, yc, za, zb, zc, lx, ly, lz, ex, ey, ez, s) {
    let i = N3I + 1;
    let q = N3Q;
    let k = M3S0[m];
    let lo = D3LO;
    if (i <= 200 && q + M3SN[m] <= 600) {
        I3XA[i] = xa;
        I3XB[i] = xb;
        I3XC[i] = xc;
        I3YA[i] = ya;
        I3YB[i] = yb;
        I3YC[i] = yc;
        I3ZA[i] = za;
        I3ZB[i] = zb;
        I3ZC[i] = zc;
        I3X[i] = tx;
        I3Y[i] = ty;
        I3S[i] = s;
        I3LX[i] = lx;
        I3LY[i] = ly;
        I3LZ[i] = lz;
        I3EX[i] = ex;
        I3EY[i] = ey;
        I3EZ[i] = ez;
        for (const _ of rep(M3SN[m])) {
            let d = tz + M3KX[k] * za + M3KY[k] * zb + M3KZ[k] * zc;
            let r = M3KR[k] * s;
            // 눈 뒤의 것과 한 점도 안 되는 것은 뺌
            if (d + r > NEAR3) {
                if (r * FOC3 > d) {
                    q += 1;
                    Q3Z[q] = d;
                    Q3S[q] = k;
                    Q3I[q] = i;
                    if (d < lo) { lo = d; }
                }
            }
            k += 1;
        }
        N3I = i;
        N3Q = q;
        if (lo < D3LO) { D3LO = lo; }
    }
}
// 덩어리 하나를 그림
function solid3(q) {
    let s = Q3S[q];
    let i = Q3I[q];
    if (s == 0) {
        let r = I3S[i];
        fillEllipse(I3X[i], I3Y[i], r, r, Q3C[q]);
        if (Q3D[q] != '') { fillEllipse(I3X[i] - r * 0.33, I3Y[i] + r * 0.38, r * 0.28, r * 0.22, Q3D[q]); }
        return;
    }
    let z = Q3Z[q];
    let kx = M3KX[s];
    let ky = M3KY[s];
    let kz = M3KZ[s];
    let xa = I3XA[i];
    let xb = I3XB[i];
    let xc = I3XC[i];
    let ya = I3YA[i];
    let yb = I3YB[i];
    let yc = I3YC[i];
    let x = I3X[i] + kx * xa + ky * xb + kz * xc;
    let y = I3Y[i] + kx * ya + ky * yb + kz * yc;
    let r = M3KR[s] * I3S[i];
    let f = M3F0[s];
    let ex = I3EX[i] - kx;
    let ey = I3EY[i] - ky;
    let ez = I3EZ[i] - kz;
    if (r < z * 0.12) {
        // 멀리 있는 것: 덩어리 안에서는 원근이 없다고 보고 싸게
        let k = FOC3 / z;
        if ((Math.abs(x) + Math.abs(y)) * r * k > z * 0.6) {
            // 화면 가장자리에서는 덩어리의 앞뒤가 옆으로도 어긋나 보임: 축을 그만큼 기울임 (안 하면 이웃한 덩어리 사이가 벌어짐)
            let u = x / z;
            let w = y / z;
            let za = I3ZA[i];
            let zb = I3ZB[i];
            let zc = I3ZC[i];
            xa = xa - u * za;
            xb = xb - u * zb;
            xc = xc - u * zc;
            ya = ya - w * za;
            yb = yb - w * zb;
            yc = yc - w * zc;
        }
        x = x * k;
        y = y * k;
        if (Math.abs(x) > 250 + r * k) { return; }
        let hx = M3HX[s];
        if (hx > 0) {
            // 상자: 보이는 세 면의 꼭짓점 일곱을 더하기로
            let hy = M3HY[s];
            let hz = M3HZ[s];
            let ax = xa * hx * k;
            let ay = ya * hx * k;
            let bx = xb * hy * k;
            let by = yb * hy * k;
            let cx = xc * hz * k;
            let cy = yc * hz * k;
            let ca = 0;
            let cb = 0;
            let cc = 0;
            if (ex > hx) { ca = M3K[f + 3] + idiv(4 + I3LX[i], 1); }
            if (ex < 0 - hx) { ca = M3K[f + 5] + idiv(4 - I3LX[i], 1); ax = 0 - ax; ay = 0 - ay; }
            if (ey > hy) { cb = M3K[f + 1] + idiv(4 + I3LY[i], 1); }
            if (ey < 0 - hy) { cb = M3K[f] + idiv(4 - I3LY[i], 1); bx = 0 - bx; by = 0 - by; }
            if (ez > hz) { cc = M3K[f + 4] + idiv(4 + I3LZ[i], 1); }
            if (ez < 0 - hz) { cc = M3K[f + 2] + idiv(4 - I3LZ[i], 1); cx = 0 - cx; cy = 0 - cy; }
            let px = x + ax;
            let py = y + ay;
            let dx = bx + cx;
            let dy = by + cy;
            let nx = px + dx;
            let ny = py + dy;
            let ux = px + bx - cx;
            let uy = py + by - cy;
            let wx = px - bx + cx;
            let wy = py - by + cy;
            px = x - ax;
            py = y - ay;
            if (r * k < 9) {
                // 아주 작게 보이는 상자: 여섯 꼭짓점의 윤곽을 한 색으로
                if (cc == 0) { cc = ca; }
                if (cc == 0) { cc = cb; }
                goto(ux, uy);
                fillColorHex(C3[cc]);
                fillStart();
                goto(x + ax - dx, y + ay - dy);
                goto(wx, wy);
                goto(px - bx + cx, py - by + cy);
                goto(px + dx, py + dy);
                goto(px + bx - cx, py + by - cy);
                fillStop();
                return;
            }
            if (ca > 0) {
                goto(nx, ny);
                fillColorHex(C3[ca]);
                fillStart();
                goto(wx, wy);
                goto(x + ax - dx, y + ay - dy);
                goto(ux, uy);
                fillStop();
            }
            if (cb > 0) {
                goto(nx, ny);
                fillColorHex(C3[cb]);
                fillStart();
                goto(px + dx, py + dy);
                goto(px + bx - cx, py + by - cy);
                goto(ux, uy);
                fillStop();
            }
            if (cc > 0) {
                goto(nx, ny);
                fillColorHex(C3[cc]);
                fillStart();
                goto(px + dx, py + dy);
                goto(px - bx + cx, py - by + cy);
                goto(wx, wy);
                fillStop();
            }
            return;
        }
        xa = xa * k;
        xb = xb * k;
        xc = xc * k;
        ya = ya * k;
        yb = yb * k;
        yc = yc * k;
        let v = M3V0[s];
        for (let o = 1; o <= M3VN[s]; o++) {
            let mx = M3X[v];
            let my = M3Y[v];
            let mz = M3Z[v];
            V3X[o] = x + mx * xa + my * xb + mz * xc;
            V3Y[o] = y + mx * ya + my * yb + mz * yc;
            v += 1;
        }
    } else {
        let za = I3ZA[i];
        let zb = I3ZB[i];
        let zc = I3ZC[i];
        let v = M3V0[s];
        for (let o = 1; o <= M3VN[s]; o++) {
            let mx = M3X[v];
            let my = M3Y[v];
            let mz = M3Z[v];
            let pz = z + mx * za + my * zb + mz * zc;
            V3Z[o] = pz;
            let k = 1;
            if (z - r > NEAR3) { k = FOC3 / pz; }
            V3X[o] = (x + mx * xa + my * xb + mz * xc) * k;
            V3Y[o] = (y + mx * ya + my * yb + mz * yc) * k;
            v += 1;
        }
        if (z - r <= NEAR3) { near3(s, ex, ey, ez, i); return; }
    }
    let lx = I3LX[i];
    let ly = I3LY[i];
    let lz = I3LZ[i];
    for (const _ of rep(M3FN[s])) {
        let nx = M3NX[f];
        let ny = M3NY[f];
        let nz = M3NZ[f];
        if (nx * ex + ny * ey + nz * ez > M3ND[f]) {
            let a = M3A[f];
            goto(V3X[a], V3Y[a]);
            fillColorHex(C3[M3K[f] + idiv(nx * lx + ny * ly + nz * lz + 4, 1)]);
            fillStart();
            let b = M3B[f];
            goto(V3X[b], V3Y[b]);
            b = M3C[f];
            goto(V3X[b], V3Y[b]);
            b = M3D[f];
            if (b > 0) { goto(V3X[b], V3Y[b]); }
            fillStop();
        }
        f += 1;
    }
}
// 눈앞에서 잘리는 덩어리
function near3(s, ex, ey, ez, i) {
    let f = M3F0[s];
    for (const _ of rep(M3FN[s])) {
        let nx = M3NX[f];
        let ny = M3NY[f];
        let nz = M3NZ[f];
        if (nx * ex + ny * ey + nz * ez > M3ND[f]) {
            corner3(1, M3A[f]);
            corner3(2, M3B[f]);
            corner3(3, M3C[f]);
            let n = 3;
            if (M3D[f] > 0) { corner3(4, M3D[f]); n = 4; }
            paint3(clip3(n), C3[M3K[f] + idiv(nx * I3LX[i] + ny * I3LY[i] + nz * I3LZ[i] + 4, 1)]);
        }
        f += 1;
    }
}
function corner3(i, v) {
    G3X[i] = V3X[v];
    G3Y[i] = V3Y[v];
    G3Z[i] = V3Z[v];
}
// 사람 (work.mjs: ...model.actor('이름', {...})). swing: 걷는 팔다리의 각 (예: sind(걸은 거리 * 200) * 35)
function actor(m, x, y, z, yaw, swing, s) {
    actorPose(m, x, y, z, yaw, 0 - swing, swing, swing, 0 - swing, s);
}
// 팔다리를 하나씩: 0이면 아래, 90이면 앞, 180이면 위
function actorPose(m, x, y, z, yaw, armL, armR, legL, legR, s) {
    let cy = cosd(yaw) * s;
    let sy = sind(yaw) * s;
    mesh(m, x, y, z, yaw, s);
    limb3(m + 1, x - 0.29 * cy, y + 1.42 * s, z + 0.29 * sy, yaw, armL, s);
    limb3(m + 1, x + 0.29 * cy, y + 1.42 * s, z - 0.29 * sy, yaw, armR, s);
    limb3(m + 2, x - 0.12 * cy, y + 0.84 * s, z + 0.12 * sy, yaw, legL, s);
    limb3(m + 2, x + 0.12 * cy, y + 0.84 * s, z - 0.12 * sy, yaw, legR, s);
}
// meshTurned에서 roll이 0인 것
function limb3(m, x, y, z, yaw, pitch, s) {
    let dx = x - C3X;
    let dy = y - C3Y;
    let dz = z - C3Z;
    let f = dx * C3SY + dz * C3CY;
    let tz = dy * C3SP + f * C3CP;
    if (tz + M3R[m] * s > NEAR3) {
        let c = cosd(yaw);
        let n = sind(yaw);
        let cp = cosd(pitch);
        let sp = sind(pitch);
        let cs = cosd(yaw - C3YAW) * s;
        let sn = sind(yaw - C3YAW) * s;
        let up = s * C3CP;
        let us = s * C3SP;
        let gx = n * L3X + c * L3Z;
        let h = n * dx + c * dz;
        let gy = cs * C3SP;
        let gz = cs * C3CP;
        put3(m, dx * C3CY - dz * C3SY, dy * C3CP - f * C3SP, tz, cs, 0 - sp * sn, cp * sn, sn * C3SP, cp * up + sp * gy, sp * up - cp * gy, 0 - sn * C3CP, cp * us - sp * gz, sp * us + cp * gz,
            c * L3X - n * L3Z, cp * L3Y - sp * gx, sp * L3Y + cp * gx, (n * dz - c * dx) / s, (sp * h - cp * dy) / s, 0 - (sp * dy + cp * h) / s, s);
    }
}
// 모아 둔 것을 먼 것부터 그림
function end3() {
    let n = N3Q;
    if (n == 0) { return; }
    // 통에 담음: 통 번호는 (가장 가까운 깊이 / 깊이)에 비례해서 가까운 곳을 더 잘게 나눔
    let boxes = n + 6;
    let k = Math.max(D3LO, NEAR3) * (boxes - 1);
    for (let i = 1; i <= boxes; i++) { H3[i] = 0; }
    for (let i = 1; i <= n; i++) {
        let d = Q3Z[i];
        let b = boxes;
        if (d > NEAR3) { b = idiv(k, d) + 1; }
        if (b > boxes) { b = boxes; }
        let p = H3[b];
        let before = 0;
        // 같은 통에서는 먼 것을 앞에
        while (p > 0) {
            if (Q3Z[p] <= d) { break; }
            before = p;
            p = Q3L[p];
        }
        Q3L[i] = p;
        if (before == 0) { H3[b] = i; } else { Q3L[before] = i; }
    }
    for (let b = 1; b <= boxes; b++) {
        let q = H3[b];
        while (q > 0) {
            solid3(q);
            q = Q3L[q];
        }
    }
}
