// Looks at the pictures of a check the way a person would: texts that cannot be read, things that never come to be seen,
// a screen of one flat colour. Every object in question is drawn with and without it, and the pixels are compared.
// In the browser (sheet.html). Part of the Entry AI kit. Made by spyoham.
import { textBounds } from './runner/text.js';
import { beyond } from './lines.mjs';

const W = 960, H = 540;
const light = (r, g, b) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** a plate for texts (pic.panel), with or without a title */
const isPlate = (o) => /^panel(_title)?$/.test(o.picture?.name ?? '');
/** the middle of what can be written on, half its height, and the lower edge of the band of the title (as panel in art.mjs draws them) */
function face(o) {
    // (its picture has DENSITY = 2 pixels for a unit of the stage)
    const s = Math.abs(o.scaleY) * 2, half = (o.height * s) / 4, band = o.picture.name === 'panel_title' ? Math.min(34, (o.height / 2) * 0.3) * s : 0;
    const top = o.y + half - 2 * s - band, bottom = o.y - half + 7 * s;
    return { y: o.y - band / 2, half: half - band / 2, top, bottom, band };
}

/** what stays in its place to be read or pressed: buttons, sliders, the display, plates of texts, graphs. -> its edges [left, bottom, right, top], or null */
function fixture(o, plated) {
    const { id } = o.target, name = o.picture?.name ?? '';
    if (!(/^(보통|올림|누름|고름)/.test(name) || /^(slider|graph)$/.test(name) || (/^hud\d+/.test(id) && o.type !== 'textBox') || (isPlate(o) && plated.has(id)))) return null;
    // (without the shadow at the edge of the picture)
    const w = (o.width * Math.abs(o.scaleX)) / 2 - 2.5, h = (o.height * Math.abs(o.scaleY)) / 2 - 2.5;
    return [o.x - w, o.y - h, o.x + w, o.y + h];
}
const shown = (id) => id.replace(/_(track|plate)$/, '');

// (vm.displayList goes from the back to the front)
export class Eyes {
    /** own: the ids of what the maker has drawn (pic.svg, pic.paint …) */
    constructor(renderer, vm, own = []) { this.renderer = renderer; this.vm = vm; this.own = new Set(own); this.ruled = new Map(); this.texts = new Map(); this.things = new Map(); this.across = new Map(); this.under = new Map(); this.over = new Map(); this.wide = new Map(); this.cut = new Map(); this.half = new Map(); this.pairs = new Map(); this.close = new Map(); this.began = new Set(); this.lids = new Map(); this.small = new Map(); this.band = new Map(); this.high = new Map(); this.flat = []; this.flatOf = new Map(); }

    /** the stage as it is, the part r of it: pixels from the lower left */
    _read(r) {
        const { gl } = this.renderer, out = new Uint8Array(r.w * r.h * 4);
        this.renderer.draw();
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.readPixels(r.x, r.y, r.w, r.h, gl.RGBA, gl.UNSIGNED_BYTE, out);
        return out;
    }
    _rect(left, right, bottom, top) {
        const x = Math.max(0, Math.floor((left + 240) * 2)), y = Math.max(0, Math.floor((bottom + 135) * 2));
        return { x, y, w: Math.min(W, Math.ceil((right + 240) * 2)) - x, h: Math.min(H, Math.ceil((top + 135) * 2)) - y };
    }
    /** where the letters of a text box are: [left, bottom, right, top] on the stage */
    _place(e) {
        // (several lines without line breaks: Entry takes them for one long line, and measures that)
        const seen = !e.lineBreak && /\n/.test(e.text) ? textBounds(e) : null;
        if (seen) return [e.x + seen[0] * Math.abs(e.scaleX), e.y - seen[3] * Math.abs(e.scaleY), e.x + seen[2] * Math.abs(e.scaleX), e.y - seen[1] * Math.abs(e.scaleY)];
        const w = e.width * Math.abs(e.scaleX), h = e.height * Math.abs(e.scaleY), left = e.x - (e.lineBreak || e.textAlign === 0 ? w / 2 : e.textAlign === 1 ? 0 : w);
        // (without line breaks the place of the object is the middle of the FIRST line)
        const lines = String(e.text).split('\n').length, line = h / lines;
        return e.lineBreak ? [left, e.y - h / 2, left + w, e.y + h / 2] : [left, e.y - line * (lines - 0.5), left + w, e.y + line / 2];
    }
    _without(e, r) { e.visible = false; const p = this._read(r); e.visible = true; return p; }

