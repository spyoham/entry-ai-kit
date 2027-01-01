// Parts that need objects of their own: a work calls burst(...), popup(...), fly(...), flash(...), talk(...), choose(...) or ending(...), and the
// objects and the code for them are put in front of the scenes where it is called.
// Part of the Entry AI kit. Made by spyoham.
import { visit } from './lower.mjs';
import { labels, pressable } from './placing.mjs';
import { sprite, textBox, sfx, pic, readySound, readyNames } from './kit.mjs';
import { svgPicture, css, inlay } from './svg.mjs';
import { thing, THING_NAMES } from './things.mjs';
import { buttonPictures, person, plateSvg, onButton, ink } from './art.mjs';
import { look } from './theme.mjs';

/** the functions, as help.mjs shows them */
export const EXTRAS = {
    burst: ["burst(x, y, color = 'gold', count = 12)", '조각이 사방으로 튐. color: gold red blue green white purple smoke heart'],
    popup: ["popup(text, x, y, color = '#ffffff')", "글이 떠오르다가 사라짐 (popup('+10', x(), y()))"],
    flash: ["flash(color = 'white', strength = 60)", '화면이 번쩍임. color: white red black'],
    fly: ["fly(what, x1, y1, x2, y2)", "그림이 (x1, y1)에서 (x2, y2)로 포물선을 그리며 날아가 사라짐 (0.5초, 기다리지 않음): 먹이를 줄 때, 동전이 점수판으로 들어갈 때, 물건을 살 때. what: pic.thing 의 이름 ('bread' 'coin' 'ball' …)이나 작품에 있는 그림의 name"],
    bgm: ["bgm(name)", "배경 음악: 그 장면에서 되풀이되고, 다른 곡을 부르거나 bgm('') 이거나 음악 없는 장면으로 가면 멈춤. 기다리지 않음. 이름: happy calm cute adventure tense battle space spooky retro, 또는 작품의 소리"],
    banner: ["banner(text, more = '')", "큰 글이 띠를 타고 들어와 1초 머물다 나감, 기다리지 않음 (banner('2판', '돌이 더 빨라져요'))"],
    talk: ["talk(who, text, face = '')", "말 상자에 한 글자씩 나오고, 읽는 사람이 스페이스·엔터·클릭으로 넘길 때까지 기다림. who가 ''면 이름 없이. face: calm smile laugh sad angry surprised wink sleep worried (work.mjs 의 people 에 있는 사람일 때 얼굴 그림이 나옴)"],
    choose: ["choose(a, b, c = '', d = '')", '고를 것 2~4개를 보이고 고를 때까지 기다림 (클릭이나 숫자 키). 고른 번호는 CHOICE'],
    keepApart: ["keepApart(r = 40, only = '')", "복제본끼리 겹치지 않게: 복제본의 되풀이 끝에서 프레임마다 한 번 부르면 r 보다 가까운 것에서 조금씩 비켜남 (한곳으로 모이는 물고기, 좀비, 사람들). only: 'x' 면 좌우로만 (땅 위를 걷는 것). 자리를 변수에 두는 복제본은 goto(px, py); keepApart(40); px = x(); py = y();"],
    ending: ["ending(title, text = '', a = '다시 하기', b = '', stars = -1)", "끝 화면: 어두워지고 결과 판이 내려와 단추를 누를 때까지 기다림 (스페이스는 첫 단추). 제목에 성공, 승리, 축하, 클리어, 통과, 완성, 신기록 … 이 있으면 색종이가 날림. 그 다음에 scene('게임') 처럼 이어 감. 단추가 둘이면 누른 번호는 CHOICE. stars: 0~3 이면 별 셋 가운데 그만큼 금빛으로 하나씩 뜸 (그때 text 는 두 줄까지)"],
};
const FACES = ['calm', 'smile', 'laugh', 'sad', 'angry', 'surprised', 'wink', 'sleep', 'worried'];

/** what covers the whole stage with one colour: a small picture drawn large (one as large as the stage takes 2 MB of the browser's memory) */
const sheet = (...colours) => ({ scale: 20, pictures: colours.map(([name, colour]) => pic.rect(25, 14, colour, { name })) });

const COLOURS = { gold: '#ffd23f', red: '#ff5a5f', blue: '#4cc9f0', green: '#80ed99', white: '#ffffff', purple: '#c77dff' };
const STAR = 'M8 0.8 L10 5.6 L15.2 6 L11.2 9.4 L12.5 14.5 L8 11.7 L3.5 14.5 L4.8 9.4 L0.8 6 L6 5.6 z';
const pieces = () => [
    ...Object.entries(COLOURS).flatMap(([n, c]) => [svgPicture(16, 16, `<circle cx="8" cy="8" r="6" fill="${c}"/><circle cx="8" cy="8" r="6" fill="url(#ball)"/>`, { name: n + 1 }), svgPicture(16, 16, `<path d="${STAR}" fill="${c}"/>`, { name: n + 2 })]),
    ...[1, 2].map((k) => svgPicture(16, 16, `<circle cx="8" cy="8" r="${k === 1 ? 7 : 5.5}" fill="${k === 1 ? '#c9ced8' : '#9aa1b0'}" opacity=".8"/>`, { name: 'smoke' + k })),
    ...[1, 2].map((k) => svgPicture(16, 16, `<path d="M8 14 C-3 6 3 0 8 4.4 C13 0 19 6 8 14 z" fill="${k === 1 ? '#ff5a7a' : '#ff8fa3'}"/>`, { name: 'heart' + k })),
];

