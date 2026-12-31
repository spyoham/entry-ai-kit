/**
 * The window of the "open table" and "open chart" blocks: a table as a grid, or one of its charts.
 *
 * What a chart shows is worked out the way Entry's chart tool (entry-tool) reads the table:
 * which rows and columns count, in what order, how a pie adds up and how a histogram fills its
 * bins. `chartData` does that and touches no screen, so it can be tested by itself. The drawing
 * is this file's own (Entry draws with billboard.js and plotly): the same marks in the same
 * colours, not the same pixels.
 */

export const TABLE_CSS = `
.ea-table { position: absolute; inset: 0; display: flex; flex-direction: column; background: #fff; color: #2c313d;
  font-family: "Nanum Gothic", "NanumGothic", "Malgun Gothic", sans-serif; font-size: 12px; }
.ea-table-head { flex: none; height: 30px; display: flex; align-items: center; padding: 0 6px 0 12px; background: #4f80ff; color: #fff; font-weight: bold; }
.ea-table-head span { flex: 1; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.ea-table-head button { flex: none; width: 26px; height: 24px; border: 0; background: none; color: #fff; font-size: 16px; line-height: 1; cursor: pointer; }
.ea-table-body { flex: 1; min-height: 0; position: relative; overflow: auto; }
.ea-table-body table { border-collapse: collapse; }
.ea-table-body th, .ea-table-body td { border: 1px solid #d6e9f4; padding: 3px 8px; white-space: nowrap; max-width: 220px; overflow: hidden; text-overflow: ellipsis; text-align: center; }
.ea-table-body th { position: sticky; top: 0; background: #ecf8ff; font-weight: bold; }
.ea-table-body td.ea-table-n, .ea-table-body th.ea-table-n { background: #f4f4f4; color: #8a8a8a; min-width: 26px; }
.ea-table-body canvas { position: absolute; left: 0; top: 0; width: 100%; height: 100%; }
.ea-table-none { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: #8a8a8a; }
`;

const COLORS = ['#4f80ff', '#f16670', '#6e5ae6', '#00b6b1', '#9fbaff', '#fcad93', '#c5b4ff', '#b3c3cd', '#2d51ac', '#a23941', '#423496', '#2a7d7f'];
const HISTOGRAM_COLORS = ['#4f80ff', '#f16670', '#ffb500'];
const MAX_ROWS = 1000;

/** entry-tool's test for "not a number": text that is no number, and the empty text. */
const notNumber = (v) => Number.isNaN(Number(v)) || v === '';
const round = (v, digits) => { const k = 10 ** digits; return Math.round(v * k) / k; };

/** The table as entry-tool takes it: the names, then the rows, without the empty rows and columns at the end. */
function trimmed(table) {
    let t = [table.fields.slice(), ...table.rows.map((r) => r.slice())];
    for (let r = t.length - 1; r >= 1 && !t[r].some((v) => v); r--) t = t.slice(0, -1);
    for (let c = t[0].length - 1; c >= 1; c--) {
        if (t.some((row) => row[c])) break;
        t = t.map((row) => row.slice(0, -1));
    }
    return t;
}

/** Pearson's r of two columns, to two places, as the scatter matrix writes it. */
export function correlation(a, b) {
    const n = Math.min(a.length, b.length);
    if (n === 0) return 0;
    const x = a.slice(0, n).map(Number);
    const y = b.slice(0, n).map(Number);
    const sum = (list) => list.reduce((s, v) => s + v, 0);
    const sx = sum(x);
    const sy = sum(y);
    const sxx = sum(x.map((v) => v * v));
    const syy = sum(y.map((v) => v * v));
    const sxy = sum(x.map((v, i) => v * y[i]));
    const d = Math.sqrt((sxx - (sx * sx) / n) * (syy - (sy * sy) / n));
    return d === 0 ? 0 : ((sxy - (sx * sy) / n) / d).toFixed(2);
}

