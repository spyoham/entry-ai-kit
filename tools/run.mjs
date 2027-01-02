// Runs a work with a clock that counts frames: the same seed gives the same run, in Node and in a browser.
// test.mjs of a work gets a Run as `t` (docs/05-확인하기.md).
// Part of the Entry AI kit. Made by spyoham.
import { Vm } from './runner/runtime.js';
import { Lively } from './lively.mjs';
import { pick } from './runner/collide.js';
import { keyCode } from './builtins.mjs';
import { withCounter, COUNTER, FRAME, DOT, verdict } from './cost.mjs';
import { search, actionsOf } from './solve.mjs';
import { STEPS, moment, judge, untrue } from './steps.js';
import { Samples } from './samples.mjs';
import { EXP } from './runner/expdata.js';
import { whole, beyond } from './lines.mjs';

function seeded(first) {
    let seed = first, s = seed >>> 0;
    const next = () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    next.again = () => { s = seed >>> 0; };
    next.use = (other = first) => { seed = other; };
    return next;
}

/** Entry keeps "3" and 3 alike */
const plain = (v) => (typeof v === 'string' && v !== '' && String(Number(v)) === v ? Number(v) : typeof v === 'boolean' ? Number(v) : v);
const round = (v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);
/** what is pressed at a place (not the veil of a new scene: nobody is that quick) */
const under = (vm, x, y) => pick(vm.displayList.filter((e) => !/^veil\d+_$/.test(e.target?.id)), x, y);
const short = (v, n = 60) => { const s = typeof v === 'string' ? JSON.stringify(v) : String(v); return s.length > n ? s.slice(0, n) + '…' : s; };

