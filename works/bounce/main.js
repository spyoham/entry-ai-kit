// 무대는 가로 -240..240, 세로 -135..135 (가운데가 0, 0, 위쪽이 +)
const R = 28;            // 공의 반지름
let bounces = 0;         // 전역 변수: 엔트리의 변수 `bounces`

function hitWall(px, py) {
    bounces += 1;
    sound('bounce');
    burst(px, py, 'white', 6);
}

on('start', 'ball', function () {
    let px = 0, py = 0;
    let vx = 3, vy = 2;
    for (;;) {           // 한 바퀴에 한 프레임 (1/60초)
        px += vx;
        py += vy;
        if (px > 240 - R || px < -240 + R) { vx = -vx; px += vx; hitWall(px + sign(px) * R, py); }
        if (py > 135 - R || py < -135 + R) { vy = -vy; py += vy; hitWall(px, py + sign(py) * R); }
        goto(px, py);
        turn(vx);
    }
});