/**
 * What a chart of a table shows.
 * @param table { fields, rows }
 * @param chart one of the table's charts: { type, xIndex, yIndex, categoryIndexes, order, bin, boundary, coefficient }
 * @returns { kind: 'none', text } when Entry would draw nothing, else the marks:
 *   bar, line: { kind, categories, series: [{ name, values }] }
 *   pie: { kind, name, of, slices: [{ name, value }] }
 *   scatter: { kind, xName, yName, groups: [{ name, points: [[x, y]] }] }
 *   histogram: { kind, edges, series: [{ name, counts }] }
 *   scatter_matrix: { kind, names, columns, coefficient }
 */
export function chartData(table, chart) {
    const c = chart ?? {};
    const type = c.type ?? 'none';
    const x = c.xIndex ?? -1;
    const y = c.yIndex ?? -1;
    const picked = Array.isArray(c.categoryIndexes) ? c.categoryIndexes : [];
    const none = (text) => ({ kind: 'none', text });
    if (!table) return none('표가 없습니다');
    const t = trimmed(table);
    if (!['bar', 'line', 'pie', 'scatter', 'scatter_matrix', 'histogram'].includes(type)) return none('차트가 없습니다');
    // entry-tool's isDrawable, and the words it shows when a chart is not
    const drawable = (!(type === 'histogram' || x === -1) || (type === 'histogram' && picked.length > 0) || (type === 'scatter_matrix' && picked.length > 1)) &&
        picked.length > 0 && !(type === 'scatter' && y === -1);
    if (!drawable) {
        if (type !== 'histogram' && type !== 'scatter_matrix' && x === -1) return none('가로축을 선택해 주세요');
        if (type === 'scatter' && y === -1) return none('세로축을 선택해 주세요');
        if (type === 'scatter_matrix' && picked.length < 2) return none('계열을 2개 이상 선택해 주세요');
        return none('계열을 선택해 주세요');
    }
    const rows = t.slice(1);
    const width = t[0].length;

    if (type === 'bar' || type === 'line') {
        const counted = x === width; // the "order" column that is not in the table: 1, 2, 3, ...
        const ordered = rows.slice();
        if (!counted && c.order === 'ascending') {
            const numeric = rows.every((row) => !notNumber(row[x]));
            ordered.sort((p, q) => {
                const a = numeric ? Number(p[x]) : p[x];
                const b = numeric ? Number(q[x]) : q[x];
                return a > b ? 1 : a < b ? -1 : 0;
            });
        }
        const seen = [];
        const series = [];
        for (const i of picked) {
            if (!(i >= 0 && i < width)) continue;
            // a name used before gets its count behind it
            const before = seen.filter((n) => n == t[0][i]).length; // eslint-disable-line eqeqeq
            seen.push(t[0][i]);
            series.push({ name: before ? `${t[0][i]} (${before})` : String(t[0][i]), values: ordered.map((row) => Number(row[i])) });
        }
        return { kind: type, categories: ordered.map((row, i) => (counted ? i + 1 : row[x])), series };
    }
    if (type === 'pie') {
        const counted = picked[0] === width; // "how many" in place of a column
        const sums = {};
        for (const row of rows) sums[row[x]] = (sums[row[x]] || 0) + Number(counted ? 1 : row[picked[0]]);
        const slices = Object.entries(sums).sort((p, q) => (p[1] > q[1] ? -1 : p[1] < q[1] ? 1 : 0)).map(([name, value]) => ({ name, value }));
        return { kind: 'pie', name: String(t[0][x]), of: counted ? '개수' : String(t[0][picked[0]]), slices };
    }
    if (type === 'scatter') {
        const groups = new Map();
        for (const row of rows) {
            const key = String(row[picked]); // the list itself is the key there: one column when one is chosen
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push([Number(String(row[x])), Number(String(row[y]))]);
        }
        const named = picked[0] !== width;
        return { kind: 'scatter', xName: String(t[0][x]), yName: String(t[0][y]), groups: [...groups].map(([name, points]) => ({ name: named ? name : '', points })) };
    }
    if (type === 'histogram') {
        const bins = Number(c.bin ?? 5);
        let lo = Number(t[1]?.[picked]) || Number.MAX_SAFE_INTEGER;
        let hi = Number(t[1]?.[picked]) || Number.MIN_SAFE_INTEGER;
        for (const i of picked) for (const row of rows) { const v = Number(row[i]); if (lo > v) lo = v; if (hi < v) hi = v; }
        lo = Math.floor(lo);
        hi = Math.ceil(hi);
        const step = (hi - lo) / bins;
        const series = picked.map((i) => {
            const counts = new Array(bins + 2).fill(0); // counts[k]: bin k (from 1); the rest is entry-tool's scratch
            for (const row of rows) {
                const v = Number(row[i]);
                const k = Math.floor((v - lo) / step);
                let at;
                if (v - hi === 0) at = bins;
                else if (v - lo === 0) at = 1;
                else if (c.boundary === 'right' && round(lo + step * k, 4) === round(v, 4)) at = k;
                else if (c.boundary === 'left' && round(lo + step * (k + 1), 4) === round(v, 4)) at = k + 2;
                else at = k + 1;
                if (at >= 0 && at < counts.length) counts[at]++;
            }
            return { name: String(t[0][i]), counts: counts.slice(1, bins + 1) };
        });
        return { kind: 'histogram', edges: Array.from({ length: bins + 1 }, (_, k) => k * step + lo), series };
    }
    // scatter matrix
    const columns = picked.map((i) => rows.map((row) => row[i]));
    return { kind: 'scatter_matrix', names: picked.map((i) => String(t[0][i])), columns, coefficient: c.coefficient === true };
}

