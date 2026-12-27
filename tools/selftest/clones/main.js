let LOG = [];
let shot$born = 0;
let n = 0;
let late = 0;
function fire(from, k) {
    for (let i = 1; i <= 3; i++) { cloneOf('shot', from, k * 10 + i, i % 2 == 0 ? '짝' : '홀'); }
}
on('start', 'gun', function () { fire('gun', 1); waitSec(0.2); fire('gun', 2); });
on('start', 'ship', function () { fire('ship', 1); waitSec(0.2); fire('ship', 2); });
on('clone', 'shot', function (who, n, odd) {
    shot$born = n;
    LOG.push(`${who} ${n} ${odd}`);
    for (let i = 0; i < 2; i++) { waitSec(0.05); }
    // still its own after other clones came
    LOG.push(`${who} ${n} ${shot$born == n ? 'ok' : 'mixed'}`);
    if (n == 11 && who == 'gun') { cloneOf(n > 5 ? 'spark' : 'spark', 1, 7); }
    deleteClone();
});
function split(depth) { if (depth < 3) { cloneSelf(depth + 1, depth * 5); cloneSelf(depth + 1, depth * 5 + 1); } }
on('clone', 'spark', function (depth, value) {
    n += 1;
    LOG.push(`spark ${depth} ${value}`);
    split(depth);
});
// clones that are deleted before they began do not leave their values behind
on('start', 'spark', function () {
    waitSec(0.6);
    cloneSelf(3, 100);
    deleteAllClones();
    cloneSelf(3, 200);
    waitSec(0.2);
    late = 1;
    cloneOf('shot', 'x', 0, 0);
    scene('둘');
});
on('scene', 'two', function () { waitSec(0.1); late = 2; });
