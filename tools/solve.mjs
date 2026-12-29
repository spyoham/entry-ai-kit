// Can it be done? Plays a work again and again with keys pressed at random, from the most promising places
// it has reached so far, until a goal is reached: `t.solve({ keys, goal, lost, progress, who })` in test.mjs.
// Every try is the real work from its beginning, so what is found is a play anyone can repeat.
// Part of the Entry AI kit. Made by spyoham.
import { keyCode } from './builtins.mjs';

const LOOK = 4;             // frames between two looks at where the play is
const TIRED = 40;           // looks without anything new: the next try

/** the state a play has reached and how: play = [[number of the action, frames], ...] */
const copy = (play) => play.map((s) => s.slice());

/** keys: ['left', ['right', 'space']] -> the lists of key numbers, with "nothing" first */
export const actionsOf = (keys) => [[], ...keys.map((k) => [k].flat().map(keyCode))];

/** the same way with the useless parts taken out: pieces are dropped or halved as long as it still gets there */
function shorten(run, { play, frames, actions, goal, lost, random }) {
    const { vm } = run, began = performance.now();
    for (let since = 0; since < 60 && performance.now() - began < 1200; since++) {
        const next = copy(play), i = Math.floor(random() * next.length), n = random() < 0.5 ? next.length : 1;
        if (random() < 0.5) next.splice(i, Math.min(n, 1 + Math.floor(random() * 6))); else next[i][1] = Math.ceil(next[i][1] / 2);
        run.back([], actions);
        const done = [];
        let used = 0, there = false;
        for (const [a, wish] of next) {
            run._keys(actions[a]);
            done.push([a, 0]);
            for (let k = 0; k < wish && vm.running && !there && used < frames; k++) { vm.tick(); used++; done.at(-1)[1]++; there = vm.running && !!goal(run); if (!there && lost(run)) { used = frames; } }
            if (there || used >= frames || !vm.running) break;
        }
        if (there && used < frames) { play = done.filter((s) => s[1]); frames = used; since = 0; }
    }
    return { play, frames };
}

/**
 * run: a Run of run.mjs. -> { ok, play, tries, note }; play: the way to the goal, or the furthest one.
 * who: the object(s) whose place tells one state from another (left out: every picture that is seen); where: () => [x, y]
 * instead, when the place is in variables (a camera that follows, a hero drawn with the pen).
 */
export function search(run, { keys, goal, lost = () => false, progress = () => 0, who = null, where = null, seconds = 40, patience = 12 }) {
    if (!Array.isArray(keys) || typeof goal !== 'function') throw new Error("t.solve({ keys: ['left', 'right'], goal: () => t.get('level') > 1 }) 처럼 씁니다");
    if (goal(run)) return { ok: true, play: [], tries: 0 };
    if (lost(run)) throw new Error('t.solve: 시작할 때 이미 lost 가 참입니다. 몇 프레임 기다린 뒤에 부릅니다');
    const { vm } = run;
    const actions = actionsOf(keys);
    const watched = (who === null ? vm.targets.filter((t) => t.entity.type !== 'textBox') : [who].flat().map((id) => { run.object(id); return vm.targetById.get(id); }));
    let s = 7;
    const random = () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return ((s >>> 8) & 0xffff) / 65536; };
    const began = performance.now();
    const longest = seconds * vm.fps;

    const cells = new Map();                // where -> { play, frames, tries, value }
    const levels = new Map();               // progress -> [cells]
    let before = [], best = 0, tries = 0, fresh = 0;
    const places = where ? () => { const p = where(run).map(Number); return Array.from({ length: Math.ceil(p.length / 2) }, (_, i) => [p[2 * i], p[2 * i + 1] ?? 0]); }
        : () => watched.map((t) => (t.entity.visible && t.sceneId === vm.sceneId ? [t.entity.x, t.entity.y] : null));
    const look = () => places().map((p, i) => {
        if (!p) return '-';
        const [x, y] = p, fall = Math.round((y - (before[i] ?? y)) / 9);
        before[i] = y;
        return `${Math.round(x / 14)},${Math.round(y / 14)},${fall}`;
    }).join(' ');
    const note = (play, frames) => {
        const value = Number(progress(run)) || 0, place = value + '|' + look();
        const old = cells.get(place);
        if (!old) { const c = { play: copy(play), frames, tries: 0, value }; cells.set(place, c); fresh = tries; if (!levels.has(value)) levels.set(value, []); levels.get(value).push(c); return true; }
        if (frames < old.frames) { old.play = copy(play); old.frames = frames; }
        return false;
    };
    const choose = () => {
        const values = [...levels.keys()].sort((a, b) => b - a);
        best = values[0];
        const list = levels.get(random() < 0.6 ? best : values[Math.floor(random() * values.length)]);
        let c = null;
        for (let i = 0; i < 8; i++) { const x = list[Math.floor(random() * list.length)]; if (!c || x.tries < c.tries || (x.tries === c.tries && x.frames < c.frames)) c = x; }
        return c;
    };
    note([], 0);
    // nothing new for long: it has been everywhere
    const over = () => tries - fresh > Math.max(1500, cells.size * 1.5);
    while (performance.now() - began < patience * 1000 && !over()) {
        const from = choose();
        from.tries++;
        tries++;
        run.back(from.play, actions);
        before = [];
        look();
        const play = copy(from.play);
        let { frames } = from, left = 0, idle = 0;
        while (frames < longest && idle < TIRED) {
            if (left <= 0) { const a = Math.floor(random() * actions.length); run._keys(actions[a]); play.push([a, 0]); left = 3 + Math.floor(random() * random() * 32); }
            vm.tick();
            play.at(-1)[1]++;
            frames++;
            left--;
            if (!vm.running) {
                if (vm.errors.length) return { ok: false, play, tries, note: `해 보다가 작품이 멈춤: ${run.errors[0]}` };
                break;
            }
            if (goal(run)) return { ok: true, tries, ...shorten(run, { play, frames, actions, goal, lost, random }) };
            if (lost(run)) break;
            if (frames % LOOK === 0) idle = note(play, frames) ? 0 : idle + 1;
        }
    }
    const far = levels.get(best).reduce((a, b) => (b.frames > a.frames ? b : a));
    return { ok: false, play: far.play, tries, note: `${tries}번 해 봐도 목표에 이르지 못함 (가 본 곳 ${cells.size}${over() ? ', 더 갈 곳이 없음: 할 수 없는 일로 보임' : ''}, 가장 멀리 간 때 progress ${best})` };
}
