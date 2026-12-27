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

checkCredit({ quiet: true });
const more = process.argv.includes('--more');
const words = process.argv.slice(2).filter((w) => w !== '--more').map((w) => w.toLowerCase());
const hit = (...texts) => words.every((w) => texts.some((t) => String(t ?? '').toLowerCase().includes(w)));

const all = [];
for (const [name, b] of Object.entries(BUILTINS)) all.push({ group: '내장 함수', name, line: `${name}(${b.params})`, about: b.what + (b.kind === 'c' ? '' : b.kind === 'b' ? ' [조건]' : ' [값]') });
for (const [name, p] of partIndex()) if (p.kind === 'function' && !/^(solid|put|near|corner|clip|paint|setup|limb|point)3$/.test(name)) all.push({ group: `부품 ${p.file.replace('.js', '')} (부르기만 하면 들어감)`, name, line: `${name}(${p.params.join(', ')})`, about: p.about });
const list = path.join(ROOT, 'tools/sfx/list.json');
if (fs.existsSync(list)) for (const [name, [seconds, about]] of Object.entries(JSON.parse(fs.readFileSync(list, 'utf8')))) all.push({ group: "소리 (work.mjs: sounds: [sfx('이름')], main.js: sound('이름'))", name, line: `sfx('${name}')`, about: `${about}, ${seconds}초` });
// what kit.mjs, model.mjs and run.mjs offer: the name of the function and the comment over it
const exported = (file, group, pattern, skip = /^_/) => {
    const lines = fs.readFileSync(path.join(ROOT, 'tools', file), 'utf8').split(/\r?\n/);
    lines.forEach((l, i) => {
        const m = (/\{$/.test(l) || /=>/.test(l) ? l : l + ' ' + (lines[i + 1] ?? '').trim()).match(pattern);      // (a head may take two lines)
        if (!m || skip.test(m[1])) return;
        const about = [];
        for (let k = i - 1; k >= 0 && /^\s*(\/\*\*|\*|\/\/)/.test(lines[k]); k--) about.unshift(lines[k].replace(/^\s*(\/\*\*|\*\/|\*|\/\/)\s?/, '').replace(/\*\/\s*$/, '').trim());
        all.push({ group, name: m[1], line: `${m[1]}(${m[2]})`.replace(/\s*=>.*$/, ''), about: about.filter(Boolean).join(' ') });
    });
};
exported('kit.mjs', 'work.mjs (tools/kit.mjs)', /^export (?:async )?function (\w+)\((.*?)\) \{/, /^(encodePng|pngSize)$/);
exported('kit.mjs', '그림: pic.… (work.mjs)', /^ {4}(\w+): \((.*?)\) => /);
exported('views.mjs', '3D 모델을 그림으로 (work.mjs)', /^export (?:function|const) (views|noise3)(?: = )?\((.*?)\) (?:=> |\{)/);
exported('model.mjs', '3D 모델: model.… (work.mjs의 models)', /^const (box|lathe|cylinder|cone|sphere|plane|prism|join|actor|tree|rock|house|car) = \((.*?)\) =>/);
exported('model.mjs', '3D 모델의 메서드', /^ {4}(at|turn|scale|paint|glow|skin|rough|shine)\((.*?)\) \{/);
exported('run.mjs', '시험: t.… (test.mjs)', /^ {4}(\w+)\((.*?)\) \{/, /^(constructor|begin|summary|look|back|hold|play|if|for|_)/);

const found = words.length ? all.filter((x) => hit(x.name, x.about, x.group)) : all;
let group = '';
for (const x of found.sort((a, b) => (words.length ? (b.name.toLowerCase() === words[0]) - (a.name.toLowerCase() === words[0]) : 0)).slice(0, words.length && !more ? 24 : Infinity)) {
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
    sections.sort((a, b) => b.head - a.head);
    if (sections.length) console.log('\n## 문서');
        // functions found: one section is enough
    const shown = more ? sections.length : found.length > 3 ? 1 : 2;
    for (const x of sections.slice(0, shown)) console.log(`[docs/${x.f}]\n${!more && x.s.length > 1800 ? x.s.slice(0, 1800) + '\n… (--more 로 모두)' : x.s}\n`);
    if (sections.length > shown) console.log('더 있는 곳 (--more 로 봄): ' + sections.slice(shown, shown + 8).map((x) => `docs/${x.f} "${x.title.replace(/^#+ /, '')}"`).join(', '));
    if (!found.length && !sections.length) console.log(`"${words.join(' ')}" 을 찾지 못했습니다. 다른 낱말로 찾거나 docs/ 를 봅니다`);
}
