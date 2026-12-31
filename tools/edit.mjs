// Writes and changes the files of a work, many places in one go, then checks the work.
//   node tools/edit.mjs works/<name> [--entry] [--fast] [--all] [--no-check] [--whole] [--file changes.txt]  < changes
// (--entry: when the check passes, on to tools/entry.mjs)
// The changes, as many as wanted:
//   <<<<<<< main.js
//   the lines as they are now
//   =======
//   the lines as they should be
//   >>>>>>>
// (a piece of a line is enough when it is there only once)
// Nothing above ======= : the file gets exactly what is below (new, or written anew; a file that would lose more
// than half of its lines this way only with --whole).
// All or nothing: when one place is not found, no file is touched and what is there instead is shown.
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { spawnSync } from 'node:child_process';
import { checkCredit, ROOT } from './credit.mjs';
import { keep } from './history.mjs';

/** the text of the changes -> [{ file, old, now, line }] */
export function readChanges(text) {
    const out = [], wrong = [];
    let part = null, last = null;
    text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').split('\n').forEach((l, i) => {
        const head = l.match(/^<{5,}\s*(.*?)\s*$/);
        if (head && (!part || part.on === 'now')) {
            if (part) out.push(part);           // (its >>>>>>> was forgotten: it ends where the next one begins)
            last = head[1] || last;
            if (!last) wrong.push(`${i + 1}째 줄: <<<<<<< 뒤에 파일 이름을 적습니다`);
            part = { file: last, old: [], now: [], on: 'old', line: i + 1 };
        } else if (part?.on === 'old' && /^={5,}\s*$/.test(l)) part.on = 'now';
        else if (part?.on === 'now' && /^>{5,}/.test(l)) { out.push(part); part = null; } else if (part) part[part.on].push(l);
        else if (l.trim()) wrong.push(`${i + 1}째 줄이 <<<<<<< 와 >>>>>>> 사이에 있지 않습니다: ${l.trim().slice(0, 60)}`);
    });
    if (part) wrong.push(`${part.line}째 줄의 <<<<<<< 가 ${part.on === 'old' ? '======= 와 ' : ''}>>>>>>> 로 끝나지 않았습니다`);
    if (!out.length && !wrong.length) wrong.push('바꿀 것이 없습니다');
    return { changes: out, wrong };
}

const find = (lines, want, same) => { const at = []; for (let i = 0; i + want.length <= lines.length; i++) if (want.every((w, k) => same(lines[i + k], w))) at.push(i); return at; };
const indent = (l) => l.match(/^\s*/)[0];