export class Run {
    /**
     * start: false makes it ready only (the pictures have to be loaded first: begin() starts it).
     * plays: what solve() found in an earlier run; searching: false only repeats them
     * names: { id of a variable: its name in the source } where the work shows another one
     */
    constructor(project, { seed = 1, tessvm = 'auto', host = {}, start = true, plays = [], searching = true, trace = false, names = {}, watch = null } = {}) {
        this.lively = watch && new Lively(watch);           // (tools/lively.mjs: how much there is to see)
        this.nameOf = (v) => names[v.id] ?? v.name;
        this.plays = plays;
        this.searching = searching;
        this.solved = [];               // what solve() found, for the next run
        this.did = [];                  // everything done to the work so far
        this.held = [];                 // keys solve() holds
        this.let = new Map();           // what was let go -> in which frame
        this.random = seeded(seed);
        this.places = new Map();
        this.shots = 0;
        this.onFrame = null;            // after every frame
        this.onShot = null;             // (name): takes a picture of the stage
        this.answers = [];
        this.passed = 0;                // frames before the last restart(), and the errors
        this.kept = [];
        this.failed = [];
        this.crowds = new Map();        // the most clones of an object at once, where there are many
        this.grown = new Map();         // pictures that stand there much larger than they were drawn: id -> { times, by, size }
        this.seen = new Map();          // what look() found: what -> where
        this.times = [];
        this.costs = [];                // what every frame would take in the real Entry, about, in ms
        this.spoken = [];        // what was read aloud
        this.samples = new Samples(EXP.weather.areas, () => (this.vm?.today ? this.vm.today() : new Date()));
        const counted = withCounter(project);
        this.vm = new Vm(counted.project, {
            mode: 'entry', clock: 'frame', now: true, tessvm, random: this.random, spinLimit: 5000, trace,
            host: { ...host, answer: () => (this.answers.length ? this.answers.shift() : undefined), nickname: () => this.samples.told.닉네임 ?? '시험', userId: () => this.samples.told.아이디 ?? 'test',
                deviceType: () => this.samples.told.기기 ?? 'desktop', touchSupported: () => this.samples.told.기기 === 'mobile' || this.samples.told.기기 === 'tablet',
                fetchJson: (path, query) => this.samples.fetch(path, query), translate: (from, text, to) => this.samples.translate(from, text, to), detectLanguage: (text) => this.samples.language(text), speak: (e, text) => { this.spoken.push(String(text)); return Samples.spoken(text); } },
        });
        // (a work that was brought in keeps the ids of its file: its objects are found by the names of the code too)
        this.codes = names.$objects ?? {};
        for (const [id, code] of Object.entries(this.codes)) if (!this.vm.targetById.has(code) && this.vm.targetById.has(id)) this.vm.targetById.set(code, this.vm.targetById.get(id));
        // the scripts that begin with a scene: how long each went on, every time
        this.begun = [];
        const raise = this.vm.raise.bind(this.vm);
        this.vm.raise = (event, key) => {
            const out = raise(event, key);
            if (event !== 'scene' && event !== 'start') return out;
            for (const b of this.begun) b.left ??= this.vm.frame;
            const nth = new Map();
            for (const thread of out) { const id = thread.e.target.id, n = nth.get(id) ?? 0; if (thread.e.isClone) continue; nth.set(id, n + 1); this.begun.push({ id, n, scene: this.vm.sceneId, from: this.vm.frame, thread }); }
            return out;
        };
        const place = new Map(this.vm.model.globals.map((v, i) => [v.name, i]));
        const at = counted.names.map((name, i) => ({ name, i: place.get(COUNTER + i), ms: 0 })), forks = counted.forks.map((f, i) => ({ ...f, i: place.get(COUNTER + 'f' + i), ran: false }));
        this.costOf = [...at];          // (and the effects, when there are costly ones)
        this.forks = forks;             // the insides of ifs, and whether they were entered
        this._cost = () => {
            let sum = FRAME;
            for (const c of at) { const ms = this.vm.globalGet[c.i]() / 10000; if (ms) { c.ms += ms; sum += ms; this.vm.globalSet[c.i](0); } }
            for (const f of forks) { const ms = this.vm.globalGet[f.i]() / 10000; if (ms) { f.ran = true; at[f.owner].ms += ms; sum += ms; this.vm.globalSet[f.i](0); } }
            for (const [id, dots] of this.vm.painted ?? []) { let c = this.costOf.find((x) => x.paints === id); if (!c) this.costOf.push(c = { name: `${id} 의 색·밝기 효과`, paints: id, ms: 0 }); c.ms += dots * DOT; sum += dots * DOT; }
            this.vm.painted?.clear();
            return sum;
        };
        if (start) this.begin();
    }
    begin() { this.vm.start(); return this; }
    /** a picture of the stage as it is now, for the sheet out/<name>.png (none without a browser) */
    shot(name = `${this.frame}프레임`) { this.shots++; this.onShot?.(String(name)); return this; }
    /** looks for texts that do not fit: only where they can be measured (in a browser). name: the picture */
    look(name) {
        const box = (e) => {
            // (where the letters are: the box of a text is 30 high however small they are, and as wide as one long line when there are several)
            const seen = this.bounds?.(e), sx = Math.abs(e.scaleX), sy = Math.abs(e.scaleY);
            if (seen) return { e, left: e.x + seen[0] * sx, right: e.x + seen[2] * sx, top: e.y - seen[1] * sy, bottom: e.y - seen[3] * sy, w: (seen[2] - seen[0]) * sx, h: (seen[3] - seen[1]) * sy };
            const w = e.width * sx, h = e.height * sy; const left = e.x - (e.lineBreak || e.textAlign === 0 ? w / 2 : e.textAlign === 1 ? 0 : w); return { e, left, right: left + w, top: e.y + h / 2, bottom: e.y - h / 2, w, h }; };
        // (the screen at the end lies over all)
        if (this.vm.displayList.some((e) => e.kind === 'entity' && e.visible && /^end\d+_shade$/.test(e.target.id))) return this;
        const codeOf = (e) => this.codes[e.target.id] ?? e.target.id;
        const note = (key, text) => { if (!this.seen.has(key)) this.seen.set(key, `${text} (그림 "${name}")`); };
        const boxes = this.vm.displayList.filter((e) => e.kind === 'entity' && e.type === 'textBox' && !e.isClone && e.visible && String(e.text).trim() && !(e.rotation % 360)).map(box);
        for (const b of boxes) {
            const id = codeOf(b.e);
            const out = Math.max(-240 - b.left, b.right - 240, -135 - b.bottom, b.top - 135);
            if (b.w > 482) note(id, `글상자 ${id}: 글이 무대보다 넓어 잘림 (너비 ${Math.round(b.w)}, 무대 480) ${short(b.e.text, 30)}`);
            // (one with a plate: eyes.js looks at the plate, which is larger)
            else if (out > 3 && out < Math.min(b.w, b.h * 3) && !this.vm.targetById.has(id + '_plate')) note(id, `글상자 ${id}: 글이 무대 밖으로 나감, ${beyond([b.left, b.bottom, b.right, b.top], b.e.x, b.e.y, 4) || `${Math.round(out)}만큼`} ${short(b.e.text, 30)}`);
        }
        // front to back: a box with a background may cover what is behind it on purpose
        boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
            const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const h = Math.min(a.top, b.top) - Math.max(a.bottom, b.bottom);
            if (w > 4 && h > 0.3 * Math.min(a.h, b.h) && !/^#/.test(a.e.bgColor) && !/^#/.test(b.e.bgColor)) note(a.e.target.id + b.e.target.id, `글상자 ${codeOf(a.e)}와 ${codeOf(b.e)}의 글이 겹침`);
        }));
        return this;
    }
    /** what to look at, besides mistakes */
    get hints() { return [...this.solved.flatMap((p, i) => (p.note ? [`${i + 1}번째 t.solve: ${p.note}`] : [])), ...this.seen.values(), ...this.stale, ...[...(this.vm.tooManyClones ?? [])].map((id) => `오브젝트 ${id}: 복제본이 360개를 넘어 더 만들어지지 않음 (deleteClone 을 빠뜨렸는지 봅니다)`), ...this.uneven]; }
    /** on('scene', …) that went on for a second or more the first time and is over at once when its scene begins again: it reads what another object sets later */
    get stale() {
        const out = new Set(), first = new Map(), now = this.vm.frame;
        for (const b of this.begun) {
            const key = `${b.scene} ${b.id} ${b.n}`, lasted = (b.ended ?? b.left ?? now) - b.from, was = first.get(key);
            if (was === undefined) { first.set(key, lasted); continue; }
            if (was >= 45 && b.ended !== undefined && lasted <= 2 && (b.left ?? now) - b.from >= 45) out.add(b.id);
        }
        return [...out].map((id) => `on('scene', '${id}', …): 처음에는 한참 도는데, 그 장면이 다시 시작되면 곧바로 끝남 (둘째 판부터 그 일이 일어나지 않음). 처음에 보는 값을 다른 오브젝트의 코드가 더 늦게 정하기 때문: 그 값들을 objects 에서 가장 앞에 있는 오브젝트의 on('scene', …) 첫머리에서 정하거나, 이 코드의 맨 앞에 nextFrame() 을 둡니다`);
    }
    /** what the pen and the size of an object do that nobody means */
    get uneven() {
        const out = [];
        // (many clones, each busy in every frame: a board that draws itself again and again)
        const usual = this._usual, total = this.costOf.reduce((s, c) => s + c.ms, 0);
        // (only where a slower computer could not keep up: cost.mjs verdict)
        if (usual > 500 / this.vm.fps) for (const [id, n] of this.crowds) { const share = this.costOf.filter((c) => c.name === `on('clone', '${id}')`).reduce((s, c) => s + c.ms, 0) / total; if (share > 0.25) out.push(`${id} 의 복제본 ${n}개가 저마다 매 프레임 일함 (한 프레임 ${usual.toFixed(1)} ms 의 ${Math.round(share * 100)}% 이상): 바뀔 때만 하게 하면 훨씬 가벼움 — help.mjs clones`); }
        for (const c of this.costOf) { const each = c.paints ? c.ms / this.costs.length : 0; if (usual > 500 / this.vm.fps && each > usual * 0.2) out.push(`${c.paints}: 색·밝기 효과에 한 프레임 ${each.toFixed(1)} ms. 켜 두면 효과나 모양이 바뀔 때마다 엔트리가 그림의 모든 점을 다시 칠함: 값이 바뀔 때만 부르고, 끝나면 clearEffects(), 늘 다른 빛깔은 work.mjs 에서 그 색으로 그린 모양으로 (투명도만은 거의 공짜)`); }
        const large = [...this.grown].filter(([, k]) => k.frames.size >= 3).slice(0, 4);
        if (large.length) out.push(`그림이 그린 크기보다 훨씬 커져서 흐리고 옆의 것을 덮음: ${large.map(([id, k]) => `${id} (그린 크기 ${Math.round(k.size)}, 지금 ${Math.round(k.size * k.by)}: ${k.by.toFixed(1)}배)`).join(' · ')}. setSize(n) 의 n 은 백분율(%)이 아니라 무대에서의 크기(너비와 높이의 평균)입니다: 그린 그대로가 setSize(${Math.round(large[0][1].size)}). 정말 크게 보일 것은 work.mjs 에서 크게 그립니다`);
        for (const [id, s] of this.vm.seams ?? []) if (s.n >= 6) out.push(`오브젝트 ${id}: 이어진 굵은 선(굵기 ${Math.round(s.width)})이 ${s.n}곳에서 끊겨 틈이 보임. penColor… 와 penSize 는 부를 때마다 선을 새로 시작함: 선을 시작할 때 한 번만 부르고(그 다음 penDown), 긋는 동안은 goto 만`);
        const [[id, d], ...more] = [...this.vm.drifted ?? []].sort((a, b) => Math.abs(Math.log(b[1].by)) - Math.abs(Math.log(a[1].by))).concat([[]]);
        if (d) out.push(`오브젝트 ${id}${more.length > 1 ? ` (그리고 ${more.length - 1}개 더)` : ''}: ${d.wide ? 'stretchW' : 'stretchH'} 로 늘였다가 그만큼 줄였는데 ${d.wide ? '너비' : '높이'}가 처음의 ${Math.round(d.by * 100)} % 가 됨 (지금 크기에 더하는 블록이라 되풀이할수록 어긋남): stretchTo(가로 %, 세로 %) 는 늘 원래 그림에서 셈하므로 어긋나지 않음`);
        return out;
    }
    /** runs n frames (stops early when the work stops) */
    frames(n = 1) {
        if (this.did.at(-1)?.[0] === 'tick') this.did.at(-1)[1] += n; else this.did.push(['tick', n]);
        for (let i = 0; i < n && this.vm.running; i++) {
            const t0 = performance.now();
            this.vm.tick();
            this.times.push(performance.now() - t0);
            this.costs.push(this._cost());
            for (const b of this.begun) if (b.ended === undefined && b.left === undefined && b.thread.done) b.ended = this.vm.frame;
            this.lively?.see(this);
            if (this.tell?.drawn && this.vm.frame % 10 === 0) this._sizes(this.tell.drawn);
            if (this.vm.frame % 30 === 0) for (const t of this.vm.targets) if (t.clones.length > (this.crowds.get(t.id) ?? 40)) this.crowds.set(t.id, t.clones.length);
            this.onFrame?.();
        }
        return this;
    }
    seconds(s) { return this.frames(Math.round(s * this.vm.fps)); }
    get _fps() { return this.vm.fps; }
    /** drawn: { id: pixels for one unit of the stage } of the objects whose code sets their size */
    _sizes(drawn) {
        for (const e of this.vm.displayList) {
            const d = e.kind === 'entity' && e.visible && drawn[e.target.id], by = d ? Math.min(Math.abs(e.scaleX), Math.abs(e.scaleY)) * d : 0;
            if (by < 1.7) continue;
            const { id } = e.target, k = this.grown.get(id) ?? { frames: new Set(), by: 0 };
            k.frames.add(this.vm.frame);
            if (by > k.by) Object.assign(k, { by, size: (e.width + e.height) / 2 / d });
            this.grown.set(id, k);
        }
    }
    // (nobody lets go and presses again within one frame: pressed anew right after, a frame passes first)
    _again(what) { if (this.let.get(what) === this.frame) this.frames(1); }
    keyDown(k) { this._again(keyCode(k)); this._do(['keyDown', keyCode(k)]); return this; }
    keyUp(k) { this._do(['keyUp', keyCode(k)]); this.let.set(keyCode(k), this.frame); return this; }
    /** holds a key for n frames */
    press(k, n = 1) { this.keyDown(k); this.frames(n); return this.keyUp(k); }
    mouse(x, y) { this._do(['mouse', x, y]); return this; }
    mouseDown(x, y) { this._again('mouse'); if (x !== undefined) this.mouse(x, y); this._do(['mouseDown']); return this; }
    mouseUp() { this._do(['mouseUp']); this.let.set('mouse', this.frame); return this; }
    /** drags from one place to another in n frames, then lets go */
    drag(x1, y1, x2, y2, n = 20) { this.mouseDown(x1, y1); this.frames(1); for (let k = 1; k <= n; k++) { this.mouse(x1 + ((x2 - x1) * k) / n, y1 + ((y2 - y1) * k) / n); this.frames(1); } return this.mouseUp(); }
    /** where the n-th one of an object that is seen is (its clones too), or null. When something else would be pressed there, that is a mistake */
    _middle(id, n) {
        const t = this.vm.targetById.get(id);
        if (!t) this.object(id);
        const e = [t.entity, ...t.clones].filter((o) => o.visible)[n - 1];
        if (!e || t.sceneId !== this.vm.sceneId) return null;
        const x = e.x + (e.type === 'textBox' && !e.lineBreak && e.textAlign ? (e.textAlign === 1 ? 1 : -1) * e.width * e.scaleX / 2 : 0);
        const hit = under(this.vm, x, e.y);
        // (effects and the texts on a button hand a click on: extras.mjs)
        if (hit !== e && !(hit?.target.hats?.objDown?.length && (/^fx\d+_/.test(hit.target.id) || hit.type === 'textBox')) && (t.hats?.objDown?.length || t.hats?.objUp?.length)) this.failed.push(`t.click('${id}'): 그 자리를 누르면 ${hit ? `앞에 있는 ${hit.target.id} 이(가) 눌림 (objects 에서 ${id} 를 더 앞에 두거나 ${hit.target.id} 도 눌리게)` : '아무것도 눌리지 않음 (그림의 빈 곳)'}`);
        return [x, e.y];
    }
    /** what is typed into the question that is open ("ask and wait"), or into the next one */
    answer(text) { this._do(['answer', String(text)]); return this; }
    /** from now on the clock on the wall (dateHour() …) shows this: clock(7, 29, 50), clock('07:29'), clock('2026-12-25 07:29'). A test begins on 2026-01-01 at 9 o'clock */
    clock(...at) { moment(0, ...at); this._do(['clock', at]); return this; }

    /** what Entry's server answers from now on: server({ 날씨: '비', 기온: 3 }) (tools/samples.mjs says what there is; without it something is made up) */
    server(o) { this._do(['server', o]); return this; }

    /** does one thing to the work; note: false when it is only done again */
    _do(what, note = true) {
        const { vm } = this, [name, a, b] = what;
        if (note) this.did.push(what);
        if (name === 'tick') { for (let i = 0; i < a && vm.running; i++) vm.tick(); } else if (name === 'keyDown') vm.keyDown(a); else if (name === 'keyUp') vm.keyUp(a);
        else if (name === 'mouse') vm.mouseMove(a, b); else if (name === 'mouseDown') vm.mouseDown(under(vm, vm.mouse.x, vm.mouse.y)); else if (name === 'mouseUp') vm.mouseUp();
        else if (name === 'answer') { if (vm.askToken && !this.answers.length) vm.submitAnswer(a); else this.answers.push(a); } else if (name === 'server') this.samples.set(a); else if (name === 'clock') vm.epoch = moment(vm.epoch + vm.clockMs, ...a) - vm.clockMs; else if (name === 'set') vm.globalSet[a](b); else if (name === 'put') { const t = vm.targetById.get(a), e = b[2] ? t?.clones[b[2] - 1] : t?.entity; if (e) [e.x, e.y] = b; } else if (name === 'list') { vm.lists[a].length = 0; for (const v of b) vm.lists[a].push(plain(v)); }
    }
    /** the work from its beginning, everything that was done, then a play: as fast as it goes */
    back(play, actions) {
        const { vm } = this;
        vm.running = false;
        vm.pending = null;
        vm.errors.length = 0;
        this.answers.length = 0;
        this.held = [];
        this.random.again();
        vm.reset();
        vm.mouse.x = vm.mouse.y = 0;
        vm.start();
        for (const what of this.did) this._do(what, false);
        for (const [a, n] of play) { this._keys(actions[a]); for (let i = 0; i < n && vm.running; i++) vm.tick(); }
        for (const c of [...this.costOf, ...this.forks]) if (!c.paints) vm.globalSet[c.i](0);
    }
    /** the work from its beginning, as when a person presses stop and start: what was done and set before is gone. restart(2): with other random numbers */
    restart(seed) {
        this.random.use(seed);
        this.did.length = 0;
        this.passed = this.frame;
        this.kept.push(...this.vm.errors);
        this.back([], []);
        return this;
    }
    /** holds exactly these keys, for solve() */
    _keys(keys) {
        for (const k of this.held) if (!keys.includes(k)) this.vm.keyUp(k);
        for (const k of keys) if (!this.held.includes(k)) this.vm.keyDown(k);
        this.held = keys;
    }
    /** plays what solve() found, as a person would */
    play(play, actions) {
        let held = [];
        for (const [a, n] of play) {
            for (const k of held) if (!actions[a].includes(k)) this.keyUp(k);
            for (const k of actions[a]) if (!held.includes(k)) this.keyDown(k);
            held = actions[a];
            this.frames(n);
        }
        for (const k of held) this.keyUp(k);
    }
    /**
     * Can a player do it from here? Tries keys thousands of times until goal() is true; true when a way was found (the
     * work is then at the goal), else false (at the furthest place). { keys: ['left', ['right', 'space']], goal: () => ..,
     * lost: () => .. (that try is over), progress: () => number (more is nearer), who: 'player' (or where: () => [x, y]), seconds: 40 of play }
     */
    solve(o) {
        const actions = actionsOf(o.keys ?? []);
        const known = this.plays[this.solved.length];
        if (!this.searching) {
            if (known) this.play(known.play, actions);
            this.solved.push(known ?? {});
            return !!known?.ok && !!o.goal(this);
        }
        let r = null;
        if (known?.ok) {
            this.back(known.play, actions);
            if (this.vm.running && o.goal(this)) r = known;
            this._keys([]);
            this.back([], actions);
        }
        if (!r) try { r = search(this, o); } catch (e) { r = { ok: false, play: [], tries: 0, note: e.message }; }
        this.back([], actions);
        this.play(r.play, actions);
        this.solved.push(r);
        return r.ok;
    }

    /** the names that are the work's own, for telling what there is */
    _mine(l) { return l.map(this.nameOf).filter((n) => !/^임시\d+$|\$/.test(n) && !this.tell?.quiet?.includes(n)).slice(0, 30).join(', ') || '없음'; }
    _global(name) {
        if (this.places.has(name)) return this.places.get(name);
        const i = this.vm.model.globals.findIndex((v) => this.nameOf(v) === name);
        if (i < 0) throw new Error(`전역 변수 ${name} 이 없습니다 (있는 것: ${this._mine(this.vm.model.globals)})` + (this.vm.targets.some((t) => t.model.locals.some((l) => l.name === name)) ? ': 오브젝트 변수입니다. t.object(id).vars 로 읽습니다' : ''));
        this.places.set(name, i);
        return i;
    }
    /** (a text of digits is a number, as in the real Entry, where 5 and '5' cannot be told apart) */
    get(name) { if (this.vm.model.lists.some((v) => this.nameOf(v) === name)) return this.list(name); const v = this.vm.globalGet[this._global(name)](); return typeof v === 'string' ? plain(v) : v; }
    /** a variable, or a whole list when the value is an array */
    set(name, value) { this.lively?.jump(name); this._do(Array.isArray(value) ? ['list', this._list(name), value.slice()] : ['set', this._global(name), value]); return this; }
    /** puts an object somewhere, or its n-th clone (as in t.object(id).clones, from 1). One that keeps its place in variables goes back there: t.set for those */
    put(id, x, y, n = 0) { if (this.object(id).clones.length < n) this.failed.push(`t.put('${id}', …, ${n}): 복제본이 ${this.object(id).clones.length}개뿐임`); this._do(['put', id, [x, y, n]]); return this; }
    _list(name) { const i = this.vm.model.lists.findIndex((v) => this.nameOf(v) === name); if (i < 0) throw new Error(`리스트 ${name} 이 없습니다 (있는 것: ${this._mine(this.vm.model.lists)})`); return i; }
    list(name) { return this.vm.lists[this._list(name)].map(plain); }
    /** the variables of the object itself (rock$y -> y) */
    _vars(e) { return Object.fromEntries(e.target.model.locals.map((l, i) => [this.nameOf(l).replace(/^[^$]+\$/, ''), e.v?.[i]])); }
    _entity(e, id) {
        return { id, x: round(e.x), y: round(e.y), visible: e.visible, size: round(e.getSize()), rotation: round(e.rotation), direction: round(e.direction),
            costume: e.picture?.name ?? null, text: e.lineBreak ? whole(e.text, e.width, e.height, e.fontSize) : e.text, says: e.dialog?.text ?? null, strokes: e.brushLayer?.count ?? 0, fills: e.paintLayer?.count ?? 0, stamps: e.stamps.length, vars: this._vars(e) };
    }
    /** { x, y, visible, size, rotation, direction, costume, text, says, strokes, fills, stamps, clones: [...] } */
    object(id) {
        const t = this.vm.targetById.get(id);
        if (!t) throw new Error(`오브젝트 ${id} 가 없습니다 (${this.vm.targets.map((x) => this.codes[x.id] ?? x.id).join(', ')})`);
        return { ...this._entity(t.entity, id), clones: t.clones.map((c) => this._entity(c, id)) };
    }
    get errors() {
        const list = (e) => { const i = this.vm.lists.indexOf(e.list); return i < 0 ? '리스트' : '리스트 ' + this.nameOf(this.vm.model.lists[i]); };
        const hint = (m) => (/Maximum call stack/.test(m) ? m + ' (재귀가 너무 깊음)' : m || '(엔트리가 멈추는 오류)');
        return [...this.kept, ...this.vm.errors].map((e) => `오브젝트 ${e.target || '?'}: ` + (e.does ? (e.list ? `${list(e)}에 없는 ${short(round(e.index), 20)}번째${e.does} (길이 ${e.length})` : `리스트에 없는 번째${e.does}`) : hint(e.message)));
    }
    /** the errors with the line of the source, when the run was made with trace: true. built: what buildWork gives */
    explained(built) { return this.errors.map((m, i) => { const at = built.lineOf([...this.kept, ...this.vm.errors][i].block); return at ? `${m}\n      ${at}` : m; }); }
    /** frames so far (those before a restart too) */
    get frame() { return this.passed + this.vm.frame; }
    get running() { return this.vm.running; }
    /** sounds that were asked for and are not there: Entry says nothing, and nothing is heard */
    get missing() { return [...(this.vm.missingSounds?.values() ?? [])].map(([o, s]) => `오브젝트 ${o}: 소리 ${short(s, 20)}`); }
    /** functions and scripts that ran: names as in "많이 쓰는 곳" */
    get ran() { return this.costOf.filter((c) => c.ms > 0).map((c) => c.name); }
    /** the insides of ifs that were entered: their first blocks */
    get entered() { return this.forks.filter((f) => f.ran).map((f) => f.block); }
    /** counts as a failure of the check when cond is not true: a value, or a text about the work's variables, lists (from 0) and objects, 'score >= 150 && hero.x > 0': then what they are now is told by itself */
    expect(cond, message) { const { ok, now } = judge(this, cond); return ok ? this : this._wrong(untrue(cond, message, now)); }
    _wrong(what) {
        this.failed.push(what);
        // (what is wrong shows at this moment, not where the test ends)
        if (this.tell) this.broken ??= { frame: this.frame, state: this.state(this.tell) };
        return this;
    }
    log(...a) { console.log('  [test]', ...a); return this; }

    /** quiet: names of variables and lists that are not the work's own (parts, models, hidden ones) */
    /** the work asks whether an extension that runs works faster is there ($ACCEL, $TESSVM) */
    get forFaster() { return this.vm.model.globals.some((v) => /^\$(ACCEL|TESSVM)$/.test(v.name)); }
    /** what a frame takes in the real Entry, about: nine of ten take less (ms) */
    get _usual() { return this.costs.slice().sort((a, b) => a - b)[Math.floor(this.costs.length * 0.9)] ?? 0; }
    summary(tell = {}) {
        const { all = false } = tell, vm = this.vm, out = [], usual = this._usual;
        const sorted = this.costs.slice().sort((a, b) => a - b);
        const ms = (v) => (v < 10 ? v.toFixed(1) : v.toFixed(0));
        const limit = 1000 / vm.fps;
        out.push(`실행: ${this.frame}프레임 (${(this.frame / vm.fps).toFixed(1)}초)${vm.running ? '' : ', 멈춤'}${all ? `, 살아 있는 스크립트 ${vm.liveThreads()}개` : ''}. 실제 엔트리에서의 어림: 한 프레임에 보통 ${ms(usual)} ms, 가장 무거울 때 ${ms(sorted.at(-1) ?? 0)} ms (한도 ${ms(limit)} ms)` + ' → ' + verdict(usual, vm.fps, this.forFaster ? { slow: '작품이 엔트리 가속기나 tessvm을 바라고 있으니, 소개 글에 그것이 있어야 한다고 적습니다 (그 빠르기는 node tools/preview.mjs 로 봅니다)' } : {}));
        const total = this.costOf.reduce((s, c) => s + c.ms, 0);
        if (all || usual > limit / 2) out.push('  많이 쓰는 곳: ' + this.costOf.filter((c) => c.ms > total * 0.02).sort((a, b) => b.ms - a.ms).slice(0, all ? 20 : 6).map((c) => `${c.name} ${Math.round((c.ms / total) * 100)}%`).join(', '));
        const broken = all ? null : this.broken;
        return [...out, ...(broken ? [`시험이 처음 실패한 때의 값 (${broken.frame}프레임):`, ...broken.state] : this.state(tell))].join('\n');
    }
    /** the values and what is on the stage now, in lines. quiet: names that are not the work's own, added: objects that the kit put in, ready: those of title, hud, buttons … */
    state({ all = false, quiet = [], added = [], ready = [] } = {}) {
        const skip = new Set(all ? [] : quiet), vm = this.vm, out = [];
        for (const v of vm.model.globals) if (v.name.startsWith(COUNTER)) skip.add(v.name); else if (!all && /^\$t\d/.test(this.nameOf(v))) skip.add(this.nameOf(v));
        // (h1$speed: a `let speed` in the first on(…))
        const nameOf = (v) => this.nameOf(v), plain = (n) => n.replace(/^h\d+\$/, '');
        if (vm.scenes.length > 1) out.push(`장면: ${vm.scenes.find((s) => s.id === vm.sceneId)?.name}`);
        // (what an on(…) keeps for itself: only with --all)
        const globals = vm.model.globals.map((v, i) => [nameOf(v), vm.globalGet[i]()]).filter(([n]) => !skip.has(n) && (all || !/^h\d+\$/.test(n)));
        if (globals.length) out.push('변수: ' + globals.map(([n, v]) => `${plain(n)}=${short(round(v), 30)}`).join(', '));
        vm.model.lists.forEach((v, i) => skip.has(nameOf(v)) || out.push(`리스트 ${nameOf(v)}: ${vm.lists[i].length}개` + (vm.lists[i].length ? ` [${vm.lists[i].slice(0, all ? 20 : 6).map((x) => short(round(x), 16)).join(', ')}${vm.lists[i].length > (all ? 20 : 6) ? ', …' : ''}]` : '')));
        // what is on the stage now; the other scenes and what is the kit's only with --all
        const here = vm.targets.filter((t) => all || (t.sceneId === vm.sceneId && !added.includes(t.id) && !ready.includes(t.id))), most = all ? Infinity : 14, left = vm.targets.length - Math.min(here.length, most);
        out.push(`오브젝트 (앞에서 뒤로${left ? '. 다른 장면과 키트의 것은 --all' : ''}):`);
        for (const t of here.slice(0, most)) {
            const o = this.object(t.id);
            const one = (e) => `(${e.x}, ${e.y})${e.visible ? '' : ' 숨김'} 크기 ${e.size}` + (e.costume ? ` 모양 ${e.costume}` : '') + (t.objectType === 'textBox' ? ` 글 ${short(e.text, 50)}` : '') +
                (e.says ? ` 말 ${short(e.says, 30)}` : '') + (e.strokes ? ` 선 ${e.strokes}` : '') + (e.fills ? ` 채우기 ${e.fills}` : '') + (e.stamps ? ` 도장 ${e.stamps}` : '');
            const code = this.codes[t.id] ?? t.id;
            out.push(`  ${code}${t.name !== code ? ' (' + t.name + ')' : ''}${t.sceneId !== vm.sceneId ? ' [다른 장면]' : ''}: ${one(o)}` + (o.clones.length ? `, 복제본 ${o.clones.length}개` : ''));
            o.clones.slice(0, all ? 400 : 2).forEach((c, i) => out.push(`    복제본 ${i + 1}: ${one(c)}`));
            if (!all && o.clones.length > 2) out.push(`    … (${o.clones.length - 2}개 더)`);
        }
        return out;
    }
}
Object.assign(Run.prototype, STEPS);
