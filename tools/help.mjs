// Looks a name or a word up: built-in functions, the parts, what work.mjs and test.mjs have, and the docs.
//   node tools/help.mjs jump        (or 충돌, tile, 3d, sfx ...; several words: all of them)
//   node tools/help.mjs             (the list of everything, one line each)
//   --more: every section of the docs that has the words, whole
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import { checkCredit, ROOT } from './credit.mjs';
import { BUILTINS } from './builtins.mjs';
import { partIndex } from './parts.mjs';
import { EXTRAS } from './extras.mjs';
import { SHAPES, NAMES } from './blocks.mjs';
import { THEMES } from './theme.mjs';
import { KINDS } from './scenery.mjs';
import { THING_NAMES, MOVING } from './things.mjs';
import { ANIMALS } from './animals.mjs';
import { AIRS } from './screens.mjs';

checkCredit({ quiet: true });
const more = process.argv.includes('--more');
const words = process.argv.slice(2).filter((w) => w !== '--more').map((w) => w.toLowerCase());
// (말상자 finds 말 상자)
const hit = (...texts) => words.every((w) => texts.some((t) => { const s = String(t ?? '').toLowerCase(); return s.includes(w) || s.replace(/\s+/g, '').includes(w); }));

// what people call the things of work.mjs: found by these words, and told first
const ALSO = { textBox: '글상자 글 글씨 설명 이름표', button: '단추 버튼', slider: '밀대 슬라이더 조절', row: '나란히 줄', graph: '그래프 차트', title: '제목 시작화면 타이틀', hud: '점수판 점수 목숨 체력 표시', ambient: '눈 비 떠다니는 분위기', theme: '주제 테마 모습', sprite: '오브젝트 스프라이트',
    'pic.scene': '배경 하늘', 'pic.thing': '물건 아이템', 'pic.animal': '동물', 'pic.person': '사람 인물 얼굴', 'pic.svg': '그림 직접', 'pic.panel': '판 패널', 'pic.text': '큰글자' };
