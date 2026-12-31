// Is there enough to see while a work is played? Looks at the stage ten times a second, in the test and in the random plays, and tells
// when a game is nearly empty, when nothing new comes after its first seconds, when the only thing to look at is small.
// Part of the Entry AI kit. Made by spyoham.
const EARLY = 10;           // seconds that count as the beginning

/** what is looked at. objects: those the work itself lists, ends: the scenes in which ending(…) is called, first: the scene the work begins with */
export function toWatch(objects, { ends = [], scenes = ['장면 1'], maps = [] } = {}) {
    // (the ground, the sky, a curtain are no things. In stage units: a picture may have more pixels)
    const vast = (o) => o.pictures.some((p) => p.covers || ((p.w ?? 0) / (p.density ?? 1)) * Math.abs(o.entity.scaleX) >= 400 || ((p.h ?? 0) / (p.density ?? 1)) * Math.abs(o.entity.scaleY) >= 230);
    const own = objects.filter((o) => o?.kind === 'sprite' && !o.source && !o.play && !/^hud\d+_|_plate$/.test(o.id) && !maps.includes(o.id) && !vast(o));
    return { ids: own.map((o) => o.id), maps: maps.length > 0, ends: ends.map((s) => s ?? scenes[0]), first: scenes[0], several: scenes.length > 1 };
}

/** beside one run */
export class Lively {
    constructor(watch) { this.watch = watch; this.ids = new Set(watch.ids); this.end = new Set(watch.ends); this.counts = []; this.moved = 0; this.at = new Map(); this.early = new Set(); this.later = new Set(); this.late = 0; this.leapt = 0; this.jumped = false; this.alone = []; this.pen = false; }
    /** the test sets a variable (the time, the level): what comes from now on is not the beginning any more */
    jump(name) { if (!/li[fv]e|hp|health|목숨|체력|생명/i.test(name)) this.jumped = true; }
    see(run) {
        const { vm } = run, every = Math.max(1, Math.round(vm.fps / 6));
        if (vm.frame % every) return;
        const scene = vm.scenes.find((s) => s.id === vm.sceneId)?.name, begin = run.begun.at(-1)?.from ?? 0;
        if (this.begin !== begin) { this.begin = begin; this.jumped = false; this.at.clear(); }
        if (this.watch.several && scene === this.watch.first && !this.end.has(scene)) return;
        const seen = [], high = (e) => Math.abs(e.height * e.scaleY), wide = (e) => Math.abs(e.width * e.scaleX);
        let filled = 0;             // how much of the middle of the stage is taken by the rest: texts, boards, buttons
        for (const e of vm.displayList) {
            if (e.kind !== 'entity' || !e.visible) continue;
            if (/^end\d+_/.test(e.target.id)) return;           // (the plate at the end lies over all)
            if (Math.abs(e.x) > 236 || Math.abs(e.y) > 132) continue;
            if (e.type !== 'textBox' && this.ids.has(e.target.id)) { seen.push(e); continue; }
            if (/^(fx|air)\d+/.test(e.target.id)) continue;     // (what passes by)
            const w = wide(e), h = high(e);
            if (w >= 400 && h >= 230) continue;
            filled += Math.max(0, Math.min(240, e.x + w / 2) - Math.max(-240, e.x - w / 2)) * Math.max(0, Math.min(90, e.y + h / 2) - Math.max(-90, e.y - h / 2)) / (480 * 180);
        }
        const real = seen.filter((e) => high(e) > 4 && wide(e) > 4);
        if (real.length <= 2) { const big = real.sort((a, b) => high(b) - high(a))[0]; this.alone.push(big && filled < 0.15 ? { id: big.target.id, high: high(big), x: Math.round(big.x) } : null); } else this.alone.push(false);
        if (!this.end.has(scene)) return;
        this.counts.push(real.length);
        const now = new Map();
        let moving = 0;
        for (const e of real) { now.set(e, [e.x, e.y]); const was = this.at.get(e); if (was && e.isClone && Math.hypot(e.x - was[0], e.y - was[1]) > 2) moving++; }
        this.at = now;
        if (moving) this.moved++;
        const beginning = !this.jumped && vm.frame - begin < EARLY * vm.fps;
        for (const e of real) (beginning ? this.early : this.later).add(`${e.target.id} ${e.picture?.name ?? e.pictureIndex ?? ''}`);
        if (!beginning) this.late++;
        if (this.jumped) this.leapt++;
    }
    /** plain values, to be carried out of a browser */
    get told() { return { counts: this.counts, moved: this.moved, early: [...this.early], later: [...this.later], late: this.late, leapt: this.leapt, alone: this.alone }; }
}

/** told: of several runs -> what to tell */
export function livelyHints(watch, told) {
    const all = told.filter(Boolean), out = [], sum = (f) => all.reduce((n, t) => n + f(t), 0), middle = (list) => list.slice().sort((a, b) => a - b)[Math.floor(list.length / 2)];
    const counts = all.flatMap((t) => t.counts), action = counts.length > 60 && sum((t) => t.moved) > counts.length * 0.5;
    if (action && !watch.maps) {
        const usual = middle(counts);
        if (usual <= 4) out.push(`놀이 화면이 비어 보임: 하는 동안 무대에 보통 ${usual}개만 보임 (주인공까지 셈). 더 자주, 여러 곳에서 나오게 해서 6~10개가 보이게 합니다`);
    }
    if (action) {
        const early = new Set(all.flatMap((t) => t.early)), later = new Set(all.flatMap((t) => t.later));
        if ((sum((t) => t.late) > 90 || sum((t) => t.leapt) > 9) && ![...later].some((k) => !early.has(k))) out.push(`처음 ${EARLY}초에 나온 것 말고 새로 나오는 것이 없음 (빨라지기만 하면 금방 물림): 15~20초마다 하나씩 더합니다. 다르게 움직이는 적이나 방해물, 5초 동안 쓰는 물건(방패·자석·느린 시간), 마지막에 힘 막대가 있는 큰 적`);
    }
    const alone = all.flatMap((t) => t.alone), one = alone.filter(Boolean);
    if (!action && !watch.maps && alone.length > 60 && one.length > alone.length * 0.6) {
        const high = middle(one.map((o) => o.high)), { id } = one.find((o) => o.high === high) ?? one[0], places = one.filter((o) => o.id === id).map((o) => o.x);
        // (what travels over the stage, a ball, may be small)
        if (Math.max(...places) - Math.min(...places) < 200) out.push(high < 85
            ? `무대에서 볼 것이 거의 ${id} 하나인데 작음 (높이 ${Math.round(high)}, 무대는 270): 100~140으로 키우고, 둘레에 어울리는 것을 놓습니다 (그릇, 공, 집, 가구 …)`
            : `무대에서 볼 것이 거의 ${id} 하나: 둘레에 그 자리를 말해 주는 것을 서넛 놓습니다 (밥그릇, 공, 집, 화분 … pic.thing 이나 pic.svg). 하는 일에 쓰이는 것이면 더 좋음 (먹이면 그릇이 참)`);
    }
    return out;
}
