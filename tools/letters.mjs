// Texts whose letters move one by one: titles that fall into place, words that come and go with a song.
// Every letter is a picture and a clone of one object. Part of the Entry AI kit. Made by spyoham.
import { sprite, pic } from './kit.mjs';

// how wide the letters from ' ' to '~' are, in hundredths of the size; Korean and most others 100
const WIDTHS = '35 32 48 61 58 88 86 28 36 36 46 72 26 41 26 44 58 58 58 58 58 58 58 58 58 58 26 26 72 72 72 45 98 70 64 64 75 54 52 72 77 31 43 65 51 96 80 78 61 78 65 57 58 73 67 101 65 61 61 36 76 36 72 43 31 54 63 49 63 55 37 63 61 27 28 56 27 92 61 62 63 63 39 46 38 61 54 80 54 54 48 36 31 36 72'.split(' ').map(Number);
const wide = (c) => (WIDTHS[c.codePointAt(0) - 32] ?? 100) / 100;

// how a letter comes: k goes from 0 to 1, e the same but slower at its end. px py sz turned clear: place, size, angle, transparency
const ENTER = {
    none: '', fade: 'clear = 100 - k * 100;',
    rise: 'py -= (1 - e) * high * 0.9; clear = 100 - k * 100;',
    drop: 'py += (1 - easeBounce(k)) * 150; clear = Math.max(0, 60 - k * 300);',
    pop: 'sz = full * Math.max(0.02, easeBack(k));',
    spin: 'turned = (e - 1) * 200; sz = full * Math.max(0.02, e);',
    slide: 'px += (1 - e) * 110; clear = 100 - k * 100;',
    scatter: 'px += (1 - e) * wx; py += (1 - e) * wy; turned = (1 - e) * wx; clear = 100 - k * 100;',
    zoom: 'sz = full * (1 + (1 - e) * 2.5); clear = 100 - k * 100;',
};
const LEAVE = {
    none: 'clear = 100;', fade: 'clear = k * 100;', rise: 'py += k * k * high * 0.9; clear = k * 100;', fall: 'py -= k * k * 170; turned = k * wx * 0.4; clear = k * k * 100;',
    pop: 'sz = full * Math.max(0.02, 1 - k * k);', slide: 'px -= k * k * 110; clear = k * 100;', scatter: 'px += k * wx; py += k * wy; turned = k * wx; clear = k * 100;', zoom: 'sz = full * (1 + k * 2); clear = k * 100;',
};
const IDLE = { none: '', wave: 'py += sind(t * 200 + i * 40) * high * 0.09;', shake: 'px += randf(-1, 1) * high * 0.03; py += randf(-1, 1) * high * 0.03;', beat: null };

/**
 * text: one text, or lines with the second they come at: [[1.2, '밤하늘을'], [2.4, '가르는 별', { enter: 'pop', size: 70 }]]; a line goes when the next one with
 * the same place comes, or at its until (0: stays). enter: none fade rise drop pop spin slide scatter zoom; leave: none fade rise fall pop slide scatter zoom;
 * idle: none wave shake beat (with beat: [first beat, seconds between]); each: seconds from one letter to the next; time: 'timer()' to go with a song
 * (without it: seconds since the scene began). As pic.text: size color gradient outline. own: true: the code for on('clone', id, function (i) …) is yours.
 */
