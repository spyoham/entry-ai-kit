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
