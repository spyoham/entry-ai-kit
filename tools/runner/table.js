/**
 * Data-table blocks. A table is { fields: [names], rows: [[cells]] }.
 * In the blocks row 1 is the header row and columns are counted from 1 (or named A, B, ...).
 */
import { isNumber } from './helpers.js';

/** Column number from a number or spreadsheet letters ("A" -> 1, "AB" -> 28). */
export function columnOf(value) {
    if (isNumber(value)) return parseFloat(String(value));
    const text = String(value ?? '').toUpperCase();
    if (!/^[A-Z]+$/.test(text)) return 0;
    let n = 0;
    for (let i = 0; i < text.length; i++) n = n * 26 + (text.charCodeAt(i) - 64);
    return n;
}
function cellOf(text) {
    const m = /^([A-Za-z]+)(\d+)$/.exec(String(text).trim());
    return m ? { row: Number(m[2]), col: columnOf(m[1]) } : { row: 0, col: 0 };
}

export function makeTableOps(vm) {
    const tableAt = (i) => vm.tables[i] ?? null;
    /** Row r counted with the header as row 1. */
    const rowOf = (t, r) => (r === 1 ? t.fields : t.rows[r - 2] ?? null);
    const read = (t, r, c) => {
        const row = t ? rowOf(t, r) : null;
        const v = row ? row[c - 1] : undefined;
        return v === undefined || v === null ? 0 : v;
    };
    const write = (t, r, c, value) => {
        const row = t ? rowOf(t, r) : null;
        if (row && c >= 1 && c <= row.length && (c | 0) === c) {
            row[c - 1] = value;
            t.version = (t.version ?? 0) + 1;
        }
    };
    const numbers = (t, c) => t.rows.map((row) => (isNumber(row[c - 1]) ? parseFloat(row[c - 1]) || 0 : 0));
    const touched = (t) => { t.version = (t.version ?? 0) + 1; };

    return {
        tableAppend(i, what) {
            const t = tableAt(i);
            if (!t) return;
            if (what === 'ROW') t.rows.push(new Array(t.fields.length).fill(''));
            else { t.fields.push(''); for (const row of t.rows) row.push(''); }
            touched(t);
        },
        tableInsert(i, at, what) {
            const t = tableAt(i);
            if (!t) return;
            if (what === 'ROW') {
                const k = Math.max(0, Math.min(t.rows.length, Math.floor(at) - 2));
                t.rows.splice(k, 0, new Array(t.fields.length).fill(''));
            } else {
                const k = Math.max(0, Math.min(t.fields.length, Math.floor(at) - 1));
                t.fields.splice(k, 0, '');
                for (const row of t.rows) row.splice(k, 0, '');
            }
            touched(t);
        },
        tableDelete(i, at, what) {
            const t = tableAt(i);
            if (!t) return;
            if (what === 'ROW') {
                const k = Math.floor(at) - 2;
                if (k >= 0 && k < t.rows.length) t.rows.splice(k, 1);
            } else {
                const k = Math.floor(at) - 1;
                if (k >= 0 && k < t.fields.length) {
                    t.fields.splice(k, 1);
                    for (const row of t.rows) row.splice(k, 1);
                }
            }
            touched(t);
        },
        tableSet(i, row, col, value) { write(tableAt(i), row, columnOf(col), value); },
        tableSetCell(i, cell, value) {
            const { row, col } = cellOf(cell);
            write(tableAt(i), row, col, value);
        },
        tableCount(i, what) {
            const t = tableAt(i);
            if (!t) return 0;
            return what === 'ROW' ? t.rows.length + 1 : t.fields.length;
        },
        tableValue(i, row, col) { return read(tableAt(i), row, columnOf(col)); },
        tableLastValue(i, col) {
            const t = tableAt(i);
            return t ? read(t, t.rows.length + 1, columnOf(col)) : 0;
        },
        tableCellValue(i, cell) {
            const { row, col } = cellOf(cell);
            return read(tableAt(i), row, col);
        },
        tableCalc(i, col, how) {
            const t = tableAt(i);
            if (!t) return 0;
            const values = numbers(t, columnOf(col));
            const n = values.length;
            if (!n) return 0;
            let sum = 0;
            let max = -Infinity;
            let min = Infinity;
            for (const x of values) {
                sum += x;
                if (x > max) max = x;
                if (x < min) min = x;
            }
            switch (how) {
                case 'SUM': return sum;
                case 'MAX': return max;
                case 'MIN': return min;
                case 'AVG': return sum / n;
                case 'STDEV': {
                    const mean = sum / n;
                    let acc = 0;
                    for (const x of values) acc += (x - mean) * (x - mean);
                    return Math.sqrt(acc / n);
                }
                default: return 0;
            }
        },
        tableCoefficient(i, a, b) {
            const t = tableAt(i);
            if (!t) return 0;
            const xs = numbers(t, columnOf(a));
            const ys = numbers(t, columnOf(b));
            const n = Math.min(xs.length, ys.length);
            if (!n) return 0;
            let sx = 0;
            let sy = 0;
            for (let k = 0; k < n; k++) { sx += xs[k]; sy += ys[k]; }
            const mx = sx / n;
            const my = sy / n;
            let cov = 0;
            let vx = 0;
            let vy = 0;
            for (let k = 0; k < n; k++) {
                const dx = xs[k] - mx;
                const dy = ys[k] - my;
                cov += dx * dy;
                vx += dx * dx;
                vy += dy * dy;
            }
            const den = Math.sqrt(vx * vy);
            return den === 0 ? 0 : cov / den;
        },
        tableLookup(i, field, value, wanted) {
            const t = tableAt(i);
            if (!t) return 0;
            const c = columnOf(field);
            const r = columnOf(wanted);
            for (let row = 1; row <= t.rows.length + 1; row++) {
                // eslint-disable-next-line eqeqeq
                if (read(t, row, c) == value) return read(t, row, r);
            }
            return 0;
        },
        showTable(i, seconds) { vm.host.showTable?.(tableAt(i), seconds); },
        showChart(i, chart) { vm.host.showTable?.(tableAt(i), undefined, chart); },
        closeTable() { vm.host.showTable?.(null); },
    };
}
