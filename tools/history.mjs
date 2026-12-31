// Keeps every state of a work and brings an earlier one back. edit.mjs and check.mjs keep them by themselves,
// in .history/<name>/ at the top of the kit.
//   node tools/history.mjs works/<name>             the list: when, what changed, whether the check passed
//   node tools/history.mjs works/<name> 12          brings state 12 back (the present one is kept first: nothing is lost)
//   node tools/history.mjs works/<name> 12 main.js  only this file of it
//   node tools/history.mjs works/<name> --diff 12   the lines that are different now
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { createHash } from 'node:crypto';
import { checkCredit, ROOT } from './credit.mjs';

const MOST = 80;            // states of one work
const homeOf = (dir) => path.join(ROOT, '.history', path.basename(path.resolve(dir)));
const TEXT = /\.(mjs|js|json|csv|txt|md|svg)$/i;

/** the files of a work: { 'main.js': bytes } */
function filesOf(dir) {
    const out = {};
    const walk = (d, at) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { if (f.name.startsWith('.') || f.name === 'node_modules') continue; const p = path.join(d, f.name), n = at ? `${at}/${f.name}` : f.name; if (f.isDirectory()) walk(p, n); else if (f.isFile()) out[n] = fs.readFileSync(p); } };
    if (fs.existsSync(dir)) walk(dir, '');
    return out;
}
const sha = (b) => createHash('sha1').update(b).digest('hex');
const readLog = (home) => { try { return JSON.parse(fs.readFileSync(path.join(home, 'log.json'), 'utf8')); } catch { return []; } };
const bytesOf = (home, id) => fs.readFileSync(path.join(home, 'files', id));
const linesOf = (b) => b.toString('utf8').replace(/\r\n/g, '\n').split('\n');

/** the lines that are only in a, and only in b, in their order (the longest common part stays out) */
export function difference(a, b) {
    let s = 0, e = 0;
    while (s < a.length && s < b.length && a[s] === b[s]) s++;
    while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++;
    const A = a.slice(s, a.length - e), B = b.slice(s, b.length - e), out = [];
    if (A.length * B.length > 4e6) return [...A.map((l, i) => ['-', s + i + 1, l]), ...B.map((l, i) => ['+', s + i + 1, l])];
    const t = Array.from({ length: A.length + 1 }, () => new Uint32Array(B.length + 1));
    for (let i = A.length - 1; i >= 0; i--) for (let k = B.length - 1; k >= 0; k--) t[i][k] = A[i] === B[k] ? t[i + 1][k + 1] + 1 : Math.max(t[i + 1][k], t[i][k + 1]);
    for (let i = 0, k = 0; i < A.length || k < B.length;) {
        if (i < A.length && k < B.length && A[i] === B[k]) { i++; k++; } else if (k >= B.length || (i < A.length && t[i + 1][k] >= t[i][k + 1])) out.push(['-', s + i + 1, A[i++]]); else out.push(['+', s + k + 1, B[k++]]);
    }
    return out;
}

/** what changed from one state to the next, in few words */
function changed(home, was, now) {
    const names = [...new Set([...Object.keys(was), ...Object.keys(now)])].filter((n) => was[n] !== now[n]);
    return names.map((n) => {
        if (!was[n]) return `${n} 새로`;
        if (!now[n]) return `${n} 지움`;
        if (!TEXT.test(n)) return `${n} 바뀜`;
        const d = difference(linesOf(bytesOf(home, was[n])), linesOf(bytesOf(home, now[n])));
        return `${n} +${d.filter((x) => x[0] === '+').length} -${d.filter((x) => x[0] === '-').length}`;
    });
}

/** Keeps the state of a work unless it is the last one kept. end: what the check said ('통과', '실패'), or nothing. -> its number */
export function keep(dir, { end = '', note = '' } = {}) {
    try {
        const home = homeOf(dir), files = filesOf(dir), log = readLog(home), last = log.at(-1);
        if (!Object.keys(files).length) return 0;
        const now = Object.fromEntries(Object.entries(files).map(([n, b]) => [n, sha(b)]));
        const save = () => { fs.mkdirSync(home, { recursive: true }); fs.writeFileSync(path.join(home, 'log.json'), JSON.stringify(log)); };
        if (last && JSON.stringify(Object.entries(last.files).sort()) === JSON.stringify(Object.entries(now).sort())) { if (end && last.end !== end) { last.end = end; save(); } return last.n; }
        fs.mkdirSync(path.join(home, 'files'), { recursive: true });
        for (const [n, b] of Object.entries(files)) { const at = path.join(home, 'files', now[n]); if (!fs.existsSync(at)) fs.writeFileSync(at, b); }
        log.push({ n: (last?.n ?? 0) + 1, time: new Date().toISOString(), end, note, files: now, what: last ? changed(home, last.files, now) : ['처음'] });
        if (log.length > MOST) {        // the oldest go, but those that passed go last
            while (log.length > MOST) { const i = log.findIndex((x) => x.end !== '통과'); log.splice(i >= 0 && i < log.length - 20 ? i : 0, 1); }
            const used = new Set(log.flatMap((x) => Object.values(x.files)));
            for (const f of fs.readdirSync(path.join(home, 'files'))) if (!used.has(f)) fs.rmSync(path.join(home, 'files', f));
        }
        save();
        return log.at(-1).n;
    } catch { return 0; }           // (a full disk must not stop the work)
}

