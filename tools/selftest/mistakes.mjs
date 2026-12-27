// Mistakes an AI (or a person) makes in main.js, and what has to be said about them.
// The work has a sprite 'a' (with the sound 'coin') and a text box 't'.
// Part of the Entry AI kit. Made by spyoham.
const run = (body, before = '') => `${before}on("start", "a", function () {\n${body}\n});\n`;

/** [name, source, what the message has to hold ...] */
export const mistakes = [
    ['문법 오류', run('  x = = 1;', 'let x = 0;\n'), /main\.js:3/],
    ['모르는 함수', run('  jump(3);'), /main\.js:2 unknown function jump/],
    ['비슷한 이름', run('  brodcast("x");'), /main\.js:2 unknown function brodcast.*broadcast/],
    ['모르는 변수', run('  nope = 1;'), /main\.js:2 unknown variable nope/],
    ['모르는 오브젝트', 'on("start", "b", function () {\n});\n', /main\.js:1 unknown object 'b'/],
    ['여러 곳을 한꺼번에', run('  jump(3);\n  nope = 1;\n  moveX(1, 2);', 'function f(q) {\n  return qq;\n}\n'), /main\.js:2 .*qq/, /main\.js:5 .*jump/, /main\.js:6 .*nope/, /main\.js:7 .*moveX/],
    ['인수의 수', run('  moveX(1, 2);'), /main\.js:2 .*moveX/],
    ['내 함수의 인수의 수', run('  f(1);', 'function f(a, b) { setX(a + b); }\n'), /main\.js:3 .*f\b/],
    ['없는 배열 메서드', run('  L.forEach(1);', 'let L = [];\n'), /main\.js:3 .*forEach/],
    ['값 함수에서 기다리기', 'function f(a) {\n  waitSec(1);\n  return a;\n}\n' + run('  setX(f(1));'), /main\.js:2 .*wait/i],
    ['화살표 함수를 변수에', 'const f = (a) => a + 1;\n', /main\.js:1/],
    ['객체', 'let o = { x: 1 };\n', /main\.js:1/],
    ['복제본에 넘기는 값의 수', "on('start', 'a', function () {\n  cloneOf('t', 1);\n});\non('clone', 't', function (p, q) {\n  write(p + q);\n});\n", /main\.js:2 .*takes 2/],
    ['값을 받지 않는 복제본', "on('start', 'a', function () {\n  cloneOf('t', 1);\n});\non('clone', 't', function () {\n  write('x');\n});\n", /main\.js:2 .*no on\('clone'/],
    ['시작에 매개변수', "on('start', 'a', function (p) {\n  setX(1);\n});\n", /main\.js:1 .*clone/],
    ['setTimeout', run('  setTimeout(1, 2);'), /main\.js:2 .*waitSec/],
    ['모르는 이벤트', 'on("tick", "a", function () {\n});\n', /main\.js:1 .*tick/],
];

/** the same, for what builds but is probably not meant */
export const warnings = [
    ['없는 소리', run('  sound("coim");'), /main\.js:2 .*coim/],
    ['받는 곳이 없는 신호', run('  broadcast("끝");'), /main\.js:2 .*끝/],
    ['보내는 곳이 없는 신호', 'on("msg:끝", "a", function () {\n  hide();\n});\n', /main\.js:1 .*끝/],
    ['빈 글자로 시작하는 변수', 'let s = "";\n' + run('  say(s);'), /main\.js:1 .*0/],
    ['글상자가 아닌 곳에 write', run('  write("x");'), /main\.js:2 .*write/],
];