    /** what stands half behind a text: an edge, a face or a ball that runs through the letters */
    _behind(e, r, name, mine) {
        const { vm } = this, at = vm.displayList.indexOf(e);
        const reach = (o) => { const s = Math.hypot(o.width * o.scaleX, o.height * o.scaleY) / 2, x = (o.x + 240) * 2, y = (o.y + 135) * 2; return x + s * 2 > r.x && x - s * 2 < r.x + r.w && y + s * 2 > r.y && y - s * 2 < r.y + r.h; };
        const others = vm.displayList.slice(0, at).filter((o) => o.kind === 'entity' && o.visible && o.type !== 'textBox' && o.picture && o.alpha > 0.3 && o.width * Math.abs(o.scaleX) > 14 && o.width * Math.abs(o.scaleX) < 470 && mine(o.target.id) && reach(o)).slice(0, 12);
        // (a plate that is under the whole text is what a text should have)
        const half = (o) => o.width * Math.abs(o.scaleX) / 2;
        const own = (o) => isPlate(o) || (/_(plate|track)$/.test(o.target.id) && o.target.id.replace(/_[a-z]+$/, '') === e.target.id.replace(/_(label|high|half|low)$/, ''));
        const under = (o) => own(o) && (o.x - half(o) + 240) * 2 <= r.x + 8 && (o.x + half(o) + 240) * 2 >= r.x + r.w - 8;
        // (what is behind such a plate shines through a little: no matter)
        const plate = others.map(under).lastIndexOf(true), before = others.slice(plate + 1);
        if (!before.length) return;
        e.visible = false;
        const bare = this._read(r);
        for (const o of before) {
            // its own plate, too short for it
            if (isPlate(o) && Math.abs(o.y - (r.y + r.h / 2) / 2 + 135) < 10 && half(o) * 4 > r.w * 0.45 && half(o) * 4 < r.w) { this.wide.set(e.target.id, { plate: o.target.id, name, w: Math.round(r.w / 2), p: Math.round(half(o) * 2) }); continue; }
            const b = this._without(o, r);
            let n = 0;
            for (let i = 0; i < b.length; i += 4) if (Math.abs(bare[i] - b[i]) + Math.abs(bare[i + 1] - b[i + 1]) + Math.abs(bare[i + 2] - b[i + 2]) > 40) n++;
            const share = n / (b.length / 4), key = e.target.id + '/' + o.target.id;
            if (share > 0.06 && share < 0.85) { const k = this.across.get(key) ?? { text: e.target.id, thing: o.target.id, name, times: 0 }; k.times++; this.across.set(key, k); }
        }
        e.visible = true;
    }

