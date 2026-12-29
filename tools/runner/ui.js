/**
 * What sits on top of the stage: variable, list, timer and answer boxes, speech bubbles and the
 * input field of "ask and wait". Plain DOM, laid out in stage units inside a box that is scaled
 * with the stage.
 */
import { boundsOf } from './collide.js';
import { isNumber } from './helpers.js';

export const OVERLAY_CSS = `
.ea-overlay { position: absolute; left: 0; top: 0; width: 480px; height: 270px; transform-origin: 0 0; pointer-events: none;
  font-family: "Nanum Gothic", "NanumGothic", "Malgun Gothic", sans-serif; font-size: 10pt; color: #000; overflow: hidden; }
.ea-mon { position: absolute; box-sizing: border-box; background: #fff; border: 1px solid #aac5d5; border-radius: 4px;
  height: 24px; line-height: 22px; padding: 0 5px 0 4px; white-space: nowrap; display: flex; align-items: center; pointer-events: auto; cursor: default; }
.ea-mon .ea-name { margin-right: 6px; }
.ea-mon .ea-val { display: inline-block; min-width: 8px; height: 16px; line-height: 16px; padding: 0 7px; border-radius: 8px; color: #fff;
  font-size: 9pt; text-align: center; max-width: 300px; overflow: hidden; text-overflow: ellipsis; }
.ea-mon.ea-slide { height: 40px; flex-wrap: wrap; align-content: center; }
.ea-mon.ea-slide input { flex-basis: 100%; width: 100%; height: 10px; margin: 2px 0 0; accent-color: #4f80ff; }
.ea-list { position: absolute; box-sizing: border-box; background: #fff; border: 1px solid #aac5d5; border-radius: 4px; pointer-events: auto;
  display: flex; flex-direction: column; overflow: hidden; }
.ea-list .ea-title { height: 22px; line-height: 22px; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: none; padding: 0 4px; }
.ea-list .ea-rows { position: relative; flex: 1; overflow-y: auto; overflow-x: hidden; scrollbar-width: thin; }
.ea-list .ea-row { position: absolute; left: 0; right: 0; height: 20px; line-height: 17px; display: flex; font-size: 9pt; }
.ea-list .ea-idx { width: 22px; text-align: center; color: #000; flex: none; overflow: hidden; }
.ea-list .ea-cell { flex: 1; margin-right: 4px; height: 17px; border-radius: 2px; background: #e457dc; color: #fff; padding: 0 4px;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ea-bubble { position: absolute; box-sizing: border-box; background: #fff; border: 2px solid #4f80ff; border-radius: 9px; padding: 9px;
  font-size: 15px; line-height: 18px; white-space: pre; color: #000; }
.ea-bubble::before, .ea-bubble::after { content: ''; position: absolute; left: 10px; bottom: -11px; width: 12px; height: 11px; background: #4f80ff; clip-path: polygon(0 0, 100% 0, 0 100%); }
.ea-bubble::after { left: 12px; bottom: -6px; width: 8px; height: 8px; background: #fff; }
.ea-bubble.ea-west::before { left: auto; right: 10px; clip-path: polygon(0 0, 100% 0, 100% 100%); }
.ea-bubble.ea-west::after { left: auto; right: 12px; clip-path: polygon(0 0, 100% 0, 100% 100%); }
.ea-bubble.ea-below::before, .ea-bubble.ea-below::after, .ea-bubble.ea-think::after { display: none; }
.ea-bubble.ea-think::before { width: 7px; height: 6px; border-radius: 50%; clip-path: none; }
.ea-ask-box { position: absolute; left: 11px; right: 10px; top: 207px; height: 40px; display: flex; gap: 6px; pointer-events: auto; }
.ea-ask-box input { flex: 1; min-width: 0; box-sizing: border-box; height: 40px; border: 1px solid #c8d4e0; border-radius: 5px; padding: 0 12px; font: inherit; font-size: 15px; outline: none; background: #fff; color: #000; }
.ea-ask-box button { flex: none; width: 40px; height: 40px; border: 0; border-radius: 5px; background: #4f80ff; color: #fff; font: inherit; font-size: 20px; font-weight: bold; cursor: pointer; }
`;

const COLORS = { variable: '#4f80ff', slide: '#4f80ff', timer: '#f4af18', answer: '#f57df1' };
const ROW = 20;

function el(tag, className, parent) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (parent) parent.appendChild(node);
    return node;
}