/** how many states of a work passed its check, whether the last of them is what is there now, and how many lines (the test left out) are not as in the first of them */
export function passes(dir) {
    const log = readLog(homeOf(dir)), good = log.filter((x) => x.end === '통과'), files = filesOf(dir);
    const same = (x) => x && JSON.stringify(Object.entries(x.files).sort()) === JSON.stringify(Object.entries(files).map(([n, b]) => [n, sha(b)]).sort());
    let changed = 0;
    if (good.length && good.length < 3) try {
        const then = good[0].files, home = homeOf(dir);
        for (const f of new Set([...Object.keys(then), ...Object.keys(files)])) if (TEXT.test(f) && f !== 'test.mjs' && !(files[f] && sha(files[f]) === then[f])) changed += difference(then[f] ? linesOf(bytesOf(home, then[f])) : [], files[f] ? linesOf(files[f]) : []).filter(([s]) => s !== ' ').length;
    } catch { changed = Infinity; }
    return { count: good.length, now: same(good.at(-1)), changed };
}

/** true the first time it is asked about a work, false from then on: for what is told once */
export function once(dir, what) {
    const f = path.join(homeOf(dir), what + '.told');
    if (fs.existsSync(f)) return false;
    try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, ''); } catch { /* then it is told again */ }
    return true;
}

const known = (home, n) => { const x = readLog(home).find((s) => s.n === n); if (!x) throw new Error(`${n}번은 없습니다: 번호 없이 돌리면 목록이 나옵니다`); return x; };

/** Brings a state back. -> the names of the files that were written or removed */
export function restore(dir, n, only = []) {
    const home = homeOf(dir), state = known(home, n);
    for (const f of only) if (!state.files[f]) throw new Error(`${n}번에는 ${f} 이(가) 없습니다 (있는 것: ${Object.keys(state.files).slice(0, 12).join(' ')})`);
    keep(dir, { note: '되돌리기 전' });
    const now = filesOf(dir), done = [];
    for (const [f, id] of Object.entries(state.files)) if ((!only.length || only.includes(f)) && !(now[f] && sha(now[f]) === id)) { const at = path.join(dir, f); fs.mkdirSync(path.dirname(at), { recursive: true }); fs.writeFileSync(at, bytesOf(home, id)); done.push(f); }
    if (!only.length) for (const f of Object.keys(now)) if (!state.files[f]) { fs.rmSync(path.join(dir, f)); done.push(`${f} (지움)`); }
    keep(dir, { note: `${n}번으로${only.length ? ` (${only.join(' ')})` : ''}`, end: only.length ? '' : state.end });
    return done;
}

/** the lines that differ between a state and the files as they are */
export function compare(dir, n, { most = 120 } = {}) {
    const home = homeOf(dir), state = known(home, n), now = filesOf(dir), out = [];
    for (const f of [...new Set([...Object.keys(state.files), ...Object.keys(now)])].sort()) {
        if (state.files[f] && now[f] && sha(now[f]) === state.files[f]) continue;
        if (!TEXT.test(f) || !state.files[f] || !now[f]) { out.push(`${f}: ${!state.files[f] ? '그때는 없었음' : !now[f] ? '지금은 없음' : '다름'}`); continue; }
        const d = difference(linesOf(bytesOf(home, state.files[f])), linesOf(now[f]));
        out.push(`${f} (- ${n}번, + 지금)`, ...d.slice(0, most).map(([s, i, l]) => `${s}${String(i).padStart(4)}  ${l}`), ...(d.length > most ? [`  … ${d.length - most}줄 더`] : []));
    }
    return out;
}

if (process.argv[1] && import.meta.url === url.pathToFileURL(path.resolve(process.argv[1])).href) {
    checkCredit({ quiet: true });
    const args = process.argv.slice(2), diff = args.includes('--diff'), [work, number, ...only] = args.filter((a) => !a.startsWith('--'));
    const stop = (m) => { console.error(m); process.exit(1); };
    if (!work) stop('쓰는 법: node tools/history.mjs works/<이름> [번호 [파일]] [--diff 번호]');
    const dir = path.resolve(/[\\/]/.test(work) ? work : path.join(ROOT, 'works', work)), home = homeOf(dir), log = readLog(home);
    if (!log.length) stop(`${work}: 남은 기록이 없습니다 (edit 와 check 를 할 때마다 저절로 남습니다)`);
    try {
        if (number === undefined) {
            const when = (t) => new Date(t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
            keep(dir);
            const list = readLog(home), shown = args.includes('--all') ? list : list.slice(-20);
            if (shown.length < list.length) console.log(`(앞의 ${list.length - shown.length}개는 --all 로)`);
            for (const x of shown) console.log(`${String(x.n).padStart(4)}  ${when(x.time)}  ${x.end || '확인 안 함'}  ${x.note ? `[${x.note}] ` : ''}${x.what.slice(0, 5).join(', ')}${x.what.length > 5 ? ` … (${x.what.length}개)` : ''}${x === list.at(-1) ? '  ← 지금' : ''}`);
            console.log(`되돌리기: node tools/history.mjs ${work} 번호   견주기: node tools/history.mjs ${work} --diff 번호`);
        } else if (diff) console.log(compare(dir, Number(number)).join('\n') || '다른 것이 없습니다');
        else { const done = restore(dir, Number(number), only); console.log(done.length ? `${number}번으로 되돌렸습니다: ${done.join(', ')}  (방금까지의 것도 목록에 남아 있습니다). 다음: node tools/check.mjs ${work}` : '이미 그 상태입니다'); }
    } catch (e) { stop(e.message); }
    process.exit(0);
}
