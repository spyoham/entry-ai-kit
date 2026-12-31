export default function (t) {
    // the bird goes under one of a kind until something has happened
    const meet = (kind, happened) => {
        for (let i = 0; i < 1200 && !happened(); i++) {
            const c = t.object('thing').clones.find((c) => c.costume === kind && c.y > -100);
            if (c) t.put('hero', c.x, c.y);
            t.frames(1);
        }
    };
    t.frames(20).shot('제목').click('go').frames(5);
    const x0 = t.object('hero').x;
    t.press('right', 20).expect(t.object('hero').x > x0 + 50, '오른쪽으로 가지 않음');
    meet('star', () => t.get('score') >= 150);
    t.expect(t.get('score') >= 150, '별을 주워도 점수가 오르지 않음: ' + t.get('score')).shot('게임').set('left', 29.9);
    meet('magnet', () => t.get('magnet') > 0);
    t.expect(t.get('level') === 2 && t.get('magnet') > 4, '2단계에 자석이 없음').frames(20).shot('2단계, 자석');
    t.set('left', 0.1).frames(110).expect(t.get('best') >= 150, '최고 기록 ' + t.get('best')).shot('끝').choose(1).frames(5);
    t.expect(t.get('score') === 0 && t.get('left') > 44, '다시 시작하면 처음부터가 아님').set('lives', 1);
    meet('rock', () => t.get('lives') === 0);
    t.expect(t.get('lives') === 0, '돌에 맞아도 끝나지 않음').frames(110).shot('짐');
}
