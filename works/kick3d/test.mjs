export default function (t) {
    const shoot = (x, y, hold) => { t.mouse(x, y).frames(3); t.mouseDown(x, y).frames(hold); t.mouseUp().frames(1); };
    t.frames(20);
    t.shot('겨누기');
    t.expect(t.object('pen').fills > 20 && t.object('field').fills > 60, `3D 면이 그려지지 않음 (${t.object('pen').fills}, ${t.object('field').fills})`);
    shoot(30, 8, 25);
    t.expect(t.get('phase') === 1, `놓으면 달려가야 함 (단계 ${t.get('phase')})`);
    t.frames(14);
    t.shot('달려가기');
    t.frames(35);
    t.shot('날아감');
    t.frames(130);
    t.expect(t.get('shots') === 1 && t.get('phase') === 0, `한 번 찬 뒤 다음 공이 나와야 함 (찬 공 ${t.get('shots')}, 단계 ${t.get('phase')})`);
    // 하늘 높이 차면 골이 아님
    const g = t.get('goals');
    shoot(0, 130, 10);
    t.frames(170);
    t.expect(t.get('goals') === g, '골대 위로 넘어간 공이 골이 됨');
    // 구석으로 세게 셋
    for (const x of [-62, 38, -62]) { shoot(x, 2, 50); t.frames(180); }
    t.expect(t.get('phase') === 4, `다섯 번 차면 끝나야 함 (단계 ${t.get('phase')})`);
    t.expect(t.get('goals') >= 1, '구석으로 세게 차도 한 골도 없음');
    t.shot('끝');
    t.press('space', 2);
    t.frames(5);
    t.expect(t.get('phase') === 0 && t.get('shots') === 0, '스페이스로 다시 시작되지 않음');
}
