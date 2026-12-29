let SPEED = 5;
let LEVEL = 1;
let REC = 0;
let end = 0, steps = 0, spins = 0;
function add(a, b = 10, c = 2) { return a + b * c; }
let sum1 = 0, sum2 = 0, sum3 = 0;
on('objectClick', 'go', function () { burst(x(), y(), 'gold', 20); popup('+10', x(), y() + 20); flash(); waitSec(0.5); scene('이야기'); });
for (const [id, n] of [['lv1', 1], ['lv2', 2], ['lv3', 3]]) { on('objectClick', id, function () { LEVEL = n; }); }
on('objectClick', 'rec', function () { REC = 1 - REC; sound(REC == 1 ? 'C#4' : 'snare'); });
on('start', 'walker', function () {
    sum1 = add(1);
    sum2 = add(1, 5);
    sum3 = add(1, 5, 1);
    let v = 2;
    while (steps < 100000) {                            // one round = one frame
        steps += 1;
        if (x() > -60) { v = -2; }
        if (x() < -180) { v = 2; }
        moveX(v);
        face(v);
        costume(1 + mod(idiv(steps, 8), 2));
        nextFrame();
    }
});
on('start', 'sky', function () { while (spins < 5) { spins += 1; } });          // all in one frame
on('scene', 'back', function () {
    talk('', '깊은 밤이었다.');
    talk('민수', '저기요, 여기가 어디죠? 아무리 걸어도 같은 나무만 나와요. 배도 고프고 춥기도 하고 이제 정말 못 걷겠어요.', 'worried');
    costume('forest');
    talk('마녀', '호호호, 길을 잃었구나!', 'laugh');
    choose('도망간다', '도와 달라고 한다', '울음을 터뜨린다');
    if (CHOICE == 2) { talk('마녀', '그래, 따라오렴.', 'smile'); end = 2; } else { talk('민수', '으아아!', 'surprised'); end = 1; }
    ending('끝!', `${end}번째 결말 · 걸음 ${steps}`);
    ending('정말 끝', '처음부터 다시 하거나, 제목으로 돌아가서 다른 것을 고를 수 있습니다.', '다시', '제목으로');
    last = CHOICE;
    if (CHOICE == 2) { scene('제목'); }
});
let last = 0, late = 0;
// 이미 떠 있는 끝 화면을 다른 곳에서 또 부르면 함께 기다림
on('scene', 'back', function () { waitUntil(END_ON == 1); waitSec(0.1); ending('늦은 끝', '보이면 안 됨'); late += 1; });
