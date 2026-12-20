// node tools/check.mjs works/dodge 가 이 시험대로 작품을 돌립니다.
export default function (t) {
    t.frames(5);
    t.expect(t.get('playing') === 0, '제목 장면에서 이미 게임 중');
    t.click(0, -40);                                  // 시작 단추
    t.frames(5);
    t.expect(t.get('playing') === 1, '시작 단추를 눌러도 게임이 시작되지 않음');

    const x0 = t.object('player').x;
    t.press('right', 20);
    t.expect(t.object('player').x === x0 + 80, `오른쪽 키 20프레임에 80만큼 가야 함 (간 거리 ${t.object('player').x - x0})`);
    t.press('left', 200);
    t.expect(t.object('player').x === -225, '왼쪽 벽에서 멈추지 않음');

    t.frames(120);
    t.expect(t.object('rock').clones.length > 0, '돌이 떨어지지 않음');

    // 가만히 서서 목숨이 다할 때까지 (길어야 5분)
    for (let i = 0; i < 300 && t.get('playing') === 1; i++) t.frames(60);
    t.expect(t.get('playing') === 0, '5분 동안 한 번도 끝나지 않음');
    t.expect(t.get('best') > 0, '최고 기록이 남지 않음');
    t.frames(40);
    t.expect(t.object('over').visible, '끝 글상자가 보이지 않음');
    t.press('space', 2);
    t.frames(3);
    t.expect(t.object('rock').clones.length === 0, '제목으로 돌아왔는데 돌이 남음');
    t.log('최고 기록', t.get('best'), '프레임');
}
