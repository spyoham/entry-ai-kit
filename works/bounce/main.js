// 무대는 가로 -240..240, 세로 -135..135 (가운데가 0, 0, 위쪽이 +)
const R = 14;            // 공의 반지름
let bounces = 0;         // 전역 변수: 엔트리의 변수 `bounces`

on('start', 'ball', function () {
    let px = 0;
    let py = 0;
    let vx = 3;
    let vy = 2;
    for (;;) {           // 한 바퀴에 한 프레임 (1/60초)
        px += vx;
        py += vy;
        if (px > 240 - R || px < -240 + R) { vx = -vx; px += vx; bounces += 1; broadcast('튐'); }
        if (py > 135 - R || py < -135 + R) { vy = -vy; py += vy; bounces += 1; broadcast('튐'); }
        goto(px, py);
    }
});

on('msg:튐', 'label', function () {
    write(str('튄 횟수: ', bounces));
});
