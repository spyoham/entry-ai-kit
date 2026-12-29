let A = [5, 3, 9, 1, 7, 3];
let WORDS = ['b', 'c', 'a'];
let ZERO = Array(7).fill(0);
let STEPS = Array.from({ length: 5 }, (_, i) => i * i);
let B = [], C = [], ORDER = [];
let KEY = [30, 10, 20, 50, 40];
let OUT = [];
let empty = '';
let hits = '';
let pressed = '';
let done = 0;
let doll$note = '';

function put(name) { OUT.push(name); }
// texts that may be empty, in functions
function line(n) { let s = ''; for (let i = 0; i < n; i++) { s += '*'; } return s; }
function only(s, c) { let t = replace(s, c, ''); return t; }
function name(n) { return n > 0 ? 'yes' : ''; }
function either(a, b) { let t = a || b; return t; }
function ask2(s) { if (s) { return 1; } return 0; }
function wrap(s) { let left = s == '' ? '' : '<'; return `${left}${s}`; }
function early(n) { if (n == 1) { return ''; } if (n == 2) { return 'two'; } return 0; }
function half() { A = Array(4).fill(2); A.push(9); }

on('start', 'o', function () {
    OUT.push(ZERO.length, ZERO[7], STEPS[5], strlen(empty));
    A.sort();
    OUT.push(A.join(' '));
    A.sort((a, b) => b - a);
    OUT.push(A.join('-'));
    WORDS.sort((a, b) => indexOf('abc', a) - indexOf('abc', b));
    OUT.push(WORDS.join());
    A.reverse();
    OUT.push(A.join(''));
    B = [...A];
    B.push(100);
    OUT.push(A.length, B.length, B.sum(), Math.max(...B), Math.min(...B), Math.max(3, ...A));
    // who comes first: numbers of a table, sorted by the table
    ORDER = Array.from({ length: 5 }, (_, i) => i + 1);
    ORDER.sort((p, q) => KEY[p] - KEY[q]);
    OUT.push(ORDER.join(''));
    // shuffled: the same things, another order
    C = Array.from({ length: 40 }, (_, k) => k + 1);
    C.shuffle();
    let moved = 0;
    for (let i = 1; i <= 40; i++) { if (C[i] != i) { moved += 1; } }
    OUT.push(C.sum(), C.length, moved > 20);
    C.sort();
    let same = 1;
    for (let i = 1; i <= 40; i++) { if (C[i] != i) { same = 0; } }
    OUT.push(same);
    half();
    OUT.push(A.join(' '), A.pop(), A.length, A.shift(), A.length, A.at(-1));
    A.unshift(8);
    A.fill(6);
    OUT.push(A.join(' '));
    B = [];
    OUT.push(B.sum(), B.max(), B.join('x') == '', B.length);
    B.sort();
    // written out for every item
    for (const [name, n] of [['가', 1], ['나', 2], ['다', -3]]) { if (n != 2) { hits += `${name}${n}`; } }
    for (const id of ['o', 'doll']) { hits += Math.round(x(id)); }
    for (const v of [1, 2]) { for (const w of [10, 20]) { hits += ` ${v * w}`; } }
    OUT.push(hits, FPS);
    OUT.push(`${line(0)}|${line(3)}|${only('aa', 'a')}|${only('aba', 'a')}|${name(0)}|${name(1)}|${either('', 'b')}|${either('', '')}|${wrap('')}|${wrap('x')}|${early(1)}|${early(2)}|${early(3)}|${ask2('')}${ask2('x')}${ask2(0)}${ask2(7)}`, strlen(line(0)), line(0) == '');
    done = 1;
    for (;;) {
        for (const [k, n] of [['z', '도'], ['x', '레'], ['c', '미']]) { if (key(k)) { pressed = n; } }
    }
});
