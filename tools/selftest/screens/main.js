let score = 0, best = 0, lives = 3, air = 60, left = 8, level = 1, HARD = 0, games = 0, drops = 0, moves = 0, boss = 0;
on('objectClick', 'how', function () { scene('도움말'); });
on('objectClick', 'hard', function () { HARD = 1 - HARD; });
on('objectClick', 'home', function () { scene('제목'); });
function again() { scene('게임'); }
on('scene', 'diver', function () {
    score = 0;
    lives = 3;
    air = 60;
    left = 8;
    drops = 0;
    games += 1;
    while (left > 0) { left -= 1 / FPS; air = left * 7.5; nextFrame(); }
    best = Math.max(best, score);
    ending('성공!', `보석 ${score}점`, '다시', '제목으로', 2);
    if (CHOICE == 1) { again(); }
    scene('제목');
});
// (behind diver: reads what diver sets, in every game)
on('scene', 'drop', function () { while (left > 0) { drops += 1; cloneSelf(); waitSec(0.5); } });
on('clone', 'drop', function () { goto(rand(-200, 200), 120); show(); while (y() > -120) { moveY(-3); nextFrame(); } deleteClone(); });
on('objectClick', 'chest', function () { score += 1250; costume('openchest'); bop(); moves += 1; });
on('key:h', 'chest', function () { lives -= 1; shake(); moves += 1; });
on('key:p', 'chest', function () { popOut(); moves += 1; waitSec(0.2); popIn(); hopUp(); moves += 1; });
// (a drawing by its name, a picture of the work by its name, one that is worked out)
on('key:f', 'chest', function () { fly('bread', -150, -60, 60, -70); fly('닫힌 상자', 0, 0, 100, 80); fly(chance(100) ? 'fish' : 'crab', 0, 50, -100, 50); });
let on1 = 0, on2 = 0, on3 = 0, on4 = 0;
on('scene', 'page', function () { on1 = tileAt(12, 12); on2 = tileAt(84, 12); on3 = tileAt(180, 12) == TILE_WATER; on4 = tileSolid(372, 12) * 10 + tileSolid(84, 12); });
on('key:u', 'sea', function () { for (let i = -1; i < 2; i++) { popup('떠 있는 글 떠 있는 글', 60, -80 + i * 20); } burst(60, -70, 'heart', 30); });
on('key:b', 'sea', function () { banner('2판', '물살이 빨라져요'); });
on('key:c', 'sea', function () { banner('짧은 글'); });
