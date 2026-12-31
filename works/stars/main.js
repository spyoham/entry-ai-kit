// 45초 동안 별을 줍고 돌과 박쥐는 피합니다. 15초마다 새것이 나옵니다
let score = 0, best = 0, lives = 3, combo = 0;
let left = 0, level = 1, magnet = 0;  // 남은 초, 단계, 별이 끌려오는 남은 초

on('scene', 'hero', function () {  // each time the scene begins: everything anew
    score = 0; lives = 3; combo = 0;
    left = 45; level = 1; magnet = 0;
    let vx = 0, t = 0;
    while (left > 0 && lives > 0) {
        let want = 0;
        if (key('left')) { want = -6; }
        if (key('right')) { want = 6; }
        vx = approach(vx, want, 0.7);
        t += 1;
        goto(clamp(x() + vx, -215, 215), -70 + 5 * sind(t * 4));
        face(vx);
        costume(1 + mod(idiv(t, 8), 2));  // flaps
        left -= 1 / FPS;
        magnet = Math.max(0, magnet - 1 / FPS);
        if (magnet > 0 && mod(t, 8) == 0) { burst(x(), y(), 'blue', 2); }  // seen as long as it lasts
        if (level < 3 && left < 45 - level * 15) {  // something NEW each time, not only faster
            level += 1;
            banner(`${level}단계`, level == 2 ? '박쥐가 날아와요! 자석도 떨어져요' : '보석 비가 내려요!');
            if (level == 3) { bgm('battle'); }
        }
        nextFrame();
    }
    let word = score > best ? '신기록!' : lives > 0 ? '끝!' : '아쉬워요';
    best = Math.max(best, score);
    bgm('');
    sound(lives > 0 ? 'win' : 'lose');
    ending(word, `점수 ${score}점 · 최고 ${best}점`, '다시 하기', '제목으로', score >= 1500 ? 3 : score >= 700 ? 2 : score >= 200 ? 1 : 0);
    scene(CHOICE == 1 ? '게임' : '제목');
});
on('scene', 'thing', function () {
    let n = 0;
    while (left > 0 && lives > 0) {
        n += 1;
        cloneSelf(chance(24) ? 'rock' : chance(level == 3 ? 45 : 12) ? 'gem' : 'star');
        if (level > 1 && mod(n, 5) == 0) { cloneSelf('bat'); }
        if (level > 1 && mod(n, 12) == 0) { cloneSelf('magnet'); }
        waitSec(0.5 - level * 0.07);
    }
});
on('clone', 'thing', function (kind) {
    costume(kind);
    goto(rand(-215, 215), 150);
    if (kind == 'bat') { goto(255, rand(-75, 0)); }  // from the side, in waves
    show();
    while (left > 0 && y() > -150 && x() > -260) {
        if (kind == 'bat') { moveX(-3.2); moveY(2 * sind(x() * 3)); } else { moveY(-2.2 - level * 0.5); turn(3); }
        if (magnet > 0 && (kind == 'star' || kind == 'gem')) { moveX((x('hero') - x()) * 0.12); }
        if (dist(x(), y(), x('hero'), y('hero')) < 34 && lives > 0) {
            if (kind == 'rock' || kind == 'bat') {
                lives -= 1;
                combo = 0;
                sound('hurt');
                flash('red', 40);
                burst(x(), y(), 'smoke', 8);
            } else if (kind == 'magnet') {
                magnet = 5;
                sound('powerup');
                popup('자석!', x(), y(), '#ff8fa3');
            } else {
                combo += 1;
                let gain = (kind == 'gem' ? 50 : 10) * Math.min(combo, 5);
                score += gain;
                sound('coin');
                popup(`+${gain}`, x(), y(), '#ffd23f');
                burst(x(), y(), kind == 'gem' ? 'blue' : 'gold', 10);
            }
            deleteClone();
        }
        nextFrame();
    }
    deleteClone();
});
on('scene', 'sky', function () { bgm('happy'); });