    /**
     * Letters across a line that is drawn in the picture behind them: the border of a panel, of a table. (Of things that are
     * objects of their own _behind tells.) a: the place r as it is, b: without the text, all: the whole stage.
     * Not told: what goes over the whole stage (a horizon, a floor), what comes again and again (lined paper, squares), a shine.
     */
    _ruled(e, r, name, a, b, all) {
        const off = (p, i, q, j) => Math.abs(p[i] - q[j]) + Math.abs(p[i + 1] - q[j + 1]) + Math.abs(p[i + 2] - q[j + 2]), EDGE = 60;
        // the lines of the text: { low, high, left, right } in pixels of r
        const lines = [];
        for (let y = 0; y < r.h; y++) {
            let left = -1, right = -1;
            for (let x = 0; x < r.w; x++) { const i = (y * r.w + x) * 4; if (off(a, i, b, i) > 40) { if (left < 0) left = x; right = x; } }
            if (left < 0) continue;
            const k = lines.at(-1);
            if (k && y - k.high <= 3) Object.assign(k, { high: y, left: Math.min(k.left, left), right: Math.max(k.right, right) }); else lines.push({ low: y, high: y, left, right });
        }
        // an edge at (x, y) of the stage, between it and two pixels further up (or to the right)
        const edge = (p, w, x, y, up) => off(p, (y * w + x) * 4, p, ((up ? y + 2 : y) * w + (up ? x : x + 2)) * 4) >= EDGE;
        for (const l of lines) for (const up of [true, false]) {
            const tall = l.high - l.low, long = l.right - l.left;
            if (tall < 10 || long < 24) continue;
            const [from, to, across0, across1] = up ? [l.low + tall * 0.15, l.high - tall * 0.15 - 2, l.left, l.right] : [l.left + 4, l.right - 6, l.low, l.high];
            const found = [];       // (one border may lie right beside another that is meant so)
            for (let k = Math.ceil(from), was = -9; k <= to; k++) {
                let n = 0;
                for (let j = across0; j <= across1; j++) if (edge(b, r.w, up ? j : k, up ? k : j, up)) n++;
                if (n < 0.95 * (across1 - across0 + 1)) continue;
                if (k - was > 1) found.push(k);
                was = k;
            }
            for (const at of found) {
                // how far it goes (on the whole stage, over gaps of 3)
                const K = at + (up ? r.y : r.x), size = up ? W : H, there = (j) => [0, -1, 1].some((d) => K + d >= 0 && K + d + 2 < (up ? H : W) && edge(all, W, up ? j : K + d, up ? K + d : j, up));
                const reach = (j, step) => { let end = j; for (let gap = 0; j >= 0 && j < size && gap < 6; j += step) { if (there(j)) { end = j; gap = 0; } else gap++; } return end; };
                const o0 = up ? r.x : r.y, first = reach(across0 + o0 - 1, -1), last = reach(across1 + o0 + 1, 1), length = last - first;
                if (length < (up ? long + 8 : 3 * tall) || length > 0.97 * size) continue;
                // the colours of both sides and of the line itself (its place: the strongest within 5 units)
                const mean = (k, p = b) => { const s = [0, 0, 0]; for (let j = across0; j <= across1; j++) for (let c = 0; c < 3; c++) s[c] += p[((up ? k : j) * r.w + (up ? j : k)) * 4 + c]; return s.map((v) => v / (across1 - across0 + 1)); };
                const most = (up ? r.h : r.w) - 1, near = mean(Math.max(0, at - 1)), on = mean(Math.min(most, at + 3)), far = mean(Math.min(most, at + 12)), apart = (p, q) => p.reduce((s, v, c) => s + Math.abs(v - q[c]), 0);
                const thin = apart(near, on) >= EDGE && apart(on, far) >= EDGE;
                if (!thin) {
                    if (!up) continue;
                    // (a shine or a shade over the same colour)
                    const [dark, light] = [near, on].sort((p, q) => p[0] + p[1] + p[2] - q[0] - q[1] - q[2]), even = (v, most2) => Math.max(...v) - Math.min(...v) < 0.12 && v[0] + v[1] + v[2] < 3 * most2;
                    if (even(dark.map((v, c) => (light[c] - v) / Math.max(1, 255 - v)), 0.7) || even(dark.map((v, c) => (light[c] - v) / Math.max(1, light[c])), 0.5)) continue;
                }
                // the same again and again: beside the letters, where the line goes on
                const beside = last - (across1 + o0) > (across0 + o0) - first ? Math.min(last - 1, across1 + o0 + 6) : Math.max(first + 1, across0 + o0 - 6), marks = [];
                for (let k = Math.max(0, K - 260); k < Math.min((up ? H : W) - 3, K + 260); k++) if (edge(all, W, up ? beside : k, up ? k : beside, up) && !(marks.length && k - marks.at(-1)[1] <= 8)) marks.push([k, k]); else if (marks.length && edge(all, W, up ? beside : k, up ? k : beside, up)) marks.at(-1)[1] = k;
                const mid = marks.map(([p, q]) => (p + q) / 2), own = mid.findIndex((m, i) => K >= marks[i][0] - 3 && K <= marks[i][1] + 3);
                if (own >= 0 && mid.some((m, i) => i !== own && mid.some((n) => Math.abs((n - m) - (m - mid[own])) < 3 && Math.abs(m - mid[own]) > 8))) continue;
                // whose picture: the foremost without which the line is gone, and that goes on behind it
                e.visible = false;
                const beyond = (o) => { const half = (up ? o.height * o.scaleY : o.width * o.scaleX) / 2, at2 = K / 2 - (up ? 135 : 240); return Math.abs(half) - Math.abs(at2 - (up ? o.y : o.x)) > 6; };
                const whose = this.vm.displayList.slice(0, this.vm.displayList.indexOf(e)).reverse().filter((o) => o.kind === 'entity' && o.visible && o.picture && o.type !== 'textBox' && o.alpha > 0.5).slice(0, 12).find((o) => { const c = this._without(o, r); return apart(mean(Math.max(0, at - 1), c), mean(Math.min(most, at + 3), c)) < EDGE / 2; });
                e.visible = true;
                if (!whose || !this.own.has(whose.target.id) || !beyond(whose)) continue;
                // which way out is shorter
                const low = up ? l.low : l.left, high = up ? l.high : l.right, out = high - at > at - low;
                this.ruled.set(e.target.id, { name, of: whose.target.id, up, at: Math.round(K / 2 - (up ? 135 : 240)), by: Math.ceil((out ? at - low : high - at) / 2) + 4, way: up ? (out ? '위' : '아래') : out ? '오른' : '왼' });
                return;
            }
        }
    }

