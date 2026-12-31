const HW = 9, HH = 12;                   // 여우의 반너비, 반높이
const RUN = 2.6, JUMP = 7.4, GRAVITY = 0.42;
let px = 0, py = 0, vx = 0, vy = 0;     // 지도 위의 자리와 빠르기
let got = 0, best = 0, lives = 3;
let safe = 0;                           // 다친 뒤 다치지 않는 남은 프레임
let playing = 0;                        // 1: 하는 중, 2: 다 깸

// 판 n의 처음 자리로
function startStage(n) {
    STAGE = n;
    px = START_X[n];
    py = START_Y[n];
    vx = 0;
    vy = 0;
}
// 다침. fell이 1이면 (구덩이, 물) 판의 처음 자리로
function hurt(fell) {
    lives -= 1;
    safe = 70;
    sound('hurt');
    flash('red', 40);
    if (fell == 1) { startStage(STAGE); } else { vy = 5; }
}

on('scene', 'hero', function () {
    got = 0;
    lives = 3;
    safe = 0;
    playing = 1;
    startStage(1);
    let ground = 0;      // 바닥을 떠난 뒤로도 잠깐(6프레임) 남아 있어 끝에서 뛰기가 쉬움
    let wish = 0;        // 뛰기 키를 조금 일찍 눌러도 됨
    let held = 0, t = 0;
    while (playing == 1 && lives > 0) {
        t += 1;
        // 걷기: 천천히 빨라지고 천천히 멈춤
        let want = 0;
        if (key('left')) { want = -RUN; }
        if (key('right')) { want = RUN; }
        vx = approach(vx, want, 0.35);
        face(vx);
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
        costume(ground < 5 ? '뜀' : vx == 0 ? '섬' : mod(idiv(t, 7), 2) == 0 ? '걷기1' : '걷기2');

        safe = Math.max(0, safe - 1);
        effect('transparency', mod(idiv(safe, 5), 2) * 60);     // 다친 뒤 깜빡임
        if (py < -30 || tileAt(px, py) == TILE_WATER) { hurt(1); }
        if (safe == 0 && tileAt(px, py - 6) == TILE_SPIKES) { hurt(0); }
        if (Math.abs(px - FLAG_X[STAGE]) < 16 && Math.abs(py - FLAG_Y[STAGE]) < 30) {
            sound('powerup');
            if (STAGE == STAGES) { playing = 2; } else { startStage(STAGE + 1); banner(`${STAGE}판`, '가시를 조심해요!'); }
        }
        // 화면이 부드럽게 따라감
        CAM_X = clamp(lerp(CAM_X, px + vx * 14, 0.12), 240, MAP_W - 240);
        CAM_Y = clamp(lerp(CAM_Y, py, 0.12), 135, Math.max(135, MAP_H - 135));
        goto(px - CAM_X, py - CAM_Y);
        nextFrame();
    }
    best = Math.max(best, got);
    bgm('');
    sound(playing == 2 ? 'win' : 'lose');
    ending(playing == 2 ? '모두 통과!' : '아쉬워요', `별 ${got} / ${STAR_X.length}개`, '다시 하기', '제목으로', playing == 2 ? 1 + idiv(got * 2, STAR_X.length) : 0);
    playing = 0;
    scene(CHOICE == 1 ? '게임' : '제목');
});

// 별마다 복제본 하나. 지금 판의 것만 보임
on('scene', 'star', function () { for (let i = 1; i <= STAR_X.length; i++) { cloneSelf(i); } });
on('clone', 'star', function (i) {
    let t = i * 40;
    for (;;) {
        t += 4;
        goto(STAR_X[i] - CAM_X, STAR_Y[i] - CAM_Y + sind(t) * 3);
        if (STAR_STAGE[i] != STAGE) { hide(); continue; }
        show();
        if (dist(STAR_X[i], STAR_Y[i], px, py) < 22) {
            got += 1;
            sound('coin');
            burst(x(), y(), 'gold', 8);
            deleteClone();
        }
    }
});

// 적: 벽이나 땅끝에서 돌아섬. 위에서 밟으면 사라지고, 옆에서 닿으면 다침
on('scene', 'foe', function () { for (let i = 1; i <= FOE_X.length; i++) { cloneSelf(i); } });
on('clone', 'foe', function (i) {
    let fx = FOE_X[i], fy = FOE_Y[i], way = -0.8, t = 0;
    for (;;) {
        if (FOE_STAGE[i] != STAGE) { hide(); continue; }
        t += 1;
        fx = tileMoveX(fx, fy, 10, 10, way);
        if (TILE_HIT == 1 || tileSolid(fx + sign(way) * 10, fy - 16) == 0) { way = -way; }
        goto(fx - CAM_X, fy - CAM_Y);
        face(way);
        costume(1 + mod(idiv(t, 14), 2));
        show();
        if (Math.abs(fx - px) < 19 && Math.abs(fy - py) < 21 && playing == 1) {
            if (vy < 0 && py > fy + 6) {
                vy = 6;
                sound('hit');
                popup('콩!', x(), y() + 12, '#ffffff');
                burst(x(), y(), 'green', 12);
                deleteClone();
            }
            if (safe == 0) { hurt(0); }
        }
    }
});
on('scene', 'flag', function () {
    for (;;) { goto(FLAG_X[STAGE] + 6 - CAM_X, FLAG_Y[STAGE] + 8 - CAM_Y); }
});
on('scene', 'back', function () { bgm('adventure'); });
