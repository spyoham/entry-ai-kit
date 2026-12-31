// Part of the Entry AI kit. Made by spyoham.
// Rooms seen from inside (work.mjs: rooms([...])). Places are those of the map: one square is 1 wide and high, (0, 0) its
// lower left corner, y grows upward on the map. Angles: 0 looks to the right of the map, 90 upward.
// Not one line for each column: a few rays find which walls are seen, and every wall is filled as one piece.

let FP_X = 1.5;         // the eye
let FP_Y = 1.5;
let FP_EYE = 0.5;       // how high it is (0.3 crouching, 0.8 jumping)
let FP_TILT = 0;        // looks up (-) and down (+): how far the picture moves up
let fpCos = 1;
let fpSin = 0;
// FP_Z (from rooms): how far the wall is at every 12th column of the stage
let FP_TZ = [], FP_TX = [], FP_TY = [], FP_TS = [], FP_TP = [];     // the things of this frame, the nearest first

// 한 프레임에 한 번, 먼저: (x, y)에서 angle 쪽을 봄 (0 지도의 오른쪽, 90 위쪽)
function fpLook(x, y, angle) {
    FP_X = x;
    FP_Y = y;
    fpCos = cosd(angle);
    fpSin = sind(angle);
    FP_TZ = [];
    FP_TX = [];
    FP_TY = [];
    FP_TS = [];
    FP_TP = [];
}
// 방 안의 (wx, wy)에 선 것을 이번 프레임에 보임. picture: 모양 이름(rooms의 things), s: 크기(가로와 세로의 평균, 칸), lift: 바닥에서 뜬 높이
function fpThing(wx, wy, picture, s, lift = 0) {
    let dx = wx - FP_X;
    let dy = wy - FP_Y;
    let z = dx * fpCos + dy * fpSin;
    if (z < 0.15) { return; }
    let sx = (dx * fpSin - dy * fpCos) * FP_FOC / z;
    let big = s * FP_FOC / z;
    if (Math.abs(sx) > 240 + big) { return; }
    // 가운데나 두 옆 가운데 하나라도 벽보다 앞이면 보임
    let c = idiv(clamp(sx, -240, 240) + 246, 12) + 1;
    if (FP_Z[c] < z) {
        let part = idiv(big, 36);
        if (FP_Z[clamp(c - part, 1, 41)] < z && FP_Z[clamp(c + part, 1, 41)] < z) { return; }
    }
    let k = FP_TZ.length + 1;
    while (k > 1) {
        if (FP_TZ[k - 1] <= z) { break; }
        k -= 1;
    }
    if (k > FP_MOST) { return; }
    FP_TZ.insertAt(k, z);
    FP_TX.insertAt(k, sx);
    FP_TY.insertAt(k, FP_TILT + (lift + s / 2 - FP_EYE) * FP_FOC / z);
    FP_TS.insertAt(k, big);
    FP_TP.insertAt(k, picture);
}
// 가운데 조준점이 (wx, wy)에 선 반지름 r인 것에 맞는지: 맞으면 거리, 아니면 0 (벽 뒤면 0)
function fpHit(wx, wy, r) {
    let dx = wx - FP_X;
    let dy = wy - FP_Y;
    let z = dx * fpCos + dy * fpSin;
    if (z > 0 && z < FP_Z[21] + r && Math.abs(dx * fpSin - dy * fpCos) < r) { return z; }
    return 0;
}
// 두 자리 사이에 벽이 없는지 (1이면 서로 보임)
function fpSee(x1, y1, x2, y2) {
    let dx = x2 - x1;
    let dy = y2 - y1;
    let n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 4);
    for (let i = 1; i < n; i++) {
        if (tileAt(x1 + dx * i / n, y1 + dy * i / n) > 0) { return 0; }
    }
    return 1;
}
// 벽면의 끝이 화면의 어디인지. at: 벽 칸, side: 1 세로로 선 면(동서), 2 가로로 선 면(남북), front: 벽 앞 칸이 어느 쪽인지, along: 그 끝으로 가는 걸음. from부터 stop 사이
function fpEdge(at, side, front, along, from, stop) {
    let kind = TILES[at];
    let c = mod(at - 1, TILE_COLS);
    let r = idiv(at - 1, TILE_COLS) - (STAGE - 1) * TILE_ROWS;
    let wx = c - FP_X;
    let wy = r - FP_Y;
    let sx = 0;
    let sy = 0;
    if (side == 1) {
        if (front > 0) { wx += 1; }
        if (along > 0) { wy += 1; sy = 1; } else { sy = -1; }
    } else {
        if (front > 0) { wy += 1; }
        if (along > 0) { wx += 1; sx = 1; } else { sx = -1; }
    }
    let way = 1;
    if (stop < from) { way = -1; }
    let i = at;
    for (const _ of rep(12)) {
        let z = wx * fpCos + wy * fpSin;
        if (z < 0.02) { return stop; }
        let x = (wx * fpSin - wy * fpCos) * FP_FOC / z;
        if ((x - stop) * way >= 0) { return stop; }
        i += along;
        if (TILES[i] != kind) { return x; }
        if (TILES[i + front] > 0) { return x; }
        wx += sx;
        wy += sy;
    }
    return stop;
}
// 벽 하나를 x1부터 x2까지 채움. side 면의 방향, d: 그 벽이 놓인 선까지의 거리(부호 있음)
function fpWall(x1, x2, side, d, kind) {
    if (x2 - x1 < 0.3) { return; }
    // 1 / 거리는 화면의 x를 따라 곧게 변함
    let a = fpCos / d;
    let b = fpSin / d / FP_FOC;
    if (side == 2) {
        a = fpSin / d;
        b = 0 - fpCos / d / FP_FOC;
    }
    let h1 = a + b * x1;
    let h2 = a + b * x2;
    let near = Math.min(7, idiv(8 / FP_FOG / Math.max(h1, 0.02), 1));
    let far = Math.min(7, idiv(8 / FP_FOG / Math.max(h2, 0.02), 1));
    let n = Math.abs(near - far) + 1;               // 멀어지며 어두워지게 몇 조각으로
    let w = (x2 - x1) / n;
    let up = (1 - FP_EYE) * FP_FOC;
    let low = FP_EYE * FP_FOC;
    let color = (kind - 1) * 24 + (side - 1) * 8 + 1;
    let x = x1;
    for (const _ of rep(n)) {
        h1 = a + b * x;
        h2 = a + b * (x + w);
        goto(x, FP_TILT - low * h1);
        fillColorHex(FP_C[color + Math.min(7, idiv(16 / FP_FOG / Math.max(h1 + h2, 0.04), 1))]);
        fillStart();
        goto(x, FP_TILT + up * h1);
        x += w;
        goto(x + 0.4, FP_TILT + up * h2);
        goto(x + 0.4, FP_TILT - low * h2);
        fillStop();
    }
    if (FP_FOOT[kind] > 0) {
        // 벽 아래의 띠
        h1 = a + b * x1;
        h2 = a + b * x2;
        let band = FP_FOOT[kind] * FP_FOC - low;
        goto(x1, FP_TILT - low * h1);
        fillColorHex(FP_C[(kind - 1) * 24 + 17 + Math.min(7, idiv(16 / FP_FOG / Math.max(h1 + h2, 0.04), 1))]);
        fillStart();
        goto(x1, FP_TILT + band * h1);
        goto(x2 + 0.4, FP_TILT + band * h2);
        goto(x2 + 0.4, FP_TILT - low * h2);
        fillStop();
    }
}
// 보이는 벽을 모두 그림 (rooms의 벽 오브젝트가 한 프레임에 한 번 부름)
function fpWalls() {
    eraseAll();
    let home = ((STAGE - 1) * TILE_ROWS + idiv(FP_Y, 1)) * TILE_COLS + idiv(FP_X, 1) + 1;
    if (TILES[home] > 0) { return; }
    let west = frac(FP_X);
    let south = frac(FP_Y);
    let east = 1 - west;
    let north = 1 - south;
    // 화면의 x가 12씩 갈 때 눈길이 가리키는 쪽 (앞으로 1 갈 때 지도에서 얼마)
    let turnX = fpSin * 12 / FP_FOC;
    let turnY = 0 - fpCos * 12 / FP_FOC;
    let dx = fpCos - turnX * 21 + 0.0000123;
    let dy = fpSin - turnY * 21 + 0.0000123;
    let stepX = 0;
    let stepY = 0;
    let gx = 0;
    let gy = 0;
    let tx = 0;
    let ty = 0;
    let z = 0;
    let d = 0;
    let side = 0;
    let at = 0;
    let left = -240;            // 지금 벽이 시작하는 x
    let sx = -252;
    let wasAt = 0;
    let wasZ = 0;
    let wallSide = 0;           // 지금 벽: 면의 방향, 놓인 선까지의 거리, 종류, 뒤쪽으로 가는 걸음
    let wallD = 0;
    let wallKind = 0;
    let wallStep = 0;
    for (let i = 1; i <= 41; i++) {
        sx += 12;
        dx += turnX;
        dy += turnY;
        at = home;
        if (dx > 0) { gx = 1 / dx; tx = east * gx; stepX = 1; } else { gx = -1 / dx; tx = west * gx; stepX = -1; }
        if (dy > 0) { gy = 1 / dy; ty = north * gy; stepY = TILE_COLS; } else { gy = -1 / dy; ty = south * gy; stepY = 0 - TILE_COLS; }
        // 칸에서 칸으로, 벽에 닿을 때까지
        while (TILES[at] == 0) {
            if (tx < ty) { at += stepX; tx += gx; } else { at += stepY; ty += gy; }
        }
        // 마지막에 넘은 선이 닿은 면
        z = tx - gx;
        if (z > ty - gy) { side = 1; d = z * dx; } else { z = ty - gy; side = 2; d = z * dy; }
        FP_Z[i] = z;
        if (side != wallSide || Math.abs(d - wallD) > 0.1 || TILES[at] != wallKind) {
            if (i > 1) {
                // 앞에 있는 벽의 모서리에서 바뀜
                let edge = 0;
                if (wasZ < z) {
                    if (wallSide == 1) { edge = fpEdge(wasAt, 1, 0 - wallStep, (wallStep > 0 ? 0 - TILE_COLS : TILE_COLS), sx - 12, sx); }
                    else { edge = fpEdge(wasAt, 2, 0 - wallStep, (wallStep > 0 ? 1 : -1), sx - 12, sx); }
                } else {
                    if (side == 1) { edge = fpEdge(at, 1, 0 - stepX, (stepX > 0 ? TILE_COLS : 0 - TILE_COLS), sx, sx - 12); }
                    else { edge = fpEdge(at, 2, 0 - stepY, (stepY > 0 ? -1 : 1), sx, sx - 12); }
                }
                fpWall(left, edge, wallSide, wallD, wallKind);
                left = edge;
            }
            wallSide = side;
            wallD = d;
            wallKind = TILES[at];
            wallStep = side == 1 ? stepX : stepY;
        }
        wasAt = at;
        wasZ = z;
    }
    fpWall(left, 240, wallSide, wallD, wallKind);
}
