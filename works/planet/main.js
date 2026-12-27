// 행성: 끌면 돌고, 놓으면 미끄러지다가 천천히 스스로 돕니다.
let yaw = 0;        // 오른쪽으로 돈 각
let tilt = -15;     // 위로 돈 각 (-: 위에서 봄)
let spin = 0.4;     // 한 프레임에 도는 각

on('start', 'planet', function () {
    for (;;) {
        drag();
        if (mouseDown()) {
            spin = lerp(spin, DRAG_X * 0.6, 0.5);
            yaw += DRAG_X * 0.6;
            tilt = clamp(tilt + DRAG_Y * 0.6, -50, 50);
        } else {
            spin = lerp(spin, 0.4, 0.02);
            yaw += spin;
        }
        turnTo('planet', yaw, tilt);
    }
});

on('objectClick', 'planet', function () {
    sound('whoosh');
    broadcast('만짐');
});

on('msg:만짐', 'hint', function () {
    hide();
});
