let right = 0, asked = 0, last = '';
let DRAWN = [], ORDER = [1, 2, 3, 4, 5, 6, 7, 8];
on('start', 'q', function () {
    for (let i = 0; i < 12; i++) { DRAWN.push(rand(1, 100)); }
    ORDER.shuffle();
    for (let i = 0; i < 4; i++) {
        let a = rand(2, 9), b = rand(1, 9);
        write(`${a} x ${b}`);
        asked += 1;
        ask('답은?');
        if (answer() == a * b) { right += 1; }
    }
    waitSec(0.2);
    scene('둘째');
});
on('scene', 'hiddenOne', function () { ask('숨어서 묻기'); last = answer(); });
