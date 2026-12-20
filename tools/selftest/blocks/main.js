const K = 3 * 4;
let done = 0;
let r1 = 0, r2 = 0, r3 = 0, r4 = 0, r5 = 0, r6 = 0, r7 = 0, r8 = 0, r9 = 0, r10 = 0;
let s1 = '', s2 = '', s3 = '', s4 = '', s5 = '', s6 = '', s7 = '', s8 = '';
let m1 = 0, m2 = 0, m3 = 0, m4 = 0, m5 = 0, m6 = 0, m7 = 0, m8 = 0, m9 = 0, m10 = 0, m11 = 0, m12 = 0;
let c1 = 0, c2 = 0, c3 = 0, c4 = 0;
let t1 = 0, t2 = 0, t3 = 0, t4 = 0;
let L = [];
let DATA = [];
let OUT = [];
let a$mine = 0;
let got = 0;

function M_swap(p, q) { let tmp = p; p = q; q = tmp; }

function add3(p, q, r) {
    return p + q + r;
}
function fact(n) {
    let v = 1;
    if (n > 1) { v = n * fact(n - 1); }
    return v;
}
function fill(n) {
    L = [];
    for (let i = 1; i <= n; i++) { L.push(i * i); }
}
function sumTo(n) {
    let s = 0;
    let i = 0;
    while (i < n) { i++; if (i == 4) { break; } s += i; }
    return s;
}
function clamp(v, lo, hi) {
    v = Math.max(lo, Math.min(hi, v));
    return v;
}

on('start', 'a', function () {
    // numbers
    r1 = add3(1, 2, K) * GIVEN;
    r2 = fact(6);
    r3 = sumTo(10);
    r4 = mod(-7, 3) * 100 + idiv(17, 5) * 10 + 17 % 5;
    r5 = sqr(1.5) + frac(2.75) + Math.floor(-2.5) + Math.ceil(2.1) + Math.round(2.5) + Math.abs(-3) + Math.sqrt(49);
    r6 = sind(30) + cosd(60) + tand(45);
    r7 = clamp(15, 0, 10) + clamp(-5, 0, 10) + Math.min(4, 2, 9) + Math.max(4, 2, 9);
    r8 = 0.1 + 0.2;
    r9 = (r1 > 100 ? 1 : 2) + (r1 > 1000 ? 10 : 20);
    r10 = 10 / 4 - 2 * 3;
    // text
    s1 = str('a', 1, 'b') + `x${r3}y`;
    s2 = charAt('hello', 2) + substr('hello', 2, 4) + strlen('hello') + indexOf('hello', 'l');
    s3 = replace('a-b-c', '-', '+');
    s4 = upper('abC') + lower('AbC') + reverse('abc');
    s5 = countOf('banana', 'an');
    s6 = '1' + 2;
    s7 = 'true';
    s8 = 3 + 'x';
    // conditions
    c1 = 0;
    if (isNumber('12') && !isNumber('1a')) { c1 += 1; }
    if ('abc' == 'abc' || 1 > 2) { c1 += 10; }
    if (1 != 1) { c1 += 100; } else { c1 += 1000; }
    if ('10' > '9') { c1 += 10000; }
    // lists
    fill(6);
    L[2] = 40;
    L[3] += 1;
    L.removeAt(1);
    L.insertAt(1, 99);
    m1 = L.length * 1000 + L[1] + L[2] + L[3];
    m2 = 0;
    if (L.includes(25)) { m2 = 1; }
    for (let i = 1; i <= DATA.length; i++) { OUT.push(DATA[i] * 2); }
    for (const _ of rep(3)) { OUT.push('r'); }
    let p = 1;
    let q = 2;
    M_swap(p, q);
    m3 = p * 10 + q;
    // this object
    goto(30, -40);
    m4 = x() * 1000 + y();
    moveX(5); moveY(-5); setX(x() + 1); setY(y() - 1);
    m5 = x() * 1000 + y();
    setDirection(90); setRotation(0); move(10);
    m6 = x() * 1000 + y();
    turn(30); turnDirection(45);
    m7 = rotation() * 1000 + direction();
    m8 = size();
    changeSize(10);
    m9 = size();
    setSize(50); nextCostume();
    m10 = costumeIndex() * 1000 + size();
    s5 = s5 + costumeName();
    costume('one');
    m11 = costumeIndex() * 100 + costumeIndex('b');
    goto(30, -40); setRotation(0); setDirection(90); setSize(20);
    t1 = 0;
    if (touching('b')) { t1 += 1; }
    if (touching('far')) { t1 += 10; }
    if (touching('wall')) { t1 += 100; }
    t2 = distanceTo('far');
    t3 = x('far') * 1000 + y('far');
    s6 = s6 + textOf('box');
    m12 = 0;
    a$mine = 5;
    cloneSelf();
    cloneOf('b');
    broadcast('go');
    waitSec(0.1);
    waitUntil(got == 2);
    hide();
    done = 1;
});
on('clone', 'a', function () {
    a$mine += 1;
    c2 = a$mine;
    got += 1;
    deleteClone();
});
on('clone', 'b', function () {
    c3 = x() + 1;
    deleteClone();
});
on('msg:go', 'box', function () {
    write('one');
    append('two');
    c4 = strlen(textOf('box'));
    got += 1;
});
