/**
 * Data-table blocks, after Entry's own (block_analysis.js, DataTableSource, dmetTable). A table is
 * { fields: [the names], rows: [[cells]] }. In the blocks row 1 is the row of the names and columns
 * are counted from 1 (or named A, B, ...); in here row 0 is the names, as in Entry.
 *
 * What is not there reads as null, not as 0: works tell "not found" by it (joined with a text it
 * says "null"). An empty text counts as not there too, for reading and for writing.
 */
import { isNumber } from './helpers.js';

const NEW_COLUMN = '새로운 열'; // what Entry calls a column a block has added

/** Column number from a number or spreadsheet letters ("A" -> 1, "AB" -> 28); 0 for anything else. */
export function columnOf(value) {
    if (typeof value === 'number') return value;
    if (typeof value !== 'string') return 0;
    if (isNumber(value)) return parseFloat(value);
    if (!/^[A-Za-z]+$/.test(value)) return 0;
    let n = 0;
    for (let i = 0; i < value.length; i++) n = n * 26 + ((value.charCodeAt(i) & 95) - 64);
    return n;
}

/** "B3" as Entry reads it: letters up to the first digit (or space), then the row; the row is NaN when there is none. */
function cellOf(cell) {
    const text = String(cell || '').toUpperCase();
    let col = 0;
    let i = 0;
    while (i < text.length && isNaN(text[i])) col = col * 26 + (text.charCodeAt(i++) - 64);
    return { col, row: parseInt(text.slice(i), 10) - 1 };
}

/** What a cell holds after a value is put into it: a text that reads as a number is that number. */
export function cellValue(v) {
    if (typeof v !== 'string' || Number.isNaN(parseInt(v, 10))) return v;
    const n = Number(v);
    return Number.isNaN(n) ? v : n;
}

/** The rows of a work's file: { key, value } as Entry saves them (a row without a key is left out), or arrays, which are cut or filled up with 0 to the number of columns. */
export function loadRows(data, width) {
    const rows = [];
    for (const row of Array.isArray(data) ? data : []) {
        if (Array.isArray(row)) rows.push(fitted(row, width));
        else if (row && row.key) rows.push((row.value ?? []).map(cellValue));
    }
    return rows;
}
const fitted = (row, width) => Array.from({ length: width }, (_, i) => (i < row.length ? cellValue(row[i]) : 0));

/** The table as a work finds it when it starts. After a stop Entry makes every row as long as the names, the first time it does not. */
export function resetTable(t, model, fresh) {
    t.fields = model.fields.slice();
    t.rows = model.rows.map((row) => (fresh ? row.slice() : fitted(row, t.fields.length)));
    t.charts = model.charts;
    t.version = (t.version ?? 0) + 1;
}

/** The name of the next new column: the plain one, or with a number after it when that one is taken. */
function newName(fields) {
    let last = 0;
    for (const field of fields) {
        const m = /^(.*?)(\d*)$/s.exec(String(field ?? ''));
        if (m && m[1] === NEW_COLUMN) last = Math.max(last, Number(m[2] || 0) + 1);
    }
    return last > 0 ? NEW_COLUMN + last : NEW_COLUMN;
}