export function letters(id, text, options = {}) {
    const all = { x: 0, y: 0, size: 40, spacing: 0, align: 'center', enter: 'rise', leave: 'fade', idle: 'none', each: 0.05, enterSec: 0.45, leaveSec: 0.3, ...options };
    const { time = null, scene = null, name = '낱글자', own = false, beat = null } = all;
    const lines = (Array.isArray(text) ? text : [[0, text]]).map(([at, words, o = {}]) => ({ ...all, ...o, at: Number(at), words: String(words) })).sort((a, b) => a.at - b.at);
    if (!lines.length || lines.some((l) => !Number.isFinite(l.at) || !l.words.trim())) throw new Error(`letters('${id}', '글') 이나 letters('${id}', [[1.2, '첫 줄'], [2.4, '둘째 줄']]) 처럼 씁니다`);
    const wrong = (kind, list, v) => { if (!Object.hasOwn(list, v)) throw new Error(`letters('${id}'): ${kind}: '${v}' 는 없습니다 (${Object.keys(list).join(' ')})`); };
    const pictures = [], where = new Map(), spots = [];
    const used = { enter: new Set(), leave: new Set(), idle: new Set() };
    lines.forEach((l, n) => {
        wrong('enter', ENTER, l.enter); wrong('leave', LEAVE, l.leave); wrong('idle', IDLE, l.idle);
        const next = lines.slice(n + 1).find((m) => m.x === l.x && m.y === l.y && m.at > l.at), out = l.until ?? (next ? Math.max(l.at + 0.1, next.at - l.leaveSec * 0.7) : 0);
        const rows = l.words.split('\n').map((r) => [...r]), long = (r, s) => r.reduce((w, c) => w + wide(c) * s + l.spacing, -l.spacing);
        const size = Math.min(l.size, ...rows.map((r) => (l.size * 464) / Math.max(464, long(r, l.size))));     // never wider than the stage
        const { color, gradient, outline, outlineWidth, shadow, bold } = l, look = Object.fromEntries(Object.entries({ size, color, gradient, outline, outlineWidth, shadow, bold }).filter(([, v]) => v !== undefined));
        let i = 0;
        rows.forEach((r, k) => {
            const w = long(r, size);
            let left = l.align === 'left' ? l.x : l.align === 'right' ? l.x - w : l.x - w / 2;
            for (const c of r) {
                const step = wide(c) * size;
                if (c.trim()) {
                    const key = c + JSON.stringify(look);
                    if (!where.has(key)) { const same = pictures.filter((p) => p.letter === c).length; pictures.push(Object.assign(pic.text(c, { ...look, name: same ? `${c}_${same + 1}` : c }), { letter: c })); where.set(key, pictures.length); }
                    used.enter.add(l.enter); used.leave.add(out ? l.leave : 'none'); used.idle.add(l.idle);
                    spots.push({ at: l.at + i * l.each, out: out ? out + i * l.each * 0.5 : 0, x: left + step / 2, y: l.y + ((rows.length - 1) / 2 - k) * size * 1.2, p: where.get(key), l, high: size });
                    i++;
                }
                left += step + l.spacing;
            }
        });
    });
    if (spots.length > 5000) throw new Error(`letters('${id}'): 글자가 ${spots.length}개입니다 (5000개까지): 둘로 나눕니다`);
    spots.sort((a, b) => a.at - b.at);
    const r2 = (v) => Math.round(v * 100) / 100, list = (what, f) => `${id}_${what} = [${spots.map(f).join(', ')}]`;
    const kinds = { enter: [...used.enter], leave: [...used.leave], idle: [...used.idle] };
    const chain = (table, names, value) => { const on = names.filter((n) => table[n]); return on.map((n) => (names.length === 1 ? table[n] : `if (${value} == ${names.indexOf(n) + 1}) { ${table[n]} }`)).join('\n        '); };
    const of = (what) => (kinds[what].length > 1 ? `    let ${what} = ${id}_${what.toUpperCase()}[i];\n` : ''), listOf = (what) => (kinds[what].length > 1 ? `, ${list(what.toUpperCase(), (s) => kinds[what].indexOf(what === 'leave' && !s.out ? 'none' : s.l[what]) + 1)}` : '');
    const idles = { ...IDLE, beat: `sz *= 1 + 0.2 * sqr(1 - frac((${id}_t - ${beat?.[0] ?? 0}) / ${beat?.[1] ?? 0.5}));` };
    const moving = kinds.idle.some((k) => k !== 'none'), leaves = spots.some((s) => s.out), enterSec = all.enterSec, leaveSec = all.leaveSec;
    const o = sprite(id, { name, pictures, visible: false, scene, rotateMethod: 'free' });
    o.source = `let ${id}_t = 0;                 // 글자들의 시계 (초)
let ${list('IN', (s) => r2(s.at))}, ${list('X', (s) => r2(s.x))}, ${list('Y', (s) => r2(s.y))}, ${list('PIC', (s) => s.p)}${leaves ? `, ${list('OUT', (s) => r2(s.out))}` : ''}${listOf('enter')}${listOf('leave')}${listOf('idle')};
// 낱글자: 때가 된 글자마다 복제본 하나
on(['start', 'scene'], '${id}', function () {
    ${id}_t = ${time ?? 0};
    let next = 1;
    for (;;) {
        let was = ${id}_t;
        ${id}_t = ${time ?? `was + 1 / FPS`};
        if (${id}_t < was - 0.3) { deleteAllClones(); next = 1; }        // 처음으로 돌아감
        while (next <= ${id}_IN.length) {
            if (${id}_IN[next] > ${id}_t) { break; }
            cloneSelf(next);
            next += 1;
        }
    }
});
${own ? '' : `// 글자 하나: 들어오고, 머물고, 나감
on('clone', '${id}', function (i) {
    let homeX = ${id}_X[i];
    let homeY = ${id}_Y[i];
${of('enter')}${of('leave')}${of('idle')}    let wx = randf(-160, 160);
    let wy = randf(-120, 120);
    costume(${id}_PIC[i]);
    let full = size();
    let high = ${new Set(spots.map((s) => s.high)).size > 1 ? 'full' : r2(spots[0].high)};
    let still = 0;
    for (;;) {
        let t = ${id}_t - ${id}_IN[i];
        let k = Math.min(1, t / ${enterSec});
${leaves ? `        let gone = 0;\n        if (${id}_OUT[i] > 0 && ${id}_t >= ${id}_OUT[i]) { gone = 1; k = (${id}_t - ${id}_OUT[i]) / ${leaveSec}; still = 0; }\n        if (gone == 1 && k >= 1) { deleteClone(); }\n` : ''}        if (still == 1) { continue; }
        let px = homeX;
        let py = homeY;
        let sz = full;
        let turned = 0;
        let clear = 0;
        let e = 1 - (1 - k) * (1 - k) * (1 - k);
${leaves ? `        if (gone == 1) {\n        ${chain(LEAVE, kinds.leave, 'leave')}\n        } else {\n        ${chain(ENTER, kinds.enter, 'enter')}\n        }\n` : `        ${chain(ENTER, kinds.enter, 'enter')}\n`}${moving ? `        ${chain(idles, kinds.idle, 'idle')}\n` : ''}        goto(px, py);
        setSize(sz);
        setRotation(turned);
        effect('transparency', clear);
        show();
        if (${moving ? (kinds.idle.includes('none') ? `idle == ${kinds.idle.indexOf('none') + 1} && ` : '0 == 1 && ') : ''}k >= 1${leaves ? ' && gone == 0' : ''}) { still = 1; }
    }
});
`}`;
    return o;
}
