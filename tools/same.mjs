// Two forms of one work side by side: what a file held, and what the code made of it builds (tools/import.mjs). The same keys,
// the same mouse and the same random numbers go to both, and after every frame every variable, list and object has to be the same.
// Part of the Entry AI kit. Made by spyoham.
import { Run } from './run.mjs';
import { listens, play } from './wild.mjs';

class Differs extends Error {}
const near = (a, b) => a === b || Number.isNaN(a - b) === false && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a));
const isNum = (v) => typeof v === 'number' || typeof v === 'boolean' || (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)));
/** Entry keeps "3", 3 and "3.0" for the same number, and true for 1 */
const alike = (a, b) => a === b || (isNum(a) && isNum(b) ? near(Number(a), Number(b)) : String(a ?? 0) === String(b ?? 0));
const LOOKS = ['x', 'y', 'regX', 'regY', 'width', 'height', 'rotation', 'direction', 'scaleX', 'scaleY', 'flip', 'visible', 'brightness', 'hsv', 'hue', 'alpha', 'colour', 'bgColor', 'fontSize'];
const show = (v) => { const s = typeof v === 'string' ? `'${v}'` : String(v); return s.length > 40 ? s.slice(0, 40) + '…' : s; };

export class Pair extends Run {
    /** variables: [{ code, list, was: id in the first, now: id in the second, owner: [id, id] | null }], objects: [[id, id, name]] */
    constructor(a, b, { seed, variables, objects }) {
        super(a, { seed, tessvm: false });
        this.other = new Run(b, { seed, tessvm: false });
        const of = (vm, id, owner, list) => {
            if (owner) { const t = vm.targetById.get(owner), k = t?.model.locals.findIndex((l) => l.id === id) ?? -1; return k < 0 ? null : (n) => (n ? t.clones[n - 1] : t.entity)?.v?.[k]; }
            const i = (list ? vm.model.lists : vm.model.globals).findIndex((v) => v.id === id);
            return i < 0 ? null : list ? () => vm.lists[i] : () => vm.globalGet[i]();
        };
        this.values = variables.map((v) => ({ ...v, a: of(this.vm, v.was, v.owner?.[0], v.list), b: of(this.other.vm, v.now, v.owner?.[1], v.list) })).filter((v) => v.a && v.b);
        this.pairs = objects.map(([p, q, name]) => ({ name, a: this.vm.targetById.get(p), b: this.other.vm.targetById.get(q) })).filter((o) => o.a && o.b);
        this.compared = 0;
    }
    _do(step) { super._do(step); this.other._do(step); }
    frames(n = 1) {
        for (let i = 0; i < n && this.vm.running; i++) {
            super.frames(1);
            this.other.frames(1);
            if (this.vm.errors.length) return this;             // (the work itself stops here)
            if (this.other.vm.errors.length) this.differs('오류', '없음', this.other.errors[0]);
            if (this.vm.running !== this.other.vm.running) this.differs('작품', this.vm.running ? '도는 중' : '끝남', this.other.vm.running ? '도는 중' : '끝남');
            this.compare(this.vm.frame % 10 === 0);
            this.compared++;
        }
        return this;
    }
    differs(what, was, now) { const e = new Differs(what); Object.assign(e, { frame: this.vm.frame, what, was, now }); throw e; }
    compare(lists) {
        if (this.vm.sceneId && this.vm.scenes.findIndex((s) => s.id === this.vm.sceneId) !== this.other.vm.scenes.findIndex((s) => s.id === this.other.vm.sceneId)) this.differs('장면', this.vm.sceneId, this.other.vm.sceneId);
        for (const o of this.pairs) {
            if (o.a.clones.length !== o.b.clones.length) this.differs(`오브젝트 '${o.name}' 의 복제본 수`, o.a.clones.length, o.b.clones.length);
            const as = [o.a.entity, ...o.a.clones], bs = [o.b.entity, ...o.b.clones];
            for (let i = 0; i < as.length; i++) {
                const a = as[i], b = bs[i], who = `오브젝트 '${o.name}'${i ? `의 복제본 ${i}` : ''}`;
                for (const k of LOOKS) if (a[k] !== b[k] && !(typeof a[k] === 'number' && near(a[k], b[k]))) this.differs(`${who} ${k}`, a[k], b[k]);
                const p = a.picture ? a.target.pictures.indexOf(a.picture) : -1, q = b.picture ? b.target.pictures.indexOf(b.picture) : -1;
                if (p !== q && a.type !== 'textBox') this.differs(`${who} 모양`, a.picture?.name, b.picture?.name);
                if (a.text !== b.text && !alike(a.text, b.text)) this.differs(`${who} 글`, a.text, b.text);
                if ((a.dialog?.text ?? null) !== (b.dialog?.text ?? null) && !alike(a.dialog?.text, b.dialog?.text)) this.differs(`${who} 말풍선`, a.dialog?.text, b.dialog?.text);
            }
        }
        for (const v of this.values) {
            if (v.list) {
                if (!lists) continue;
                const a = v.a(0), b = v.b(0);
                if (a.length !== b.length) this.differs(`리스트 ${v.code} 의 길이`, a.length, b.length);
                for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && !alike(a[i], b[i])) this.differs(`${v.code}[${i + 1}]`, a[i], b[i]);
                continue;
            }
            const n = v.owner ? this.vm.targetById.get(v.owner[0]).clones.length : 0;
            for (let i = 0; i <= n; i++) { const a = v.a(i), b = v.b(i); if (a !== b && !alike(a, b)) this.differs(`변수 ${v.code}${i ? ` (복제본 ${i})` : ''}`, a, b); }
        }
    }
}

/**
 * Plays both for about `patience` ms. -> { frames, plays, differs: null | { frame, what, was, now, last: what was done }, stopped: an error of the work itself, or null }
 */
export function sameRun(a, b, { variables, objects, patience = 9000, seconds = 25, plays = 6 }) {
    const heard = listens(a), began = performance.now();
    let frames = 0, done = 0, stopped = null;
    for (let seed = 1; seed <= plays && (seed === 1 || performance.now() - began < patience); seed++) {
        const run = new Pair(a, b, { seed, variables, objects }), last = [];
        let hit = null;
        try {
            run.compare(true);
            play(a, { seed, seconds, heard, run, last, until: () => performance.now() - began > patience });
            if (!run.vm.errors.length) run.compare(true);
        } catch (e) { if (!(e instanceof Differs)) throw e; hit = e; }
        frames += run.compared;
        done++;
        stopped ??= run.errors[0] ?? null;
        if (hit) return { frames, plays: done, stopped, differs: { frame: hit.frame, what: hit.what, was: show(hit.was), now: show(hit.now), last: last.join(' → ') } };
    }
    return { frames, plays: done, stopped, differs: null };
}