export function makeTableOps(vm) {
    const tableAt = (i) => vm.tables[i] ?? null;
    /** The cell as it is, undefined where there is none. */
    const cell = (t, row, col) => {
        const cells = row === 0 ? t.fields : t.rows[row - 1];
        return cells === undefined ? undefined : cells[col - 1];
    };
    const there = (v) => v === null || v === 0 || !!v;
    const read = (t, row, col) => {
        const v = t === null ? undefined : cell(t, row, col);
        return there(v) ? v : null;
    };
    const touched = (t) => { t.version = (t.version ?? 0) + 1; };
    const write = (t, row, col, value) => {
        if (t === null || !there(cell(t, row, col))) return;
        (row === 0 ? t.fields : t.rows[row - 1])[col - 1] = cellValue(value);
        touched(t);
    };
    const zeros = (n) => new Array(n).fill(0);
    /** The charts follow their columns; the work's own list of them stays as it was. */
    const rechart = (t, change) => { t.charts = t.charts.map((c) => change({ ...c, categoryIndexes: [...(c.categoryIndexes ?? [])] })); };
    const numbers = (t, col) => t.rows.map((row) => { const v = cellValue(row[col - 1]); return typeof v === 'number' ? v : 0; });
    const plus = (a, b) => a + b;

    return {
        tableAppend(i, what) {
            const t = tableAt(i);
            if (!t) return;
            if (what === 'ROW') t.rows.push(zeros(t.fields.length));
            else { t.fields.push(newName(t.fields)); for (const row of t.rows) row.push(0); }
            touched(t);
        },
        tableInsert(i, at, what) {
            const t = tableAt(i);
            if (!t) return;
            if (what === 'ROW') {
                const index = (at || 0) - 1;
                if (index === 0) {
                    // above the names: they become the first row, and the names are zeros
                    t.rows.unshift(t.fields);
                    t.fields = zeros(t.fields.length);
                } else t.rows.splice(index - 1, 0, zeros(t.fields.length));
            } else {
                if (!(at >= 1 && at <= t.fields.length + 1)) throw new Error(`표의 ${at}번째에는 열을 넣을 수 없습니다`);
                t.fields.splice(at - 1, 0, newName(t.fields));
                for (const row of t.rows) row.splice(at - 1, 0, 0);
                rechart(t, (c) => {
                    if (c.xIndex >= at) c.xIndex++;
                    if (c.yIndex >= at) c.yIndex++;
                    c.categoryIndexes = c.categoryIndexes.map((k) => (k >= at ? k + 1 : k));
                    return c;
                });
            }
            touched(t);
        },
        tableDelete(i, at, what) {
            const t = tableAt(i);
            if (!t) return;
            if (what === 'ROW') {
                const index = at - 1;
                if (index === 0) {
                    // the names: the first row takes their place
                    if (!t.rows.length) return;
                    t.fields = t.rows.shift().slice();
                } else if (t.rows[index - 1] !== undefined) t.rows.splice(index - 1, 1);
                else return;
            } else {
                if (!at) return;
                t.fields.splice(at - 1, 1);
                for (const row of t.rows) row.splice(at - 1, 1);
                rechart(t, (c) => {
                    if (c.xIndex === at) { c.xIndex = -1; c.yIndex = -1; c.categoryIndexes = []; } else if (c.xIndex > at) c.xIndex--;
                    if (c.yIndex === at) { c.yIndex = -1; c.categoryIndexes = []; } else if (c.yIndex > at) c.yIndex--;
                    c.categoryIndexes = c.categoryIndexes.filter((k) => k !== at).map((k) => (k > at ? k - 1 : k));
                    return c;
                });
            }
            touched(t);
        },
        tableSet(i, row, col, value) { write(tableAt(i), row - 1, columnOf(col), value); },
        tableSetCell(i, name, value) {
            const { row, col } = cellOf(name);
            write(tableAt(i), row, col, value);
        },
        /** "Save the table as it is now": what a stopped work finds again until the page is closed. */
        tableSave(i) {
            const t = tableAt(i);
            if (!t) return;
            const width = t.fields.length;
            t.rows = t.rows.map((row) => fitted(row, width));
            const model = vm.model.tables[i];
            model.fields = t.fields.slice();
            model.rows = t.rows.map((row) => row.slice());
            model.charts = t.charts;
        },
        tableCount(i, what) {
            const t = tableAt(i);
            if (!t) return 0;
            return what === 'ROW' ? t.rows.length + 1 : what === 'COL' ? t.fields.length : 0;
        },
        tableValue(i, row, col) { return read(tableAt(i), row - 1, columnOf(col)); },
        tableLastValue(i, col) {
            const t = tableAt(i);
            return t ? read(t, t.rows.length, columnOf(col)) : null;
        },
        tableCellValue(i, name) {
            const { row, col } = cellOf(name);
            return read(tableAt(i), row, col);
        },
        tableCalc(i, col, how) {
            const t = tableAt(i);
            if (!t) return 0;
            const values = numbers(t, columnOf(col));
            const n = values.length;
            if (!n) return 0;
            switch (how) {
                case 'SUM': return values.reduce(plus);
                case 'MAX': return values.reduce((a, b) => Math.max(a, b));
                case 'MIN': return values.reduce((a, b) => Math.min(a, b));
                case 'AVG': return values.reduce(plus) / n;
                case 'STDEV': {
                    // of a sample (n - 1): one row alone has none (NaN)
                    const mean = values.reduce(plus) / n;
                    return Math.sqrt(values.map((x) => (x - mean) * (x - mean)).reduce(plus) / (n - 1));
                }
                case 'MEDIAN': {
                    values.sort((a, b) => a - b);
                    const k = Math.floor(n / 2);
                    return (values[k] + values[n - 1 - k]) / 2;
                }
                default: return 0;
            }
        },
        /** Pearson's r to two places, as a text ("0.50"); the number 0 where there is none. */
        tableCoefficient(i, a, b) {
            const t = tableAt(i);
            const n = t ? t.rows.length : 0;
            if (!n) return 0;
            const first = columnOf(b) - 1;
            const second = columnOf(a) - 1;
            const xs = t.rows.map((row) => row[first]);
            const ys = t.rows.map((row) => row[second]);
            const total = (list) => Number(list.reduce((x, y) => Number(x) + Number(y)));
            const squares = (list) => list.reduce((x, y) => x + y ** 2, 0);
            const sx = total(xs);
            const sy = total(ys);
            const den = Math.sqrt((squares(xs) - sx ** 2 / n) * (squares(ys) - sy ** 2 / n));
            if (den === 0) return 0;
            return ((total(xs.map((x, k) => x * ys[k])) - (sx * sy) / n) / den).toFixed(2);
        },
        tableLookup(i, field, value, wanted) {
            const t = tableAt(i);
            if (!t) return null;
            const c = columnOf(field);
            const { rows } = t;
            // Entry compares with ==, which reads a text as a number anew for every cell that holds one:
            // here it is read once, and only cells that are neither go through ==
            const text = typeof value === 'string';
            const n = text ? Number(value) : value;
            const plain = text || typeof value === 'number';
            const is = (v) => {
                if (plain) {
                    if (typeof v === 'number') return v === n;
                    if (text && typeof v === 'string') return v === value;
                }
                // eslint-disable-next-line eqeqeq
                return v == value;
            };
            if (is(t.fields[c - 1])) return read(t, 0, columnOf(wanted));
            for (let k = 0; k < rows.length; k++) if (is(rows[k][c - 1])) return read(t, k + 1, columnOf(wanted));
            return null;
        },
        showTable(i, seconds) { vm.host.showTable?.(tableAt(i), seconds); },
        showChart(i, chart) { vm.host.showTable?.(tableAt(i), undefined, chart); },
        closeTable() { vm.host.showTable?.(null); },
    };
}