/** How Entry writes a variable's value in its box. */
function shown(value) {
    if (typeof value === 'number' || isNumber(value)) {
        const text = String(value);
        if (text[0] !== '0' && /^-?\d+$/.test(text)) return text;
        const n = Number(value);
        if (Number.isFinite(n)) return n.toFixed(2).replace('.00', '');
    }
    return String(value);
}

export class Overlay {
    constructor(container, vm) {
        this.vm = vm;
        this.root = el('div', 'ea-overlay', container);
        this.monitorLayer = el('div', '', this.root);
        this.bubbleLayer = el('div', '', this.root);
        this.views = new Map(); // monitor -> view
        this.bubbles = [];
        this.version = -1;
        this.askBox = null;
        this.frame = 0;
    }

    setScale(k) {
        this.root.style.transform = `scale(${k})`;
    }

    /* ----------------------------------------------------------------- monitors --- */

    build() {
        this.monitorLayer.textContent = '';
        this.views.clear();
        for (const m of this.vm.monitors) {
            if (!m.visible) continue;
            const view = m.kind === 'list' ? this.listView(m) : this.valueView(m);
            this.views.set(m, view);
        }
        this.version = this.vm.monitorVersion;
    }

    valueView(m) {
        const node = el('div', `ea-mon${m.kind === 'slide' ? ' ea-slide' : ''}`, this.monitorLayer);
        node.style.left = `${m.x + 240}px`;
        node.style.top = `${m.y + 135 - 14}px`;
        const name = el('span', 'ea-name', node);
        name.textContent = m.name;
        const val = el('span', 'ea-val', node);
        val.style.background = COLORS[m.kind] ?? COLORS.variable;
        const view = { node, val, last: undefined, input: null };
        if (m.kind === 'slide') {
            const input = el('input', '', node);
            input.type = 'range';
            input.min = String(m.min);
            input.max = String(m.max);
            const fine = [m.min, m.max].some((v) => !Number.isInteger(v));
            input.step = fine ? '0.01' : '1';
            input.addEventListener('input', () => {
                const v = Number(input.value);
                m.set?.(fine ? Number(v.toFixed(2)) : v);
            });
            for (const type of ['pointerdown', 'mousedown', 'touchstart']) input.addEventListener(type, (event) => event.stopPropagation());
            view.input = input;
        }
        return view;
    }

    listView(m) {
        const node = el('div', 'ea-list', this.monitorLayer);
        node.style.left = `${m.x + 240}px`;
        node.style.top = `${m.y + 135}px`;
        node.style.width = `${(m.width || 100) + 7}px`;
        node.style.height = `${(m.height || 120) + 22}px`;
        const title = el('div', 'ea-title', node);
        title.textContent = m.name;
        const rows = el('div', 'ea-rows', node);
        const spacer = el('div', '', rows);
        spacer.style.width = '1px';
        const view = { node, rows, spacer, pool: [], length: -1, first: -1, texts: [] };
        for (const type of ['wheel', 'pointerdown', 'mousedown', 'touchstart']) rows.addEventListener(type, (event) => event.stopPropagation(), { passive: true });
        return view;
    }

    updateList(m, view) {
        const list = m.get();
        const n = list.length;
        if (view.length !== n) {
            view.spacer.style.height = `${n * ROW}px`;
            view.length = n;
        }
        const height = view.rows.clientHeight || (m.height || 120);
        const first = Math.max(0, Math.floor(view.rows.scrollTop / ROW));
        const count = Math.min(n - first, Math.ceil(height / ROW) + 1);
        const pool = view.pool;
        while (pool.length < count) {
            const row = el('div', 'ea-row', view.rows);
            const idx = el('span', 'ea-idx', row);
            const cell = el('span', 'ea-cell', row);
            pool.push({ row, idx, cell, index: -1, text: null, shown: true });
        }
        for (let i = 0; i < pool.length; i++) {
            const item = pool[i];
            if (i >= count) {
                if (item.shown) { item.row.style.display = 'none'; item.shown = false; }
                continue;
            }
            if (!item.shown) { item.row.style.display = ''; item.shown = true; }
            const index = first + i;
            if (item.index !== index) {
                item.index = index;
                item.row.style.top = `${index * ROW}px`;
                item.idx.textContent = String(index + 1);
            }
            const value = list[index];
            const text = typeof value === 'string' ? value : String(value);
            if (item.text !== text) {
                item.text = text;
                item.cell.textContent = text.length > 200 ? text.slice(0, 200) : text;
            }
        }
    }

    /* ------------------------------------------------------------------ bubbles --- */

