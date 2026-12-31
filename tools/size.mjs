// How large a work is for the site: what the editor sends when it is saved, and with its pictures and sounds.
// (show.mjs --size tells it; build.mjs warns when it comes near the limits.) Part of the Entry AI kit. Made by spyoham.

export const SAVE_MOST = 16.1e6;     // the site takes no more: blocks, variables and lists as the editor writes them
export const ALL_MOST = 50e6;        // with pictures and sounds
const FILLED = { x: 0, y: 0, statements: [], movable: null, deletable: 1, emphasized: false, readOnly: null, copyable: true, assemble: true, extensions: [] };

const parse = (t) => { if (typeof t !== 'string') return t ?? []; try { return JSON.parse(t); } catch { return []; } };
/** the blocks of a script or a function, and the bytes they take once the editor has written them with everything it fills in */
export function codeSize(text) {
    let blocks = 0, more = 0;
    const walk = (b) => {
        if (Array.isArray(b)) { for (const x of b) walk(x); return; }
        if (!b || typeof b !== 'object' || typeof b.type !== 'string' || b.type === 'comment') return;
        blocks++;
        // ("name":value, and the marks before each quote, since the code is a text in a text)
        for (const k in FILLED) if (!(k in b)) { const v = JSON.stringify(FILLED[k]); more += k.length + v.length + 6; }
        if (!('id' in b)) more += 16;
        walk(b.params); walk(b.statements);
    };
    const code = parse(text);
    walk(code);
    return { blocks, bytes: Buffer.byteLength(JSON.stringify(typeof text === 'string' ? text : JSON.stringify(text ?? []))) + more };
}

/** project: as Entry keeps it. media: [{ kind: 'picture' | 'sound', name, bytes }] -> { save, blocks, data, other, media, all, largest: [[what, bytes]] } */
export function sizesOf(project, media = []) {
    const largest = [], functions = new Map((project.functions ?? []).map((f) => [f.id, f]));
    let blocks = 0, count = 0, data = 0;
    const nameOf = (f) => { const t = JSON.stringify(f.content ?? ''); return /function_field_label\\*",\\*"params\\*":\[\\*"([^"\\]+)/.exec(t)?.[1] ?? /"function_field_label.{0,120}?params.{0,12}?\[.{0,6}?"([^"\\]+)/.exec(t)?.[1] ?? f.id; };
    for (const o of project.objects) { const s = codeSize(o.script); blocks += s.bytes; count += s.blocks; if (s.blocks) largest.push([`오브젝트 ${o.name} 의 스크립트 (블록 ${s.blocks})`, s.bytes]); }
    for (const f of functions.values()) { const s = codeSize(f.content); blocks += s.bytes; count += s.blocks; largest.push([`함수 ${nameOf(f)} (블록 ${s.blocks})`, s.bytes]); }
    for (const v of project.variables ?? []) { const b = Buffer.byteLength(JSON.stringify(v)); data += b; if (v.variableType === 'list') largest.push([`리스트 ${v.name} (${v.array?.length ?? 0}칸)`, b]); }
    for (const t of project.tables ?? []) { const b = Buffer.byteLength(JSON.stringify(t)); data += b; largest.push([`테이블 ${t.name}`, b]); }
    const other = Buffer.byteLength(JSON.stringify({ ...project, variables: [], tables: [], functions: (project.functions ?? []).map((f) => ({ ...f, content: '' })), objects: project.objects.map((o) => ({ ...o, script: '' })) }));
    let media_ = 0;
    for (const m of media) { media_ += m.bytes; largest.push([`${m.kind === 'sound' ? '소리' : '그림'} ${m.name}`, m.bytes]); }
    const save = blocks + data + other;
    return { save, blocks, count, data, other, media: media_, all: save + media_, largest: largest.sort((a, b) => b[1] - a[1]) };
}

export const mb = (n) => (n < 1e5 ? `${Math.max(1, Math.round(n / 1e3))} KB` : `${(n / 1e6).toFixed(n < 1e7 ? 2 : 1)} MB`);
/** what is said about it: always, or only when it comes near a limit */
export function tellSize(s) {
    return [
        `저장할 때 ${mb(s.save)} / 16 MB: 블록 ${s.count}개 ${mb(s.blocks)}, 변수·리스트·테이블 ${mb(s.data)}, 그 밖 ${mb(s.other)}`,
        `그림과 소리까지 ${mb(s.all)} / 50 MB`,
        `가장 큰 것: ${s.largest.slice(0, 8).map(([n, b]) => `${n} ${mb(b)}`).join(' · ')}`,
    ];
}
export function nearLimit(s) {
    const top = s.largest.slice(0, 3).map(([n, b]) => `${n} ${mb(b)}`).join(', ');
    if (s.save > SAVE_MOST * 0.96) return `저장할 때의 크기가 ${mb(s.save)} 입니다: 엔트리 사이트는 약 16 MB 를 넘는 작품을 받지 않습니다. 큰 것: ${top} (줄이는 길: node tools/help.mjs 용량)`;
    if (s.save > SAVE_MOST * 0.6) return `저장할 때의 크기가 ${mb(s.save)} 로, 한도 16 MB 에 가까워집니다. 큰 것: ${top} (node tools/help.mjs 용량)`;
    if (s.all > ALL_MOST * 0.8) return `그림과 소리까지 ${mb(s.all)} 입니다: 한도는 50 MB 입니다. 큰 것: ${s.largest.filter(([n]) => /^(그림|소리)/.test(n)).slice(0, 3).map(([n, b]) => `${n} ${mb(b)}`).join(', ')}`;
    return null;
}
