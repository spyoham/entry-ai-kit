const SIDES = ['left', 'right'];
const STEP = 10, WEST = (1 - 8) % 3;                  // (음수의 나머지: 만들 때 셈해도 돌 때와 같게)
let word = '', last = 0, side = 0, sum = 0, begun = 0, started = 0, came = 0;
// 글자 키마다 하나씩
for (const k of 'abcdefghijklmnopqrstuvwxyz') { on(`key:${k}`, 'typed', function () { word = `${word}${k}`; write(word); }); }
for (const k of [...'12', 'space']) { on('key:' + k, 'typed', function () { word = `${word}<${k}>`; write(word); }); }
for (let i = 1; i <= PADS; i++) {
    const id = `pad${i}`, worth = i * STEP;
    on('objectClick', id, function () { last = i; sum += worth; setSize(size() + 1); });
}
for (let i = 2; i > 0; i -= 1) { for (const t of TONES) { on(`msg:${i}-${t}`, 'own', function () { sum += t * i; }); } }
on('objectClick', SIDES, function () { side += 1; });
for (const id of SIDES) { on('objectClick', id, function () { for (const c of 'xyz') { word = `${word}${c}`; } word = `${word}(${id})`; }); }
on('key:enter', 'own', function () { broadcast('1-3'); broadcast('2-8'); });
on('key:down', 'own', function () { scene('둘째'); });
on('objectClick', 'back', function () { scene('처음'); });
// 첫 장면은 작품이 시작할 때에도 시작됨. on('start') 를 따로 가진 오브젝트는 돌아올 때만
on('scene', 'sky', function () { begun += 1; });
on('start', 'own', function () { started += 1; });
on('scene', 'own', function () { came += 1; });
on('scene', 'sky2', function () { word = '둘째'; });
// 크기: stretchTo 는 되풀이해도 어긋나지 않고, 복제본의 처음 크기는 복제될 때의 크기
let SIZES = [], RESTS = [];
on('start', 'leaf', function () {
    let seven = 0 - 7;
    RESTS.push(WEST); RESTS.push(-7 % 3); RESTS.push(seven % 3); RESTS.push(mod(seven, 3));
    for (let i = -7; i <= -7; i++) { RESTS.push(i % 3); }
    for (let i = 1; i <= 30; i++) { stretchTo(i * 3, 110 - i); }
    stretchTo(50, 200);
    SIZES.push(size());
    stretchTo(100, 100);
    SIZES.push(size());
    setSize(25); cloneSelf(); setSize(100); cloneSelf();
});
on('clone', 'leaf', function () { SIZES.push(size()); setSize(60); resetSize(); SIZES.push(size()); });
on('objectClick', 'anew', function () { restart(); });
// 시각과 초시계, 그리고 한 바퀴에 한 프레임 (끝의 nextFrame() 은 빠짐)
let now = '', passed = 0, rounds = 0, odd = 0, heard = 0, taps = 0;
on('key:up', 'wall', function () { for (let i = 1; i <= 25; i++) { taps += 1; nextFrame(); } });
on('key:left', 'wall', function () { taps = 0; nextFrame(); nextFrame(); taps = 3; });
on('key:up', 'wall', function () { soundWait('click'); heard += 1; });
on('scene', 'wall', function () {
    timerStart();
    for (;;) {
        rounds += 1;
        passed = timer();
        const t = `${dateMonth()}-${dateDay()} ${pad(dateHour(), 2)}:${pad(dateMin(), 2)}:${pad(dateSec(), 2)}`;
        if (t != now) { now = t; write(t); }
        if (mod(rounds, 2) == 1) { odd += 1; nextFrame(); continue; }
        if (rounds < 0) { odd = 0; } else { nextFrame(); }
    }
});
