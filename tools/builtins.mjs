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
    rgb: ['v', 'r, g, b', "'#rrggbb' 글자 (0-255)"], bool: ['b', 'v', '값을 조건으로'], until: ['b', '조건', "'~이 될 때까지': while (until(조건)) 은 while (!조건) 과 같음 (가져온 작품의 블록 모양)"],
    raw: ['b', '블록 이름, 자리*', '가져온 작품에서, 보통 문법으로 적을 수 없는 블록을 그대로 적은 것'],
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
    write: ['c', '글', "글상자의 글 바꾸기. 다른 오브젝트나 함수에서는 write('글상자', 글)"], append: ['c', '글', '뒤에 잇기'], textColor: ['c', "'#rrggbb'", '글자색 (상수)'], textColorHex: ['c', '식', '글자색 (계산한 값)'],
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

// The rest of Entry's blocks. A work may have a function of its own with one of these names: then that one is meant
const TABLE = '테이블 이름', AREA = "'서울' '부산' '경기' '제주' …", MONTH = '1-12';
const MORE = {
    log10: ['v', 'x', '상용로그'], factorial: ['v', 'n', '팩토리얼'], isEnglish: ['b', 's', '영문자로만 된 글인가'], isKorean: ['b', 's', '한글로만 된 글인가'],
    redOf: ['v', "'#rrggbb'", '색의 빨강 (0-255)'], greenOf: ['v', "'#rrggbb'", '색의 초록 (0-255)'], blueOf: ['v', "'#rrggbb'", '색의 파랑 (0-255)'], boolText: ['v', '조건', "'TRUE' 나 'FALSE' 글자"],
    showAnswer: ['c', '', '대답 창 보이기'], timerStop: ['c', '', '초시계 멈추기'], timerShow: ['c', '', '초시계 창 보이기'], dateWeek: ['v', '', '요일 (0 일요일 … 6 토요일)'],
    userId: ['v', '', '보는 사람의 아이디'], device: ['b', "'desktop' | 'tablet' | 'mobile'", '그런 기기에서 실행하는가'], canTouch: ['b', '', '화면을 터치할 수 있는가'], boostMode: ['b', '', '부스트 모드가 켜져 있는가'],
    blockCount: ['v', "'all' | 'self' | 오브젝트 | 장면", '블록 수'], soundSpeedNow: ['v', '', '소리 빠르기'], soundLength: ['v', '소리 이름', '소리의 길이 (초)'],
    moveAngle: ['c', '도, n', '그 방향으로 n만큼 움직이기'], glideBy: ['c', '초, dx, dy', '그만큼 미끄러져 움직이기 (기다림)'], glideTo: ['c', '초, 대상', '그 오브젝트나 마우스 자리로 미끄러져 가기 (기다림)'],
    turnFor: ['c', '초, 도', '그동안 돌기 (기다림)'], turnDirectionFor: ['c', '초, 도', '그동안 이동 방향 돌리기 (기다림)'],
    setSizePercent: ['c', '%', '처음 크기의 몇 %로 정하기'], changeSizePercent: ['c', '%', '크기를 %로 바꾸기'], layerUp: ['c', '', '한 칸 앞으로'], layerDown: ['c', '', '한 칸 뒤로'], thinkFor: ['c', '글, 초', '그동안 생각하기 (기다림)'],
    prepend: ['c', '글', '글상자의 글 앞에 잇기'], clearText: ['c', '', '글상자의 글 지우기'], textBack: ['c', '색', '글상자의 배경색'], textStyle: ['c', "'bold' | 'italic' | 'underline' | 'strike', 'on' | 'off'", '글자 꾸미기'],
    textFont: ['c', "'나눔고딕' '나눔손글씨' '잘난체' '둥근모꼴체' …", '글씨체 바꾸기'],
    penColorRandom: ['c', '', '붓 색을 아무 색으로'], changePenAlpha: ['c', 'd', '투명도 바꾸기'], fillColor: ['c', '색', '채우기 색'],
    soundFor: ['c', '이름, 초', '소리를 그만큼만 내기'], soundForWait: ['c', '이름, 초', '소리를 그만큼 내고 기다리기'], soundPart: ['c', '이름, 처음 초, 끝 초', '소리의 한 부분 내기'], soundPartWait: ['c', '이름, 처음 초, 끝 초', '소리의 한 부분 내고 기다리기'],
    music: ['c', '이름', '배경 음악으로 되풀이해 틀기 (하나만)'], stopMusic: ['c', '', '배경 음악 멈추기'], stopMySounds: ['c', '', '이 오브젝트의 소리 멈추기'], stopOtherSounds: ['c', '', '다른 오브젝트의 소리 멈추기'], changeSoundSpeed: ['c', 'd', '소리 빠르기 바꾸기'],
    broadcastWait: ['c', '신호 이름', '신호를 보내고 받은 코드가 모두 끝날 때까지 기다리기'], stopMe: ['c', '', '이 하나(복제본)의 코드 모두 끝내기'], stopOtherObjects: ['c', '', '다른 오브젝트들의 코드 끝내기'],
    // tables: row 1 holds the names of the columns, the data begins in row 2
    tableGet: ['v', TABLE + ", 행, '열'", '테이블의 값 (1행은 열 이름, 자료는 2행부터)'], tableSet: ['c', TABLE + ", 행, '열', 값", '테이블의 값 바꾸기'], tableLast: ['v', TABLE + ", '열'", '마지막 행의 값'],
    tableRows: ['v', TABLE, '행 수 (열 이름 줄까지)'], tableCols: ['v', TABLE, '열 수'], tableCell: ['v', TABLE + ", 'A2'", '그 칸의 값'], tableSetCell: ['c', TABLE + ", 'A2', 값", '그 칸의 값 바꾸기'],
    tableFind: ['v', TABLE + ", '찾는 열', 값, '얻는 열'", '찾는 열이 그 값인 행에서 다른 열의 값'], tableCalc: ['v', TABLE + ", '열', 'sum' | 'max' | 'min' | 'avg' | 'stdev' | 'median'", '한 열의 합, 최댓값, 평균 …'], tableRelation: ['v', TABLE + ", '열', '열'", '두 열의 상관계수'],
    tableAddRow: ['c', TABLE, '빈 행을 끝에 더하기'], tableAddCol: ['c', TABLE, '빈 열을 끝에 더하기'], tableInsertRow: ['c', TABLE + ', 몇 번째', '빈 행 넣기'], tableInsertCol: ['c', TABLE + ', 몇 번째', '빈 열 넣기'],
    tableRemoveRow: ['c', TABLE + ', 몇 번째', '행 지우기'], tableRemoveCol: ['c', TABLE + ', 몇 번째', '열 지우기'], tableKeep: ['c', TABLE, '작품을 멈춘 뒤에도 지금 상태로 남기기'],
    tableShow: ['c', TABLE, '테이블 창 열기'], tableShowFor: ['c', TABLE + ', 초', '테이블 창을 그동안 열기'], chartShow: ['c', TABLE + ', 차트 이름이나 번호', '차트 창 열기'], chartHide: ['c', '', '차트 창 닫기'],
    // read aloud, translated, the weather …: asked of Entry's server, so they take a moment
    speak: ['c', '글', '읽어 주기 (사람 목소리)'], speakWait: ['c', '글', '읽어 주고 기다리기'], voice: ['c', "'여성' '남성' '친절한' '마녀' '야옹이' …, '느린' | '보통' | '빠른' …, '낮은' | '보통' | '높은' …", '읽어 줄 목소리, 빠르기, 높이'],
    translate: ['v', "글, 'ko', 'en'", '번역한 글 (ko en ja zh-CN es fr de ru …)'], languageOf: ['v', '글', '무슨 말로 된 글인가'],
    weatherNow: ['v', AREA, "지금 날씨 ('맑음' '구름조금' '비' '눈' …)"], windNow: ['v', AREA, '지금 풍향'], airNow: ['v', AREA + ", '기온' | '미세먼지'", '지금의 값'],
    weatherOn: ['v', "'오늘' '내일' '모레' '3일 뒤' …, " + AREA, '그날 날씨'], airOn: ['v', "'오늘' …, " + AREA + ", '최저기온' | '최고기온' | '습도' | '강수량' | '강수확률' | '풍속'", '그날의 값'],
    weatherAt: ['v', AREA + ', 시 (0 3 6 … 21)', '오늘 그 시각의 날씨'], airAt: ['v', AREA + ", 시, '기온' | '강수량' | '강수확률' | '풍속' | '습도'", '오늘 그 시각의 값'],
    festivalCount: ['v', AREA + ', ' + MONTH, '그달 행사 수'], festival: ['v', AREA + ', ' + MONTH + ", 몇 번째, '제목' | '지역' | '시작일' | '종료일' | '주소' | '개요' | '홈페이지'", '행사 정보'],
    alertCount: ['v', "'전체' | '안전안내' | '위급재난' | '긴급재난'", '오늘 온 재난 문자 수'], alertOf: ['v', "'전체' …, 몇 번째, '내용' | '지역' | '단계' | '종류' | '시각'", '재난 문자의 내용'],
};