/** name -> { code: once for the work, scene(n, scene, faces): the objects and their code for one scene } */
const PARTS = {
    burst: {
        code: `let FX_BURST = [];
// (x, y) 에서 조각이 사방으로 튐
function burst(x, y, color = 'gold', count = 12) { FX_BURST.push(x, y, color, count); }
`,
        scene: (n, scene) => ({ objects: [sprite(`fx${n}_dot`, { name: '튀는 조각', pictures: pieces(), visible: false, scene })], source: `on(['start', 'scene'], 'fx${n}_dot', function () {
    FX_BURST = [];
    for (;;) {
        while (FX_BURST.length > 3) {
            let color = FX_BURST[3];
            let count = Math.min(FX_BURST[4], 40);
            for (let i = 0; i < count; i++) { cloneSelf(FX_BURST[1], FX_BURST[2], color, (360 * i) / count + rand(-15, 15), rand(12, 42) / 10); }
            for (let i = 0; i < 4; i++) { FX_BURST.removeAt(1); }
        }
    }
});
on('clone', 'fx${n}_dot', function (px, py, color, angle, fast) {
    costume(str(color, rand(1, 2)));
    goto(px, py);
    setSize(rand(6, 13));
    toFront();
    show();
    let vx = (cosd(angle) * fast * 60) / FPS;
    let vy = (sind(angle) * fast * 60) / FPS + 60 / FPS;
    let life = FPS * rand(35, 60) / 100;
    for (;;) {
        moveX(vx);
        moveY(vy);
        vy -= 0.16 * sqr(60 / FPS);
        turn(8);
        life -= 1;
        if (life < 10) { effect('transparency', 100 - life * 10); }
        if (life <= 0) { deleteClone(); }
    }
});
` }),
    },
    popup: {
        code: `let FX_POPUP = [];
// 글이 (x, y) 에서 떠오르다가 사라짐
function popup(text, x, y, color = '#ffffff') { FX_POPUP.push(text, x, y, color); }
`,
        scene: (n, scene) => ({ objects: [textBox(`fx${n}_text`, { name: '떠오르는 글', text: '', fontSize: 18, bold: true, color: '#ffffff', visible: false, scene })], source: `on(['start', 'scene'], 'fx${n}_text', function () {
    FX_POPUP = [];
    let lastX = 0, lastY = 0, ago = 999, low = 0;
    for (;;) {
        ago += 60 / FPS;
        while (FX_POPUP.length > 3) {
            let px = clamp(FX_POPUP[2], -200, 200);
            let py = clamp(FX_POPUP[3], -120, 105);
            // 같은 자리의 앞 글이 아직 있으면 그 아래 줄에 (세 줄을 돌아가며)
            if (ago < 48 && Math.abs(px - lastX) < 80 && Math.abs(py - lastY) < 20) { low = mod(low + 1, 3); } else { low = 0; lastX = px; lastY = py; }
            py = Math.max(lastY - low * 21, -125);
            ago = 0;
            cloneSelf(FX_POPUP[1], px + 1.4, py - 1.4, '#1b1b2f');      // 그림자
            cloneSelf(FX_POPUP[1], px, py, FX_POPUP[4]);
            for (let i = 0; i < 4; i++) { FX_POPUP.removeAt(1); }
        }
    }
});
on('clone', 'fx${n}_text', function (text, px, py, color) {
    write(text);
    textColorHex(color);
    goto(px, py);
    toFront();
    show();
    let up = 2.4 * 60 / FPS;
    let life = FPS * 0.8;
    for (;;) {
        moveY(up);
        up *= 0.9;
        life -= 1;
        if (life <= 0) { deleteClone(); }
    }
});
` }),
    },
    fly: {
        code: `let FX_FLY = [];
// 그림 what 이 (x1, y1) 에서 (x2, y2) 로 날아가 사라짐
function fly(what, x1, y1, x2, y2) { FX_FLY.push(what, x1, y1, x2, y2); }
`,
        scene: (n, scene, faces, flying) => ({ objects: [sprite(`fx${n}_fly`, { name: '날아가는 것', pictures: flying.map((p) => ({ ...p })), visible: false, scene })], source: `on(['start', 'scene'], 'fx${n}_fly', function () {
    FX_FLY = [];
    for (;;) {
        while (FX_FLY.length > 4) {
            cloneSelf(FX_FLY[1], FX_FLY[2], FX_FLY[3], FX_FLY[4], FX_FLY[5]);
            for (let i = 0; i < 5; i++) { FX_FLY.removeAt(1); }
        }
    }
});
on('clone', 'fx${n}_fly', function (what, fromX, fromY, toX, toY) {
    costume(what);
    goto(fromX, fromY);
    toFront();
    show();
    let full = size();
    let high = 18 + dist(fromX, fromY, toX, toY) * 0.18;
    let t = 0;
    for (;;) {
        t = Math.min(1, t + 2 / FPS);
        goto(lerp(fromX, toX, t), lerp(fromY, toY, t) + high * 4 * t * (1 - t));
        setSize(full * (1 - 0.4 * t * t));
        turn(360 / FPS);
        if (t == 1) { deleteClone(); }
    }
});
` }),
    },
    flash: {
        code: `let FX_FLASH = 0;
let FX_FLASH_COLOR = 'white';
// 화면이 번쩍임
function flash(color = 'white', strength = 60) { FX_FLASH_COLOR = color; FX_FLASH = strength; }
`,
        scene: (n, scene) => ({ objects: [sprite(`fx${n}_flash`, { name: '번쩍임', ...sheet(['white', '#ffffff'], ['red', '#ff2a3a'], ['black', '#000000']), visible: false, scene })], source: `on(['start', 'scene'], 'fx${n}_flash', function () {
    FX_FLASH = 0;
    for (;;) {
        if (FX_FLASH > 0) {
            costume(FX_FLASH_COLOR);
            effect('transparency', 100 - FX_FLASH);
            show();
            FX_FLASH -= 300 / FPS;
            if (FX_FLASH <= 0) { hide(); }
        }
    }
});
` }),
    },
    keepApart: {
        code: `let APART_X = [], APART_Y = [], APART_DX = [], APART_DY = [], APART_SX = [], APART_SY = [];
let APART_N = 0, APART_R = 40;
// r 보다 가까운 다른 것에서 조금씩 비켜남 (되풀이 끝에서 프레임마다 한 번). 얼마나 비킬지는 '비켜나기' 오브젝트가 셈
function keepApart(r = 40, only = '') {
    APART_N += 1;
    let me = APART_N;
    if (APART_R != r) { APART_R = r; }
    if (APART_X.length < me) {
        APART_X.push(x()); APART_Y.push(y());
        APART_DX.push(0); APART_DY.push(0); APART_SX.push(0); APART_SY.push(0);
    } else { APART_X[me] = x(); APART_Y[me] = y(); }
    moveX(APART_DX[me]);
    if (only != 'x') { moveY(APART_DY[me]); }
}
`,
        scene: (n, scene) => ({ objects: [sprite(`apart${n}_`, { name: '비켜나기', visible: false, scene })], source: `on(['start', 'scene'], 'apart${n}_', function () {
    APART_N = 0;
    APART_X = []; APART_Y = []; APART_DX = []; APART_DY = []; APART_SX = []; APART_SY = [];
    let i = 1, j = 2, all = 0, gx = 0, gy = 0, near = 0, full = 0;
    for (;;) {
        all = APART_N;
        APART_N = 0;
        near = 1 / (APART_R * APART_R);
        full = 0;
        // 둘씩 견줌: 프레임마다 서른 쌍까지, 다 견주면 얼마나 비킬지 알림
        if (all > 1) { for (let n = 1; n <= 30; n++) {
            if (full == 0) {
                if (j > all) { j = all; }
                if (i >= j) { i = 1; j = 2; }
                gx = APART_X[i] - APART_X[j] - 0.7;          // (꼭 같은 자리면 번호가 앞선 것이 왼쪽으로)
                gy = APART_Y[i] - APART_Y[j];
                let close = 1 - (gx * gx + gy * gy) * near;
                if (close > 0) {
                    APART_SX[i] += gx * close; APART_SY[i] += gy * close;
                    APART_SX[j] -= gx * close; APART_SY[j] -= gy * close;
                }
                j += 1;
                if (j > all) { i += 1; j = i + 1; if (i >= all) { full = 1; i = 1; j = 2; } }
            }
        } }
        if (full == 1) {
            let most = 180 / FPS, much = 470 / FPS / APART_R;
            for (let k = 1; k <= all; k++) {
                APART_DX[k] = clamp(APART_SX[k] * much, -most, most);
                APART_DY[k] = clamp(APART_SY[k] * much, -most, most);
                APART_SX[k] = 0;
                APART_SY[k] = 0;
            }
        }
    }
});
` }),
    },
    banner: {
        code: `let FX_BANNER = 0, FX_BANNER_X = 0;
let FX_BANNER_TEXT = '', FX_BANNER_MORE = '';
// 큰 글이 띠를 타고 화면을 지나감 (기다리지 않음)
function banner(text, more = '') { FX_BANNER_TEXT = text; FX_BANNER_MORE = more; FX_BANNER = 1; }
`,
        scene: (n, scene) => ({
            objects: [
                textBox(`fx${n}_words`, { name: '지나가는 큰 글', text: '', y: 36, fontSize: 32, bold: true, color: ink(look().plate), visible: false, scene }),
                textBox(`fx${n}_more`, { name: '지나가는 작은 글', text: '', y: 9, fontSize: 14, bold: true, color: ink(look().plate), visible: false, scene }),
                sprite(`fx${n}_band`, { name: '글의 띠', visible: false, scene, sounds: [sfx('whoosh')], pictures: [svgPicture(520, 86, `<defs><linearGradient id="k"><stop offset="0" stop-color="${css(look().plate)}" stop-opacity="0"/><stop offset=".16" stop-color="${css(look().plate)}" stop-opacity=".94"/><stop offset=".84" stop-color="${css(look().plate)}" stop-opacity=".94"/><stop offset="1" stop-color="${css(look().plate)}" stop-opacity="0"/></linearGradient><linearGradient id="q"><stop offset=".1" stop-color="${css(look().accent)}" stop-opacity="0"/><stop offset=".5" stop-color="${css(look().accent)}"/><stop offset=".9" stop-color="${css(look().accent)}" stop-opacity="0"/></linearGradient></defs><rect y="6" width="520" height="74" fill="url(#k)"/><rect y="6" width="520" height="2.4" fill="url(#q)"/><rect y="77.6" width="520" height="2.4" fill="url(#q)"/>`)] }),
            ],
            source: `on(['start', 'scene'], 'fx${n}_band', function () {
    FX_BANNER = 0;
    for (;;) {
        waitUntil(FX_BANNER == 1);
        FX_BANNER = 2;
        FX_BANNER_X = 500;
        nextFrame();
        show();
        sound('whoosh');
        // 들어와서, 머물고, 나감 (그동안 새 글이 오면 처음부터)
        for (let t = 0; t < 86 && FX_BANNER == 2; t += 60 / FPS) {
            FX_BANNER_X = t < 14 ? 500 * (1 - easeOut(t / 14)) : t > 72 ? -500 * easeIn((t - 72) / 14) : 0;
            goto(FX_BANNER_X, 26);
            nextFrame();
        }
        if (FX_BANNER == 2) { FX_BANNER = 0; }
        hide();
    }
});
for (const [id, y] of [['fx${n}_words', 36], ['fx${n}_more', 10]]) {
    on(['start', 'scene'], id, function () {
        let seen = 0;
        for (;;) {
            if (FX_BANNER == 2) {
                if (seen == 0) { seen = 1; write(id == 'fx${n}_words' ? FX_BANNER_TEXT : FX_BANNER_MORE); show(); }
                goto(FX_BANNER_X, id == 'fx${n}_words' && strlen(FX_BANNER_MORE) == 0 ? 26 : y);
            } else if (seen == 1) { seen = 0; hide(); }
        }
    });
}
`,
        }),
    },
    choose: {
        code: `let TALK_PICKS = ['1', '2', '3', '4'];
let TALK_COUNT = 0, TALK_TOP = 84;
// 고를 것을 보이고 고를 때까지 기다림. 고른 번호는 CHOICE
function choose(a, b, c = '', d = '') {
    TALK_PICKS[1] = a;
    TALK_PICKS[2] = b;
    TALK_PICKS[3] = c;
    TALK_PICKS[4] = d;
    TALK_COUNT = d != '' ? 4 : c != '' ? 3 : 2;
    TALK_TOP = TALK_COUNT == 4 ? 108 : 84;          // 셋까지는 위쪽 점수판을 가리지 않게
    CHOICE = 0;
    TALK = 2;
    waitUntil(CHOICE > 0);
    TALK = 0;
}
`,
        scene: (n, scene) => ({
            objects: [
                textBox(`talk${n}_label`, { name: '고를 것의 글', text: '', fontSize: 15, bold: true, color: onButton(), visible: false, scene }),
                sprite(`talk${n}_pick`, { name: '고를 것', visible: false, scene, sounds: [sfx('select')], pictures: buttonPictures('', { width: 330, height: 34 }) }),
            ],
            source: `on(['start', 'scene'], ['talk${n}_label', 'talk${n}_pick'], function () { TALK = 0; for (let i = 1; i <= 4; i++) { cloneSelf(i); } });
on('clone', 'talk${n}_label', function (n) {
    let was = '';
    for (;;) {
        if (TALK == 2 && n <= TALK_COUNT) { if (was != TALK_PICKS[n]) { was = TALK_PICKS[n]; write(was); } goto(0, TALK_TOP + 1 - 38 * (n - 1)); show(); } else { hide(); }
    }
});
on('clone', 'talk${n}_pick', function (n) {
    let look = 1;
    for (;;) {
        if (TALK == 2 && n <= TALK_COUNT) {
            goto(0, TALK_TOP - 38 * (n - 1));
            show();
            let now = Math.abs(mouseX()) < 165 && Math.abs(mouseY() - y()) < 17 ? 2 : 1;
            if (now != look) { look = now; costume(look); }
        } else { hide(); }
    }
});
on('objectClick', ['talk${n}_label', 'talk${n}_pick'], function () { if (TALK == 2) { CHOICE = Math.round((TALK_TOP - y()) / 38) + 1; } });
on(['start', 'scene'], 'talk${n}_pick', function () {
    let was = 0;
    for (;;) {
        for (const [k, n] of [['1', 1], ['2', 2], ['3', 3], ['4', 4]]) { if (key(k) && TALK == 2 && n <= TALK_COUNT) { CHOICE = n; } }
        if (CHOICE != was) { was = CHOICE; if (was > 0) { sound('select'); } }
    }
});
`,
        }),
    },
    ending: {
        code: `let END_TITLE = '', END_TEXT = '';
let END_PICKS = ['', ''];
let END_ON = 0, END_NO = 0, END_STARS = -1;
let END_Y = 0;
// 끝 화면: 어두워지고 결과 판이 내려옴. 단추를 누를 때까지 기다림. 누른 번호는 CHOICE
function ending(title, text = '', a = '다시 하기', b = '', stars = -1) {
    if (END_ON == 0) {                      // (이미 떠 있으면 함께 기다림)
        END_TITLE = title;
        END_TEXT = text;
        END_PICKS[1] = a;
        END_PICKS[2] = b;
        END_STARS = stars;
        END_Y = 240;
        CHOICE = 0;
        END_NO += 1;
        END_ON = 1;
    }
    let mine = END_NO;
    waitUntil(CHOICE > 0 || END_NO > mine);
    if (END_NO == mine) { END_ON = 0; }
}
`,
        scene: (n, scene) => ({
            objects: [
                textBox(`end${n}_label`, { name: '끝 단추의 글', text: '', fontSize: 17, bold: true, color: onButton(look().good), visible: false, scene }),
                sprite(`end${n}_pick`, { name: '끝 단추', visible: false, scene, sounds: [sfx('select')], pictures: buttonPictures('', { width: 128, height: 40, color: look().good }).slice(0, 2) }),
                textBox(`end${n}_text`, { name: '끝 글', text: '', width: 286, height: 72, lineBreak: true, fontSize: 18, bold: true, color: ink(look().panel), visible: false, scene }),
                textBox(`end${n}_title`, { name: '끝 제목', text: '', fontSize: 26, bold: true, color: ink(look().main), visible: false, scene }),
                sprite(`end${n}_star`, { name: '받은 별', visible: false, scene, sounds: [sfx('coin')], pictures: [svgPicture(44, 44, inlay(thing('star', { size: 44, color: '#9aa1b5' }), 0, 0, 44, 44, 'opacity=".45"'), { name: '빈 별' }), svgPicture(44, 44, inlay(thing('star', { size: 44 }), 0, 0, 44, 44), { name: '금별' })] }),
                sprite(`end${n}_box`, { name: '끝 판', visible: false, scene, pictures: [svgPicture(328, 196, plateSvg(328, 193, { title: ' ', high: 50, radius: look().style === 'gloss' ? 16 : null }), { name: 'ending' })] }),
                sprite(`end${n}_bits`, { name: '축하 색종이', visible: false, scene, pictures: ['#ff5a5f', '#ffd23f', '#4cc9f0', '#80ed99', '#c77dff'].map((c, i) => svgPicture(10, 7, `<rect x=".5" y=".5" width="9" height="6" rx="1" fill="${c}"/>`, { name: String(i + 1) })) }),
                sprite(`end${n}_shade`, { name: '어두운 막', visible: false, scene, ...sheet(['shade', '#0b0f22']) }),
            ],
            source: `on(['start', 'scene'], 'end${n}_label', function () {
    END_ON = 0;
    for (let i = 1; i <= 2; i++) { cloneSelf(i); }
    let t = 0;
    let held = 1;
    for (;;) {
        if (END_ON == 1) {
            if (t == 0) { held = 1; }
            t = Math.min(t + 60 / FPS, 26);
            END_Y = 240 * (1 - easeOut(t / 26));            // 판이 위에서 내려옴
            let press = key('space') || key('enter') || key('1') || key('2');
            if (t >= 26 && press && held == 0) { CHOICE = key('2') && END_PICKS[2] != '' ? 2 : 1; }
            held = press;
        } else { t = 0; }
    }
});
on('clone', 'end${n}_label', function (n) {
    let seen = 0;
    for (;;) {
        if (END_ON == 1 && END_PICKS[n] != '') {
            if (seen == 0) { seen = 1; write(END_PICKS[n]); show(); }
            goto(END_PICKS[2] == '' ? 0 : n * 140 - 210, -56 + END_Y);
        } else if (seen == 1) { seen = 0; hide(); }
    }
});
on('clone', 'end${n}_pick', function (n) {
    let seen = 0, look = 1;
    for (;;) {
        if (END_ON == 1 && END_PICKS[n] != '') {
            if (seen == 0) { seen = 1; show(); }
            goto(END_PICKS[2] == '' ? 0 : n * 140 - 210, -57 + END_Y);
            let now = Math.abs(mouseX() - x()) < 64 && Math.abs(mouseY() - y()) < 20 ? 2 : 1;
            if (now != look) { look = now; costume(look); }
        } else if (seen == 1) { seen = 0; hide(); }
    }
});
on('objectClick', ['end${n}_label', 'end${n}_pick'], function () { if (END_ON == 1 && END_Y < 9) { CHOICE = x() > 30 ? 2 : 1; } });
on(['start', 'scene'], 'end${n}_pick', function () {
    for (let i = 1; i <= 2; i++) { cloneSelf(i); }
    for (;;) { waitUntil(END_ON == 1); waitUntil(CHOICE > 0 || END_ON == 0); sound('select'); waitUntil(END_ON == 0); }
});
on(['start', 'scene'], 'end${n}_text', function () {
    let seen = 0, rows = 1;
    for (;;) {
        if (END_ON == 1) {
            if (seen == 0) { seen = 1; write(str(END_TEXT, ' ')); rows = clamp(Math.ceil(strlen(END_TEXT) * 13 / 280), 1, 3); show(); }
            goto(0, (END_STARS >= 0 ? -23 - (2 - Math.min(rows, 2)) * 9 : 7 - (3 - rows) * 11) + END_Y);           // 글이 한두 줄이면 가운데로
        } else if (seen == 1) { seen = 0; hide(); }
    }
});
on(['start', 'scene'], 'end${n}_title', function () {
    let seen = 0;
    for (;;) {
        if (END_ON == 1) { if (seen == 0) { seen = 1; write(str(END_TITLE, ' ')); show(); } goto(0, 73 + END_Y); }
        else if (seen == 1) { seen = 0; hide(); }
    }
});
// 별 셋: 받은 만큼 하나씩 금빛으로
on(['start', 'scene'], 'end${n}_star', function () { for (let i = 1; i <= 3; i++) { cloneSelf(i); } });
on('clone', 'end${n}_star', function (n) {
    let t = 0;
    for (;;) {
        if (END_ON == 1 && END_STARS >= 0) {
            if (t == 0) { costume(1); setSize(38); show(); }
            t += 60 / FPS;
            goto((n - 2) * 52, (n == 2 ? 26 : 22) + END_Y);
            if (n <= END_STARS && t > 24 + n * 9 && costumeIndex() == 1) { costume(2); sound('coin'); t = 100; }
            if (costumeIndex() == 2 && t < 112) { setSize(38 + 14 * sind((t - 100) * 15)); }
        } else if (t > 0) { t = 0; hide(); }
    }
});
// 좋은 끝이면 색종이가 쏟아짐
on(['start', 'scene'], 'end${n}_bits', function () {
    for (;;) {
        waitUntil(END_ON == 1);
        let good = 0;
        for (const word of ['성공', '승리', '축하', '클리어', '통과', '완성', '신기록', '우승', '이겼', '탈출', '만세', '완주']) { if (indexOf(END_TITLE, word) > 0) { good = 1; } }
        if (good == 1) { for (let i = 1; i <= 36; i++) { cloneSelf(i); } }
        waitUntil(END_ON == 0);
    }
});
on('clone', 'end${n}_bits', function (n) {
    let fast = rand(16, 34) / 10 * 60 / FPS, way = rand(0, 359);
    costume(1 + mod(n, 5));
    goto(mod(n, 3) == 0 ? rand(-150, 150) : (mod(n, 2) * 2 - 1) * rand(165, 235), 150 + rand(0, 90));      // 판의 양옆에 더 많이
    setRotation(way);
    show();
    while (END_ON == 1 && y() > -145) {
        way += 4;
        moveX(sind(way) * 1.2);
        moveY(-fast);
        turn(7);
        nextFrame();
    }
    deleteClone();
});
on(['start', 'scene'], 'end${n}_box', function () {
    let seen = 0;
    for (;;) {
        if (END_ON == 1) { if (seen == 0) { seen = 1; show(); } goto(0, END_Y); }
        else if (seen == 1) { seen = 0; hide(); }
    }
});
on(['start', 'scene'], 'end${n}_shade', function () {
    let dark = 0;
    for (;;) {
        if (END_ON == 1) {
            if (dark == 0) { show(); }
            if (dark < 60) { dark = Math.min(60, dark + 200 / FPS); effect('transparency', 100 - dark); }
        } else if (dark > 0) { dark = 0; hide(); }
    }
});
`,
        }),
    },
    talk: {
        code: (faces) => `let TALK_WHO = '', TALK_TEXT = '';${faces.length ? '\nlet TALK_LOOK = 0;' : ''}
let TALK_AT = 0;
let TALK_REST = 0;
// 말 상자에 한 글자씩 보이고, 읽는 사람이 넘길 때까지 기다림
function talk(who, text, face = '') {
    TALK_WHO = who;
    TALK_TEXT = str(text, ' ');
${faces.length ? "    TALK_LOOK = TALK_FACES.indexOf(`${who} ${face}`);\n    if (TALK_LOOK == 0) { TALK_LOOK = TALK_FACES.indexOf(who); }\n" : ''}    TALK_AT = 0;
    TALK = 1;
    waitUntil(TALK != 1);
}
`,
        scene: (n, scene, faces) => talkScene(n, scene, faces),
    },
};

