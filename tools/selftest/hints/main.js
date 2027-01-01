let level = 1, count = 0;
function grow(n) { let s = 0; for (let i = 1; i <= n; i++) { s += i * i - mod(i, 3); } return s; }
on('msg:둘째로', 'lid', function () { scene('둘째'); });
on('key:n', 'lid', function () { broadcast('둘째로'); });
on('key:m', 'back2', function () { scene('셋째'); });
on('scene', 'letter', function () { cloneSelf(); });
on('scene', 'wider', function () { write('판보다 훨씬 넓은 글입니다'); });
on('clone', 'letter', function () { goto(20, 95); show(); });
on('objectClick', ['cup', 'hat', 'cap'], function () { dragMe(); });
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
on('start', 'swollen', function () { setSize(24); });
// (for (;;) gives the frame up by itself: the last nextFrame() is left out)
on('start', 'mover', function () { for (;;) { setX(0); nextFrame(); } });
// nobody types 9 9, and of the two ifs in there only the outer one is told
let nine = 0;
on('key:9', 'lid', function () {
    nine += 1;
    if (nine > 900) {
        nine = Math.min(nine, 5);
        if (nine > 3) { sound('win'); }
    }
});
// (written once for two things: it is enough that one of them passes through it)
for (const [id, n] of [['cup', 1], ['cap', 9]]) {
    on('scene', id, function () {
        if (level > n - 1) {
            effect('brightness', 5);
        }
    });
}
// level never goes above 5
on('start', 'back', function () { waitUntil(level > 5); broadcast('마지막 판'); });
on('msg:마지막 판', 'good', function () { write('마지막 판입니다'); });
