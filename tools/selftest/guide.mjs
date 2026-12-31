// AGENTS.md and what there really is: every function is in it, and nothing else. Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../credit.mjs';
import { BUILTINS } from '../builtins.mjs';
import { partIndex } from '../parts.mjs';
import { pic, model } from '../kit.mjs';
import { Run } from '../run.mjs';
import { EXTRAS } from '../extras.mjs';
import { readChanges } from '../edit.mjs';

export function checkGuide() {
    const text = fs.readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8');
    const bad = [];
    const has = (n) => new RegExp(`(?<![\\w$])${n}(?![\\w$])`).test(text);
    const unsaid = ['stretchW', 'stretchH'];            // (they add to the size it has now, so that they drift: stretchTo is told instead)
    const rest = fs.readFileSync(path.join(ROOT, 'docs/10-그-밖의-블록.md'), 'utf8');        // (what is seldom used is told there)
    // (the camera, the rooms seen from inside, going with music: AGENTS.md only names the word to look up)
    const second = fs.readFileSync(path.join(ROOT, 'docs/02-내장-함수.md'), 'utf8'), told = (n) => second.includes('`' + n + '(');
    for (const [n, b] of Object.entries(BUILTINS)) if (b.soft ? !rest.includes('`' + n + '(') : !has(n) && !unsaid.includes(n)) bad.push(`내장 함수 ${n} 이 없음`);
    for (const [n, p] of partIndex()) if (p.kind === 'function' && p.file !== '3d.js' && !/^(tileTry|tileStep|fpEdge|fpWall|fpWalls|landPass|landRow|landBehind|landPoints|landTree)$/.test(n) && !(/^(camera|time|rooms|land)\.js$/.test(p.file) ? told : has)(n)) bad.push(`부품 ${n} 이 없음`);
    for (const n of Object.keys(pic)) if (n !== 'blank' && !text.includes(`pic.${n}(`)) bad.push(`pic.${n} 이 없음`);
    for (const n of Object.keys(JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/sfx/list.json'), 'utf8')))) if (!has(n)) bad.push(`소리 ${n} 이 없음`);
    for (const n of [...Object.keys(EXTRAS), 'sprite', 'textBox', 'button', 'slider', 'row', 'graph', 'tilemap', 'views']) if (!text.includes(`${n}(`)) bad.push(`부품 ${n} 이 없음`);
    const about3d = fs.readFileSync(path.join(ROOT, 'docs/07-3D.md'), 'utf8');
    for (const n of Object.keys(model)) if (!['Model', 'actor'].includes(n) && !new RegExp(`(?<!\\w)${n}(?!\\w)`).test(about3d)) bad.push(`docs/07: model.${n} 이 없음`);
    for (const n of Object.getOwnPropertyNames(Run.prototype)) if (!/^(_.*|constructor|begin|look|hints|uneven|explained|back|play|summary|errors|frame|running|ran|missing|server|forFaster)$/.test(n) && !text.includes(`t.${n}(`)) bad.push(`t.${n} 이 없음`);
    // the lists of functions: `name(...)` must be there
    const lists = text.slice(text.indexOf('**Built in**'), text.indexOf('## work.mjs'));
    for (const [, n] of lists.matchAll(/`(\w+)\(/g)) if (!Object.hasOwn(BUILTINS, n) && !partIndex().has(n) && !Object.hasOwn(EXTRAS, n) && n !== 'tilemap') bad.push(`없는 함수 ${n} 이 적혀 있음`);
    // the work it shows is works/stars, and the words it tells to look up are found
    const lines = (s) => s.replace(/\r\n/g, '\n').trimEnd();
    const { changes, wrong } = readChanges(text.match(/<<'E'\r?\n([\s\S]*?)\r?\nE\r?\n/)[1]);
    const other = [...wrong, ...changes.filter((c) => lines(c.now.join('\n')) !== lines(fs.readFileSync(path.join(ROOT, 'works/stars', c.file), 'utf8'))).map((c) => `works/stars/${c.file} 와 다름`)];
    if (changes.length !== 3) other.push(`파일 ${changes.length}개`);
    const titles = fs.readdirSync(path.join(ROOT, 'docs')).map((f) => fs.readFileSync(path.join(ROOT, 'docs', f), 'utf8')).join('\n').split(/\r?\n/).filter((l) => /^#/.test(l)).join('\n').toLowerCase();
    const look = text.slice(text.indexOf('how a thing is made:'), text.indexOf('**Every command'));
    for (const [, w] of look.matchAll(/`([^`\w]+|3d)`/g)) if (!titles.includes(w)) other.push(`help.mjs ${w}: 그런 제목이 없음`);
    return [['AGENTS.md 의 함수 목록이 실제와 같음', bad.join('\n     ')], ['AGENTS.md 의 본보기가 works/stars 와 같고, 찾아보라는 낱말이 있음', other.join('\n     ')]];
}
