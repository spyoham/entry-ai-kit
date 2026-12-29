export default function (t) {
    t.frames(5).shot('제목').click('go').frames(5);
    const x0 = t.object('hero').x;
    t.press('right', 20);
    t.expect(t.object('hero').x > x0 + 50, '오른쪽으로 가지 않음');
    for (let i = 0; i < 900 && t.get('score') < 30; i++) {         // plays: goes after the nearest star
        const h = t.object('hero'), s = t.object('thing').clones.filter((c) => c.costume === 'star' && c.y > -60).sort((a, b) => a.y - b.y)[0];
        t.hold(!s || Math.abs(s.x - h.x) < 10 ? [] : s.x < h.x ? 'left' : 'right').frames(1);
    }
    t.hold();
    t.expect(t.get('score') >= 30, '별을 주워도 점수가 오르지 않음: ' + t.get('score')).shot('게임');
    t.set('left', 0.1).frames(150);
    t.expect(t.get('best') >= 30, '최고 기록 ' + t.get('best')).shot('끝난 뒤');
    t.press('space').frames(5);
    t.expect(t.get('score') === 0 && t.get('left') > 29, '다시 시작하면 처음부터가 아님');
}
