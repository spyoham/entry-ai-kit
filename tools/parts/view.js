// Part of the Entry AI kit. Made by spyoham.
// Objects whose pictures come from views(...) of work.mjs, and dragging with the mouse.

// views(...) 그림을 가진 오브젝트를 그 방향의 그림으로: yaw 오른쪽으로 도는 각, tilt 위로 도는 각 (도). 마우스를 따라 돌리려면 drag(); yaw += DRAG_X; tilt += DRAG_Y;
function turnTo(who, yaw, tilt) {
    let n = VIEW_TURNS[who];
    let shown = mod(Math.round(yaw / 360 * n), n);
    if (VIEW_TILTS[who] > 1) {
        let row = Math.round((tilt - VIEW_LOW[who]) / VIEW_STEP[who]);
        if (row < 0) { row = 0; }
        if (row >= VIEW_TILTS[who]) { row = VIEW_TILTS[who] - 1; }
        shown += row * n;
    }
    costume(VIEW_FIRST[who] + shown);
}
let DRAG_X = 0;
let DRAG_Y = 0;
let dragOn = 0;
let dragLastX = 0;
let dragLastY = 0;
// 돌려 보기용, 작품에서 한 곳만 한 프레임에 한 번: 마우스를 누른 채 움직인 만큼을 DRAG_X, DRAG_Y에 (누르지 않으면 0). 물건을 끌어 옮기는 것은 dragMe()
function drag() {
    DRAG_X = 0;
    DRAG_Y = 0;
    if (mouseDown()) {
        if (dragOn == 1) {
            DRAG_X = mouseX() - dragLastX;
            DRAG_Y = mouseY() - dragLastY;
        }
        dragOn = 1;
        dragLastX = mouseX();
        dragLastY = mouseY();
    } else { dragOn = 0; }
}
