// Every function EJS has built in: what it takes and whether it gives a value. The compiler checks
// calls against this table, tools/help.mjs prints it.
// Part of the Entry AI kit. Made by spyoham.

// name: [kind, parameters, what it does]   kind: v value, b condition (true / false), c command
// a parameter that ends in ? may be left out, one that ends in * may be repeated
const T = {
    // values
    mod: ['v', 'a, b', '나머지 (a % b 와 같음)'], idiv: ['v', 'a, b', '몫 (내림)'], sqr: ['v', 'x', '제곱'], frac: ['v', 'x', '소수 부분'],
    sind: ['v', '도', '사인'], cosd: ['v', '도', '코사인'], tand: ['v', '도', '탄젠트'],
    asind: ['v', 'v', '역사인 (도)'], acosd: ['v', 'v', '역코사인 (도)'], atand: ['v', 'v', '역탄젠트 (도)'],
    rand: ['v', 'a, b', 'a부터 b까지 무작위 정수'], str: ['v', 'a, b*', '글자로 잇기'], strlen: ['v', 's', '글자 수'],
    charAt: ['v', 's, i', 'i번째 글자 (1부터, 범위 밖이면 멈춤)'], substr: ['v', 's, 처음, 끝', '처음부터 끝 번째까지 (범위 밖이면 멈춤)'],
    indexOf: ['v', 's, t', 't가 처음 나오는 자리 (없으면 0)'], replace: ['v', 's, old, new', '모두 바꾸기'], countOf: ['v', 's, t', 's 안의 t 개수'],
    upper: ['v', 's', '대문자로'], lower: ['v', 's', '소문자로'], reverse: ['v', 's', '뒤집기'], isNumber: ['b', 'v', '숫자인가'],
    rgb: ['v', 'r, g, b', "'#rrggbb' 글자 (0-255)"], bool: ['b', 'v', '값을 조건으로'],
    // input, time
    key: ['b', "키 ('left', 'space', 'a', 39 …)", '그 키가 눌려 있는가'], mouseX: ['v', '', '마우스 x'], mouseY: ['v', '', '마우스 y'],
    mouseDown: ['b', '', '마우스를 누르고 있는가'], objectClicked: ['b', '', '이 오브젝트를 누르고 있는가'],
    ask: ['c', '글', '묻고 대답 기다리기'], answer: ['v', '', '마지막 대답'], hideAnswer: ['c', '', '대답 창 숨기기'],
    timer: ['v', '', '초시계 (초)'], timerStart: ['c', '', '초시계 시작'], timerReset: ['c', '', '초시계 0으로'], timerHide: ['c', '', '초시계 창 숨기기'],
    dateYear: ['v', '', '올해'], dateMonth: ['v', '', '월 (1-12)'], dateDay: ['v', '', '일'], dateHour: ['v', '', '시'], dateMin: ['v', '', '분'], dateSec: ['v', '', '초'],
    nickname: ['v', '', '보는 사람의 닉네임'],
    // reading objects
    x: ['v', '오브젝트?', 'x좌표'], y: ['v', '오브젝트?', 'y좌표'], rotation: ['v', '오브젝트?', '방향 (그림이 도는 각)'], direction: ['v', '오브젝트?', '이동 방향'],
    size: ['v', '오브젝트?', '크기 = (가로 + 세로) / 2'], costumeIndex: ['v', '오브젝트?', '모양 번호'], costumeName: ['v', '오브젝트?', '모양 이름'],
    touching: ['b', "대상 (오브젝트, 'mouse', 'wall' …)", '닿았는가 (느림: 좌표로 셈하는 편이 쌈)'], distanceTo: ['v', '대상', '거리'],
    textOf: ['v', '오브젝트?', '글상자의 글'], volumeNow: ['v', '', '소리 크기'],
    // moving
    goto: ['c', 'x, y', '그 자리로'], setX: ['c', 'x', 'x 정하기'], setY: ['c', 'y', 'y 정하기'], moveX: ['c', 'dx', 'x 바꾸기'], moveY: ['c', 'dy', 'y 바꾸기'],
    move: ['c', 'n', '이동 방향으로 n만큼'], gotoObject: ['c', '대상', '그 오브젝트나 마우스 자리로'], glide: ['c', '초, x, y', '미끄러져 가기 (기다림)'],
    setRotation: ['c', '도', '그림이 도는 각 정하기: 시계 방향 (cosd, sind 의 각 a 쪽을 보게: setRotation(-a))'], turn: ['c', '도', '시계 방향으로 더 돌리기'], setDirection: ['c', '도', '이동 방향 정하기 (0 위, 90 오른쪽)'], face: ['c', '-1 | 1', '왼쪽(음수)이나 오른쪽(양수)을 보게 그림을 뒤집음, 0이면 그대로: face(vx). 그림은 오른쪽을 보게 그림. 이 오브젝트는 turn 으로 돌지 않음'], turnDirection: ['c', '도', '이동 방향 더 돌리기'],
    lookAt: ['c', '대상', '그쪽 보기'], bounce: ['c', '', '화면 끝에 닿으면 튕기기'],
    // looks
    show: ['c', '', '보이기'], hide: ['c', '', '숨기기'], costume: ['c', '이름이나 번호', '모양 바꾸기'], nextCostume: ['c', '', '다음 모양'], prevCostume: ['c', '', '이전 모양'],
    setSize: ['c', 's', '크기 정하기'], changeSize: ['c', 'ds', '크기 바꾸기'], resetSize: ['c', '', '원래 크기로'], stretchW: ['c', 'n', '가로로 늘이기'], stretchH: ['c', 'n', '세로로 늘이기'],
    flipX: ['c', '', '상하 뒤집기'], flipY: ['c', '', '좌우 뒤집기'], effect: ['c', "'color' | 'brightness' | 'transparency', 값", '효과 정하기'],
    addEffect: ['c', "'color' | 'brightness' | 'transparency', 값", '효과 더하기'], clearEffects: ['c', '', '효과 지우기'], toFront: ['c', '', '맨 앞으로'], toBack: ['c', '', '맨 뒤로'],
    say: ['c', '글', '말하기'], think: ['c', '글', '생각하기'], sayFor: ['c', '글, 초', '그동안 말하기 (기다림)'], sayOff: ['c', '', '말풍선 지우기'],
    // text box
    write: ['c', '글', '글상자의 글 바꾸기'], append: ['c', '글', '뒤에 잇기'], textColor: ['c', "'#rrggbb'", '글자색 (상수)'], textColorHex: ['c', '식', '글자색 (계산한 값)'],
    // pen
    penDown: ['c', '', '그리기 시작'], penUp: ['c', '', '그리기 멈추기'], penColor: ['c', "'#rrggbb'", '선 색 (상수)'], penColorHex: ['c', '식', '선 색 (계산한 값)'],
    penSize: ['c', 'n', '굵기'], changePenSize: ['c', 'dn', '굵기 바꾸기'], penAlpha: ['c', '0-100', '투명도 (0 불투명)'], fillColorHex: ['c', '식', '채우기 색'],
    fillStart: ['c', '', '채우기 시작'], fillStop: ['c', '', '채우기 끝'], stamp: ['c', '', '도장 찍기'], eraseAll: ['c', '', '이 오브젝트의 그림 모두 지우기'],
    // sound
    sound: ['c', '이름', '소리 내기'], soundWait: ['c', '이름', '소리 내고 기다리기'], stopSounds: ['c', '', '모든 소리 멈추기'], volume: ['c', '0-100', '소리 크기 정하기'],
    changeVolume: ['c', 'dn', '소리 크기 바꾸기'], soundSpeed: ['c', '0.5-2', '재생 속도'],
    // flow
    waitSec: ['c', '초', '기다리기'], nextFrame: ['c', '', '다음 프레임까지 쉬기: while (…) { …; nextFrame(); } 는 한 프레임에 한 바퀴 (for (;;) 는 저절로 그렇게 됨)'], waitUntil: ['c', '조건', '참이 될 때까지 기다리기'], broadcast: ['c', '신호 이름', '신호 보내기 (다음 프레임에 받음)'],
    cloneSelf: ['c', '', "나의 복제본. 값 넘기기: cloneSelf(1, 2) → on('clone', 'id', function (a, b) { … })"], cloneOf: ['c', '오브젝트', "그 오브젝트의 복제본. 값 넘기기: cloneOf('bullet', x(), y()) → on('clone', 'bullet', function (px, py) { … })"], deleteClone: ['c', '', '이 복제본 지우기'], deleteAllClones: ['c', '', '내 복제본 모두 지우기'],
    scene: ['c', '장면 이름', '장면 바꾸기'], nextScene: ['c', '', '다음 장면'], prevScene: ['c', '', '이전 장면'], stopThread: ['c', '', '이 코드 끝내기'], stopOthers: ['c', '', '이 오브젝트의 다른 코드 끝내기'],
    stopObject: ['c', '', '이 오브젝트의 코드 모두 끝내기'], stopAll: ['c', '', '작품 멈추기'], restart: ['c', '', '처음부터 다시 실행'],
    varShow: ['c', '변수', '변수 창 보이기'], varHide: ['c', '변수', '변수 창 숨기기'], listShow: ['c', '리스트', '리스트 창 보이기'], listHide: ['c', '리스트', '리스트 창 숨기기'],
};

