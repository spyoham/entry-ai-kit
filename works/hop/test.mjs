export default function (t) {
    t.frames(30).shot('제목').click('go').frames(5);
    const x0 = t.get('px'), y0 = t.get('py');
    t.keyDown('right').frames(10).expect(t.get('px') > x0 + 10, '오른쪽으로 걷지 않음');
    t.press('space', 12).expect(t.get('py') > y0 + 35, `뛰지 않음 (${t.get('py') - y0})`).keyUp('right').frames(40);
    t.expect(t.get('got') >= 1, '첫 별을 모으지 못함').shot('첫 별');
    // 구덩이에 빠지면 목숨이 줄고 처음 자리로
    t.set('px', 7 * 24).frames(60).expect(t.get('lives') === 2 && Math.abs(t.get('px') - x0) < 2, `구덩이: 목숨 ${t.get('lives')}, 자리 ${t.get('px')}`);
    // 위에서 밟으면 적이 사라지고, 가만히 옆에 서 있으면 다침
    const foes = () => t.object('foe').clones.length, before = foes();
    t.set('px', t.object('foe').clones[0].x + t.get('CAM_X')).set('py', 110).set('vy', 0).frames(20);
    t.expect(foes() === before - 1, '밟아도 적이 그대로').shot('밟기');
    // 적의 옆에 닿거나 가시를 밟으면 다침
    const hurts = (x, y, what) => { t.set('lives', 3).set('safe', 0).set('px', x).set('py', y).set('vy', 0).frames(5).expect(t.get('lives') === 2, `${what}: 다치지 않음 (목숨 ${t.get('lives')})`); };
    const foe = t.object('foe').clones[0];
    hurts(foe.x + t.get('CAM_X') + 14, t.list('START_Y')[0], '적의 옆');
    t.set('STAGE', 2).frames(2);
    hurts(22 * 24 + 12, t.list('START_Y')[1], '2판의 가시');
    // 키만으로 깃발까지 정말 갈 수 있는지: 판마다 새로 시작해 바로 그 판으로 건너가서 키트가 직접 수없이 해 봄
    for (const n of [1, 2]) {
        t.restart().frames(20).click('go').frames(5).set('STAGE', n).set('px', t.list('START_X')[n - 1]).set('py', t.list('START_Y')[n - 1]).frames(60);
        if (n === 2) t.shot('2판');
        t.expect(t.solve({ keys: ['left', 'right', ['right', 'space']], goal: () => t.get('STAGE') > n || t.get('playing') !== 1, lost: () => t.get('lives') < 3, progress: () => Math.floor(t.get('px') / 100), where: () => [t.get('px'), t.get('py')] }), `${n}판의 깃발까지 갈 수 없음`);
    }
    t.frames(110).shot('통과').choose(1).frames(5).expect(t.get('got') === 0 && t.get('STAGE') === 1 && t.get('lives') === 3, '다시 시작하면 처음부터가 아님');
}
