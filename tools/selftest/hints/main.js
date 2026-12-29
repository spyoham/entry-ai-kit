let level = 1, count = 0;
function grow(n) { let s = 0; for (let i = 1; i <= n; i++) { s += i * i - mod(i, 3); } return s; }
on('msg:둘째로', 'lid', function () { scene('둘째'); });
on('key:n', 'lid', function () { broadcast('둘째로'); });
on('scene', 'letter', function () { cloneSelf(); });
on('clone', 'letter', function () { goto(20, 95); show(); });
on('scene', 'asker', function () { ask('이름이 무엇인가요?'); });
on('start', 'lid', function () {
    for (;;) {
        count = grow(level) + grow(level + 1);
        if (key('left')) { moveX(-2); level = Math.min(5, level + 1); }
        if (key('right')) { moveX(2); level = Math.max(1, level - 1); }
        setX(clamp(x(), -100, 100));
    }
});
on('start', 'brush', function () { penDown(); for (let i = 1; i < 12; i++) { penColor('#ffb703'); penSize(9); goto(-220 + i * 6, -70 + mod(i, 3) * 4); nextFrame(); } });
on('start', 'leaf', function () { for (let i = 1; i < 5; i++) { stretchH(-12); nextFrame(); stretchH(12); nextFrame(); } });
// (for (;;) gives the frame up by itself: the last nextFrame() is left out)
on('start', 'mover', function () { for (;;) { setX(0); nextFrame(); } });
// level never goes above 5
on('start', 'back', function () { waitUntil(level > 5); broadcast('마지막 판'); });
on('msg:마지막 판', 'good', function () { write('마지막 판입니다'); });
