// Part of the Entry AI kit. Made by spyoham.
// What can be hit: clones cannot see each other, so each writes its place and the strength it has left into lists.
// A foe:   let me = foeNew(20, 1);  while (foeHere(me) > 0) { … move … nextFrame(); }  (shot, or gone: foeOut(me))  deleteClone();
// A shot:  let n = foeHit(x(), y());  if (n > 0) { … }
let FOE_X = [], FOE_Y = [], FOE_R = [], FOE_HP = [];     // 0: 힘이 다함 (주인이 곧 앎), -1: 빈 자리

// 새 판을 시작할 때 한 번: 맞을 것들을 모두 잊음
function foeClear() {
    FOE_X = [];
    FOE_Y = [];
    FOE_R = [];
    FOE_HP = [];
}
// 맞을 수 있는 것이 나타날 때 한 번: r 맞는 넓이(반지름), hp 몇 번 맞으면 다하는지. 제 번호를 돌려줌
function foeNew(r = 20, hp = 1) {
    let n = FOE_HP.indexOf(-1);
    if (n == 0) {
        FOE_X.push(0);
        FOE_Y.push(0);
        FOE_R.push(0);
        FOE_HP.push(0);
        n = FOE_HP.length;
    }
    FOE_X[n] = x();
    FOE_Y[n] = y();
    FOE_R[n] = r;
    FOE_HP[n] = hp;
    return n;
}
// 프레임마다: 제 자리를 적고 남은 힘을 돌려줌. 0이면 다한 것 (그 번호는 이제 남의 것)
function foeHere(me) {
    let left = FOE_HP[me];
    FOE_X[me] = x();
    FOE_Y[me] = y();
    if (left <= 0) { FOE_HP[me] = -1; }
    return Math.max(left, 0);
}
// 맞지 않고 나갈 때 (화면 밖으로, 다른 까닭으로)
function foeOut(me) { FOE_HP[me] = -1; }
// (px, py)에서 r 안에 닿은 것 하나의 힘을 power만큼 줄임. 그 번호, 없으면 0. 그 뒤 FOE_HP[n]이 0이면 쓰러뜨린 것
function foeHit(px, py, r = 0, power = 1) {
    for (let i = 1; i <= FOE_HP.length; i++) {
        if (FOE_HP[i] > 0) {
            if (Math.abs(px - FOE_X[i]) < FOE_R[i] + r && Math.abs(py - FOE_Y[i]) < FOE_R[i] + r && hypot(px - FOE_X[i], py - FOE_Y[i]) < FOE_R[i] + r) {
                FOE_HP[i] = Math.max(0, FOE_HP[i] - power);
                return i;
            }
        }
    }
    return 0;
}
// far 안에서 가장 가까운 것의 번호, 없으면 0: FOE_X[n], FOE_Y[n]이 그 자리 (포탑, 따라가는 총알)
function foeNear(px, py, far = 999) {
    let best = 0;
    let least = far;
    for (let i = 1; i <= FOE_HP.length; i++) {
        if (FOE_HP[i] > 0) {
            let d = hypot(px - FOE_X[i], py - FOE_Y[i]);
            if (d < least) { least = d; best = i; }
        }
    }
    return best;
}