    /** a plate (pic.panel) with something standing over its edge: a plate is for texts */
    _plate(e, name, mine) {
        const { vm } = this, box = (o) => { const w = o.width * Math.abs(o.scaleX) / 2, h = o.height * Math.abs(o.scaleY) / 2; return [o.x - w, o.y - h, o.x + w, o.y + h]; };
        const p = box(e), r = this._rect(...[p[0], p[2], p[1], p[3]]);
        if (e.width * Math.abs(e.scaleX) > 440 || e.rotation % 360 || r.w < 8 || r.h < 8) return;
        for (const o of vm.displayList.slice(vm.displayList.indexOf(e) + 1).filter((q) => q.kind === 'entity' && q.visible && q.type !== 'textBox' && q.picture && q.alpha > 0.3 && mine(q.target.id) && !/^(보통|올림|누름|고름)/.test(q.picture.name)).slice(0, 12)) {
            const b = box(o), area = (b[2] - b[0]) * (b[3] - b[1]), shared = Math.max(0, Math.min(p[2], b[2]) - Math.max(p[0], b[0])) * Math.max(0, Math.min(p[3], b[3]) - Math.max(p[1], b[1]));
            if (area < 200 || shared > 0.7 * area || shared < 0.05 * (p[2] - p[0]) * (p[3] - p[1])) continue;
            const a = this._read(r), c = this._without(o, r);
            let n = 0;
            for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - c[i]) + Math.abs(a[i + 1] - c[i + 1]) + Math.abs(a[i + 2] - c[i + 2]) > 40) n++;
            if (n > 0.05 * (a.length / 4)) { const k = this.over.get(e.target.id) ?? { name, by: new Set() }; k.by.add(o.target.id); this.over.set(e.target.id, k); }
        }
    }

    /** the only text on a plate, up or down on it with the rest of the plate empty. letters: id -> [lowest, highest] of the letters seen */
    _middle(e, name, mine, letters) {
        const { vm } = this, w = e.width * Math.abs(e.scaleX) / 2, { y: middle, half: h } = face(e), id = e.target.id;
        if (h < 28 || e.rotation % 360) return;
        // (what has only a corner on it does not count)
        const shared = (d, a, b) => Math.max(0, Math.min(a, d + b) - Math.max(-a, d - b)) / Math.max(1, Math.min(2 * a, 2 * b));
        const on = vm.displayList.slice(vm.displayList.indexOf(e) + 1).filter((o) => o.kind === 'entity' && o.visible && mine(o.target.id) && (o.type !== 'textBox' || String(o.text).trim()) && shared(o.x - e.x, w, o.width * Math.abs(o.scaleX) / 2) * shared(o.y - middle, h, o.height * Math.abs(o.scaleY) / 2) > 0.1);
        // (what a pen has drawn may stand on it)
        if (vm.displayList.slice(vm.displayList.indexOf(e) + 1).some((o) => o.kind !== 'entity' && o.count > 0)) return;
        const [text] = on, at = on.length === 1 && text.type === 'textBox' && !text.isClone ? letters.get(text.target.id) : null;
        if (!at) return;
        const [low, high] = at, off = (low + high) / 2 - middle, k = this.half.get(id) ?? { text: text.target.id, seen: 0, off: 0 };
        this.half.set(id, k);
        k.seen++;
        // (lines that begin at the top of a box are read so, when there are some of them)
        if (Math.abs(off) > Math.max(9, 0.26 * h) && high - low < (text.lineBreak ? 0.7 : 1.1) * h && low > middle - h && high < middle + h) { k.off++; Object.assign(k, { name, side: off > 0 ? '위' : '아래', h: Math.round(2 * h), y: Math.round(middle), at: Math.round((low + high) / 2), line: text.lineBreak }); }
    }

    /** controls, displays and plates that lie half over each other. least: how much of the smaller one */
    _pairs(fixed, name, into = this.pairs, least = 0) {
        for (const [i, a] of fixed.entries()) for (const b of fixed.slice(i + 1)) {
            const w = Math.min(a.box[2], b.box[2]) - Math.max(a.box[0], b.box[0]), h = Math.min(a.box[3], b.box[3]) - Math.max(a.box[1], b.box[1]);
            const area = (q) => (q[2] - q[0]) * (q[3] - q[1]), key = [a, b].map((q) => shown(q.id)).join(' ');
            // (one that lies on the other as a whole is meant so)
            if (w < 3 || h < 3 || w * h < least * Math.min(area(a.box), area(b.box)) || w * h > 0.85 * Math.min(area(a.box), area(b.box)) || into.has(key)) continue;
            into.set(key, { ids: [a, b].map((q) => shown(q.id)), w: Math.round(w), h: Math.round(h), name });
        }
    }

    /** letters that something fixed in front of them hides: r the place of the text, alone the letters by themselves, a as it is, b without the text */
    _lid(e, r, alone, a, b, fixed, name) {
        const hidden = [];
        let all = 0;
        for (let i = 0; i < alone.length; i += 4) if (alone[i] < 70) { all++; if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) <= 12) hidden.push(i); }
        // (half a letter)
        if (hidden.length < Math.max(24, 0.35 * all / String(e.text).replace(/\s/g, '').length)) return;
        const { vm } = this, at = vm.displayList.indexOf(e);
        for (const f of fixed) {
            if (vm.displayList.indexOf(f.o) < at || f.id === e.target.id + '_plate') continue;
            const c = this._without(f.o, r);
            let n = 0;
            for (const i of hidden) if (Math.abs(a[i] - c[i]) + Math.abs(a[i + 1] - c[i + 1]) + Math.abs(a[i + 2] - c[i + 2]) > 40) n++;
            if (n > hidden.length / 2) { this.lids.set(e.target.id, { by: shown(f.id), name }); return; }
        }
    }

    /** a text that runs into the title of its plate, or is higher than the plate. letters as above */
    _fits(e, name, mine, [low, high]) {
        const { vm } = this, [left, , right] = this._place(e), x = (left + right) / 2, y = (low + high) / 2;
        const o = vm.displayList.slice(0, vm.displayList.indexOf(e)).reverse().find((q) => q.kind === 'entity' && q.visible && isPlate(q) && mine(q.target.id) && !(q.rotation % 360) && Math.abs(x - q.x) < q.width * Math.abs(q.scaleX) / 2 && Math.abs(y - q.y) < q.height * Math.abs(q.scaleY) / 2);
        if (!o) return;
        const { top, bottom, band, y: middle } = face(o);
        if (band && high > top + 1.5 && low < top - 1.5) { const k = this.band.get(e.target.id); if (!k || high - top > k.by) this.band.set(e.target.id, { plate: o.target.id, name, by: high - top }); }
        // (a label that sits on the edge of a plate is meant so)
        else if (high - low > top - bottom - 1 && Math.abs(y - middle) < (top - bottom) / 3 + 3) { const k = this.high.get(e.target.id); if (!k || high - low > k.h) this.high.set(e.target.id, { plate: o.target.id, name, h: high - low, p: top - bottom, all: o.height * Math.abs(o.scaleY) }); }
    }

    /** at a picture. mine: false for the objects that the kit put in; covers: the speech bubbles and the field of a question */
    look(name, mine, covers = []) {
        const { vm } = this;
        // (under the end screen of the kit everything is dark and half covered, as it should be)
        if (vm.displayList.some((e) => e.kind === 'entity' && e.visible && /^end\d+_shade$/.test(e.target.id))) return;
        const list = vm.displayList.filter((e) => e.kind === 'entity' && !e.isClone && e.visible && mine(e.target.id));
        const all = this._read({ x: 0, y: 0, w: W, h: H });
        const part = (r) => { const out = new Uint8Array(r.w * r.h * 4); for (let y = 0; y < r.h; y++) out.set(all.subarray(((r.y + y) * W + r.x) * 4, ((r.y + y) * W + r.x + r.w) * 4), y * r.w * 4); return out; };

        // what a speech bubble or the field of a question lies on: texts, clones too
        if (covers.length) for (const e of vm.displayList) {
            if (e.kind !== 'entity' || !e.visible || e.type !== 'textBox' || !mine(e.target.id) || !String(e.text).trim() || e.rotation % 360) continue;
            const place = this._place(e), { id } = e.target;
            for (const c of covers) {
                if (c.of === id) continue;
                const over = Math.max(0, Math.min(place[2], c.box[2]) - Math.max(place[0], c.box[0])) * Math.max(0, Math.min(place[3], c.box[3]) - Math.max(place[1], c.box[1]));
                if (over > 0.12 * (place[2] - place[0]) * (place[3] - place[1])) this.under.set(id + (c.of ?? ''), { id, name, of: c.of, ask: c.ask });
            }
        }
        // what is to be clicked, and hardly can be
        for (const e of vm.displayList) {
            if (e.kind !== 'entity' || !e.visible || !e.picture || !e.target.hats?.objDown?.length || !mine(e.target.id)) continue;
            const w = e.width * Math.abs(e.scaleX), h = e.height * Math.abs(e.scaleY), was = this.small.get(e.target.id);
            if (w * h > 1 && Math.max(w, h) < 15 && !(was && was.w * was.h < w * h)) this.small.set(e.target.id, { w, h, name });
        }
        const plated = new Set(vm.displayList.filter((o) => o.kind === 'entity' && o.type === 'textBox').map((o) => o.target.id + '_plate'));
        // buttons and plates of texts that go over the edge of the stage (texts: run.mjs looks at them all the time)
        for (const e of list) {
            if (e.rotation % 360 || !(/^(보통|올림|누름|고름)/.test(e.picture?.name ?? '') || (isPlate(e) && plated.has(e.target.id)))) continue;
            const w = (e.width * Math.abs(e.scaleX)) / 2 - 3, h = (e.height * Math.abs(e.scaleY)) / 2 - 3, [a, b, c, d] = [e.x - w, e.y - h, e.x + w, e.y + h];
            const how = beyond([a, b, c, d], e.x, e.y);
            if (how && c > -240 && a < 240 && d > -135 && b < 135) this.cut.set(shown(e.target.id), { name, how });
        }

        const fixed = list.filter((o) => o.picture && !(o.rotation % 360) && o.alpha > 0.3).map((o) => ({ o, id: o.target.id, box: fixture(o, plated) })).filter((f) => f.box);
        this._pairs(fixed, name);
        // things to press or to drag, in the first picture of a scene (cards that are clones may lie so)
        if (!this.began.has(vm.sceneId)) {
            this.began.add(vm.sceneId);
            const inner = (o) => { const w = o.width * Math.abs(o.scaleX) * 0.42, h = o.height * Math.abs(o.scaleY) * 0.42; return [o.x - w, o.y - h, o.x + w, o.y + h]; };
            this._pairs(list.filter((o) => o.picture && o.target.hats?.objDown?.length && o.alpha > 0.3 && !(o.rotation % 360) && !fixture(o, plated)).map((o) => ({ id: o.target.id, box: inner(o) })), name, this.close, 0.2);
        }
        const letters = new Map();
        for (const e of list) {
            const { id } = e.target;
            const w = e.width * Math.abs(e.scaleX), h = e.height * Math.abs(e.scaleY);
            if (e.type === 'textBox') {
                if (!String(e.text).trim() || e.rotation % 360) continue;
                const place = this._place(e), r = this._rect(place[0] - 1, place[2] + 1, place[1] - 1, place[3] + 1);
                if (r.w < 8 || r.h < 8) continue;
                const a = part(r), b = this._without(e, r);
                const seen = [];
                let lowest = 0, highest = 0;
                for (let i = 0; i < a.length; i += 4) {
                    const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
                    if (d > 12) { const row = (i / 4 / r.w) | 0; if (!seen.length) lowest = row; highest = row; }
                    if (d > 12) seen.push([d, contrast(light(a[i], a[i + 1], a[i + 2]), light(b[i], b[i + 1], b[i + 2]))]);
                }
                if (seen.length) { letters.set(id, [(r.y + lowest) / 2 - 135, (r.y + highest + 1) / 2 - 135]); this._fits(e, name, mine, letters.get(id)); }
                // how much of the letters there would be with nothing else on the stage
                const everything = vm.displayList, { colour, bgColor } = e;
                vm.displayList = [e];
                e.colour = '#000000';
                e.bgColor = 'transparent';
                e.textVersion++;            // (painted anew)
                const alone = this._read(r);
                e.colour = colour;
                e.bgColor = bgColor;
                e.textVersion++;
                vm.displayList = everything;
                let whole = 0;
                for (let i = 0; i < alone.length; i += 4) if (alone[i] < 200) whole++;
                const known = this.texts.get(id) ?? { best: 0, seen: false, part: null, text: String(e.text) };
                this.texts.set(id, known);
                if (/^#/.test(String(bgColor))) { known.seen ||= seen.length > 0; known.best = Math.max(known.best, 9); continue; }     // (it stands on its own plate)
                if (!whole) continue;
                this._lid(e, r, alone, a, b, fixed, name);
                const share = seen.length / whole;
                if (share < 0.06) continue;
                known.seen = true;
                // the insides of the letters say the most: the half of the pixels that differ most
                const strong = seen.sort((p, q) => q[0] - p[0]).slice(0, Math.max(1, seen.length >> 1)).map((s) => s[1]).sort((p, q) => p - q);
                const middle = strong[strong.length >> 1];
                if (middle > known.best) { known.best = middle; known.at = name; }
                if (share < 0.8 && middle > 1.6 && !known.part) known.part = name;
                this._behind(e, r, name, mine);
                if (this.own.size && ![this.ruled, this.band, this.high, this.wide].some((m) => m.has(id)) && ![...this.across.values()].some((k) => k.text === id)) this._ruled(e, r, name, a, b, all);
            } else if (e.picture && !this.things.get(id) && w * h > 24) {
                if (Math.abs(e.x) > 240 || Math.abs(e.y) > 135 || e.alpha < 0.05) continue;
                const s = Math.hypot(w, h) / 2 + 2, r = this._rect(e.x - s, e.x + s, e.y - s, e.y + s);
                const a = part(r), b = this._without(e, r);
                let seen = 0;
                for (let i = 0; i < a.length && seen < 12; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 18) seen++;
                this.things.set(id, seen >= 12);
            }
        }
        for (const e of list) if (e.type !== 'textBox' && isPlate(e)) { this._plate(e, name, mine); this._middle(e, name, mine, letters); }
        // one colour over most of the stage
        const count = new Map();
        for (let i = 0; i < all.length; i += 16) { const k = ((all[i] >> 2) << 12) | ((all[i + 1] >> 2) << 6) | (all[i + 2] >> 2); count.set(k, (count.get(k) ?? 0) + 1); }
        const [colour, most] = [...count].reduce((a, b) => (b[1] > a[1] ? b : a));
        this.flat.push(most / (all.length / 16));
        // whose colour it is
        if (this.flat.at(-1) > 0.5) for (const e of list) {
            if (e.type === 'textBox' || e.width * Math.abs(e.scaleX) * e.height * Math.abs(e.scaleY) < 0.3 * 480 * 270) continue;
            const b = this._without(e, { x: 0, y: 0, w: W, h: H });
            let left = 0;
            for (let i = 0; i < b.length; i += 16) if ((((b[i] >> 2) << 12) | ((b[i + 1] >> 2) << 6) | (b[i + 2] >> 2)) === colour) left++;
            if (left < most / 2) { this.flatOf.set(e.target.id, (this.flatOf.get(e.target.id) ?? 0) + 1); break; }
        }
    }

    get hints() {
        const out = [], say = (t) => { const s = JSON.stringify(t.text); return s.length > 26 ? s.slice(0, 26) + '…"' : s; };
        for (const [id, t] of this.texts) {
            if (!t.seen) out.push(`글상자 ${id}: ${say(t)} 가 어느 그림에서도 보이지 않음 (다른 것에 가려졌거나 배경과 같은 색)`);
            else if (t.best < 2.2) out.push(`글상자 ${id}: ${say(t)} 의 색이 뒤와 비슷해 읽기 어려움 (밝기 대비 ${t.best.toFixed(1)}, 3 이상이 좋음)`);
            else if (this.lids.has(id)) { const { by, name } = this.lids.get(id); out.push(`글상자 ${id}: 글자가 앞에 있는 ${by} 에 가려짐 (그림 "${name}"): 자리를 떼어 놓습니다`); }
            else if (t.part) out.push(`글상자 ${id}: 글의 일부가 다른 것에 가려지거나 배경에 묻힘 (그림 "${t.part}")`);
        }
        const lost = [...this.things].filter(([, seen]) => !seen).map(([id]) => id);
        if (lost.length) out.push(`오브젝트 ${lost.slice(0, 8).join(', ')}: 보이게 해 두었는데 어느 그림에도 보이지 않음 (objects 에서 배경보다 뒤에 있거나 배경과 같은 색)`);
        if (this.cut.size) out.push(`단추나 글의 판이 무대 밖으로 잘림: ${[...this.cut].slice(0, 6).map(([id, k]) => `${id} ${k.how}, 그림 "${k.name}"`).join(' · ')}`);
        if (this.pairs.size) out.push(`서로 겹침: ${[...this.pairs.values()].slice(0, 5).map((p) => `${p.ids.join(' 와 ')} (가로 ${p.w}, 세로 ${p.h}, 그림 "${p.name}")`).join(' · ')} — 자리를 떼거나 폭을 줄입니다 (나란한 것은 row([…], { y: -112 }), hud 는 y 102 까지 씀)`);
        if (this.close.size) out.push(`누를 것끼리 처음부터 겹쳐 있음: ${[...this.close.values()].slice(0, 5).map((p) => `${p.ids.join(' 와 ')} (가로 ${p.w}, 세로 ${p.h}, 그림 "${p.name}")`).join(' · ')} — 하나하나 보이고 잡히게 떼어 놓습니다`);
        for (const [id, k] of this.wide) out.push(`글상자 ${id}: 글이 그 판 ${k.plate} 보다 넓음 (글 ${k.w}, 판 ${k.p}, 그림 "${k.name}"): 판을 ${k.w + 24} 로 넓히거나 글을 줄입니다`);
        for (const [id, k] of [...this.band].slice(0, 3)) out.push(`글상자 ${id}: 글이 판 ${k.plate} 의 제목 띠에 걸침 (그림 "${k.name}"): 글을 ${Math.ceil(k.by + 5)} 만큼 아래로 옮기거나 여러 줄 상자의 height 를 그 두 배만큼 줄입니다`);
        for (const [id, k] of [...this.high].slice(0, 3)) out.push(`글상자 ${id}: 글이 그 판 ${k.plate} 보다 높음 (글 ${Math.round(k.h)}, 판의 안쪽 ${Math.round(k.p)}, 그림 "${k.name}"): 판의 height 를 ${Math.ceil((k.all + k.h - k.p + 8) / 2) * 2} 로 키우거나 fontSize 를 줄입니다`);
        for (const [id, k] of [...this.half].filter(([, q]) => q.off && q.off === q.seen).slice(0, 3)) out.push(`글상자 ${k.text}: 높이 ${k.h} 인 판 ${id} 의 ${k.side}쪽에만 글이 있고 나머지는 빔 (그림 "${k.name}"): ${k.line ? '줄을 더 쓰거나(\\n) 상자의 height 를 글에 맞게 줄입니다 (여러 줄 상자의 글은 맨 위에서 시작함)' : `글을 판 가운데로(지금 글 y ${k.at}, 판 y ${k.y}) 옮기거나 판을 줄이거나 무엇을 더 놓습니다`}`);
        for (const a of [...this.across.values()].slice(0, 3)) out.push(`글상자 ${a.text}: 글 뒤에 ${a.thing} 이(가) 걸쳐 있어 읽기 어려움 (그림 "${a.name}"): 자리를 떼거나, 글의 판(pic.panel)을 objects 에서 ${a.thing} 보다 앞에 둡니다`);
        for (const [id, k] of [...this.ruled].slice(0, 3)) out.push(`글상자 ${id}: 글자가 ${k.of} 그림에 그려진 선(${k.up ? 'y' : 'x'} ${k.at})에 걸침 (그림 "${k.name}"): 글을 ${k.way}쪽으로 ${k.by} 옮기거나 줄입니다`);
        for (const [id, k] of [...this.over].slice(0, 3)) out.push(`글의 판 ${id}: ${[...k.by].join(', ')} 이(가) 가장자리를 가리고 서 있음 (그림 "${k.name}"): 판과 글의 자리를 옮기거나 objects 에서 판을 더 앞에 둡니다`);
        for (const u of this.under.values()) out.push(u.of === null ? `글상자 ${u.id}: ask 를 하는 동안 아래쪽 입력 칸(y -72 … -112)에 가려짐 (그림 "${u.name}")` : `글상자 ${u.id}: ${u.of} 의 말풍선에 가려짐 (그림 "${u.name}")${u.ask ? ': 말풍선은 묻는 오브젝트 위에서 무대 가운데 쪽(가운데에 있으면 왼쪽)에 뜹니다. 묻는 글을 짧게 하거나 다른 오브젝트가 묻게 합니다' : ''}`);
        if (this.small.size) out.push(`누를 것이 너무 작아 누르기 어려움: ${[...this.small].slice(0, 6).map(([id, k]) => `${id} (${Math.round(k.w)}×${Math.round(k.h)}, 그림 "${k.name}")`).join(' · ')} — 20 이상으로 그립니다`);
        const flat = this.flat.slice().sort((a, b) => a - b)[this.flat.length >> 1] ?? 0;
        const [whose] = [...this.flatOf].sort((a, b) => b[1] - a[1])[0] ?? [];
        if (flat > 0.55) out.push(`화면의 ${Math.round(flat * 100)}%가 한 가지 색이라 밋밋함${whose ? ` (${whose})` : ''}: 그 그림에 옅은 칸무늬나 결을 넣거나(opacity .06~.12), 배경이면 pic.scene('hills' …) 이나 pic.scene('pattern', { color })`);
        return out;
    }
}
