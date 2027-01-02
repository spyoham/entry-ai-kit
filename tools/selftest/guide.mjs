// AGENTS.md and what there really is: every function is in it, and nothing else. Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from '../credit.mjs';
import { BUILTINS } from '../builtins.mjs';
import { partIndex } from '../parts.mjs';
import { pic, model } from '../kit.mjs';
import { Run } from '../run.mjs';
import { EXTRAS } from '../extras.mjs';
import { readChanges } from '../edit.mjs';
import { THEMES } from '../theme.mjs';
import { KINDS } from '../scenery.mjs';
import { THING_NAMES } from '../things.mjs';
import { ANIMALS } from '../animals.mjs';
import { AIRS } from '../screens.mjs';

export function checkGuide() {
    const text = fs.readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8');
    const bad = [];
    // (Codex cuts off what is beyond 32 KiB without a word; Claude Code shows at most 30,000 bytes of what a command prints, a
    // Korean letter is three of them, and AIs like to print it together with the list of the files, which takes about a thousand)
    // (and every work pays for reading it: what is seldom needed belongs into the docs, where help.mjs finds it)
    if (Buffer.byteLength(text) > 27000) bad.push(`${Buffer.byteLength(text)} 바이트: 작품마다 모두 읽는 글이라 27,000 을 넘기지 않음 (드물게 쓰는 것은 docs 로)`);
    const has = (n) => new RegExp(`(?<![\\w$])${n}(?![\\w$])`).test(text);
    const unsaid = ['stretchW', 'stretchH', 'textColorHex', 'penColorHex', 'fillColorHex'];     // (the first two add to the size it has now, so that they drift: stretchTo is told instead; textColor(…) and the others take what is worked out too)
    const rest = fs.readFileSync(path.join(ROOT, 'docs/10-그-밖의-블록.md'), 'utf8');        // (what is seldom used is told there)
    // (the camera, the rooms seen from inside, going with music: AGENTS.md only names the word to look up)
    const second = fs.readFileSync(path.join(ROOT, 'docs/02-내장-함수.md'), 'utf8'), told = (n) => second.includes('`' + n + '(');
    // (a map of tiles: help.mjs tilemap shows this part of docs/03)
    const third = fs.readFileSync(path.join(ROOT, 'docs/03-작품-구성.md'), 'utf8'), map = third.slice(third.indexOf('(`tilemap`)')).split('\n## ')[0], laid = (n) => map.includes('`' + n + '`') || map.includes('`' + n + '(');
    // (seldom needed: help.mjs finds them)
    const seldom = new Set('raw until objectClicked hideAnswer timerHide costumeIndex volumeNow turnDirection prevCostume resetSize flipX flipY think changePenSize soundSpeed prevScene stopThread stopOthers stopObject varShow varHide listShow listHide frac str countOf upper lower reverse bool hypot sign trunc cbrt log2 log10 expo pow gcd lcm isPrime root direction distanceTo setDirection bounce append changeVolume nextScene stopAll sqr timerStart'.split(' '));
    for (const n of seldom) if (!told(n) && !new RegExp(`(?<!\\w)${n}(?!\\w)`).test(second)) bad.push(`docs/02 에 ${n} 이 없음`);
    for (const [n, b] of Object.entries(BUILTINS)) if (seldom.has(n)) continue; else if (b.soft ? !rest.includes('`' + n + '(') : !has(n) && !unsaid.includes(n)) bad.push(`내장 함수 ${n} 이 없음`);
    for (const [n, p] of partIndex()) if (p.kind === 'function' && p.file !== '3d.js' && !seldom.has(n) && !/^(tileTry|tileStep|fpEdge|fpWall|fpWalls|landPass|landRow|landBehind|landPoints|landTree)$/.test(n) && !(/^(camera|time|rooms|land)\.js$/.test(p.file) ? told : p.file === 'tile.js' ? laid : has)(n)) bad.push(`부품 ${n} 이 없음`);
    const rare = ['ring', 'star', 'gradient', 'layers', 'paint'];
    for (const n of Object.keys(pic)) if (n !== 'blank' && !(rare.includes(n) ? third : text).includes(`pic.${n}(`)) bad.push(`pic.${n} 이 없음`);
    for (const n of Object.keys(JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/sfx/list.json'), 'utf8')))) if (!has(n.replace(/^bgm_/, ''))) bad.push(`소리 ${n} 이 없음`);
    for (const n of [...Object.keys(EXTRAS), 'sprite', 'textBox', 'button', 'slider', 'row', 'graph', 'views', 'theme', 'title', 'hud', 'ambient']) if (!text.includes(`${n}(`)) bad.push(`부품 ${n} 이 없음`);
    if (!text.includes('`help.mjs tilemap`')) bad.push('부품 tilemap 이 없음');
    for (const [what, names] of [['theme', Object.keys(THEMES)], ['pic.scene', KINDS], ['pic.thing', THING_NAMES], ['pic.animal', ANIMALS], ['ambient', AIRS]]) for (const n of names) if (!has(n)) bad.push(`${what}: ${n} 이 없음`);
    const about3d = fs.readFileSync(path.join(ROOT, 'docs/07-3D.md'), 'utf8');
    for (const n of Object.keys(model)) if (!['Model', 'actor'].includes(n) && !new RegExp(`(?<!\\w)${n}(?!\\w)`).test(about3d)) bad.push(`docs/07: model.${n} 이 없음`);
    for (const n of Object.getOwnPropertyNames(Run.prototype)) if (!/^(_.*|constructor|begin|look|hints|uneven|stale|explained|entered|back|play|summary|state|errors|frame|running|ran|missing|server|forFaster)$/.test(n) && !text.includes(`t.${n}(`)) bad.push(`t.${n} 이 없음`);
    // the lists of functions: `name(...)` must be there
    const lists = text.slice(text.indexOf('**Built in**'), text.indexOf('## work.mjs'));
    for (const [, n] of lists.replace(/^ *\/\/.*$|\/\/.*$/gm, '').matchAll(/(?<![\w.$'])([A-Za-z]\w*)\(/g)) if (!['function', 'for'].includes(n) && !Object.hasOwn(BUILTINS, n) && !partIndex().has(n) && !Object.hasOwn(EXTRAS, n) && n !== 'tilemap') bad.push(`없는 함수 ${n} 이 적혀 있음`);
    // the work it shows is works/stars, and the words it tells to look up are found
    const lines = (s) => s.replace(/\r\n/g, '\n').trimEnd();
    const { changes, wrong } = readChanges(text.match(/<<'E'\r?\n([\s\S]*?)\r?\nE\r?\n/)[1]);
    const other = [...wrong, ...changes.filter((c) => lines(c.now.join('\n')) !== lines(fs.readFileSync(path.join(ROOT, 'works/stars', c.file), 'utf8'))).map((c) => `works/stars/${c.file} 와 다름`)];
    if (changes.length !== 3) other.push(`파일 ${changes.length}개`);
    const titles = fs.readdirSync(path.join(ROOT, 'docs')).map((f) => fs.readFileSync(path.join(ROOT, 'docs', f), 'utf8')).join('\n').split(/\r?\n/).filter((l) => /^#/.test(l)).join('\n').toLowerCase();
    const look = text.slice(text.indexOf('or how to make: ') + 16, text.indexOf('**Every command')).trim().replace(/\.$/, '').split(' · ').map((w) => w.replace(/ \(.*$/, '').trim());
    if (look.length < 15) other.push(`찾아보라는 낱말이 ${look.length}개뿐`);
    for (const w of look) if (!titles.includes(w)) other.push(`help.mjs ${w}: 그런 제목이 없음`);
    // (the name of one thing: that, and not every name with these letters in it)
    const line = spawnSync(process.execPath, [path.join(ROOT, 'tools/help.mjs'), 'line'], { encoding: 'utf8' }).stdout;
    const odd = [/^line\(/m.test(line) ? '' : 'line 이 없음', /guideline|outline/i.test(line) ? '글자만 같은 이름이 나옴' : ''].filter(Boolean);
    return [['help.mjs: 이름을 물으면 그것만', odd.join(', ') + (odd.length ? '\n' + line : '')], ['AGENTS.md 의 함수 목록이 실제와 같음', bad.join('\n     ')], ['AGENTS.md 의 본보기가 works/stars 와 같고, 찾아보라는 낱말이 있음', other.join('\n     ')]];
}