const all = [];
for (const [name, b] of Object.entries(BUILTINS)) all.push({ group: '내장 함수', name, line: `${name}(${b.params})`, about: b.what + (b.kind === 'c' ? '' : b.kind === 'b' ? ' [조건]' : ' [값]') });
for (const [name, p] of partIndex()) if (p.kind === 'function' && !/^((solid|put|near|corner|clip|paint|setup|limb|point)3|tileTry|tileStep|fpEdge|fpWall|fpWalls|landPass|landRow|landBehind|landPoints|landTree)$/.test(name)) all.push({ group: `부품 ${p.file.replace('.js', '')} (부르기만 하면 들어감)`, name, line: `${name}(${p.params.join(', ')})`, about: p.about });
for (const [name, [line, about]] of Object.entries(EXTRAS)) all.push({ group: '효과와 말 상자 (부르기만 하면 들어감)', name, line, about });
const list = path.join(ROOT, 'tools/sfx/list.json');
if (fs.existsSync(list)) for (const [name, [seconds, about]] of Object.entries(JSON.parse(fs.readFileSync(list, 'utf8')))) all.push({ group: "소리 (main.js 에 적기만 하면 들어감)", name, line: `sound('${name}')`, about: `${about}, ${seconds}초` });
// what kit.mjs, model.mjs and run.mjs offer: the name of the function and the comment over it
const exported = (file, group, pattern, skip = /^_/) => {
    const lines = fs.readFileSync(path.join(ROOT, 'tools', file), 'utf8').split(/\r?\n/);
    lines.forEach((l, i) => {
        const m = (/\{$/.test(l) || /=>/.test(l) ? l : l + ' ' + (lines[i + 1] ?? '').trim()).match(pattern);      // (a head may take two lines)
        if (!m || skip.test(m[1])) return;
        const about = [];
        for (let k = i - 1; k >= 0 && /^\s*(\/\*\*|\*|\/\/)/.test(lines[k]); k--) about.unshift(lines[k].replace(/^\s*(\/\*\*|\*\/|\*|\/\/)\s?/, '').replace(/\*\/\s*$/, '').trim());
        all.push({ group, name: m[1], also: ALSO[(group.includes('pic.') ? 'pic.' : '') + m[1]], line: `${m[1]}(${m[2]})`.replace(/\s*=>.*$/, ''), about: about.filter(Boolean).join(' ') });
    });
};
exported('kit.mjs', 'work.mjs (tools/kit.mjs)', /^export (?:async )?function (\w+)\((.*?)\) \{/, /^(encodePng|pngSize)$/);
exported('kit.mjs', '그림: pic.… (work.mjs)', /^ {4}(\w+): \((.*?)\) => /);
for (const f of ['screens.mjs', 'theme.mjs', 'letters.mjs', 'rooms.mjs', 'land.mjs']) exported(f, 'work.mjs (tools/kit.mjs)', /^export (?:async )?function (\w+)\((.*?)\) \{/);
exported('views.mjs', '3D 모델을 그림으로 (work.mjs)', /^export (?:function|const) (views|noise3)(?: = )?\((.*?)\) (?:=> |\{)/);
exported('model.mjs', '3D 모델: model.… (work.mjs의 models)', /^const (box|lathe|cylinder|cone|sphere|dome|capsule|torus|tube|pyramid|wedge|stairs|plane|prism|join|actor|tree|rock|house|car) = \((.*?)\) =>/);
exported('model.mjs', '3D 모델의 메서드', /^ {4}(at|turn|scale|paint|glow|skin|rough|shine)\((.*?)\) \{/);
exported('run.mjs', '시험: t.… (test.mjs)', /^ {4}(\w+)\((.*?)\) \{/, /^(constructor|begin|summary|look|back|play|if|for|_)/);
exported('steps.js', '시험: t.… (test.mjs)', /^ {4}(\w+)\((.*?)\) \{/, /^(if|for|_)/);
// the blocks of Entry that have no name here: block('type', …), with what each place takes
const BY_WORDS = /^(_if|if_else|repeat_|stop_repeat|continue_repeat|wait_|boolean_|calc_|combine_something|get_(variable|table_fields|pictures|sounds)|(set|change)_variable|.*_list$|.*_func_|when_(run|some|object_click|message|scene|clone)|mouse_click|(number|angle|color|text)$|True|False)/;
if (words.length) for (const [type, s] of Object.entries(SHAPES)) {
    if (NAMES.has(type) || BY_WORDS.test(type)) continue;
    const say = { v: '값', c: '조건', V: '변수', L: '리스트', M: '신호', S: '장면', T: '테이블', O: '오브젝트', N: '소리' }, places = [...s.places].map((k, i) => [k, s.choices[i]]).filter(([k]) => k !== '-');
    const told = places.map(([k, c], i) => (c ? `자리 ${i + 1}: ${c.slice(0, 14).map((o) => `'${o[1]}' ${o[0]}`).join(', ')}${c.length > 14 ? ' …' : ''}` : '')).filter(Boolean).join(' · ');
    all.push({ group: '이름 없는 블록 (docs/10)', name: type, line: s.kind === 'h' ? `on('block:${type}', …)` : `block('${type}'${places.map(([k, c]) => ', ' + (say[k] ?? (c ? `'${c[0][1]}'` : '글자'))).join('')})`, about: s.text.replace(/%(\d+)/g, '□') + (told ? ' [' + told + ']' : '') });
}

// the names of the ready drawings and of the looks
for (const [name, names, about] of [['theme', Object.keys(THEMES), '주제의 이름'], ['pic.thing', THING_NAMES, `그림의 이름. 둘째 그림 { step: 2 } 이 있는 것: ${MOVING.join(' ')}`], ['pic.animal', ANIMALS, '동물의 이름'], ['pic.scene', KINDS, '배경의 이름'], ['ambient', AIRS, '떠다니는 것의 이름']]) all.push({ group: '이름 (work.mjs)', name, line: `${name}: ${names.join(' ')}`, about });

const called = (x) => !!x.also && words.every((w) => x.also.split(' ').some((a) => a === w || (w.length > 1 && (a.startsWith(w) || w.startsWith(a) && a.length > 1))));
let found = words.length ? all.filter((x) => hit(x.name, x.about, x.group) || called(x)) : all;
// the name of something: that, and what is named like it (not every text with these letters in it)
const exact = words.length === 1 && found.some((x) => x.name.toLowerCase() === words[0]);
const own = (words[0] ?? '').replace(/[^\w가-힣]/g, '\\$&'), like = exact && new RegExp(`((^|[_.])${own}|${own[0].toUpperCase() + own.slice(1)})(?![a-z])`);
if (exact && !more) found = found.filter((x) => x.name.toLowerCase() === words[0] || (words[0].length > 3 && !x.group.startsWith('이름 없는') && like.test(x.name)));
// several names at once (ask answer timer): each of them
const each = words.length > 1 && !found.length ? words.map((w) => [w, all.filter((x) => x.name.toLowerCase() === w)]).filter(([, l]) => l.length) : [];
if (each.length) {
    for (const [, l] of each) for (const x of l) console.log(`${x.line}${x.about ? '  — ' + x.about : ''}`);
    const none = words.filter((w) => !each.some(([n]) => n === w));
    if (none.length) console.log(`(이름이 아닌 것: ${none.join(', ')} — 하나씩 찾아봅니다)`);
    process.exit(0);
}
let group = '';
for (const x of found.sort((a, b) => (words.length ? (b.name.toLowerCase() === words[0]) - (a.name.toLowerCase() === words[0]) || called(b) - called(a) : 0)).slice(0, words.length && !more ? 24 : Infinity)) {
    if (x.group !== group) console.log((group ? '\n' : '') + '## ' + (group = x.group));
    console.log(`${x.line}${x.about ? '  — ' + x.about : ''}`);
}
// sections of the docs that have the words
if (words.length) {
    const sections = [];
    for (const f of fs.readdirSync(path.join(ROOT, 'docs')).filter((f) => f.endsWith('.md')).sort()) {
        const text = fs.readFileSync(path.join(ROOT, 'docs', f), 'utf8').replace(/\r\n/g, '\n');
        for (const s of text.split(/^(?=##? )/m)) if (hit(s)) sections.push({ f, title: s.split('\n')[0], s: s.trim(), head: hit(s.split('\n')[0]) });
    }
    const uses = (s) => s.s.split(new RegExp(`(?<![\\w.])${words[0]}\\(`, 'i')).length;
    sections.sort((a, b) => b.head - a.head || (exact ? uses(b) - uses(a) : 0));
    if (sections.length) console.log('\n## 문서');
    // a name: only what is said of it (the lines and the pieces of code with it), from the two places that say most
    const named = exact && !more, own = new RegExp(`(?<![\\w$])${words[0].replace(/[^\w가-힣]/g, '\\$&')}(?![\\w$])`, 'i');
    const about = (s) => s.split(/^(```[\s\S]*?^```)$/m).flatMap((p) => (p.startsWith('```') ? (own.test(p) && p.length < 900 ? [p] : p.split('\n').filter((l) => own.test(l))) : p.split('\n').filter((l) => own.test(l) && !/^#/.test(l)))).join('\n');
    // functions found: one section is enough
    const shown = more ? sections.length : named ? 2 : found.length > 3 ? 1 : 2;
    let left = 1500;
    for (const x of sections.slice(0, shown)) {
        if (named) { const s = about(x.s); if (s && left > 200) console.log(`[docs/${x.f} ${x.title.replace(/^#+ /, '')}]\n${s.length > left ? s.slice(0, left) + ' …' : s}`); left -= s.length; continue; }
        console.log(`[docs/${x.f}]\n${!more && x.s.length > (x.f.startsWith('09') ? 4000 : 1800) ? x.s.slice(0, 1800) + '\n… (--more 로 모두)' : x.s}\n`);
    }
    if (sections.length > shown) console.log(`(더 있는 곳 ${sections.length - shown}: --more)`);
    if (!found.length && !sections.length) console.log(`"${words.join(' ')}" 을 찾지 못했습니다. 만드는 법이 있는 것: ${[...fs.readFileSync(path.join(ROOT, 'docs/09-만드는-법.md'), 'utf8').matchAll(/^## ([^:]+)/gm)].map((m) => m[1]).join(', ')}, 갈래, 3d, 느림`);
}
