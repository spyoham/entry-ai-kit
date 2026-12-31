const R = 9, RUN = 2.6;                 // 토끼와 적의 반너비, 빠르기
let px = 0, py = 0;                     // 지도 위의 자리
let left = 0;                           // 이 판에 남은 열쇠
let gems = 0, best = 0, lives = 3;
let safe = 0;                           // 닿은 뒤 다치지 않는 남은 프레임
let playing = 0;                        // 1: 하는 중, 2: 다 깸

function goHome() { px = START_X[STAGE]; py = START_Y[STAGE]; }
// 판 n으로: 그 판의 열쇠를 셈
function startStage(n) {
    STAGE = n;
    left = 0;
    for (let i = 1; i <= KEY_STAGE.length; i++) { if (KEY_STAGE[i] == n) { left += 1; } }
    goHome();
}

on('scene', 'hero', function () {
    gems = 0;
    lives = 3;
    safe = 0;
    playing = 1;
    startStage(1);
    while (playing == 1 && lives > 0) {
        let dx = 0, dy = 0;
        if (key('left')) { dx = -RUN; }
        if (key('right')) { dx = RUN; }
        if (key('up')) { dy = RUN; }
        if (key('down')) { dy = -RUN; }
        px = tileMoveX(px, py, R, R, dx);
        py = tileMoveY(px, py, R, R, dy);
        face(dx);
        safe = Math.max(0, safe - 1);
        effect('transparency', mod(idiv(safe, 5), 2) * 60);
        if (left == 0 && dist(px, py, DOOR_X[STAGE], DOOR_Y[STAGE]) < 18) {
            sound('door');
            if (STAGE == STAGES) { playing = 2; } else {
                startStage(STAGE + 1);
                banner(`${STAGE}판`, STAGE == 2 ? '박쥐는 위아래로 날아요' : '마지막 방이에요!');
            }
        }
        goto(px - CAM_X, py - CAM_Y);
        nextFrame();
    }
    best = Math.max(best, gems);
    bgm('');
    sound(playing == 2 ? 'win' : 'lose');
    ending(playing == 2 ? '모두 탈출!' : '잡혔어요', `보석 ${gems} / ${GEM_X.length}개`, '다시 하기', '제목으로', playing == 2 ? 1 + idiv(gems * 2, GEM_X.length) : 0);
    playing = 0;
    scene(CHOICE == 1 ? '게임' : '제목');
});

// 열쇠와 보석: 모든 판의 것이 복제본 하나씩. 지금 판의 것만 보임
on('scene', 'key', function () { for (let i = 1; i <= KEY_X.length; i++) { cloneSelf(i); } });
on('clone', 'key', function (i) {
    let t = i * 50;
    for (;;) {
        t += 4;
        goto(KEY_X[i] - CAM_X, KEY_Y[i] - CAM_Y + sind(t) * 2);
        if (KEY_STAGE[i] != STAGE) { hide(); continue; }
        show();
        if (dist(KEY_X[i], KEY_Y[i], px, py) < 18) {
            left -= 1;
            sound(left == 0 ? 'powerup' : 'coin');
            if (left == 0) { popup('문이 열렸어요!', x(), y() + 14, '#ffe9a8'); }
            burst(x(), y(), 'gold', 10);
            deleteClone();
        }
    }
});
on('scene', 'gem', function () { for (let i = 1; i <= GEM_X.length; i++) { cloneSelf(i); } });
on('clone', 'gem', function (i) {
    for (;;) {
        goto(GEM_X[i] - CAM_X, GEM_Y[i] - CAM_Y);
        if (GEM_STAGE[i] != STAGE) { hide(); continue; }
        show();
        if (dist(GEM_X[i], GEM_Y[i], px, py) < 16) {
            gems += 1;
            sound('coin');
            burst(x(), y(), 'blue', 8);
            deleteClone();
        }
    }
});

// 적: 벽에 닿으면 돌아섬. 유령은 좌우로, 박쥐는 위아래로
on('scene', 'foe', function () { for (let i = 1; i <= FOE_X.length; i++) { cloneSelf(i); } });
on('clone', 'foe', function (i) {
    let fx = FOE_X[i], fy = FOE_Y[i], way = 1.6;
    costume(FOE_KIND[i]);
    for (;;) {
        if (FOE_STAGE[i] != STAGE) { hide(); continue; }
        if (FOE_KIND[i] == 'bat') { fy = tileMoveY(fx, fy, R, R, way); } else { fx = tileMoveX(fx, fy, R, R, way); face(way); }
        if (TILE_HIT == 1) { way = -way; }
        goto(fx - CAM_X, fy - CAM_Y);
        show();
        if (safe == 0 && playing == 1 && dist(fx, fy, px, py) < 17) {
            lives -= 1;
            safe = 70;
            sound('hurt');
            flash('red', 40);
            goHome();
        }
    }
});
on('scene', 'door', function () {
    for (;;) {
        goto(DOOR_X[STAGE] - CAM_X, DOOR_Y[STAGE] - CAM_Y);
        costume(left == 0 ? '열림' : '닫힘');
    }
});
on('scene', 'back', function () { bgm('tense'); });
