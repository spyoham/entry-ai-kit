// 자리의 단위는 미터. 공은 (0, 0, 0)에서 출발하고 골대는 z = GOAL_Z 에 있습니다.
const GOAL_Z = 11;
const R = 0.22;              // 공의 반지름
const SHOTS = 5;

let phase = 0;               // 0 겨누기, 1 달려가기, 2 공이 날아감, 3 결과, 4 끝
let wait = 0;
let power = 0;               // 0..1
let aimX = 0;                // 골대에서 겨눈 자리
let aimY = 1;
let bx = 0, by = 0, bz = 0;            // 공
let vx = 0, vy = 0, vz = 0;
let kx = 0, kv = 0, dive = 0;          // 골키퍼의 자리, 속도, 기울기
let run = 0;                           // 차는 사람이 달려온 정도 0..1
let shots = 0, goals = 0, best = 0;
let wind = 0;                          // 옆으로 부는 바람 (셋째 공부터)

function newBall() {
    phase = 0;
    power = 0;
    bx = 0;
    by = R;
    bz = 0;
    run = 0;
    kx = 0;
    kv = 0;
    dive = 0;
    if (shots >= 2) { wind = rand(2, 5) * (chance(50) ? 1 : -1); }
    if (shots == 2) { banner('바람이 불어요!', '부는 쪽의 반대로 겨눠요'); }
}
function result(good) {
    phase = 3;
    wait = 70;
    shots += 1;
    if (good == 1) {
        goals += 1;
        sound('cheer');
        banner('골!');
        for (let i = 0; i < 3; i++) { burst(i * 70 - 70, 55, i == 1 ? 'gold' : 'red', 12); }
    } else {
        sound('wrong');
        popup('아깝다!', 0, 40, '#ffffff');
    }
}
function kick() {
    let time = 1.05 - power * 0.5;                 // 골대까지 걸리는 초
    vx = aimX / time;
    vz = GOAL_Z / time;
    vy = (aimY - R) / time + 4.9 * time;
    // 골키퍼: 가끔은 반대로, 대개는 조금 늦게
    let guess = aimX + randf(-1.6, 1.6);
    if (chance(20)) { guess = -aimX; }
    kv = clamp(guess / time, -4 - shots * 0.3, 4 + shots * 0.3);       // 찰수록 빨라짐
    phase = 2;
    sound('kick');
}
function fly() {
    let step = 1 / 60;
    vy -= 9.8 * step;
    vx += wind * step;
    bx += vx * step;
    by += vy * step;
    bz += vz * step;
    if (by < R) { by = R; vy = -vy * 0.55; }
    kx += kv * step;
    dive = approach(dive, kv * -17, 4);
    // 골키퍼에게 막힘
    if (Math.abs(bz - GOAL_Z + 0.4) < 0.35 && Math.abs(bx - kx) < 0.95 && by < 2.1) {
        vz = -vz * 0.35;
        vx = randf(-3, 3);
        sound('hit');
        result(0);
        return;
    }
    if (bz > GOAL_Z) { result(Math.abs(bx) < 3.5 && by < 2.35); }
}
function updateGame() {
    switch (phase) {
        case 0:
            pickWall3(mouseX(), mouseY(), GOAL_Z);      // 마우스가 골대의 어디를 가리키나
            aimX = clamp(P3X, -4.6, 4.6);
            aimY = clamp(P3Y, 0.3, 3.4);
            kx = sind(timer() * 90) * 0.5;
            if (mouseDown()) { power = Math.min(1, power + 0.02); } else {
                if (power > 0.05) { phase = 1; }
            }
            break;
        case 1:
            run += 0.045;
            if (run >= 1) { kick(); }
            break;
        case 2: fly(); break;
        case 3:
            bx += vx / 60 * 0.4;
            bz = Math.min(bz + vz / 60 * 0.4, GOAL_Z + 1.3);
            by = Math.max(R, by - 0.05);
            wait -= 1;
            if (wait > 0) { return; }
            if (shots >= SHOTS) { phase = 4; broadcast('끝'); } else { newBall(); }
            break;
    }
}
function camera() {
    look3(0.5, 1.9, -4.6, 0, 1.15, 9);
}
// 움직이지 않는 것: 카메라도 그대로라서 한 번만 그립니다 (오브젝트 field)
function drawField() {
    camera();
    sky3('#7cc4ff', '#4a9d4f');
    // 바닥: 먼저 부른 것이 아래에 깔림
    for (let i = 0; i < 6; i++) { flat3(-16, i * 4 - 4, 16, i * 4 - 2, 0, '#54ab59'); }
    flat3(-6, GOAL_Z - 0.06, 6, GOAL_Z + 0.06, 0, '#ffffff');
    flat3(-5, GOAL_Z - 5, 5, GOAL_Z - 4.9, 0, '#ffffff');
    mesh('stand', 0, 0, GOAL_Z + 7, 0, 1);
    mesh('fans', 0, 0, GOAL_Z + 7, 0, 1);
    mesh('goal', 0, 0, GOAL_Z, 0, 1);
    mesh('tree', -9, 0, GOAL_Z + 2, 20, 1.2);
    mesh('tree', 9, 0, GOAL_Z + 2, 70, 1.2);
    end3();
}
// 움직이는 것은 셋으로 나눠 놓고 바뀐 것만 다시 그립니다 (사람 하나가 10 ms쯤이라 함께 그리면 느림)
on('scene', 'keeper', function () {
    let drawn = -999;
    for (;;) {
        let now = kx * 100 + dive + (phase == 2 ? 5000 : 0);
        if (now == drawn) { continue; }
        drawn = now;
        camera();
        shadow3(kx, 0, GOAL_Z - 0.4, 0.45, '#3b7d40');
        let arms = phase == 2 ? 165 : 40;
        actorPose('keeper', kx - dive * 0.006, 0, GOAL_Z - 0.4, 180, arms, arms, 8, -8, 1.08);
        end3();
    }
});
on('scene', 'man', function () {
    let drawn = -999;
    for (;;) {
        let now = phase >= 2 ? 9 : run;
        if (now == drawn) { continue; }
        drawn = now;
        camera();
        // 달려오는 사람: 공 왼쪽 뒤에서
        if (phase >= 2) { actorPose('kicker', -0.45, 0, -0.35, 10, 30, -40, -20, 55, 1); } else {
            actor('kicker', -1.5 + run * 1.05, 0, -2 + run * 1.65, 25 - run * 15, sind(run * 900) * 40, 1);
        }
        end3();
    }
});
function drawBall() {
    camera();
    shadow3(bx, 0, bz, R * 1.2, '#3b7d40');
    ball3(bx, by, bz, R, '#f8f9fb', '#ffffff');
    end3();
}

