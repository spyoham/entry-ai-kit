// The first time a work passes its check it is a draft. What a draft usually still lacks, found in its code, is told once, with
// the round of work that makes a good work of it. Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import { acorn } from './need.mjs';
import { visit } from './lower.mjs';
import { passes } from './history.mjs';

const FEW = 14;
const EFFECTS = ['burst', 'popup', 'flash', 'fly', 'bop', 'shake', 'hopUp', 'popIn', 'popOut', 'camShake'];
/** built: what buildWork gave -> what the work lacks: ['main.js:41 …', …], what matters most first */
export function lacks({ work, dir, themed }) {
    const calls = [], names = new Set(), globals = new Set(), counts = new Map();      // counts: what goes down by itself -> in seconds?
    for (const f of work.sources ?? ['main.js']) {
        const src = fs.readFileSync(path.join(dir, f), 'utf8');
        const ast = acorn.parse(src, { ecmaVersion: 2022, sourceType: 'script', locations: true });
        for (const st of ast.body) if (st.type === 'VariableDeclaration') for (const d of st.declarations) globals.add(d.id.name);
        visit(ast, (n) => {
            const down = n.type === 'AssignmentExpression' && n.left.type === 'Identifier' ? (n.operator === '-=' ? src.slice(n.right.start, n.right.end) : n.operator === '=' ? new RegExp(`\\b${n.left.name.replace(/\$/g, '\\$')} - (1(?: / FPS)?)\\b`).exec(src.slice(n.right.start, n.right.end))?.[1] : null) : n.type === 'UpdateExpression' && n.operator === '--' ? '1' : null;
            if (down === '1' || /^1 ?\/ ?FPS$/.test(down ?? '')) counts.set((n.left ?? n.argument).name, counts.get((n.left ?? n.argument).name) || down !== '1');
            if (n.type === 'Identifier') names.add(n.name);
            if (n.type === 'CallExpression' && n.callee.type === 'Identifier') calls.push({ name: n.callee.name, at: `${f}:${n.loc.start.line}`, n });
        });
    }
    const of = (...list) => calls.filter((c) => list.includes(c.name)), ends = of('ending'), out = [];
    const named = (re) => [...names].some((n) => re.test(n));
    if (ends.length) {
        // a level that is only faster
        for (const c of of('banner', 'popup')) {
            const texts = [];
            visit(c.n, (n) => { if (n.type === 'Literal' && typeof n.value === 'string') texts.push(n.value); if (n.type === 'TemplateElement') texts.push(n.value.cooked); });
            const only = texts.find((t) => /(빨라|빠르|어려워|많아|짧아|몰려|세져|늘어)/.test(t) && t.length < 18);
            if (only) { out.push(`${c.at} '${only.trim()}': 빨라지거나 많아지기만 하는 단계는 새것이 아닙니다. 다르게 움직이는 적, 5초 쓰는 물건, 힘 막대가 있는 보스 가운데 하나를 (help.mjs 새것, help.mjs 보스)`); break; }
        }
        // a game against time or with lives: what makes it worth playing twice
        const time = [...counts].some(([n, sec]) => sec && globals.has(n)), lives = named(/^(lives|life|hearts|목숨|생명)$/i);
        if ((time || lives) && !of('banner').length && !named(/level|stage|wave|round|단계|스테이지/i)) out.push("처음부터 끝까지 똑같음: 15~20초마다 새것 하나씩, 나올 때 banner('2단계', '…') (help.mjs 새것)");
        if (time && ![...counts.keys()].some((n) => globals.has(n) && !/^(left|time|sec|remain|lives|life|hearts|hp|ammo|fuel)|time$|left$|남은|시간|목숨|체력/i.test(n))) out.push("잠깐 세지는 물건이 없음: 5초 동안 쓰는 것 하나 (자석·방패·느린 시간·두 배 점수: boost = 5; 매 프레임 boost = Math.max(0, boost - 1 / FPS), 도는 동안 눈에 보이게)");
        if (time && named(/score|point|money|coin|점수|돈/i) && !named(/combo|streak|chain|연속|콤보/i)) out.push('잇따라 잘해도 똑같이 받음: combo 를 세어 받는 것에 곱하고(최대 5배) 틀리면 0으로, 지금 몇 번째인지 보이게');
        if (!of('bgm').length) out.push("노는 동안 음악이 없음: 게임 장면의 on('scene', …) 에 bgm('adventure') 한 줄 (happy calm cute adventure tense battle space spooky retro)");
        if (named(/score|point|점수/i) && !named(/best|record|high|최고|기록/i)) out.push("최고 기록이 없음: best = Math.max(best, score), 제목에는 title(…, { best: 'best', unit: '점' })");
        if (ends.every((c) => c.n.arguments.length < 5)) out.push('얼마나 잘했는지가 안 보임: ending(제목, 결과, 단추, 단추, 별 0~3)');
        if ((work.scenes?.length ?? 1) < 2) out.push("제목 장면이 없음: scenes: ['제목', '게임'] 과 title('…', { help, heroes, music })");
        if (!of(...EFFECTS).length) out.push('일어난 일이 눈에 안 띔: 얻거나 맞을 때 burst(x(), y()) popup(\'+10\', x(), y()), 누른 것은 bop(), 주고받는 것은 fly(…)');
    }
    // a tool, a simulation, a lesson: what a person can change or press, besides the start button and what goes on by itself
    if (!ends.length && !of('talk', 'choose', 'ask').length) {
        const does = new Set(work.objects.flat(Infinity).filter((o) => /^\/\/ 밀대: /m.test(o?.source ?? '')).map((o) => o.id));
        for (const c of of('on')) { const [event, who] = c.n.arguments, name = event?.value ?? ''; if (/^(key:|click$)/.test(name)) does.add(name); if (name === 'objectClick') for (const id of who?.type === 'ArrayExpression' ? who.elements.map((e) => e?.value) : [who?.value ?? c.at]) does.add(id); }
        for (const c of of('key', 'mouseDown', 'drag')) does.add(c.name + (c.n.arguments[0]?.value ?? ''));
        if (does.size < 3) out.push(`해 볼 것이 ${does.size ? `${does.size}가지뿐임` : '없음 (보기만 함)'}: 바꾸면 결과가 달라지는 것을 두세 가지 (slider 로 빠르기·양·온도, button 으로 켜고 끄기·처음으로), 재는 값이 있으면 graph`);
    }
    if (!ends.length && !of('talk', 'choose', 'ask').length) {
        // the words that explain stay as they are, whatever happens (a line about the keys may)
        const long = work.objects.flat(Infinity).filter((o) => o?.kind === 'textBox' && !/^title_|help|guide|hint|tip|안내|도움|조작/i.test(o.id) && !/누르|눌러|클릭|방향키|키로|끌어/.test(o.text) && String(o.text).trim().length >= 26), says = [];
        for (const c of of('write')) visit(c.n.arguments, (n) => { if (n.type === 'Literal' && typeof n.value === 'string') says.push(n.value); if (n.type === 'TemplateElement') says.push(n.value.cooked); });
        if (long.length && !says.some((t) => t.length >= 9)) out.push(`설명 '${long[0].id}' 이(가) 늘 같은 글임: 바꾸거나 일이 일어날 때마다 지금 무엇이 왜 일어나는지 한 문장씩 write('…')`);
        const front = work.objects.flat(Infinity).some((o) => o?.id === 'title_back');
        if (front && !of(...EFFECTS, 'costume', 'nextCostume', 'effect', 'addEffect', 'setSize', 'changeSize', 'stretchTo').length) out.push("무슨 일이 일어나도 모습이 그대로임: 단계마다 다른 그림으로 (pictures 여럿과 costume), 커지고 작아지고 빛나게 (bop, effect), 일어난 곳에 burst(…) popup('…')");
        if ((front || long.length || work.objects.flat(Infinity).some((o) => o?.pictures?.[0]?.name === 'graph')) && !of('sound', 'soundWait').some((c) => !/^(click|select)$/.test(c.n.arguments[0]?.value ?? ''))) out.push("일어나는 일에 소리가 없음: 큰 변화에 sound('explosion') 'bell' 'splash' …, 눈에 띄게 burst(…) shake() popup(…)");
    }
    // a story: many lines, and nothing that changes with them
    if (of('talk').length >= 6) {
        const spoken = of('talk'), songs = new Set(of('bgm').map((c) => c.n.arguments[0]?.value).filter(Boolean)), places = new Set(work.objects.flat(Infinity).filter((o) => o?.id !== 'title_back').flatMap((o) => (o?.pictures ?? []).filter((p) => p.place).map((p) => p.name)));
        if (!of('choose').length) out.push("고를 것이 없음: choose('…', '…') 뒤 CHOICE 로 이야기가 갈라지고 끝이 달라지게");
        if (spoken.filter((c) => c.n.arguments.length > 2).length < spoken.length / 3) out.push("표정이 바뀌지 않음: talk('민수', '…', 'surprised') 처럼 셋째에 표정, 얼굴은 work.mjs 의 people");
        if (places.size < 2) out.push('배경이 하나뿐임: 자리가 바뀌면 배경도(pic.scene 두세 가지, 장면이나 모양을 나눠)');
        if (songs.size < 2) out.push("분위기가 바뀌어도 음악이 같음: 긴장하면 bgm('tense'), 끝에는 bgm('happy')");
    }
    if (!themed) out.push("한 벌의 모습이 아님: work.mjs 첫 줄에 theme('…')");
    return out;
}

