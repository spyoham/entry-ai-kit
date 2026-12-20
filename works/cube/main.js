const DIST = 320;            // 눈에서 가운데까지

let VX = [], VY = [], VZ = [];             // 꼭짓점 (work.mjs의 data가 채움)
let FA = [], FB = [], FC = [], FD = [];    // 면의 꼭짓점 번호 넷
let FCOL = [];                             // 면의 색 '#rrggbb'
let SX = [], SY = [];                      // 화면에 옮긴 꼭짓점

let ax = 25;        // 기울인 각 (도)
let ay = 30;        // 돌린 각
let dragging = 0;
let lastX = 0;
let lastY = 0;
let shown = 0;      // 이번 프레임에 그린 면의 수

// 꼭짓점을 돌려서 화면 좌표로. 엔트리의 삼각함수는 도(degree)를 받습니다: sind, cosd
function project() {
    let cx = cosd(ax);
    let sx = sind(ax);
    let cy = cosd(ay);
    let sy = sind(ay);
    for (let i = 1; i <= 8; i++) {
        let x1 = VX[i] * cy + VZ[i] * sy;
        let z1 = VZ[i] * cy - VX[i] * sy;
        let y1 = VY[i] * cx - z1 * sx;
        let z2 = z1 * cx + VY[i] * sx;
        let k = DIST / (DIST + z2);
        SX[i] = x1 * k;
        SY[i] = y1 * k;
    }
}

// 면 하나: 화면에서 시계 반대 방향으로 도는 면만 앞을 보고 있습니다 (볼록한 물체는 정렬이 필요 없음)
function drawFace(f) {
    let a = FA[f];
    let b = FB[f];
    let c = FC[f];
    let d = FD[f];
    let turnSide = (SX[b] - SX[a]) * (SY[c] - SY[a]) - (SY[b] - SY[a]) * (SX[c] - SX[a]);
    if (turnSide > 0) {
        goto(SX[a], SY[a]);
        fillColorHex(FCOL[f]);
        fillStart();
        penDown();
        goto(SX[b], SY[b]);
        goto(SX[c], SY[c]);
        goto(SX[d], SY[d]);
        goto(SX[a], SY[a]);
        fillStop();
        penUp();
        shown += 1;
    }
}

on('start', 'pen', function () {
    for (let i = 1; i <= 8; i++) { SX.push(0); SY.push(0); }
    penColorHex('#0b0f17');
    penSize(2);
    for (;;) {
        if (mouseDown()) {
            if (dragging == 1) {
                ay += (mouseX() - lastX) * 0.7;
                ax += (mouseY() - lastY) * 0.7;
            }
            dragging = 1;
            lastX = mouseX();
            lastY = mouseY();
        } else {
            dragging = 0;
            ay += 0.8;
        }
        // 한 프레임의 그림은 한 프레임 안에서: 지우고 전부 다시 그립니다
        project();
        eraseAll();
        shown = 0;
        for (let f = 1; f <= 6; f++) { drawFace(f); }
    }
});