/* ----------------------------------------------------------------------- drawing --- */

/** Round steps for an axis from lo to hi. */
function ticks(lo, hi, wanted = 5) {
    if (!(hi > lo)) { hi = lo + 1; lo -= lo === 0 ? 0 : 1; }
    const raw = (hi - lo) / wanted;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
    const first = Math.floor(lo / step) * step;
    const out = [];
    for (let v = first; v < hi + step * 0.999; v += step) out.push(round(v, 10));
    return out;
}
const label = (v) => (typeof v === 'number' ? (Math.abs(v) >= 1e6 || (v !== 0 && Math.abs(v) < 1e-3) ? v.toExponential(1) : String(round(v, 3))) : String(v));
const finite = (list) => list.filter((v) => Number.isFinite(v));

function drawLegend(g, names, colors, w) {
    let x = 10;
    g.font = '11px "Nanum Gothic", sans-serif';
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    names.forEach((name, i) => {
        if (!name) return;
        const width = g.measureText(name).width + 22;
        if (x + width > w - 6) return;
        g.fillStyle = colors[i % colors.length];
        g.fillRect(x, 6, 10, 10);
        g.fillStyle = '#2c313d';
        g.fillText(name, x + 14, 11);
        x += width;
    });
}

/** The axes of a box; returns how a value goes to a place. */
function frame(g, box, xs, ys) {
    const { l, t, r, b } = box;
    g.strokeStyle = '#e2e2e2';
    g.fillStyle = '#6b6b6b';
    g.lineWidth = 1;
    g.font = '10px "Nanum Gothic", sans-serif';
    const y0 = ys[0];
    const y1 = ys[ys.length - 1];
    const py = (v) => b - ((v - y0) / (y1 - y0)) * (b - t);
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    for (const v of ys) {
        const p = Math.round(py(v)) + 0.5;
        g.beginPath(); g.moveTo(l, p); g.lineTo(r, p); g.stroke();
        g.fillText(label(v), l - 4, p);
    }
    let px = null;
    if (xs) {
        const x0 = xs[0];
        const x1 = xs[xs.length - 1];
        px = (v) => l + ((v - x0) / (x1 - x0)) * (r - l);
        g.textAlign = 'center';
        g.textBaseline = 'top';
        for (const v of xs) {
            const p = Math.round(px(v)) + 0.5;
            g.beginPath(); g.moveTo(p, t); g.lineTo(p, b); g.stroke();
            g.fillText(label(v), p, b + 4);
        }
    }
    g.strokeStyle = '#2c313d';
    g.beginPath(); g.moveTo(l + 0.5, t); g.lineTo(l + 0.5, b + 0.5); g.lineTo(r, b + 0.5); g.stroke();
    return { px, py };
}