    updateBubbles() {
        const list = this.vm.displayList;
        let used = 0;
        for (let i = 0; i < list.length; i++) {
            const e = list[i];
            // (what a hidden object says is not to be seen, what it asks is)
            if (e.kind !== 'entity' || !e.dialog || (!e.visible && e.dialog.mode !== 'ask')) continue;
            let b = this.bubbles[used];
            if (!b) {
                b = { node: el('div', 'ea-bubble', this.bubbleLayer), text: null, mode: null, w: 0, h: 0, on: true };
                this.bubbles[used] = b;
            }
            used++;
            if (!b.on) { b.node.style.display = ''; b.on = true; }
            const dialog = e.dialog;
            if (b.text !== dialog.text || b.mode !== dialog.mode) {
                b.text = dialog.text;
                b.mode = dialog.mode;
                // Entry breaks what is said every 15 letters
                b.node.textContent = (dialog.text.match(/.{1,15}/gs) ?? [' ']).join('\n');
                b.node.className = `ea-bubble${dialog.mode === 'think' ? ' ea-think' : dialog.mode === 'ask' ? ' ea-ask' : ''}`;
                b.w = b.node.offsetWidth;
                b.h = b.node.offsetHeight;
            }
            // above the entity (below when there is no room), on the side towards the middle of the stage; from the size of the text alone
            const box = boundsOf(e), tw = b.w - 22, th = b.h - 22;
            const bx = box[0], by = box[1], bw = box[2] - box[0], bh = box[3] - box[1];
            let cx;
            let cy;
            const above = by - 20 - 2 > -135, left = bx + bw / 2 < 0;
            if (above) cy = Math.max(by - th / 2 - 20 - 10, -135 + th / 2 + 10);
            else cy = Math.min(by + bh + th / 2 + 20 + 10, 135 - th / 2 - 10);
            if (left) cx = Math.min(bx + bw + tw / 2, 240 - tw / 2 - 10);
            else cx = Math.max(bx - tw / 2, -240 + tw / 2 + 10);
            b.node.classList.toggle('ea-west', !left);
            b.node.classList.toggle('ea-below', !above);
            b.of = e.target.id;
            b.box = [cx - b.w / 2, -cy - b.h / 2, cx + b.w / 2, -cy + b.h / 2];      // left, bottom, right, top on the stage
            b.node.style.left = `${cx + 240 - b.w / 2}px`;
            b.node.style.top = `${cy + 135 - b.h / 2}px`;
        }
        for (let i = used; i < this.bubbles.length; i++) {
            const b = this.bubbles[i];
            if (b.on) { b.node.style.display = 'none'; b.on = false; }
        }
    }

    /** what lies over the stage now: [{ of (id), ask, box: [left, bottom, right, top] }] */
    get covers() {
        const out = this.bubbles.filter((b) => b.on && b.box).map((b) => ({ of: b.of, ask: b.mode === 'ask', box: b.box }));
        if (this.askBox) out.push({ of: null, ask: true, box: [-229, -112, 230, -72] });
        return out;
    }

    /* ---------------------------------------------------------------------- ask --- */

    showAsk(focus = true) {
        if (this.askBox) this.hideAsk();
        const box = el('div', 'ea-ask-box', this.root);
        const input = el('input', '', box);
        input.type = 'text';
        input.autocomplete = 'off';
        const button = el('button', '', box);
        button.type = 'button';
        button.textContent = '✓';
        const submit = () => this.vm.submitAnswer(input.value);
        button.addEventListener('click', submit);
        input.addEventListener('keydown', (event) => {
            event.stopPropagation();
            if (event.key === 'Enter' && !event.isComposing) submit();
        });
        input.addEventListener('keyup', (event) => event.stopPropagation());
        for (const type of ['pointerdown', 'mousedown', 'touchstart']) box.addEventListener(type, (event) => event.stopPropagation());
        this.askBox = box;
        if (focus) setTimeout(() => input.focus(), 0);
    }

    hideAsk() {
        this.askBox?.remove();
        this.askBox = null;
    }

    /* ------------------------------------------------------------------- update --- */

    update() {
        this.frame++;
        if (this.version !== this.vm.monitorVersion) this.build();
        for (const [m, view] of this.views) {
            if (m.kind === 'list') { this.updateList(m, view); continue; }
            const value = m.get();
            if (view.last === value) continue;
            view.last = value;
            view.val.textContent = m.kind === 'slide' ? String(value) : m.kind === 'timer' ? (Number(value) || 0).toFixed(1) : shown(value);
            if (view.input && document.activeElement !== view.input) view.input.value = String(Number(value) || 0);
        }
        this.updateBubbles();
    }

    dispose() {
        this.root.remove();
    }
}