const KEY_WORDS = { left: ['←', /[←→↔⬅➡]|방향키|화살표|좌우|왼쪽|arrow/i], right: ['→', /[←→↔⬅➡]|방향키|화살표|좌우|오른쪽|arrow/i], up: ['↑', /[↑↓↕⬆⬇]|방향키|화살표|상하|위아래|위(쪽)? ?(:|키|버튼)|arrow/i], down: ['↓', /[↑↓↕⬆⬇]|방향키|화살표|상하|아래|arrow/i],
    space: ['스페이스', /스페이스|space|띄어쓰기/i], enter: ['엔터', /엔터|enter/i], shift: ['시프트', /시프트|shift/i], ctrl: ['컨트롤', /컨트롤|ctrl|control/i], esc: ['Esc', /esc|이스케이프/i], tab: ['탭', /탭|tab/i], backspace: ['백스페이스', /백스페이스|backspace|지우기/i], mouse: ['클릭', /클릭|마우스|누르|눌러|누른|눌렀|드래그|끌|터치|click/i] };
const keyWord = (k) => KEY_WORDS[k] ?? [k.toUpperCase(), /^\d$/.test(k) ? new RegExp(`(^|\\D)${k}(\\D|$)|숫자`) : /^[a-z]$/.test(k) ? new RegExp(`(^|[^A-Za-z])${k}([^A-Za-z]|$)|\\b[A-Z]{0,4}${k.toUpperCase()}[A-Z]{0,4}\\b`, 'i') : /./];
/** the keys a work takes and never tells the player about */
export function untold({ work, dir }) {
    if (work.asIs) return [];
    const says = [], groups = [];
    const parse = (file, sourceType) => { const src = fs.readFileSync(path.join(dir, file), 'utf8'); return acorn.parse(src, { ecmaVersion: 2022, sourceType, locations: true }); };
    const words = (n) => { if (n.type === 'Literal' && typeof n.value === 'string') says.push(n.value); if (n.type === 'TemplateElement') says.push(n.value.cooked ?? ''); };
    try { visit(parse('work.mjs', 'module'), words); } catch { return []; }
    for (const f of work.sources ?? ['main.js']) visit(parse(f, 'script'), (n) => {
        const name = n.type === 'CallExpression' ? n.callee.name : '', first = n.arguments?.[0]?.value;
        if (name === 'on' && typeof first === 'string' && first.startsWith('key:')) groups.push({ keys: [first.slice(4)], at: `${f}:${n.loc.start.line}` });
        else if (name === 'key' && typeof first === 'string') groups.push({ keys: [first], at: `${f}:${n.loc.start.line}` });
        // (key('space') || mouseDown(): either of them)
        else if (n.type === 'LogicalExpression' && n.operator === '||') { const keys = []; (function each(x) { if (x.type === 'LogicalExpression') { each(x.left); each(x.right); } else if (x.type === 'CallExpression') { if (x.callee.name === 'key' && typeof x.arguments[0]?.value === 'string') keys.push(x.arguments[0].value); if (x.callee.name === 'mouseDown') keys.push('mouse'); } })(n); if (keys.length > 1) groups.push({ keys }); }
        // (the names of keys in the code are no words for the player)
        else if (!/^(on|key|sound|soundWait|costume|bgm|scene|broadcast|cloneSelf|cloneOf|x|y|touching)$/.test(name)) for (const x of [].concat(n.arguments ?? [], n.right ?? [], n.init ?? [], n.consequent ?? [], n.alternate ?? [], n.elements ?? [])) if (x) words(x), x.type === 'TemplateLiteral' && x.quasis.forEach(words);
    });
    const text = says.join('\n'), told = (k) => keyWord(k)[1].test(text), fine = new Set(groups.filter((g) => g.keys.some(told)).flatMap((g) => g.keys));
    const missing = new Map();
    for (const g of groups) if (g.at) for (const k of g.keys) if (!fine.has(k) && !missing.has(k)) missing.set(k, g.at);
    return missing.size ? [`어느 키를 누르는지 작품 안에 적혀 있지 않음: ${[...missing].slice(0, 6).map(([k, at]) => `${keyWord(k)[0]} (${at})`).join(', ')} — title 의 help 나 노는 화면의 글에 '${keyWord([...missing.keys()][0])[0]}: …' 처럼`] : [];
}

