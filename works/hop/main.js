const HW = 8;            // 주인공의 반너비, 반높이
const HH = 12;
const RUN = 2.6;
const JUMP = 7.4;
const GRAVITY = 0.42;

let px = 0;              // 지도 위의 자리
let py = 0;
let got = 0;             // 모은 별
let falls = 0;           // 다시 시작한 횟수
let playing = 0;

function respawn() {
    px = START_X;
    py = START_Y;
}

on('start', 'player', function () {
    respawn();
    playing = 1;
    let vx = 0;
    let vy = 0;
    let ground = 0;      // 바닥을 떠난 뒤로도 잠깐(6프레임) 남아 있어 끝에서 뛰기가 쉬움
    let wish = 0;        // 뛰기 키를 조금 일찍 눌러도 됨
    let held = 0;
    for (;;) {
        if (playing == 0) { continue; }
        // 걷기: 천천히 빨라지고 천천히 멈춤
        let want = 0;
        if (key('left')) { want = -RUN; costume('왼쪽'); }
        if (key('right')) { want = RUN; costume('오른쪽'); }
        vx = approach(vx, want, 0.35);
        // 뛰기
        let jumpKey = key('space') || key('up');
        if (jumpKey && held == 0) { wish = 6; }
        held = jumpKey;
        if (wish > 0 && ground > 0) {
            vy = JUMP;
            wish = 0;
            ground = 0;
            sound('jump');
        }
        if (!jumpKey && vy > 3) { vy = 3; }     // 짧게 누르면 낮게
        wish -= 1;
        ground -= 1;
        vy = Math.max(vy - GRAVITY, -9);

        px = tileMoveX(px, py, HW, HH, vx);
        if (TILE_HIT == 1) { vx = 0; }
        py = tileMoveY(px, py, HW, HH, vy);
        if (TILE_HIT == 1) {
            if (vy < 0) { ground = 6; }
            vy = 0;
        }

        if (py < -40 || tileAt(px, py - 6) == 3) {      // 구덩이나 가시(타일의 셋째 종류)
            falls += 1;
            sound('hurt');
            respawn();
            vx = 0;
            vy = 0;
        }
        if (Math.abs(px - GOAL_X) < 14 && Math.abs(py - GOAL_Y) < 26) {
            playing = 0;
            sound('win');
            broadcast('도착');
        }

        // 화면이 부드럽게 따라감
        CAM_X = clamp(lerp(CAM_X, px + vx * 14, 0.12), 240, MAP_W - 240);
        CAM_Y = clamp(lerp(CAM_Y, py, 0.12), 135, Math.max(135, MAP_H - 135));
        goto(px - CAM_X, py - CAM_Y);
    }
});

// 별마다 복제본 하나
on('start', 'star', function () {
    for (let i = 1; i <= STARS; i++) {
        star$i = i;
        cloneSelf();
    }
});
let star$i = 0;
on('clone', 'star', function () {
    let t = star$i * 40;
    let sx = STAR_X[star$i];
    let sy = STAR_Y[star$i];
    show();
    for (;;) {
        t += 4;
        goto(sx - CAM_X, sy - CAM_Y + sind(t) * 3);
        if (dist(sx, sy, px, py) < 20) {
            got += 1;
            broadcast('별');
            deleteClone();
        }
    }
});
on('msg:별', 'player', function () { sound('coin'); });

on('start', 'flag', function () {
    for (;;) { goto(GOAL_X + 6 - CAM_X, GOAL_Y + 8 - CAM_Y); }
});

on('start', 'hud', function () {
    let shown = -1;
    for (;;) {
        if (got == shown) { continue; }
        shown = got;
        write(`별 ${got} / ${STARS}`);
    }
});
on('msg:도착', 'over', function () {
    write(falls == 0 ? `한 번에 도착! 별 ${got}개` : `도착! 별 ${got}개, 다시 시작 ${falls}번`);
    show();
});
on('msg:도착', 'board', function () { show(); });
