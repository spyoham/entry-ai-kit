// 별 줍는 새: 30초 동안 떨어지는 별을 줍고 돌은 피합니다
let score = 0, best = 0, left = 0;                      // left: 남은 초

on('objectClick', 'go', function () { scene('게임'); });
on('scene', 'help', function () {                       // each time the scene begins (the first one: also at the start)
    if (best > 0) { write(`이번 ${score}점 · 최고 ${best}점`); }
    waitUntil(!key('space'));
    waitUntil(key('space'));
    scene('게임');
});

on('scene', 'hero', function () {                       // a new game: everything anew
    score = 0;
    left = 30;
    let vx = 0, t = 0;
    while (left > 0) {
        let want = 0;
        if (key('left')) { want = -6; }
        if (key('right')) { want = 6; }
        vx = approach(vx, want, 0.7);
        t += 1;
        goto(clamp(x() + vx, -215, 215), -70 + 5 * sind(t * 4));
        face(vx);                                       // (drawn looking to the right)
        costume(1 + mod(idiv(t, 8), 2));                // flaps
        left -= 1 / FPS;
        nextFrame();
    }
    best = Math.max(best, score);
    popup('끝!', 0, 0, '#ffd23f');
    soundWait('win');
    scene('제목');
});
on('scene', 'thing', function () {                      // faster and faster
    while (left > 0) { cloneSelf(chance(35) ? 'stone' : 'star'); waitSec(0.25 + left * 0.015); }
});
on('clone', 'thing', function (kind) {
    costume(kind);
    goto(rand(-215, 215), 150);
    show();
    for (;;) {                                          // one round = one frame
        moveY(-4 + left * 0.05);
        turn(3);
        if (dist(x(), y(), x('hero'), y('hero')) < 32) {
            if (kind == 'star') { score += 10; sound('coin'); popup('+10', x(), y(), '#ffd23f'); burst(x(), y(), 'gold', 10); }
            else { score = Math.max(0, score - 20); sound('hurt'); flash('red', 40); }
            deleteClone();
        }
        if (y() < -150) { deleteClone(); }
    }
});
on('scene', 'hud', function () {
    let was = '';
    for (;;) {
        let now = `점수 ${score}   남은 시간 ${Math.ceil(left)}`;
        if (now != was) { was = now; write(now); }      // only when it changed
    }
});
on('scene', 'sky2', function () { for (;;) { soundWait('bgm_happy'); } });
