export default function (t) {
    t.frames(30);
    t.shot('시작');
    t.expect(t.object('star').clones.length === 7, `별 7개가 있어야 함 (지금 ${t.object('star').clones.length})`);
    const y0 = t.get('py');
    const x0 = t.get('px');
    t.keyDown('right').frames(10);
    t.expect(t.get('px') > x0 + 10, '오른쪽으로 걷지 않음');
    t.press('space', 12);
    t.expect(t.get('py') > y0 + 40, `뛰지 않음 (${t.get('py') - y0})`);
    t.shot('첫 별');
    t.keyUp('right').frames(40);
    t.expect(t.get('got') >= 1, '첫 별을 모으지 못함');
    // 구덩이에 빠지면 처음으로
    t.set('px', 7 * 24).frames(60);
    t.expect(t.get('falls') === 1 && Math.abs(t.get('px') - x0) < 2, `구덩이에 빠져도 처음으로 돌아오지 않음 (${t.get('px')})`);
    t.set('px', 26.5 * 24).set('py', 90).frames(60);
    t.expect(t.get('falls') === 2, '가시에 닿아도 그대로');
    t.set('px', 21 * 24).set('py', 120).frames(60);
    t.shot('가운데');
    t.set('px', 37 * 24).set('py', 100).frames(30);
    t.expect(t.get('playing') === 0 && t.object('over').visible, '깃발에 닿아도 끝나지 않음');
    t.shot('도착');
}