/**
 * What the check says after the first pass of a work, and once more when hardly anything has changed since then and something is still lacking; or null.
 * before: how many states of it had passed until now, changed: how many lines are not as in the first of them
 */
export function draftNote(built, before, picture, changed = Infinity) {
    if (built.work.asIs || before > 1 || (before === 1 && changed >= FEW)) return null;
    if (before) {
        const still = lacks(built).slice(0, 5);
        if (!still.length) return null;
        const list = [...still, "위의 '볼 것', 그림에서 본 흠, 보고에 '남은 문제'나 '더하면 좋을 것'으로 적게 될 것"];
        return `아직 초안과 거의 같습니다 (처음 통과한 뒤 ${changed}줄 바뀜). 다음을 edit 하나로 지금 하고 끝냅니다:\n${list.map((t) => '  - ' + t).join('\n')}`;
    }
    const list = [`${picture ? '위의 그림을 열어 봄' : '그림을 봄'}: 겹친 것, 잘린 글, 빈 구석, 너무 작은 것`, ...lacks(built).slice(0, 5), '보고에 "남은 문제"나 "더하면 좋을 것"으로 적게 될 것 가운데 스스로 할 수 있는 것은 지금 함'];
    return `이제 초안입니다. 끝내기 전에 한 번 더 손봅니다 (다음 edit 하나에 모두, 위의 '볼 것'도):\n${list.map((t) => '  - ' + t).join('\n')}`;
}
/** is the work still as it was when it passed for the first time, or nearly so with something lacking? */
export const stillDraft = (built) => { const p = passes(built.dir); return p.now && (p.count === 1 || (p.count === 2 && p.changed < FEW && lacks(built).length > 0)); };