const several = (at) => ({ why: `같은 곳이 ${at.length}군데입니다 (${[...new Set(at)].slice(0, 5).map((i) => i + 1).join(', ')}째 줄): 앞뒤를 더 적어 한 곳만 가리키게 합니다` });
/** a piece of a line (or from the middle of one line to the middle of another) that is there once: only it is changed. The spaces in it may differ */
function changePiece(lines, old, now) {
    const want = old.join('\n').trim(), text = lines.join('\n'), word = /[\p{L}\p{N}_$]/u;
    if (want.length < 4) return null;
    const joined = (a, b) => word.test(a ?? '') && word.test(b ?? '');      // (not the 3 of 30)
    const found = [...text.matchAll(new RegExp(want.split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'), 'gu'))]
        .filter((m) => !joined(text[m.index - 1], want[0]) && !joined(want.at(-1), text[m.index + m[0].length]));
    if (!found.length) return null;
    if (found.length > 1) return several(found.map((m) => text.slice(0, m.index).split('\n').length - 1));
    const from = found[0].index, to = from + found[0][0].length, start = text.lastIndexOf('\n', from - 1) + 1, end = text.indexOf('\n', to);
    let put = now.join('\n').trim();
    // a // comment at the end of the piece must not swallow the rest of the line
    if (/\/\/[^'"`]*$/.test(put.split('\n').at(-1)) && text.slice(to, end < 0 ? undefined : end).trim()) put += '\n' + indent(text.slice(start));
    return { lines: (text.slice(0, from) + put + text.slice(to)).split('\n') };
}

/** one change on the lines of a file -> { lines } or { why } */
export function applyChange(lines, { old, now }) {
    let at = find(lines, old, (a, b) => a === b), shift = null;
    if (!at.length) {       // the same but for the space at the ends of the lines: moved as the first line is
        at = find(lines, old, (a, b) => a.trim() === b.trim());
        const k = old.findIndex((l) => l.trim());
        if (at.length === 1 && k >= 0) shift = [indent(old[k]), indent(lines[at[0] + k])];
    }
    if (at.length > 1) return several(at);
    const piece = at.length ? null : changePiece(lines, old, now);
    if (piece) return piece;
    if (!at.length) {
        // the place that is most like these lines: the share of the words they have in common, comments aside
        const words = (l) => new Set(l.replace(/\/\/.*$/, '').match(/[\p{L}\p{N}_$]+|[^\s\p{L}\p{N}_$]/gu) ?? []);
        const have = lines.map(words), want = old.map(words);
        const like = (a, b) => { if (!a.size || !b.size) return 0; let n = 0; for (const w of a) if (b.has(w)) n++; return n / Math.max(a.size, b.size); };
        let best = 0, most = 0;
        for (let i = 0; i < lines.length; i++) { let n = 0; for (let k = 0; k < old.length && i + k < lines.length; k++) n += like(want[k], have[i + k]); if (n > most) { most = n; best = i; } }
        if (most < 0.45 * want.filter((w) => w.size).length) return { why: `이런 줄이 없습니다: ${old.find((l) => l.trim())?.trim().slice(0, 80) ?? ''}` };
        const from = Math.max(0, best - 1), to = Math.min(lines.length, best + Math.min(old.length, 14) + 1);
        return { why: `그대로 있지 않습니다. 비슷한 곳은 지금 이렇습니다 (${from + 1}째 줄부터):\n${lines.slice(from, to).join('\n')}` };
    }
    const put = shift ? now.map((l) => (l.trim() && l.startsWith(shift[0]) ? shift[1] + l.slice(shift[0].length) : l)) : now;
    return { lines: [...lines.slice(0, at[0]), ...put, ...lines.slice(at[0] + old.length)] };
}

/** all the changes on the files of dir -> { files: Map(name -> text), wrong: [] }; writes nothing */
export function applyChanges(dir, changes, { whole = false } = {}) {
    const files = new Map(), wrong = [], ends = new Map();
    for (const c of changes) {
        const full = path.resolve(dir, c.file), name = path.relative(dir, full);
        if (!name || name.startsWith('..') || path.isAbsolute(name)) { wrong.push(`${c.file}: 작품 폴더 밖의 파일은 바꾸지 않습니다`); continue; }
        const there = fs.existsSync(full);
        if (!c.old.some((l) => l.trim())) {
            // a piece of code with nothing above ======= was meant to change a place, not to be all that is left
            const count = (t) => t.split('\n').filter((l) => l.trim()).length, was = there ? count(fs.readFileSync(full, 'utf8')) : 0, is = count(c.now.join('\n'));
            if (!whole && was > 12 && is < was / 2) { wrong.push(`${c.file} (바꿀 것의 ${c.line}째 줄): ======= 위가 비어 있으면 파일을 통째로 바꿉니다. 지금 ${was}줄인데 ${is}줄만 남게 됩니다. 일부를 고치려면 고칠 줄을 ======= 위에 적고, 정말 통째로 바꾸려면 --whole 을 붙입니다`); continue; }
            files.set(full, c.now.join('\n') + '\n');
            continue;
        }
        if (!files.has(full)) {
            if (!there) { wrong.push(`${c.file}: 없는 파일입니다 (새로 만들려면 ======= 위를 비웁니다)`); continue; }
            const text = fs.readFileSync(full, 'utf8');
            ends.set(full, text.includes('\r\n') ? '\r\n' : '\n');
            files.set(full, text.replace(/\r\n/g, '\n'));
        }
        const r = applyChange(files.get(full).split('\n'), c);
        if (r.why) wrong.push(`${c.file} (바꿀 것의 ${c.line}째 줄): ${r.why}`); else files.set(full, r.lines.join('\n'));
    }
    for (const [f, e] of ends) if (e === '\r\n') files.set(f, files.get(f).replace(/\r?\n/g, '\r\n'));
    return { files, wrong };
}

if (process.argv[1] && import.meta.url === url.pathToFileURL(path.resolve(process.argv[1])).href) {
    checkCredit({ quiet: true });
    const args = process.argv.slice(2);
    const at = args.indexOf('--file');
    const file = at >= 0 ? args.splice(at, 2)[1] : null;
    const target = args.find((a) => !a.startsWith('--'));
    const fail = (list) => { console.error('바꾼 것이 없습니다 (하나라도 틀리면 모두 그대로 둠):\n' + list.map((x) => '  ' + x).join('\n')); process.exit(1); };
    if (!target) fail(['쓰는 법: node tools/edit.mjs works/<이름> [--file 바꿀것.txt]   (바꿀 것은 표준 입력이나 파일로: AGENTS.md)']);
    const inside = path.relative(path.join(ROOT, 'works'), path.resolve(target));
    if (!inside || inside.startsWith('..') || path.isAbsolute(inside)) fail([`${target}: works/ 안의 작품만 바꿉니다`]);
    if (!file && process.stdin.isTTY) fail(['바꿀 것을 표준 입력이나 --file 로 줍니다']);
    const text = fs.readFileSync(file ?? 0, 'utf8');
    if (!file && /\uFFFD|\?\?\?/.test(text)) console.log('주의: 글자가 깨져 들어온 것 같습니다. PowerShell 이면 바꿀 것을 파일에 써서 --file 로 줍니다');
    const { changes, wrong } = readChanges(text);
    if (wrong.length) fail(wrong);
    const r = applyChanges(path.resolve(target), changes, { whole: args.includes('--whole') });
    if (r.wrong.length) fail(r.wrong);
    keep(path.resolve(target));         // (what was changed by hand since the last time is not lost either)
    for (const [f, t] of r.files) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); }
    console.log(`바꿈: ${[...r.files.keys()].map((f) => path.relative(path.resolve(target), f)).join(', ')} (${changes.length}곳)`);
    if (args.includes('--no-check') || !fs.existsSync(path.join(target, 'work.mjs'))) { keep(path.resolve(target)); process.exit(0); }
    const run = (tool, ...more) => spawnSync(process.execPath, [path.join(ROOT, 'tools', tool), target, ...more], { stdio: 'inherit' }).status ?? 1;
    const code = run('check.mjs', ...args.filter((a) => a.startsWith('--') && !['--no-check', '--whole', '--entry'].includes(a)));
    process.exit(code || !args.includes('--entry') ? code : run('entry.mjs'));
}
