let papers = 0, last = 0, letter = '', sumX = 0, far = '', heard = '', shots = 0, bombs = 0, where = '';
let next = '둘째', call = '가', kind = 'shot';
const OCTAVE = 4;
function near(who) { return Math.abs(x(who)); }
on('start', '주인공', function () {
    for (let i = 1; i <= WHO.length; i++) { sumX += x(WHO[i]) + y(WHO[i]); }
    for (let i = 1; i <= 2; i++) { far += `${near('enemy' + i)} `; }
    textColor2();
    for (;;) {
        for (let i = 1; i <= KEYS.length; i++) { if (key(KEYS[i])) { last = i; } }
        for (let i = 1; i <= 3; i++) { if (key(charAt('qwe', i))) { letter = charAt('qwe', i); } }
    }
});
function textColor2() { broadcast(`알림${call}`); }
on('msg:알림가', 'label', function () { heard += '가'; textColor(HUE[2]); });
on('msg:알림나', 'label', function () { heard += '나'; });
on('key:a', 'enemy1', function () { call = '나'; textColor2(); });
on('key:s', 'enemy1', function () { sound(NOTE[2]); sound(`${'E'}${OCTAVE}`); });
on('key:d', 'enemy1', function () { cloneOf(kind, 30, 40); kind = 'bomb'; cloneOf(kind, 10, 20); });
on('clone', 'shot', function (px, py) { goto(px, py); shots += px; });
on('clone', 'bomb', function (px, py) { goto(px, py); bombs += py; });
// a text box written from elsewhere, by its name and by one that is worked out; a value of an object without a let; a text on a picture that is pressed
on('key:w', 'enemy1', function () { write('label', '멀리서'); for (let i = 1; i <= 2; i++) { write('say' + i, i * 10); } enemy1$hits = 3; enemy1$hits += 1; });
on('key:r', 'label', function () { write('label', '스스로'); textColor(HUE[2]); });
on('key:c', 'shot', function () { fillColor(HUE[1]); penColor(HUE[2]); goto(0, 0); fillStart(); goto(9, 0); goto(9, 9); fillStop(); });
on('objectClick', 'paper', function () { papers += 1; });
on('key:g', 'enemy2', function () { gotoObject(WHO[1]); });
on('key:f', 'enemy2', function () { scene(next); });
on('scene', 'back2', function () { where = '둘째'; });
