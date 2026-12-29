let right = 0, asked = 0, last = '', signs = '', held = 0;
// 기호 키와 지우기 키, 시프트와 함께 누른 것
for (const k of ['-', '=', '.', '/', ';', '[', 'backspace', 'enter']) { on(`key:${k}`, 'hiddenOne', function () { signs = `${signs}${k == '=' && key('shift') ? '+' : k} `; }); }
on('scene', 'hiddenOne', function () { for (;;) { if (key('-') && key('9')) { held += 1; } } });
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
