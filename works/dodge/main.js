const SPEED = 4;        // 한 프레임에 움직이는 거리
const PY = -105;        // 사람의 y
const HIT = 24;         // 이만큼 가까우면 맞은 것

let score = 0;          // 버틴 프레임 수
let best = 0;
let lives = 3;
let playing = 0;        // 1: 게임 중
let px = 0;             // 사람의 x (돌이 읽음)

// 복제본마다 따로 가지는 변수: 이름이 `오브젝트id$이름`
let rock$x = 0;
let rock$y = 0;
let rock$v = 0;

// ---------------------------------------------------------------- 제목 장면
// 작품을 시작하면 첫 장면(제목)의 'start'가 돌고, 장면이 바뀌어 올 때는 'scene'이 돕니다.
function showBest() {
    if (best > 0) { write(str('최고 기록: ', idiv(best, 60), '초')); }
}
on('start', 'bestText', function () { showBest(); });
on('scene', 'bestText', function () { showBest(); });
on('objectClick', 'startBtn', function () { scene('게임'); });
on('key:32', 'startBtn', function () { scene('게임'); });

// ---------------------------------------------------------------- 게임 장면
on('scene', 'player', function () {
    score = 0;
    lives = 3;
    px = 0;
    playing = 1;
    for (;;) {                       // 한 바퀴 = 한 프레임
        if (playing == 1) {
            if (key(37)) { px -= SPEED; }
            if (key(39)) { px += SPEED; }
            if (px < -225) { px = -225; }
            if (px > 225) { px = 225; }
            goto(px, PY);
            score += 1;
        }
    }
});

// 원본 돌은 숨어서 복제본만 만듭니다
on('scene', 'rock', function () {
    hide();
    let wait = 30;
    for (;;) {
        if (playing == 1) {
            wait -= 1;
            if (wait <= 0) {
                cloneSelf();
                wait = Math.max(8, 30 - idiv(score, 150));    // 갈수록 자주
            }
        }
    }
});

on('clone', 'rock', function () {
    rock$x = rand(-225, 225);
    rock$y = 155;
    rock$v = rand(20, 45) / 10;
    goto(rock$x, rock$y);
    show();
    for (;;) {
        rock$y -= rock$v;
        goto(rock$x, rock$y);
        turn(rock$v);
        if (playing == 0) { deleteClone(); }
        if (rock$y < -155) { deleteClone(); }
        // 닿았는지는 좌표로 셈합니다 (`touching`보다 훨씬 쌉니다)
        if (Math.abs(rock$x - px) < HIT && Math.abs(rock$y - PY) < HIT) {
            broadcast('맞음');
            deleteClone();
        }
    }
});

on('msg:맞음', 'player', function () {
    lives -= 1;
    if (lives <= 0) {
        playing = 0;
        if (score > best) { best = score; }
        broadcast('끝');
    }
});

// 글상자는 값이 바뀔 때만 씁니다
on('scene', 'hud', function () {
    let shown = -1;
    for (;;) {
        let now = idiv(score, 60) * 10 + lives;
        if (now != shown) {
            shown = now;
            write(str('시간 ', idiv(score, 60), '초   목숨 ', lives));
        }
    }
});

on('msg:끝', 'over', function () {
    write(str(' 끝! ', idiv(score, 60), '초 버팀 - 스페이스 '));
    show();
    waitSec(0.5);
    waitUntil(key(32));
    scene('제목');
});