// (with faces the words are 340 wide: beside the face, or at the left when nobody is seen)
const talkScene = (n, scene, faces) => ({
    objects: [
        textBox(`talk${n}_text`, { name: '말', text: '', x: faces.length ? -42 : 0, y: -92, width: faces.length ? 340 : 424, height: 58, lineBreak: true, align: 'left', fontSize: 16, color: ink(look().panel), visible: false, scene }),
        textBox(`talk${n}_name`, { name: '말하는 사람', text: '', x: -206, y: -51, align: 'left', fontSize: 14, bold: true, color: ink(look().main), visible: false, scene }),
        ...(faces.length ? [sprite(`talk${n}_face`, { name: '말하는 얼굴', x: -178, y: -76, visible: false, scene, pictures: faces })] : []),
        sprite(`talk${n}_next`, { name: '다음 표시', x: 212, y: -120, visible: false, scene, pictures: [svgPicture(16, 12, `<path d="M2 2 h12 l-6 8 z" fill="${css(look().main)}"/>`)] }),
        sprite(`talk${n}_box`, { name: '말 상자', y: -88, visible: false, scene, sounds: [sfx('click')], pictures: [false, true, ...(faces.length ? ['face'] : [])].map((named) => svgPicture(464, 98, `<g transform="translate(0 12)">${plateSvg(464, 87, { tape: false, border: look().main })}</g>${named ? `<g transform="translate(${named === 'face' ? 108 : 10} 0)">${plateSvg(132, 34, { color: look().main })}</g>` : ''}`, { name: named === 'face' ? '얼굴 옆 이름' : named ? '이름 있음' : '이름 없음' })) }),
    ],
    source: `on(['start', 'scene'], 'talk${n}_text', function () {
    let held = 1;
    let shown = -1;
    TALK = 0;
    TALK_REST = 9;
    for (;;) {
        let press = key('space') || key('enter') || mouseDown();
        if (TALK == 1) {
            if (TALK_AT == 0) { ${faces.length ? 'setX(TALK_LOOK > 0 ? 46 : -42); ' : ''}show(); shown = -1; TALK_REST = 0; }
            let last = strlen(TALK_TEXT);
            if (TALK_AT < last) { TALK_AT = press && held == 0 && TALK_AT > 1 ? last : Math.min(last, TALK_AT + 32 / FPS); }
            else if (press && held == 0) { TALK = 0; }
            let upto = Math.max(1, Math.floor(TALK_AT));
            if (upto != shown) { shown = upto; write(substr(TALK_TEXT, 1, upto)); }
        }
        if (TALK == 0) { TALK_REST += 1; if (TALK_REST == 3) { hide(); } }
        held = press;
    }
});
on(['start', 'scene'], 'talk${n}_name', function () { for (;;) { if (TALK == 1 && TALK_AT < 2) { ${faces.length ? 'setX(TALK_LOOK > 0 ? -108 : -206); ' : ''}write(TALK_WHO == '' ? ' ' : TALK_WHO); show(); } if (TALK_REST == 3) { hide(); } } });
on(['start', 'scene'], 'talk${n}_box', function () { for (;;) { if (TALK == 1 && TALK_AT < 2) { costume(${faces.length ? "TALK_LOOK > 0 ? 3 : " : ''}TALK_WHO == '' ? 1 : 2); show(); } if (TALK_REST == 3) { hide(); } if (TALK_REST == 1) { sound('click'); } } });
on(['start', 'scene'], 'talk${n}_next', function () {
    let t = 0;
    for (;;) { t += 1; if (TALK == 1 && TALK_AT >= strlen(TALK_TEXT) && mod(t, FPS) < FPS * 0.6) { show(); } else { hide(); } }
});
${faces.length ? `on(['start', 'scene'], 'talk${n}_face', function () {
    for (;;) {
        if (TALK == 1 && TALK_AT < 2) { if (TALK_LOOK > 0) { costume(TALK_LOOK); show(); } else { hide(); } }
        if (TALK_REST == 3) { hide(); }
    }
});
` : ''}`,
});