/** Draws the marks of chartData into a 2D context of w × h. */
export function drawChart(g, data, w, h) {
    g.clearRect(0, 0, w, h);
    const box = { l: 46, t: 26, r: w - 14, b: h - 30 };
    if (data.kind === 'bar' || data.kind === 'line') {
        const all = finite(data.series.flatMap((s) => s.values));
        const ys = ticks(Math.min(0, ...all), Math.max(0, ...all));
        const { py } = frame(g, box, null, ys);
        const n = data.categories.length;
        const slot = (box.r - box.l) / Math.max(n, 1);
        // the names under the axis, as many as fit
        g.fillStyle = '#6b6b6b';
        g.textAlign = 'center';
        g.textBaseline = 'top';
        const every = Math.max(1, Math.ceil(n / Math.max(1, Math.floor((box.r - box.l) / 44))));
        for (let i = 0; i < n; i += every) {
            const text = String(data.categories[i]);
            g.fillText(text.length > 8 ? text.slice(0, 7) + '…' : text, box.l + slot * (i + 0.5), box.b + 4);
        }
        data.series.forEach((s, k) => {
            g.fillStyle = g.strokeStyle = COLORS[k % COLORS.length];
            if (data.kind === 'bar') {
                const bar = (slot * 0.7) / data.series.length;
                s.values.forEach((v, i) => {
                    if (!Number.isFinite(v)) return;
                    const x = box.l + slot * i + slot * 0.15 + bar * k;
                    g.fillRect(x, Math.min(py(v), py(0)), Math.max(bar - 1, 1), Math.abs(py(v) - py(0)));
                });
            } else {
                g.lineWidth = 2;
                g.beginPath();
                let pen = false;
                s.values.forEach((v, i) => {
                    if (!Number.isFinite(v)) { pen = false; return; }
                    const x = box.l + slot * (i + 0.5);
                    if (pen) g.lineTo(x, py(v)); else g.moveTo(x, py(v));
                    pen = true;
                });
                g.stroke();
                if (n <= 60) s.values.forEach((v, i) => { if (Number.isFinite(v)) { g.beginPath(); g.arc(box.l + slot * (i + 0.5), py(v), 2.5, 0, 7); g.fill(); } });
            }
        });
        drawLegend(g, data.series.map((s) => s.name), COLORS, w);
    } else if (data.kind === 'pie') {
        const total = data.slices.reduce((s, x) => s + (x.value > 0 ? x.value : 0), 0);
        const radius = Math.max(10, Math.min((w * 0.55) / 2, (h - 20) / 2) - 6);
        const cx = 10 + radius;
        const cy = h / 2;
        let a = -Math.PI / 2;
        data.slices.forEach((s, i) => {
            if (!(s.value > 0) || !(total > 0)) return;
            const turn = (s.value / total) * Math.PI * 2;
            g.fillStyle = COLORS[i % COLORS.length];
            g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, radius, a, a + turn); g.closePath(); g.fill();
            a += turn;
        });
        g.font = '11px "Nanum Gothic", sans-serif';
        g.textAlign = 'left';
        g.textBaseline = 'middle';
        const left = cx + radius + 16;
        g.fillStyle = '#2c313d';
        g.fillText(`${data.name} · ${data.of} 합계 ${label(round(total, 2))}`, left, 14);
        const lines = Math.max(1, Math.floor((h - 34) / 16));
        data.slices.slice(0, lines).forEach((s, i) => {
            g.fillStyle = COLORS[i % COLORS.length];
            g.fillRect(left, 26 + i * 16, 10, 10);
            g.fillStyle = '#2c313d';
            const share = total > 0 ? ` ${Math.round((s.value / total) * 100)}%` : '';
            g.fillText(`${String(s.name).slice(0, 18)}${share} (${label(s.value)})`, left + 14, 31 + i * 16);
        });
    } else if (data.kind === 'scatter') {
        const points = data.groups.flatMap((gr) => gr.points).filter(([px, py]) => Number.isFinite(px) && Number.isFinite(py));
        const xs = ticks(points.length ? Math.min(...points.map((p) => p[0])) : 0, points.length ? Math.max(...points.map((p) => p[0])) : 1);
        const ys = ticks(points.length ? Math.min(...points.map((p) => p[1])) : 0, points.length ? Math.max(...points.map((p) => p[1])) : 1);
        const { px, py } = frame(g, box, xs, ys);
        data.groups.forEach((gr, k) => {
            g.fillStyle = COLORS[k % COLORS.length];
            for (const [vx, vy] of gr.points) if (Number.isFinite(vx) && Number.isFinite(vy)) { g.beginPath(); g.arc(px(vx), py(vy), 3, 0, 7); g.fill(); }
        });
        drawLegend(g, data.groups.map((gr) => gr.name), COLORS, w);
        g.fillStyle = '#2c313d';
        g.textAlign = 'right';
        g.textBaseline = 'middle';
        g.fillText(`가로 ${data.xName} · 세로 ${data.yName}`, w - 10, 11);
    } else if (data.kind === 'histogram') {
        const top = Math.max(1, ...data.series.flatMap((s) => s.counts));
        const { px, py } = frame(g, box, data.edges, ticks(0, top));
        data.series.forEach((s, k) => {
            const color = HISTOGRAM_COLORS[k % HISTOGRAM_COLORS.length];
            g.beginPath();
            g.moveTo(px(data.edges[0]), py(0));
            s.counts.forEach((n, i) => { g.lineTo(px(data.edges[i]), py(n)); g.lineTo(px(data.edges[i + 1]), py(n)); });
            g.lineTo(px(data.edges[data.edges.length - 1]), py(0));
            g.closePath();
            g.globalAlpha = 0.3; g.fillStyle = color; g.fill();
            g.globalAlpha = 1; g.strokeStyle = color; g.lineWidth = 2; g.stroke();
        });
        drawLegend(g, data.series.map((s) => s.name), HISTOGRAM_COLORS, w);
    } else if (data.kind === 'scatter_matrix') {
        const n = data.names.length;
        const cw = (w - 16) / n;
        const ch = (h - 16) / n;
        const nums = data.columns.map((col) => col.map(Number));
        const span = nums.map((col) => { const f = finite(col); const lo = Math.min(...f); const hi = Math.max(...f); return f.length ? [lo, hi > lo ? hi : lo + 1] : [0, 1]; });
        g.font = '11px "Nanum Gothic", sans-serif';
        for (let row = 0; row < n; row++) {
            for (let col = 0; col < n; col++) {
                const x0 = 8 + col * cw;
                const y0 = 8 + row * ch;
                g.strokeStyle = '#c9c9c9';
                g.strokeRect(Math.round(x0) + 0.5, Math.round(y0) + 0.5, cw - 4, ch - 4);
                g.fillStyle = '#2c313d';
                g.textAlign = 'center';
                g.textBaseline = 'middle';
                if (row === col) { g.fillText(data.names[row].slice(0, 12), x0 + cw / 2 - 2, y0 + ch / 2 - 2); continue; }
                if (data.coefficient && row > col) { g.fillText(String(correlation(data.columns[col], data.columns[row])), x0 + cw / 2 - 2, y0 + ch / 2 - 2); continue; }
                g.fillStyle = '#4f80ff';
                for (let i = 0; i < nums[col].length; i++) {
                    const vx = nums[col][i];
                    const vy = nums[row][i];
                    if (!Number.isFinite(vx) || !Number.isFinite(vy)) continue;
                    const px = x0 + 5 + ((vx - span[col][0]) / (span[col][1] - span[col][0])) * (cw - 14);
                    const py = y0 + ch - 9 - ((vy - span[row][0]) / (span[row][1] - span[row][0])) * (ch - 14);
                    g.beginPath(); g.arc(px, py, 2, 0, 7); g.fill();
                }
            }
        }
    }
}