on('scene', 'field', function () { drawField(); bgm('happy'); });

on('scene', 'ball', function () {
    timerStart();
    timerHide();
    shots = 0;
    goals = 0;
    wind = 0;
    newBall();
    for (;;) {
        updateGame();
        drawBall();
    }
});
on('msg:끝', 'ball', function () {
    let word = goals > best ? '신기록!' : '끝!';
    best = Math.max(best, goals);
    bgm('');
    sound(goals > 1 ? 'win' : 'lose');
    ending(word, `${SHOTS}번 차서 ${goals}골`, '다시 하기', '제목으로', goals >= 4 ? 3 : goals >= 3 ? 2 : goals >= 1 ? 1 : 0);
    scene(CHOICE == 1 ? '게임' : '제목');
});

// 조준점과 힘 막대: 2D라서 다른 오브젝트가 위에 그림
on('scene', 'gauge', function () {
    for (;;) {
        eraseAll();
        if (phase > 1) { continue; }
        project3(aimX, aimY, GOAL_Z);
        line(P3X - 9, P3Y, P3X + 9, P3Y, '#ff3b30', 2);
        line(P3X, P3Y - 9, P3X, P3Y + 9, '#ff3b30', 2);
        if (power > 0) { bar(0, -94, 160, 10, power, hsv(120 - power * 120, 80, 95), '#1d2433'); }
    }
});