/**
 * A new scene comes out of a colour (of the theme): a veil for each scene of a work that has several, clear within ten frames.
 * Not when the work starts; fade: false in work.mjs: none. The tests click through it, and pictures are taken without it (VEIL)
 */
export const VEIL = /^veil\d+_$/;
export function veils(work) {
    const scenes = work.scenes ?? [];
    if (scenes.length < 2 || work.asIs || work.fade === false) return { objects: [], source: '' };
    const objects = scenes.map((scene, i) => sprite(`veil${i + 1}_`, { name: '장면이 바뀔 때의 막', visible: false, scene, ...sheet(['막', look().veil]) }));
    return { objects, source: `let SCENE_VEIL = 0;
// 장면이 바뀌면 새 장면이 막 뒤에서 서서히 나타남 (처음 시작할 때는 없음)
on('scene', [${objects.map((o) => `'${o.id}'`).join(', ')}], function () {
    let thin = 15;
    if (SCENE_VEIL == 1) {
        effect('transparency', thin);
        show();
        while (thin < 100) { nextFrame(); thin += 510 / FPS; effect('transparency', Math.min(100, thin)); }
        hide();
    }
    SCENE_VEIL = 1;
});
` };
}

/** the pictures fly() asks for: things by their names, or pictures of the work's own */
function flyers(ast, objects, data) {
    const own = new Map(objects.flatMap((o) => (o?.kind === 'sprite' ? o.pictures : []).map((p) => [p.name, p]))), out = new Map();
    const take = (n, node) => {
        if (out.has(n)) return;
        const p = THING_NAMES.includes(n) ? thing(n, { size: 34, name: n }) : own.has(n) ? { ...own.get(n) } : null;
        if (!p) throw new Error(`${node?.loc ? `main.js:${node.loc.start.line} ` : ''}fly('${n}', …): 그런 그림이 없습니다. pic.thing 의 이름이나 작품에 있는 그림의 name 을 씁니다 (node tools/help.mjs pic.thing)`);
        out.set(n, p);
    };
    const texts = () => { const all = new Set(Object.values(data).flat().map(String)); visit(ast, (x) => { if (x.type === 'Literal' && typeof x.value === 'string') all.add(x.value); }); return all; };
    visit(ast, (n) => {
        if (n.type !== 'CallExpression' || n.callee.name !== 'fly' || !n.arguments.length) return;
        const a = n.arguments[0];
        if (a.type === 'Literal') take(String(a.value), a);
        else if (a.type === 'ConditionalExpression' && [a.consequent, a.alternate].every((x) => x.type === 'Literal')) { take(String(a.consequent.value), a); take(String(a.alternate.value), a); }
        else for (const t of texts()) if (THING_NAMES.includes(t) || own.has(t)) take(t, a);
    });
    return [...out.values()];
}

