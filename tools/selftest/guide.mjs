// AGENTS.md and what there really is: every function is in it, and nothing else. Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../credit.mjs';
import { BUILTINS } from '../builtins.mjs';
import { partIndex } from '../parts.mjs';
import { pic, model } from '../kit.mjs';
import { Run } from '../run.mjs';

export function checkGuide() {
    const text = fs.readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8');
    const bad = [];
    const has = (n) => new RegExp(`(?<![\\w$])${n}(?![\\w$])`).test(text);
    for (const n of Object.keys(BUILTINS)) if (!has(n)) bad.push(`내장 함수 ${n} 이 없음`);
    for (const [n, p] of partIndex()) if (p.kind === 'function' && p.file !== '3d.js' && !has(n)) bad.push(`부품 ${n} 이 없음`);
    for (const n of Object.keys(pic)) if (n !== 'blank' && !text.includes(`pic.${n}(`)) bad.push(`pic.${n} 이 없음`);
    for (const n of Object.keys(JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/sfx/list.json'), 'utf8')))) if (!has(n)) bad.push(`소리 ${n} 이 없음`);
    for (const n of Object.keys(model)) if (!['Model', 'actor'].includes(n) && !has(n)) bad.push(`model.${n} 이 없음`);
    for (const n of Object.getOwnPropertyNames(Run.prototype)) if (!/^(_.*|constructor|begin|look|hints|back|hold|play|summary|errors|frame|running)$/.test(n) && !text.includes(`t.${n}(`)) bad.push(`t.${n} 이 없음`);
    // the lists of functions: `name(...)` must be there
    const lists = text.slice(text.indexOf('**Built in**'), text.indexOf('## work.mjs'));
    for (const [, n] of lists.matchAll(/`(\w+)\(/g)) if (!Object.hasOwn(BUILTINS, n) && !partIndex().has(n)) bad.push(`없는 함수 ${n} 이 적혀 있음`);
    return [['AGENTS.md 의 함수 목록이 실제와 같음', bad.join('\n     ')]];
}