export const BUILTINS = Object.fromEntries(Object.entries(T).map(([name, [kind, params, what]]) => {
    const parts = params ? params.replace(/\([^)]*\)/g, '').split(',') : [];
    const many = parts.some((p) => p.trim().endsWith('*'));
    const min = parts.filter((p) => !/[?*]$/.test(p.trim())).length;
    return [name, { kind, params, what, min, max: many ? Infinity : parts.length }];
}));

/** the ones that give the frame up (not allowed in a function that gives a value) */
export const WAITS = new Set(['waitSec', 'nextFrame', 'waitUntil', 'ask', 'sayFor', 'glide', 'soundWait']);
/** the ones whose value is text */
export const TEXTS = new Set(['str', 'charAt', 'substr', 'replace', 'upper', 'lower', 'reverse', 'rgb', 'nickname', 'costumeName', 'textOf']);

export const KEYS = { left: 37, up: 38, right: 39, down: 40, space: 32, enter: 13, shift: 16, ctrl: 17, alt: 18, esc: 27, tab: 9, backspace: 8 };
const SIGNS = { ';': 186, '=': 187, ',': 188, '-': 189, '.': 190, '/': 191, '`': 192, '[': 219, '\\': 220, ']': 221, "'": 222 };
// what is typed with shift, and the key it is on
const SHIFTED = { '+': '=', '*': '8', '(': '9', ')': '0', _: '-', '!': '1', '@': '2', '#': '3', $: '4', '%': '5', '^': '6', '&': '7', ':': ';', '"': "'", '<': ',', '>': '.', '?': '/', '~': '`', '{': '[', '}': ']', '|': '\\' };
// the keys Entry can tell apart at all (its KeyboardCode.codeToKeyCode): those of the number pad come as the ordinary digits
const known = (n) => (n >= 48 && n <= 57) || (n >= 65 && n <= 90) || (n >= 33 && n <= 40) || n === 45 || n === 46 || Object.values(KEYS).includes(n) || Object.values(SIGNS).includes(n);
/** 'left', 'space', 'a', '7', '-', 39 or '39' -> Entry's number of the key */
export function keyCode(k) {
    const s = String(k);
    if (typeof k === 'number' || /^\d\d+$/.test(s)) {
        const n = Number(s);
        if (known(n)) return n;
        throw new Error(n >= 96 && n <= 105 ? `숫자판의 숫자는 엔트리에 위쪽 숫자 키와 같게 들어옵니다: 번호 ${n} 대신 '${n - 96}'` : `엔트리가 알아채지 못하는 키 (번호 ${n}): 숫자판의 + - * / . 와 F1~F12 는 눌러도 아무 일이 없습니다. 위쪽의 '=' '-' '/' '.' 이나 글자 키를 씁니다`);
    }
    if (s in SIGNS) return SIGNS[s];
    if (s in SHIFTED) throw new Error(`'${s}' 는 '${SHIFTED[s]}' 키를 시프트와 함께 누른 것입니다: 키는 '${SHIFTED[s]}' 로 쓰고 그 안에서 if (key('shift')) { … } 로 가릅니다 (시험: t.keyDown('shift').press('${SHIFTED[s]}').keyUp('shift'))`);
    if (s.toLowerCase() in KEYS) return KEYS[s.toLowerCase()];
    if (s === ' ') return 32;
    if (/^arrow(left|right|up|down)$/i.test(s)) return KEYS[s.slice(5).toLowerCase()];
    if (/^[a-z0-9]$/i.test(s)) return s.toUpperCase().charCodeAt(0);
    throw new Error(`모르는 키 '${k}' (left, up, right, down, space, enter, shift, ctrl, alt, esc, tab, backspace, 글자나 숫자 하나, - = . , / ; [ ] 따위)`);
}

