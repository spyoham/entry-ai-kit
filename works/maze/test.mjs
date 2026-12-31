export default function (t) {
    t.frames(30).shot('제목').click('go').frames(20);
    t.expect(t.get('STAGE') === 1 && t.get('left') === 2, `1판에 열쇠 2개여야 함 (지금 ${t.get('STAGE')}판, ${t.get('left')}개)`);
    t.press('left', 20).expect(t.get('px') > 24 + 8, `벽을 뚫음 (${t.get('px')})`);
    // 유령에 닿으면 하트가 줄고 처음 자리로
    t.set('px', 15 * 24).set('py', 3.5 * 24);
    for (let i = 0; i < 200 && t.get('lives') === 3; i++) t.frames(1);
    t.expect(t.get('lives') === 2 && t.get('px') < 48, `유령에 닿은 뒤: 하트 ${t.get('lives')}, 자리 ${t.get('px')}`);
    // 세 판을 정말 깰 수 있는지: 판마다 새로 시작해 바로 그 판으로 건너가서(앞 판을 되풀이하지 않아 빠름) 키트가 직접 수없이 해 봄
    for (let n = 1; n <= 3; n++) {
        t.restart().frames(20).click('go').frames(20);
        t.set('STAGE', n).set('left', t.list('KEY_STAGE').filter((s) => s === n).length).set('px', t.list('START_X')[n - 1]).set('py', t.list('START_Y')[n - 1]).frames(10).shot(`${n}판`);
        t.expect(t.solve({ keys: ['left', 'right', 'up', 'down'], goal: () => t.get('STAGE') > n || t.get('playing') !== 1, lost: () => t.get('lives') < 3, progress: () => -t.get('left'), who: 'hero' }), `${n}판을 깰 수 없음`);
    }
    t.frames(110).shot('끝').choose(1).frames(5).expect(t.get('STAGE') === 1 && t.get('left') === 2 && t.get('lives') === 3, '다시 시작하면 처음부터가 아님');
}