export const BUILTINS = Object.fromEntries([...Object.entries(T), ...Object.entries(MORE)].map(([name, [kind, params, what]]) => {
    const parts = params ? params.replace(/\([^)]*\)/g, '').split(',') : [];
    const many = parts.some((p) => p.trim().endsWith('*'));
    const min = parts.filter((p) => !/[?*]$/.test(p.trim())).length;
    return [name, { kind, params, what, min, max: many ? Infinity : parts.length, soft: name in MORE }];
}));

/** the ones that give the frame up (not allowed in a function that gives a value) */
export const WAITS = new Set(`waitSec nextFrame waitUntil ask sayFor glide soundWait glideBy glideTo turnFor turnDirectionFor thinkFor soundForWait soundPartWait broadcastWait speakWait blockCount translate languageOf
    weatherNow windNow airNow weatherOn airOn weatherAt airAt festivalCount festival alertCount alertOf`.split(/\s+/));
/** the ones whose value is text */
export const TEXTS = new Set(['str', 'charAt', 'substr', 'replace', 'upper', 'lower', 'reverse', 'rgb', 'nickname', 'costumeName', 'textOf', 'userId', 'boolText', 'translate', 'languageOf', 'weatherNow', 'windNow', 'weatherOn', 'weatherAt', 'festival', 'alertOf']);

export const KEYS = { left: 37, up: 38, right: 39, down: 40, space: 32, enter: 13, shift: 16, ctrl: 17, alt: 18, esc: 27, tab: 9, backspace: 8 };
const SIGNS = { ';': 186, '=': 187, ',': 188, '-': 189, '.': 190, '/': 191, '`': 192, '[': 219, '\\': 220, ']': 221, "'": 222 };
// what is typed with shift, and the key it is on
const SHIFTED = { '+': '=', '*': '8', '(': '9', ')': '0', _: '-', '!': '1', '@': '2', '#': '3', $: '4', '%': '5', '^': '6', '&': '7', ':': ';', '"': "'", '<': ',', '>': '.', '?': '/', '~': '`', '{': '[', '}': ']', '|': '\\' };
// the keys Entry can tell apart at all (its KeyboardCode.codeToKeyCode): those of the number pad come as the ordinary digits
export const known = (n) => (n >= 48 && n <= 57) || (n >= 65 && n <= 90) || (n >= 33 && n <= 40) || n === 45 || n === 46 || Object.values(KEYS).includes(n) || Object.values(SIGNS).includes(n);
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