/** the music a work asks for: name in the code -> the sound. All it can be, for a name that is worked out */
function songsOf(ast, objects, data) {
    const own = new Map(objects.flatMap((o) => (o?.sounds ?? []).map((s) => [s.name, s]))), ready = readyNames().filter((n) => n.startsWith('bgm_')), out = new Map();
    const find = (n) => own.get(n) ?? (ready.includes('bgm_' + n) ? sfx('bgm_' + n) : readySound(n));
    const take = (n, node) => {
        if (n === '' || out.has(n)) return;
        const s = find(n);
        if (!s) throw new Error(`${node?.loc ? `main.js:${node.loc.start.line} ` : ''}bgm('${n}'): 그런 음악이 없습니다 (${ready.map((r) => r.slice(4)).join(' ')}, 또는 작품의 소리 이름)`);
        out.set(n, { ...s, name: n });
    };
    visit(ast, (n) => {
        if (n.type !== 'CallExpression' || n.callee.name !== 'bgm' || !n.arguments.length) return;
        const a = n.arguments[0];
        if (a.type === 'Literal') { take(String(a.value), a); return; }
        if (a.type === 'ConditionalExpression' && [a.consequent, a.alternate].every((x) => x.type === 'Literal')) { take(String(a.consequent.value), a); take(String(a.alternate.value), a); return; }
        // (worked out: every text of the code and the data that is the name of a song)
        const texts = new Set(Object.values(data).flat().map(String));
        visit(ast, (x) => { if (x.type === 'Literal' && typeof x.value === 'string') texts.add(x.value); });
        for (const t of texts) if (own.has(t) || ready.includes('bgm_' + t) || ready.includes(t)) take(t, a);
    });
    for (const o of objects) if (o?.music) take(o.music);
    return out;
}

