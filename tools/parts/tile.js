// Part of the Entry AI kit. Made by spyoham.
// Walking on a map of squares (work.mjs: ...tilemap([...])). Positions are the map's own: (0, 0) is its lower
// left corner, x grows to the right, y upward, one square is TILE_SIZE wide. Of several levels the one STAGE says.
let TILE_HIT = 0;       // tileMoveX, tileMoveY: 1 when a solid square stopped it

// 그 자리의 칸 번호 (0 빈칸. 지도 밖은 옆이 막힌 칸 1, 위와 아래는 빈칸)
function tileAt(px, py) {
    let c = idiv(px, TILE_SIZE);
    let r = idiv(py, TILE_SIZE);
    if (r < 0 || r >= TILE_ROWS) { return 0; }
    if (c < 0 || c >= TILE_COLS) { return 1; }
    return TILES[((STAGE - 1) * TILE_ROWS + r) * TILE_COLS + c + 1];
}
function tileSet(px, py, tile) {
    let c = idiv(px, TILE_SIZE);
    let r = idiv(py, TILE_SIZE);
    if (c >= 0 && c < TILE_COLS && r >= 0 && r < TILE_ROWS) { TILES[((STAGE - 1) * TILE_ROWS + r) * TILE_COLS + c + 1] = tile; }
}
// 막힌 칸인가
function tileSolid(px, py) {
    return TILE_SOLID[tileAt(px, py) + 1];
}
// 상자(가운데 px, py, 반너비 hw, 반높이 hh)를 가로로 dx만큼: 갈 수 있는 x를 돌려줌
function tileMoveX(px, py, hw, hh, dx) {
    let goal = px + dx;
    let edge = goal + hw;
    if (dx < 0) { edge = goal - hw; }
    let hit = 0;
    let yy = py - hh + 0.01;
    let top = py + hh - 0.01;
    while (hit == 0 && yy < top) {
        hit = tileSolid(edge, yy);
        yy += TILE_SIZE;
    }
    if (hit == 0) { hit = tileSolid(edge, top); }
    if (hit == 1) {
        if (dx > 0) { goal = idiv(edge, TILE_SIZE) * TILE_SIZE - hw - 0.001; } else { goal = (idiv(edge, TILE_SIZE) + 1) * TILE_SIZE + hw + 0.001; }
    }
    TILE_HIT = hit;
    return goal;
}
// 세로로 dy만큼: 갈 수 있는 y를 돌려줌 (내려가다 TILE_HIT이 1이면 바닥에 선 것)
function tileMoveY(px, py, hw, hh, dy) {
    let goal = py + dy;
    let edge = goal + hh;
    if (dy < 0) { edge = goal - hh; }
    let hit = 0;
    let xx = px - hw + 0.01;
    let right = px + hw - 0.01;
    while (hit == 0 && xx < right) {
        hit = tileSolid(xx, edge);
        xx += TILE_SIZE;
    }
    if (hit == 0) { hit = tileSolid(right, edge); }
    if (hit == 1) {
        if (dy > 0) { goal = idiv(edge, TILE_SIZE) * TILE_SIZE - hh - 0.001; } else { goal = (idiv(edge, TILE_SIZE) + 1) * TILE_SIZE + hh + 0.001; }
    }
    TILE_HIT = hit;
    return goal;
}
let TILE_WAY = [];      // from every square: 1000 * (which search) + steps to the goal + 1
let tileRun = 0;
let tileLine = [];
let TILE_GOX = 0;       // tileNext: the point to go to
let TILE_GOY = 0;
// 길 찾기: 모든 칸에서 (tx, ty)까지 몇 칸인지 셈해 둠. 목표의 칸이 바뀔 때만 부름 (칸 하나에 0.05 ms쯤). most: 몇 칸까지
function tileSeek(tx, ty, most = 60) {
    let first = (STAGE - 1) * TILE_ROWS * TILE_COLS;
    let last = first + TILE_ROWS * TILE_COLS;
    if (TILE_WAY.length == 0) {
        for (const _ of rep(TILES.length)) { TILE_WAY.push(0); }
    }
    tileRun += 1000;
    let run = tileRun;
    tileLine = [];
    let c = idiv(tx, TILE_SIZE);
    let r = idiv(ty, TILE_SIZE);
    if (c < 0 || c >= TILE_COLS || r < 0 || r >= TILE_ROWS) { return; }
    let at = first + r * TILE_COLS + c + 1;
    TILE_WAY[at] = run + 1;
    tileLine.push(at);
    let head = 1;
    let far = run + most;
    while (head <= tileLine.length) {
        at = tileLine[head];
        head += 1;
        let steps = TILE_WAY[at] + 1;
        if (steps > far) { break; }
        if (mod(at, TILE_COLS) != 0) { tileTry(at + 1, steps, run); }
        if (mod(at, TILE_COLS) != 1) { tileTry(at - 1, steps, run); }
        if (at + TILE_COLS <= last) { tileTry(at + TILE_COLS, steps, run); }
        if (at - TILE_COLS > first) { tileTry(at - TILE_COLS, steps, run); }
    }
}
function tileTry(n, steps, run) {
    if (TILE_WAY[n] < run) {
        if (TILE_SOLID[TILES[n] + 1] == 0) {
            TILE_WAY[n] = steps;
            tileLine.push(n);
        }
    }
}
// (px, py)에서 tileSeek의 목표로 가려면 지금 향할 점을 TILE_GOX, TILE_GOY에. 남은 칸 수를 돌려줌 (0: 같은 칸, -1: 길이 없음)
function tileNext(px, py) {
    let c = idiv(px, TILE_SIZE);
    let r = idiv(py, TILE_SIZE);
    TILE_GOX = px;
    TILE_GOY = py;
    if (TILE_WAY.length == 0 || c < 0 || c >= TILE_COLS || r < 0 || r >= TILE_ROWS) { return -1; }
    let at = ((STAGE - 1) * TILE_ROWS + r) * TILE_COLS + c + 1;
    let now = TILE_WAY[at];
    if (now < tileRun) { return -1; }
    let want = now - 1;
    let gc = c;
    let gr = r;
    if (want > tileRun) {
        if (tileStep(c + 1, r) == want) { gc += 1; }
        else if (tileStep(c - 1, r) == want) { gc -= 1; }
        else if (tileStep(c, r + 1) == want) { gr += 1; }
        else { gr -= 1; }
    }
    TILE_GOX = (gc + 0.5) * TILE_SIZE;
    TILE_GOY = (gr + 0.5) * TILE_SIZE;
    return want - tileRun;
}
function tileStep(c, r) {
    if (c < 0 || c >= TILE_COLS || r < 0 || r >= TILE_ROWS) { return -1; }
    return TILE_WAY[((STAGE - 1) * TILE_ROWS + r) * TILE_COLS + c + 1];
}
