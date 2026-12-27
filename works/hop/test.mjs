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
    // 처음 자리에서 키만으로 깃발까지 정말 갈 수 있는지: 키트가 직접 수없이 해 봄
    t.set('px', x0).set('py', y0).frames(10);
    const falls = t.get('falls');
    t.expect(t.solve({ keys: ['left', 'right', ['right', 'space']], goal: () => t.get('playing') === 0, lost: () => t.get('falls') > falls, progress: () => Math.floor(t.get('px') / 100), where: () => [t.get('px'), t.get('py')] }), '깃발까지 갈 수 없음');
    t.frames(5);
    t.expect(t.get('playing') === 0 && t.object('over').visible, '깃발에 닿아도 끝나지 않음');
    t.shot('도착');
}