/* ------------------------------------------------------------------------ window --- */

function el(tag, className, parent) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (parent) parent.appendChild(node);
    return node;
}

export class TableWindow {
    /**
     * @param container the stage's element
     * @param before    the window goes under this child of it (the start button's cover)
     * @param now       the work's clock in ms: the window that is open for some seconds closes by it
     */
    constructor(container, before, now) {
        this.container = container;
        this.before = before ?? null;
        this.now = now;
        this.node = null;
        this.table = null;
        this.chart = undefined;
        this.version = undefined;
        this.until = null;
    }

    get open() { return this.node !== null; }

    /**
     * @param table   { name, fields, rows, charts, version } or null to close
     * @param seconds close again after so long (the "open for … seconds" block)
     * @param chart   which of the table's charts (a number); the table itself when not given
     */
    show(table, seconds, chart) {
        this.hide();
        if (!table) return;
        this.table = table;
        this.chart = chart;
        const node = (this.node = el('div', 'ea-table'));
        this.container.insertBefore(node, this.before);
        // a click in the window is not a click on the work
        for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchend', 'wheel']) {
            node.addEventListener(type, (event) => event.stopPropagation());
        }
        const head = el('div', 'ea-table-head', node);
        this.title = el('span', '', head);
        const close = el('button', '', head);
        close.type = 'button';
        close.textContent = '✕';
        close.title = '닫기';
        close.addEventListener('click', () => this.hide());
        this.body = el('div', 'ea-table-body', node);
        this.render();
        if (seconds !== undefined) this.until = this.now() + Math.max(0, Number(seconds) || 0) * 1000;
    }

    render() {
        const { table, body } = this;
        this.version = table.version;
        body.textContent = '';
        if (this.chart === undefined) {
            this.title.textContent = table.name;
            const grid = el('table', '', body);
            const top = el('tr', '', grid);
            el('th', 'ea-table-n', top);
            for (const name of table.fields) el('th', '', top).textContent = String(name);
            const shown = Math.min(table.rows.length, MAX_ROWS);
            for (let r = 0; r < shown; r++) {
                const tr = el('tr', '', grid);
                el('td', 'ea-table-n', tr).textContent = String(r + 1);
                for (let c = 0; c < table.fields.length; c++) el('td', '', tr).textContent = String(table.rows[r][c] ?? '');
            }
            if (shown < table.rows.length) {
                const more = el('td', 'ea-table-n', el('tr', '', grid));
                more.colSpan = table.fields.length + 1;
                more.textContent = `… ${table.rows.length - shown}행이 더 있습니다`;
            }
            return;
        }
        const chart = (table.charts ?? [])[Number(this.chart) || 0];
        this.title.textContent = chart?.title ? `${table.name} · ${chart.title}` : table.name;
        const data = chartData(table, chart);
        if (data.kind === 'none') { el('div', 'ea-table-none', body).textContent = data.text; return; }
        const canvas = el('canvas', '', body);
        const rect = body.getBoundingClientRect();
        const w = Math.max(120, rect.width);
        const h = Math.max(90, rect.height);
        const ratio = Math.min(self.devicePixelRatio || 1, 3);
        canvas.width = Math.round(w * ratio);
        canvas.height = Math.round(h * ratio);
        const g = canvas.getContext('2d');
        g.scale(ratio, ratio);
        drawChart(g, data, w, h);
    }

    /** Every frame: the window's time may be over; a table that was written to is shown anew. */
    update() {
        if (!this.node) return;
        if (this.until !== null && this.now() >= this.until) { this.hide(); return; }
        if (this.table.version !== this.version) this.render();
    }

    /** The stage changed its size. */
    resize() {
        if (this.node && this.chart !== undefined) this.render();
    }

    hide() {
        this.until = null;
        this.node?.remove();
        this.node = null;
        this.table = null;
    }
}
