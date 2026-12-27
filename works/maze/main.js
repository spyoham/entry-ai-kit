const R = 9;             // 주인공과 파수꾼의 반너비
const RUN = 2.6;

let px = 0;              // 지도 위의 자리
let py = 0;
let left = 0;            // 이 판에 남은 열쇠
let dead = 0;            // 잡힌 뒤 다시 시작할 때까지 남은 프레임
let round = 0;           // 판을 시작한 횟수: 파수꾼이 이것을 보고 제자리로 돌아감
let deaths = 0;
let playing = 0;

// 판 n을 처음 모습으로 (다음 판으로 갈 때도, 잡혀서 다시 할 때도)
function startStage(n) {
    STAGE = n;
    px = START_X[n];
    py = START_Y[n];
    left = 0;
    for (let i = 1; i <= KEY_STAGE.length; i++) {
        KEY_TAKEN[i] = 0;
        if (KEY_STAGE[i] == n) { left += 1; }
    }
    dead = 0;
    round += 1;
    broadcast('글판');
}

on('start', 'title', function () {
    waitUntil(key('space') || mouseDown());
    scene('게임');
});

on('scene', 'player', function () {
    deaths = 0;
    playing = 1;
    startStage(1);
    for (;;) {
        if (dead > 0) {
            dead -= 1;
            effect('transparency', mod(dead, 8) * 12);
            if (dead == 0) { clearEffects(); startStage(STAGE); }
        } else {
            let dx = 0;
            let dy = 0;
            if (key('left')) { dx = -RUN; }
            if (key('right')) { dx = RUN; }
            if (key('up')) { dy = RUN; }
            if (key('down')) { dy = -RUN; }
            px = tileMoveX(px, py, R, R, dx);
            py = tileMoveY(px, py, R, R, dy);
            if (left == 0 && dist(px, py, DOOR_X[STAGE], DOOR_Y[STAGE]) < 18) {
                sound('powerup');
                if (STAGE == STAGES) { playing = 0; scene('끝'); } else { startStage(STAGE + 1); }
            }
        }
        goto(px - CAM_X, py - CAM_Y);
    }
});

// 열쇠: 모든 판의 열쇠가 복제본 하나씩. 지금 판의 것만 보임
on('scene', 'key', function () { for (let i = 1; i <= KEY_X.length; i++) { cloneSelf(i); } });
on('clone', 'key', function (i) {
    for (;;) {
        if (KEY_STAGE[i] == STAGE && KEY_TAKEN[i] == 0) {
            goto(KEY_X[i] - CAM_X, KEY_Y[i] - CAM_Y + sind(timer() * 200) * 2);
            show();
            if (dead == 0 && dist(KEY_X[i], KEY_Y[i], px, py) < 18) {
                KEY_TAKEN[i] = 1;
                left -= 1;
                broadcast('열쇠');
                broadcast('글판');
            }
        } else { hide(); }
    }
});
on('msg:열쇠', 'player', function () { sound('coin'); });

// 파수꾼: 벽에 닿으면 돌아섬. 판이 다시 시작되면 제자리로
on('scene', 'guard', function () { timerStart(); for (let i = 1; i <= GUARD_X.length; i++) { cloneSelf(i); } });
on('clone', 'guard', function (i) {
    let seen = 0;
    let gx = 0;
    let way = 1.7;
    for (;;) {
        if (seen != round) { seen = round; gx = GUARD_X[i]; way = 1.7; }
        if (GUARD_STAGE[i] == STAGE) {
            gx = tileMoveX(gx, GUARD_Y[i], R, R, way);
            if (TILE_HIT == 1) { way = -way; }
            goto(gx - CAM_X, GUARD_Y[i] - CAM_Y);
            show();
            if (dead == 0 && playing == 1 && dist(gx, GUARD_Y[i], px, py) < 17) {
                dead = 40;
                deaths += 1;
                broadcast('잡힘');
            }
        } else { hide(); }
    }
});
on('msg:잡힘', 'player', function () { sound('hurt'); });

on('scene', 'door', function () {
    for (;;) {
        goto(DOOR_X[STAGE] - CAM_X, DOOR_Y[STAGE] - CAM_Y);
        costume(left == 0 ? '열림' : '닫힘');
    }
});
on('msg:글판', 'hud', function () {
    write(left == 0 ? `${STAGE}판 / ${STAGES}    문이 열렸어요!` : `${STAGE}판 / ${STAGES}    남은 열쇠 ${left}`);
});

on('scene', 'end', function () {
    write(`모두 빠져나왔어요!\n잡힌 횟수 ${deaths}번\n스페이스로 처음부터`);
    waitSec(0.5);
    waitUntil(key('space'));
    scene('게임');
});
on('scene', 'back3', function () { sound('win'); });