/** the pictures of the people who talk: work.people = { 민수: { hair: 'spiky' } or a picture or { smile: picture, sad: picture } } */
function facesOf(people, asked) {
    const out = [];
    for (const [who, look] of Object.entries(people ?? {})) {
        const isPicture = (p) => p && typeof p === 'object' && (p.svg || p.file || p.rgba || p.buf);
        if (isPicture(look)) { out.push({ ...look, name: who }); continue; }
        const own = Object.entries(look ?? {}).filter(([, v]) => isPicture(v));
        if (own.length) { own.forEach(([face, p], i) => { if (!i) out.push({ ...p, name: who }); out.push({ ...p, name: `${who} ${face}` }); }); continue; }
        const { face = 'calm', ...rest } = look ?? {};
        for (const f of [null, ...FACES.filter((x) => asked.has(x))]) out.push(person({ size: 104, ...rest, view: 'bust', face: f ?? face, name: f ? `${who} ${f}` : who }));
    }
    return out;
}

/**
 * found: what scan() tells about a work's code. work: { objects, scenes, people }. -> { objects, source, data, names }: what has to be added
 */
export function extrasFor({ ast, own, scripts }, work, data = {}) {
    const first = work.scenes?.[0] ?? null;
    const sceneOf = new Map(work.objects.map((o) => [o?.id, o?.scene ?? first]));
    const where = Object.fromEntries(Object.keys(EXTRAS).map((k) => [k, new Set()]));
    for (const { ids, calls } of scripts) for (const id of ids) for (const n of calls) if (Object.hasOwn(EXTRAS, n) && !own.has(n)) where[n].add(sceneOf.get(id) ?? first);
    const out = { objects: [], source: '', data: {}, names: [], asides: [] };
    const add = (part) => { out.objects.push(...part.objects); out.source += part.source; };
    let faces = [];
    if (where.talk.size) {
        const asked = new Set(), unseen = new Set();
        let where = null;
        visit(ast, (n) => {
            if (n.type !== 'CallExpression' || n.callee.name !== 'talk') return;
            visit(n.arguments.slice(2), (x) => { if (x.type === 'Literal') asked.add(x.value); });
            const who = n.arguments[0]?.value;
            if (n.arguments[2] && who && !Object.hasOwn(work.people ?? {}, who)) { unseen.add(who); where ??= n; }
        });
        if (unseen.size) out.asides.push({ node: where, message: `talk 의 얼굴이 나오지 않는 사람: ${[...unseen].join(', ')} — work.mjs 에 people: { '${[...unseen][0]}': { hair: 'spiky', shirt: '#e63946' }, … } (pic.person 의 값들. 무대에 세운 사람과 같은 값으로)` });
        faces = facesOf(work.people, asked);
        if (faces.length) out.data.TALK_FACES = faces.map((p) => p.name);
    }
    if (where.talk.size || where.choose.size) out.source += 'let TALK = 0;\n';
    if (where.choose.size || where.ending.size) out.source += 'let CHOICE = 0;\n';
    // (popup before burst before the box: what comes first lies in front)
    out.ends = [...where.ending];
    const flying = where.fly.size ? flyers(ast, work.objects, data) : [];
    // what lies in front for a moment gives a click on to the objects of the work that can be clicked there
    const over = new Set(['popup', 'fly', 'burst', 'flash', 'banner'].flatMap((n) => [...where[n]])), able = pressable(ast), pressed = new Set([...able].filter((id) => sceneOf.has(id) && over.has(sceneOf.get(id)))), hand = [];
    const handing = new Set([...pressed].map((id) => sceneOf.get(id)));
    for (const name of ['keepApart', 'popup', 'fly', 'burst', 'flash', 'ending', 'banner', 'choose', 'talk']) {
        if (!where[name].size) continue;
        const { code } = PARTS[name];
        out.source += typeof code === 'function' ? code(faces) : code;
        [...where[name]].forEach((s, i) => { const part = PARTS[name].scene(i + 1, s, faces.map((p) => ({ ...p })), flying); add(part); if (handing.has(s) && !/ending|choose|talk|keepApart/.test(name)) hand.push(...part.objects.map((o) => o.id)); });
    }
    // (and the text on a button made of a picture and a text)
    const written = work.asIs ? new Map() : labels(work.objects.flat(Infinity), able, first);
    for (const [text, on] of written) { hand.push(text); pressed.add(on); }
    if (hand.length && !work.asIs) {
        out.through = { message: '앞의 것을 누름', ids: pressed };
        out.source += `// 앞에 떠 있는 효과나 글을 눌러도 그 아래의 것이 눌리게 함
on('objectClick', [${hand.map((id) => `'${id}'`).join(', ')}], function () { broadcast('${out.through.message}'); });\n`;
    }
    // (a tune that is played again and again by soundWait goes on over the next scene, and over itself when the scene begins anew)
    if (!work.asIs && !own.has('bgm')) {
        let tune = null, moves = false;
        visit(ast, (n) => { if (n.type !== 'CallExpression') return; if (n.callee.name === 'soundWait' && /^bgm_/.test(n.arguments[0]?.value ?? '')) tune ??= n; if (/^(scene|nextScene|prevScene)$/.test(n.callee.name ?? '')) moves = true; });
        if (tune && moves) out.asides.push({ node: tune, message: `soundWait('${tune.arguments[0].value}') 로 되풀이하는 음악은 장면이 바뀌어도 그 곡이 끝날 때까지 남아 다음 음악과 겹칩니다: bgm('${tune.arguments[0].value.slice(4)}') 한 번이면 저절로 되풀이하고, 장면이 끝나면 멈춥니다` });
    }
    const songs = own.has('bgm') ? new Map() : songsOf(ast, work.objects, data);
    if (songs.size) {
        out.source += `let BGM = '', BGM_NOW = '', BGM_AT = 0, BGM_LONG = 0, BGM_LEFT = 0;
// 배경 음악: 장면이 바뀌거나 다른 곡을 부를 때까지 되풀이됨 (기다리지 않음)
function bgm(name) { BGM = name; }
`;
        (work.scenes ?? [null]).forEach((scene, i) => {
            const id = `music${i + 1}_`;
            out.objects.unshift(sprite(id, { name: '배경 음악', visible: false, scene, sounds: [...songs.values()].map((s) => ({ ...s })) }));
            out.source += `on(['start', 'scene'], '${id}', function () {
    BGM = '';
    nextFrame();                                    // 이 장면의 코드가 바라는 곡을 말한 다음
    if (BGM != '' && BGM == BGM_NOW) {
        // 앞 장면의 곡이 그대로 이어짐: 남은 만큼 기다렸다가 되풀이
        BGM_LEFT = clamp(BGM_LONG - (dateHour() * 3600 + dateMin() * 60 + dateSec() - BGM_AT), 0.1, BGM_LONG);
        broadcast('배경 음악');
    }
    for (;;) {
        if (BGM != BGM_NOW) {
            stopOthers();
            BGM_NOW = BGM;
            BGM_LEFT = 0;
            if (BGM == '') { stopMusic(); } else { broadcast('배경 음악'); }
        }
    }
});
on('msg:배경 음악', '${id}', function () {
    if (BGM_LEFT > 0) { waitSec(BGM_LEFT); }
${[...songs.keys()].map((n) => `    if (BGM_NOW == '${n}') { BGM_LONG = soundLength('${n}'); }`).join('\n')}
    for (;;) {
        BGM_AT = dateHour() * 3600 + dateMin() * 60 + dateSec();
        music(BGM_NOW);
        waitSec(BGM_LONG);
    }
});
`;
        });
    }
    const fade = veils(work);
    out.objects.unshift(...fade.objects);
    out.source += fade.source;
    // scene('게임') from an object of 게임 itself: Entry begins the scripts of the objects behind it at once and its own a frame later,
    // so that they would read the values of the last game. The first object of the scene opens it instead: all begin in order
    if (!work.asIs) {
        const names = work.scenes ?? ['장면 1'], again = new Set();
        for (const { ids, bodies } of scripts) for (const id of ids) {
            const here = sceneOf.get(id) ?? names[0];
            for (const b of bodies) visit(b, (n) => { if (n.type === 'CallExpression' && n.callee.name === 'scene' && n.arguments[0]) visit(n.arguments[0], (x) => { if (x.type === 'Literal' && x.value === here) again.add(here); }); });
        }
        out.opener = {};
        if (again.size) names.forEach((scene, i) => {
            const id = fade.objects[i]?.id ?? `again${i + 1}_`;
            if (!fade.objects[i]) out.objects.unshift(sprite(id, { name: '장면을 다시 여는 것', visible: false, scene }));
            out.opener[scene] = id;
        });
    }
    out.names = [...out.source.matchAll(/^let (.*);$/gm)].flatMap((m) => m[1].split(',').map((x) => x.trim().split(/\s|=/)[0]));
    return out;
}