// what a JavaScript habit should have been
const HABITS = {
    'console.log': '화면이나 시험에서 볼 값은 전역 변수에 담습니다 (t.get 으로 읽음)', setTimeout: 'waitSec(초) 로 기다립니다', setInterval: 'for (;;) { ... waitSec(초); } 로 씁니다',
    requestAnimationFrame: 'for (;;) 한 바퀴가 한 프레임입니다', parseInt: '숫자 글자는 그대로 셈할 수 있습니다. 정수로는 Math.floor(x)', parseFloat: '숫자 글자는 그대로 셈할 수 있습니다', Number: '숫자 글자는 그대로 셈할 수 있습니다',
    String: "str(x, '')", alert: 'say(글) 이나 글상자의 write(글)', prompt: 'ask(글); 뒤에 answer()', random: 'rand(a, b)', wait: 'waitSec(초)', sleep: 'waitSec(초)', isKeyDown: "key('left')",
    keyDown: "key('left')", playSound: 'sound(이름)', play: 'sound(이름)', createClone: 'cloneSelf()', clone: 'cloneSelf()', setText: 'write(글)', setVisible: 'show() / hide()', moveTo: 'goto(x, y)',
    setPosition: 'goto(x, y)', drawLine: 'line(x1, y1, x2, y2, 색, 굵기)', sin: 'sind(도)', cos: 'cosd(도)', tan: 'tand(도)', sqrt: 'Math.sqrt(x)', abs: 'Math.abs(x)', floor: 'Math.floor(x)', round: 'Math.round(x)', min: 'Math.min(a, b)', max: 'Math.max(a, b)',
    send: "broadcast('이름')", signal: "broadcast('이름')", changeScene: "scene('이름')", removeClone: 'deleteClone()', distance: 'dist(x1, y1, x2, y2)', len: 'L.length 나 strlen(s)', length: 'L.length 나 strlen(s)',
};

function near(a, b) {
    const m = a.length, n = b.length;
    if (Math.abs(m - n) > 2) return 9;
    let row = Array.from({ length: n + 1 }, (_, i) => i);
    for (let i = 1; i <= m; i++) {
        const next = [i];
        for (let j = 1; j <= n; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        row = next;
    }
    return row[n];
}
/** " → 이렇게" for a name that does not exist, or '' */
export function hintFor(name, known = []) {
    if (Object.hasOwn(HABITS, name)) return ' → ' + HABITS[name];
    const low = name.toLowerCase();
    const best = [...new Set(known)].map((k) => [near(low, k.toLowerCase()), k]).sort((a, b) => a[0] - b[0])[0];
    return best && best[0] <= (name.length <= 4 ? 1 : 2) ? ` → ${best[1]} ?` : '';
}
