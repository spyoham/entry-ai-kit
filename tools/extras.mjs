// Parts that need objects of their own: a work calls burst(...), popup(...), flash(...), talk(...), choose(...) or ending(...), and the
// objects and the code for them are put in front of the scenes where it is called.
// Part of the Entry AI kit. Made by spyoham.
import { visit } from './lower.mjs';
import { sprite, textBox, sfx, pic } from './kit.mjs';
import { svgPicture } from './svg.mjs';
import { buttonPictures, person } from './art.mjs';

/** the functions, as help.mjs shows them */
export const EXTRAS = {
    burst: ["burst(x, y, color = 'gold', count = 12)", '조각이 사방으로 튐. color: gold red blue green white purple smoke heart'],
    popup: ["popup(text, x, y, color = '#ffffff')", "글이 떠오르다가 사라짐 (popup('+10', x(), y()))"],
    flash: ["flash(color = 'white', strength = 60)", '화면이 번쩍임. color: white red black'],
    talk: ["talk(who, text, face = '')", "말 상자에 한 글자씩 나오고, 읽는 사람이 스페이스·엔터·클릭으로 넘길 때까지 기다림. who가 ''면 이름 없이. face: calm smile laugh sad angry surprised wink sleep worried (work.mjs 의 people 에 있는 사람일 때 얼굴 그림이 나옴)"],
    choose: ["choose(a, b, c = '', d = '')", '고를 것 2~4개를 보이고 고를 때까지 기다림 (클릭이나 숫자 키). 고른 번호는 CHOICE'],
    ending: ["ending(title, text = '', a = '다시 하기', b = '')", "끝 화면: 어두워지고 결과 판이 내려와 단추를 누를 때까지 기다림 (스페이스는 첫 단추). 그 다음에 scene('게임') 처럼 이어 감. 단추가 둘이면 누른 번호는 CHOICE"],
};
const FACES = ['calm', 'smile', 'laugh', 'sad', 'angry', 'surprised', 'wink', 'sleep', 'worried'];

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
    let lastX = 0, lastY = 0, ago = 99;
    for (;;) {
        ago += 1;
        while (FX_POPUP.length > 3) {
            let px = clamp(FX_POPUP[2], -200, 200);
            let py = clamp(FX_POPUP[3], -120, 105);
            // 방금 같은 자리에 뜬 글이 있으면 그 아래에
            if (ago < FPS / 5 && Math.abs(px - lastX) < 80 && Math.abs(py - lastY) < 20) { py = Math.max(lastY - 20, -125); }
            lastX = px;
            lastY = py;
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
    flash: {
        code: `let FX_FLASH = 0;
let FX_FLASH_COLOR = 'white';
// 화면이 번쩍임
function flash(color = 'white', strength = 60) { FX_FLASH_COLOR = color; FX_FLASH = strength; }
`,
        scene: (n, scene) => ({ objects: [sprite(`fx${n}_flash`, { name: '번쩍임', pictures: ['white', 'red', 'black'].map((c) => pic.rect(480, 270, { white: '#ffffff', red: '#ff2a3a', black: '#000000' }[c], { name: c })), visible: false, scene })], source: `on(['start', 'scene'], 'fx${n}_flash', function () {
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
    choose: {
        code: `let TALK_PICKS = ['1', '2', '3', '4'];
let TALK_COUNT = 0;
// 고를 것을 보이고 고를 때까지 기다림. 고른 번호는 CHOICE
function choose(a, b, c = '', d = '') {
    TALK_PICKS[1] = a;
    TALK_PICKS[2] = b;
    TALK_PICKS[3] = c;
    TALK_PICKS[4] = d;
    TALK_COUNT = d != '' ? 4 : c != '' ? 3 : 2;
    CHOICE = 0;
    TALK = 2;
    waitUntil(CHOICE > 0);
    TALK = 0;
}
`,
        scene: (n, scene) => ({
            objects: [
                textBox(`talk${n}_label`, { name: '고를 것의 글', text: '', fontSize: 15, bold: true, color: '#ffffff', visible: false, scene }),
                sprite(`talk${n}_pick`, { name: '고를 것', visible: false, scene, sounds: [sfx('select')], pictures: buttonPictures('', { width: 330, height: 34, color: '#3d5a98' }) }),
            ],
            source: `on(['start', 'scene'], ['talk${n}_label', 'talk${n}_pick'], function () { TALK = 0; for (let i = 1; i <= 4; i++) { cloneSelf(i); } });
on('clone', 'talk${n}_label', function (n) {
    let was = '';
    for (;;) {
        if (TALK == 2 && n <= TALK_COUNT) { if (was != TALK_PICKS[n]) { was = TALK_PICKS[n]; write(was); } goto(0, 109 - 38 * (n - 1)); show(); } else { hide(); }
    }
});
on('clone', 'talk${n}_pick', function (n) {
    let look = 1;
    for (;;) {
        if (TALK == 2 && n <= TALK_COUNT) {
            goto(0, 108 - 38 * (n - 1));
            show();
            let now = Math.abs(mouseX()) < 165 && Math.abs(mouseY() - y()) < 17 ? 2 : 1;
            if (now != look) { look = now; costume(look); }
        } else { hide(); }
    }
});
on('objectClick', ['talk${n}_label', 'talk${n}_pick'], function () { if (TALK == 2) { CHOICE = Math.round((109 - y()) / 38) + 1; } });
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
let END_ON = 0, END_NO = 0;
let END_Y = 0;
// 끝 화면: 어두워지고 결과 판이 내려옴. 단추를 누를 때까지 기다림. 누른 번호는 CHOICE
function ending(title, text = '', a = '다시 하기', b = '') {
    if (END_ON == 0) {                      // (이미 떠 있으면 함께 기다림)
        END_TITLE = title;
        END_TEXT = text;
        END_PICKS[1] = a;
        END_PICKS[2] = b;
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
                textBox(`end${n}_label`, { name: '끝 단추의 글', text: '', fontSize: 17, bold: true, color: '#ffffff', visible: false, scene }),
                sprite(`end${n}_pick`, { name: '끝 단추', visible: false, scene, sounds: [sfx('select')], pictures: buttonPictures('', { width: 128, height: 40, color: '#2a9d5c' }).slice(0, 2) }),
                textBox(`end${n}_text`, { name: '끝 글', text: '', width: 286, height: 72, lineBreak: true, fontSize: 18, bold: true, color: '#22263a', visible: false, scene }),
                textBox(`end${n}_title`, { name: '끝 제목', text: '', fontSize: 26, bold: true, color: '#ffffff', visible: false, scene }),
                sprite(`end${n}_box`, { name: '끝 판', visible: false, scene, pictures: [svgPicture(328, 196, `<g filter="url(#shadow)"><rect x="6" y="4" width="316" height="182" rx="16" fill="#fffdf5"/></g>
<path d="M6 52 V20 a16 16 0 0 1 16 -16 H306 a16 16 0 0 1 16 16 V52 z" fill="#4f80ff"/><path d="M6 52 V20 a16 16 0 0 1 16 -16 H306 a16 16 0 0 1 16 16 V52 z" fill="url(#top)"/>
<rect x="6" y="4" width="316" height="182" rx="16" fill="none" stroke="#24408f" stroke-width="2.6"/>`, { name: 'ending' })] }),
                sprite(`end${n}_shade`, { name: '어두운 막', visible: false, scene, pictures: [pic.rect(480, 270, '#0b0f22', { name: 'shade' })] }),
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
            goto(0, 7 - (3 - rows) * 11 + END_Y);           // 글이 한두 줄이면 가운데로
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
        textBox(`talk${n}_text`, { name: '말', text: '', x: faces.length ? -42 : 0, y: -92, width: faces.length ? 340 : 424, height: 58, lineBreak: true, align: 'left', fontSize: 16, color: '#22263a', visible: false, scene }),
        textBox(`talk${n}_name`, { name: '말하는 사람', text: '', x: -206, y: -51, align: 'left', fontSize: 14, bold: true, color: '#ffffff', visible: false, scene }),
        ...(faces.length ? [sprite(`talk${n}_face`, { name: '말하는 얼굴', x: -178, y: -76, visible: false, scene, pictures: faces })] : []),
        sprite(`talk${n}_next`, { name: '다음 표시', x: 212, y: -120, visible: false, scene, pictures: [svgPicture(16, 12, '<path d="M2 2 h12 l-6 8 z" fill="#4f80ff"/>')] }),
        sprite(`talk${n}_box`, { name: '말 상자', y: -88, visible: false, scene, sounds: [sfx('click')], pictures: [false, true, ...(faces.length ? ['face'] : [])].map((named) => svgPicture(464, 98, `<g filter="url(#shadow)"><rect x="4" y="14" width="456" height="78" rx="12" fill="#fdfdff"/></g><rect x="4" y="14" width="456" height="78" rx="12" fill="none" stroke="#3d5a98" stroke-width="2.4"/>${named ? `<rect x="${named === 'face' ? 112 : 14}" y="2" width="124" height="25" rx="9" fill="#3d5a98"/>` : ''}`, { name: named === 'face' ? '얼굴 옆 이름' : named ? '이름 있음' : '이름 없음' })) }),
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
export function extrasFor({ ast, own, scripts }, work) {
    const first = work.scenes?.[0] ?? null;
    const sceneOf = new Map(work.objects.map((o) => [o?.id, o?.scene ?? first]));
    const where = Object.fromEntries(Object.keys(PARTS).map((k) => [k, new Set()]));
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
    for (const name of ['popup', 'burst', 'flash', 'ending', 'choose', 'talk']) {
        if (!where[name].size) continue;
        const { code } = PARTS[name];
        out.source += typeof code === 'function' ? code(faces) : code;
        [...where[name]].forEach((s, i) => add(PARTS[name].scene(i + 1, s, faces.map((p) => ({ ...p })))));
    }
    out.names = [...out.source.matchAll(/^let (.*);$/gm)].flatMap((m) => m[1].split(',').map((x) => x.trim().split(/\s|=/)[0]));
    return out;
}
