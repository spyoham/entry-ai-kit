// Runs a work with a clock that counts frames: the same seed gives the same run, in Node and in a browser.
// test.mjs of a work gets a Run as `t` (docs/05-확인하기.md).
// Part of the Entry AI kit. Made by spyoham.
import { Vm } from './runner/runtime.js';
import { pick } from './runner/collide.js';
import { keyCode } from './builtins.mjs';
import { withCounter, COUNTER, SCALE } from './cost.mjs';
import { search, actionsOf } from './solve.mjs';
import { STEPS, moment } from './steps.js';
import { Samples } from './samples.mjs';
import { EXP } from './runner/expdata.js';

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
const short = (v, n = 60) => { const s = typeof v === 'string' ? JSON.stringify(v) : String(v); return s.length > n ? s.slice(0, n) + '…' : s; };

export class Run {
    /**
     * start: false makes it ready only (the pictures have to be loaded first: begin() starts it).
     * plays: what solve() found in an earlier run; searching: false only repeats them
     * names: { id of a variable: its name in the source } where the work shows another one
     */
    constructor(project, { seed = 1, tessvm = 'auto', host = {}, start = true, plays = [], searching = true, trace = false, names = {} } = {}) {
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
        const at = counted.names.map((name, i) => ({ name, i: this.vm.model.globals.findIndex((v) => v.name === COUNTER + i), ms: 0 }));
        this.costOf = at;
        this._cost = () => { let sum = 0; for (const c of at) { const ms = (this.vm.globalGet[c.i]() / 10000) * SCALE; if (ms) { c.ms += ms; sum += ms; this.vm.globalSet[c.i](0); } } return sum; };
        if (start) this.begin();
    }
    begin() { this.vm.start(); return this; }
    /** a picture of the stage as it is now, for the sheet out/<name>.png (none without a browser) */
    shot(name = `${this.frame}프레임`) { this.shots++; this.onShot?.(String(name)); return this; }
    /** looks for texts that do not fit: only where they can be measured (in a browser). name: the picture */
    look(name) {
        const box = (e) => { const w = e.width * Math.abs(e.scaleX), h = e.height * Math.abs(e.scaleY); const left = e.x - (e.lineBreak || e.textAlign === 0 ? w / 2 : e.textAlign === 1 ? 0 : w); return { e, left, right: left + w, top: e.y + h / 2, bottom: e.y - h / 2, w, h }; };
        const note = (key, text) => { if (!this.seen.has(key)) this.seen.set(key, `${text} (그림 "${name}")`); };
        const boxes = this.vm.displayList.filter((e) => e.kind === 'entity' && e.type === 'textBox' && !e.isClone && e.visible && String(e.text).trim() && !(e.rotation % 360)).map(box);
        for (const b of boxes) {
            const id = b.e.target.id;
            const out = Math.max(-240 - b.left, b.right - 240, -135 - b.bottom, b.top - 135);
            if (b.w > 482) note(id, `글상자 ${id}: 글이 무대보다 넓어 잘림 (너비 ${Math.round(b.w)}, 무대 480) ${short(b.e.text, 30)}`);
            else if (out > 3 && out < Math.min(b.w, b.h * 3)) note(id, `글상자 ${id}: 글이 무대 밖으로 ${Math.round(out)}만큼 나감 ${short(b.e.text, 30)}`);
        }
        // front to back: a box with a background may cover what is behind it on purpose
        boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
            const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const h = Math.min(a.top, b.top) - Math.max(a.bottom, b.bottom);
            if (w > 4 && h > 0.3 * Math.min(a.h, b.h) && !/^#/.test(a.e.bgColor) && !/^#/.test(b.e.bgColor)) note(a.e.target.id + b.e.target.id, `글상자 ${a.e.target.id}와 ${b.e.target.id}의 글이 겹침`);
        }));
        return this;
    }
    /** what to look at, besides mistakes */
    get hints() { return [...this.solved.flatMap((p, i) => (p.note ? [`${i + 1}번째 t.solve: ${p.note}`] : [])), ...this.seen.values(), ...[...(this.vm.tooManyClones ?? [])].map((id) => `오브젝트 ${id}: 복제본이 360개를 넘어 더 만들어지지 않음 (deleteClone 을 빠뜨렸는지 봅니다)`), ...this.uneven]; }
    /** what the pen and the size of an object do that nobody means */
    get uneven() {
        const out = [];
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
            this.onFrame?.();
        }
        return this;
    }
    seconds(s) { return this.frames(Math.round(s * this.vm.fps)); }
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
        const hit = pick(this.vm.displayList, x, e.y);
        if (hit !== e && (t.hats?.objDown?.length || t.hats?.objUp?.length)) this.failed.push(`t.click('${id}'): 그 자리를 누르면 ${hit ? `앞에 있는 ${hit.target.id} 이(가) 눌림 (objects 에서 ${id} 를 더 앞에 두거나 ${hit.target.id} 도 눌리게)` : '아무것도 눌리지 않음 (그림의 빈 곳)'}`);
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
        else if (name === 'mouse') vm.mouseMove(a, b); else if (name === 'mouseDown') vm.mouseDown(pick(vm.displayList, vm.mouse.x, vm.mouse.y)); else if (name === 'mouseUp') vm.mouseUp();
        else if (name === 'answer') { if (vm.askToken && !this.answers.length) vm.submitAnswer(a); else this.answers.push(a); } else if (name === 'server') this.samples.set(a); else if (name === 'clock') vm.epoch = moment(vm.epoch + vm.clockMs, ...a) - vm.clockMs; else if (name === 'set') vm.globalSet[a](b); else if (name === 'list') { vm.lists[a].length = 0; for (const v of b) vm.lists[a].push(plain(v)); }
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
        for (const c of this.costOf) vm.globalSet[c.i](0);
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

    _global(name) {
        if (this.places.has(name)) return this.places.get(name);
        const i = this.vm.model.globals.findIndex((v) => this.nameOf(v) === name);
        if (i < 0) throw new Error(`전역 변수 ${name} 이 없습니다 (있는 것: ${this.vm.model.globals.map(this.nameOf).filter((n) => !/^임시\d+$/.test(n)).slice(0, 30).join(', ')})` + (this.vm.targets.some((t) => t.model.locals.some((l) => l.name === name)) ? ': 오브젝트 변수입니다. t.object(id).vars 로 읽습니다' : ''));
        this.places.set(name, i);
        return i;
    }
    get(name) { if (this.vm.model.lists.some((v) => this.nameOf(v) === name)) return this.list(name); return this.vm.globalGet[this._global(name)](); }
    /** a variable, or a whole list when the value is an array */
    set(name, value) { this._do(Array.isArray(value) ? ['list', this._list(name), value.slice()] : ['set', this._global(name), value]); return this; }
    _list(name) { const i = this.vm.model.lists.findIndex((v) => this.nameOf(v) === name); if (i < 0) throw new Error(`리스트 ${name} 이 없습니다 (있는 것: ${this.vm.model.lists.map(this.nameOf).slice(0, 30).join(', ') || '없음'})`); return i; }
    list(name) { return this.vm.lists[this._list(name)].map(plain); }
    /** the variables of the object itself (rock$y -> y) */
    _vars(e) { return Object.fromEntries(e.target.model.locals.map((l, i) => [this.nameOf(l).replace(/^[^$]+\$/, ''), e.v?.[i]])); }
    _entity(e, id) {
        return { id, x: round(e.x), y: round(e.y), visible: e.visible, size: round(e.getSize()), rotation: round(e.rotation), direction: round(e.direction),
            costume: e.picture?.name ?? null, text: e.text, says: e.dialog?.text ?? null, strokes: e.brushLayer?.count ?? 0, fills: e.paintLayer?.count ?? 0, stamps: e.stamps.length, vars: this._vars(e) };
    }
    /** { x, y, visible, size, rotation, direction, costume, text, says, strokes, fills, stamps, clones: [...] } */
    object(id) {
        const t = this.vm.targetById.get(id);
        if (!t) throw new Error(`오브젝트 ${id} 가 없습니다 (${this.vm.targets.map((x) => x.id).join(', ')})`);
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
    /** counts as a failure of the check when cond is not true */
    expect(cond, message) { if (!cond) this.failed.push(message ?? '기대와 다름'); return this; }
    log(...a) { console.log('  [test]', ...a); return this; }

    /** quiet: names of variables and lists that are not the work's own (parts, models, hidden ones) */
    /** the work asks whether an extension that runs works faster is there ($ACCEL, $TESSVM) */
    get forFaster() { return this.vm.model.globals.some((v) => /^\$(ACCEL|TESSVM)$/.test(v.name)); }
    summary({ all = false, quiet = [], added = [] } = {}) {
        const skip = new Set(all ? [] : quiet);
        for (const v of this.vm.model.globals) if (v.name.startsWith(COUNTER)) skip.add(v.name);
        const nameOf = this.nameOf;
        const vm = this.vm;
        const out = [];
        const sorted = this.costs.slice().sort((a, b) => a - b);
        const usual = sorted[Math.floor(sorted.length * 0.9)] ?? 0;
        const ms = (v) => (v < 10 ? v.toFixed(1) : v.toFixed(0));
        out.push(`실행: ${this.frame}프레임 (${(this.frame / vm.fps).toFixed(1)}초), ${vm.running ? '도는 중' : '멈춤'}, 살아 있는 스크립트 ${vm.liveThreads()}개`);
        const limit = 1000 / vm.fps;
        out.push(`실제 엔트리에서의 어림: 한 프레임에 보통 ${ms(usual)} ms, 가장 무거울 때 ${ms(sorted.at(-1) ?? 0)} ms (한도 ${ms(limit)} ms)` + (usual > limit ? ` → 초당 ${Math.max(1, Math.round(1000 / (usual * 1.1)))}프레임쯤으로 느립니다. ${this.forFaster ? '작품이 엔트리 가속기나 tessvm을 바라고 있으니, 소개 글에 그것이 있어야 한다고 적습니다 (그 빠르기는 node tools/preview.mjs 로 봅니다)' : 'AGENTS.md 의 "Speed" 대로 줄입니다'}` : usual > limit * 0.7 ? ' → 한도 안: 이 컴퓨터에서는 괜찮고 느린 컴퓨터에서는 조금 끊길 수 있음' : (sorted.at(-1) ?? 0) > limit ? ' → 괜찮음 (한도를 넘은 것은 잠깐)' : ''));
        const total = this.costOf.reduce((s, c) => s + c.ms, 0);
        if (all || usual > limit * 0.7) out.push('  많이 쓰는 곳: ' + this.costOf.filter((c) => c.ms > total * 0.02).sort((a, b) => b.ms - a.ms).slice(0, all ? 20 : 6).map((c) => `${c.name} ${Math.round((c.ms / total) * 100)}%`).join(', '));
        if (vm.scenes.length > 1) out.push(`장면: ${vm.scenes.find((s) => s.id === vm.sceneId)?.name}`);
        const globals = vm.model.globals.map((v, i) => [nameOf(v), vm.globalGet[i]()]).filter(([n]) => !skip.has(n));
        if (globals.length) out.push('변수: ' + globals.map(([n, v]) => `${n}=${short(round(v), 30)}`).join(', '));
        vm.model.lists.forEach((v, i) => skip.has(nameOf(v)) || out.push(`리스트 ${nameOf(v)}: ${vm.lists[i].length}개` + (vm.lists[i].length ? ` [${vm.lists[i].slice(0, 8).map((x) => short(round(x), 16)).join(', ')}${vm.lists[i].length > 8 ? ', …' : ''}]` : '')));
        // what is on the stage now; the other scenes and what the kit put in only with --all
        const here = vm.targets.filter((t) => all || (t.sceneId === vm.sceneId && !added.includes(t.id))), most = all ? Infinity : 24, left = vm.targets.length - Math.min(here.length, most);
        out.push(`오브젝트 (앞에서 뒤로${left ? `, ${left}개는 다른 장면이거나 키트의 것: --all` : ''}):`);
        for (const t of here.slice(0, most)) {
            const o = this.object(t.id);
            const one = (e) => `(${e.x}, ${e.y})${e.visible ? '' : ' 숨김'} 크기 ${e.size}` + (e.costume ? ` 모양 ${e.costume}` : '') + (t.objectType === 'textBox' ? ` 글 ${short(e.text, 50)}` : '') +
                (e.says ? ` 말 ${short(e.says, 30)}` : '') + (e.strokes ? ` 선 ${e.strokes}` : '') + (e.fills ? ` 채우기 ${e.fills}` : '') + (e.stamps ? ` 도장 ${e.stamps}` : '');
            out.push(`  ${t.id}${t.name !== t.id ? ' (' + t.name + ')' : ''}${t.sceneId !== vm.sceneId ? ' [다른 장면]' : ''}: ${one(o)}` + (o.clones.length ? `, 복제본 ${o.clones.length}개` : ''));
            o.clones.slice(0, all ? 400 : 3).forEach((c, i) => out.push(`    복제본 ${i + 1}: ${one(c)}`));
            if (!all && o.clones.length > 3) out.push(`    … (${o.clones.length - 3}개 더, --all 로 모두 봄)`);
        }
        return out.join('\n');
    }
}
Object.assign(Run.prototype, STEPS);
