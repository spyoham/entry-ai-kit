export default function (t) {
    const shoot = (x, y, hold) => { t.mouse(x, y).frames(3); t.mouseDown(x, y).frames(hold); t.mouseUp().frames(1); };
    t.frames(20).shot('제목').click('go').frames(20).shot('겨누기');
    t.expect(t.object('man').fills > 20 && t.object('field').fills > 60, `3D 면이 그려지지 않음 (${t.object('man').fills}, ${t.object('field').fills})`);
    shoot(30, 8, 25);
    t.expect(t.get('phase') === 1, `놓으면 달려가야 함 (단계 ${t.get('phase')})`).frames(14).shot('달려가기').frames(30).shot('날아감').frames(135);
    t.expect(t.get('shots') === 1 && t.get('phase') === 0, `한 번 찬 뒤 다음 공이 나와야 함 (찬 공 ${t.get('shots')}, 단계 ${t.get('phase')})`);
    // 하늘 높이 차면 골이 아님
    const g = t.get('goals');
    shoot(0, 130, 10);
    t.frames(170).expect(t.get('goals') === g, '골대 위로 넘어간 공이 골이 됨');
    // 구석으로 세게 셋
    t.expect(t.get('wind') !== 0, '셋째 공부터 바람이 불어야 함').shot('바람');
    for (const x of [-62, 38, -62]) { shoot(x, 2, 50); t.frames(180); }
    t.expect(t.get('phase') === 4, `다섯 번 차면 끝나야 함 (단계 ${t.get('phase')})`).expect(t.get('goals') >= 1, '구석으로 세게 차도 한 골도 없음').shot('끝');
    t.choose(1).frames(5).expect(t.get('phase') === 0 && t.get('shots') === 0 && t.get('wind') === 0, '다시 시작하면 처음부터가 아님');
}
