// Data tables of a work: `tables` in work.mjs -> what Entry keeps, and back (tools/import.mjs).
//   tables: { 점수표: { columns: ['이름', '수학'], rows: [['민수', 90], ['지우', 85]], charts: [{ type: 'bar', title: '수학 점수', x: '이름', values: ['수학'] }] },
//             학생: 'data/학생.csv' }        a file with the names of the columns in its first line
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';

const CHARTS = ['bar', 'line', 'pie', 'scatter', 'histogram', 'scatter_matrix'];
const MOST = 5000;

/** the rows of a CSV text: commas, or tabs; "a ""b"" c" in quotes */
export function readCsv(text) {
    const s = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n'), cut = !s.split('\n')[0].includes(',') && s.split('\n')[0].includes('\t') ? '\t' : ',';
    const rows = [[]];
    let cell = '', quoted = false;
    for (let i = 0; i <= s.length; i++) {
        const c = s[i];
        if (quoted) { if (c === undefined) quoted = false; else if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; if (c !== undefined) continue; }
        if (c === '"' && cell === '') { quoted = true; continue; }
        if (c === cut || c === '\n' || c === undefined) { rows.at(-1).push(cell.trim()); cell = ''; if (c === '\n') rows.push([]); } else cell += c;
    }
    return rows.filter((r) => r.some((v) => v !== ''));
}
const number = (v) => (typeof v === 'string' && v.trim() !== '' && String(Number(v)) === v.trim() ? Number(v) : v);

/** -> { list: what goes into the project, known: { name: { id, columns, charts } } for the compiler }. fail(message) stops the build */
export function makeTables(tables = {}, dir, fail, ids = {}) {
    const list = [], known = {};
    Object.entries(tables).forEach(([name, given], n) => {
        let t = given;
        if (typeof given === 'string') {
            const file = path.join(dir, given);
            if (!fs.existsSync(file)) fail(`tables.${name}: 파일 ${given} 이 없습니다`);
            const [columns, ...rows] = readCsv(fs.readFileSync(file, 'utf8'));
            t = { columns: columns ?? [], rows };
        }
        if (!Array.isArray(t?.columns) || !Array.isArray(t.rows ?? []) || !(t.rows ?? []).every(Array.isArray)) fail(`tables.${name}: { columns: ['이름', '점수'], rows: [['민수', 90], …] } 나 'data/파일.csv' 로 적습니다`);
        const columns = t.columns.map(String), id = ids[name] ?? 'tb' + String(n + 1).padStart(2, '0'), rows = t.rows ?? [];
        const twice = columns.find((c, i) => columns.indexOf(c) !== i);
        if (twice !== undefined && !t.raw) fail(`tables.${name}: 열 이름 '${twice}' 이(가) 두 번 나옵니다`);
        const long = rows.findIndex((r) => r.length !== columns.length);
        if (long >= 0 && !t.raw) fail(`tables.${name}: ${long + 1}번째 줄의 칸이 ${rows[long].length}개입니다 (열은 ${columns.length}개)`);
        if (rows.length > MOST) fail(`tables.${name}: ${rows.length}줄 — ${MOST}줄까지로 나눕니다`);
        const at = (c, chart) => { const i = typeof c === 'number' ? c : columns.indexOf(String(c)); if (i < 0) fail(`tables.${name}: 차트 '${chart.title ?? ''}' 의 열 '${c}' 이(가) 없습니다 (${columns.join(', ')})`); return i; };
        const charts = (t.charts ?? []).map((c, i) => {
            if (c.raw) return c.raw;
            if (!CHARTS.includes(c.type)) fail(`tables.${name}: 차트의 type 은 ${CHARTS.join(', ')} 가운데 하나입니다 ('${c.type}')`);
            return { id: `${id}c${i}`, type: c.type, title: c.title ?? `${name} 차트`, xIndex: c.x === undefined ? -1 : at(c.x, c), yIndex: c.y === undefined ? -1 : at(c.y, c), categoryIndexes: (c.values ?? []).map((v) => at(v, c)), order: c.order ?? 'none', bin: c.bin ?? 5, boundary: 'right', coefficient: !!c.coefficient };
        });
        list.push({ id, name, fields: columns, data: rows.map((r, i) => ({ key: `${id}${i.toString(36)}`, value: r.map(number) })), chart: charts });
        known[name] = { id, columns, charts };
    });
    return { list, known };
}
