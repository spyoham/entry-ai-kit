export default function (t) {
    t.frames(5);
    t.shot('제목');
    t.press('space', 3).frames(5);
    t.expect(t.get('STAGE') === 1 && t.get('left') === 2, `1판에 열쇠 2개여야 함 (지금 ${t.get('STAGE')}판, ${t.get('left')}개)`);
    t.shot('1판');
    // 벽에 막힘
    t.press('left', 20);
    t.expect(t.get('px') > 24 + 8, `벽을 뚫음 (${t.get('px')})`);
    // 파수꾼에 닿으면 그 판을 다시
    t.set('px', 15 * 24).set('py', 3.5 * 24);
    for (let i = 0; i < 200 && !t.get('dead'); i++) t.frames(1);
    t.expect(t.get('deaths') === 1, '파수꾼에 닿아도 그대로');
    t.frames(45);
    t.expect(t.get('px') < 48 && t.get('left') === 2, '잡힌 뒤 판이 처음 모습이 아님');
    // 세 판을 정말 깰 수 있는지. 판마다 바로 건너가므로 못 깨는 판이 있으면 한 번에 다 알 수 있음
    for (let n = 1; n <= 3; n++) {
        t.set('STAGE', n).set('dead', 1).frames(3);
        const deaths = t.get('deaths');
        t.expect(t.solve({ keys: ['left', 'right', 'up', 'down'], goal: () => t.get('STAGE') > n || t.get('playing') === 0, lost: () => t.get('deaths') > deaths, progress: () => -t.get('left'), who: 'player' }), `${n}판을 깰 수 없음`);
        t.frames(5);
        t.shot(n < 3 ? `${n + 1}판` : '끝');
    }
    t.expect(t.object('end').visible && t.object('end').text.includes('빠져나왔'), '끝 화면이 나오지 않음');
    t.frames(40);
    t.press('space', 3).frames(5);
    t.expect(t.get('playing') === 1 && t.get('STAGE') === 1 && t.get('left') === 2, '다시 시작되지 않음');
}
