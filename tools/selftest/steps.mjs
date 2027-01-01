// t.expect and t.until with a condition written as a text: what is true, what is told when it is not. Part of the Entry AI kit. Made by spyoham.
import { judge, untrue, STEPS } from '../steps.js';

export function checkSteps() {
    const vars = { score: 120, 이름: '별이', BOX: [3, 1, 2], name: 'x' }, things = { hero: { x: 12.3456, visible: true, vars: { hp: 2 }, clones: [] } };
    const t = { get(n) { if (n in vars) return vars[n]; throw new Error(`전역 변수 ${n} 이 없습니다`); }, object(n) { if (n in things) return things[n]; throw new Error('?'); } };
    const bad = [], is = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what}: ${JSON.stringify(got)} (바란 것 ${JSON.stringify(want)})`); };
    for (const c of ['score === 120', 'score >= 100 && BOX.length === 3', "이름 === '별이' && name !== 'score = 3'", 'BOX.some((v) => v === 1)', 'hero.x > 12 && hero.visible', 'hero$hp === 2', 'Math.max(...BOX) === 3', 'BOX[0] === 3', () => true, 1]) is(judge(t, c).ok, true, String(c));
    const said = (c, m) => { const r = judge(t, c); return r.ok ? '맞음' : untrue(c, m, r.now); };
    is(said('score > 200 || hero.x > 50'), 'score > 200 || hero.x > 50 이(가) 아님 (지금 score 120, hero.x 12.346)', '값');
    is(said('BOX.length === 9 && score > 1', '상자가 모자람'), '상자가 모자람 (지금 BOX.length 3)', '말과 값');
    is(said("BOX.includes(9) || 이름 === '달'"), "BOX.includes(9) || 이름 === '달' 이(가) 아님 (지금 BOX [3, 1, 2], 이름 '별이')", '리스트와 글');
    is(said(false, '틀림'), '틀림', '말만');
    for (const [c, want] of [['score = 3', /===/], ['scor > 3', /scor 이 없습니다/]]) try { judge(t, c); bad.push(`${c}: 잘못을 알리지 않음`); } catch (e) { if (!want.test(e.message)) bad.push(`${c}: ${e.message}`); }
    // until: as long as it takes, not longer than told, and what is done before every frame
    let done = 0;
    const run = { ...t, ...STEPS, frame: 0, _fps: 60, running: true, failed: [], frames(n) { this.frame += n; vars.score += n; return this; }, _wrong(w) { this.failed.push(w); return this; } };
    run.until('score >= 150', 5, () => { done += 1; });
    is([run.frame, done, run.failed.length], [30, 30, 0], '될 때까지');
    run.until('score < 0', 0.5);
    is([run.frame, run.failed], [60, ['t.until: 0.5초를 기다려도 score < 0 이(가) 아님 (지금 score 180)']], '되지 않을 때');
    return [['t.expect, t.until 의 글로 적은 조건과 그때의 값', bad.join('\n     ')]];
}
