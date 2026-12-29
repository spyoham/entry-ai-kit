// Steps of a test that are put together from the simple ones: the same in the check (run.mjs) and in the
// real Entry (entry-page.js). Part of the Entry AI kit. Made by spyoham.
/** the moment t.clock(…) means, from the moment it is: (7, 29, 50) or '07:29' or '2026-12-25 07:29:50' (without a day: the same day) */
export function moment(from, a, m = 0, s = 0) {
    const d = new Date(from);
    if (typeof a !== 'string') { d.setHours(a, m, s, 0); return d.getTime(); }
    const x = a.trim().match(/^(?:(?:(\d{4})-)?(\d{1,2})-(\d{1,2}))?\s*(?:(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/);
    if (!x || !a.trim()) throw new Error(`t.clock('${a}'): '07:30' 이나 '2026-12-25 07:30:00' 처럼, 또는 t.clock(7, 30) 으로 씁니다`);
    if (x[2]) d.setFullYear(x[1] ?? d.getFullYear(), x[2] - 1, x[3]);
    if (x[4]) d.setHours(x[4], x[5], x[6] ?? 0, 0);
    return d.getTime();
}
/** the day and time at which every test begins, on every computer */
export const BEGINS = () => new Date(2026, 0, 1, 9).getTime();

/** a variable that may not be there */
const known = (t, name) => { try { return t.get(name); } catch { return undefined; } };

export const STEPS = {
    /** holds exactly these keys from now on: hold('left'), hold('left', 'space'), hold() lets all go */
    hold(...keys) {
        const want = keys.flat().filter(Boolean), had = this._holds ?? [];
        for (const k of had) if (!want.includes(k)) this.keyUp(k);
        for (const k of want) if (!had.includes(k)) this.keyDown(k);
        this._holds = want;
        return this;
    },
    /** passes n lines of talk() as a reader does; without n: until there is something to choose or nobody speaks any more */
    next(n = Infinity) {
        for (let i = 0; i < n; i++) {
            for (let k = 0; k < 150 && this.get('TALK') !== 1; k++) { if (this.get('TALK') === 2) return this; this.frames(1); }
            if (this.get('TALK') !== 1) { if (n !== Infinity) this.failed.push(`t.next(${n}): ${i + 1}번째 말이 나오지 않음`); return this; }
            // one press shows the whole text, the next one closes it
            for (let tries = 0; tries < 60; tries++) {
                const was = this.get('TALK_AT');
                this.press('space', 1);
                this.frames(2);
                if (this.get('TALK') !== 1 || this.get('TALK_AT') < was) break;
            }
        }
        return this;
    },
    /** chooses the k-th thing of choose(), or presses the k-th button of ending() */
    choose(k) {
        const there = () => known(this, 'TALK') === 2 || (known(this, 'END_ON') === 1 && known(this, 'END_Y') === 0);
        for (let i = 0; i < 150 && !there(); i++) this.frames(1);
        if (!there()) { this.failed.push(`t.choose(${k}): 고를 것이 나오지 않음`); return this; }
        const end = known(this, 'TALK') !== 2, count = end ? (known(this, 'END_PICKS')?.[1] ? 2 : 1) : known(this, 'TALK_COUNT');
        this.press(String(k), 1);
        this.frames(3);
        if (k > count || (!end && this.get('CHOICE') !== k)) this.failed.push(`t.choose(${k}): 고를 것이 ${count}개뿐임`);
        return this;
    },
    /** presses the pointer at (x, y) for n frames and lets go. Or click('go'): on that object; click('card', 3): on the third one that is seen, with its clones */
    click(x, y, n = 1) {
        if (typeof x === 'string') {
            const at = this._middle(x, y ?? 1);
            if (!at) { this.failed.push(`t.click('${x}'${y ? ', ' + y : ''}): 보이지 않아서 누를 수 없음`); return this; }
            [x, y] = at;
        }
        this.mouseDown(x, y);
        this.frames(n);
        return this.mouseUp();
    },
};
