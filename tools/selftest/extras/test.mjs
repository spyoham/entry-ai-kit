export default function (t) {
    const same = (got, want, what) => t.expect(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)} (바란 것 ${JSON.stringify(want)})`);
    t.frames(5);
    same([t.get('steps'), t.get('spins')], [5, 5], 'nextFrame 은 한 프레임에 한 바퀴, 없는 while 은 한 번에');
    same([t.get('sum1'), t.get('sum2'), t.get('sum3')], [21, 11, 6], '적지 않은 인자');
    t.frames(60).shot('왼쪽을 봄').frames(3);
    t.drag(120, 20, 170, 20, 8).frames(2);
    same(t.get('SPEED'), 8, '밀대');
    t.click('lv2').frames(2).click('rec').frames(3).mouse(0, 0).frames(2).shot('제목');
    same([t.get('LEVEL'), t.get('REC')], [2, 1], '단추');
    same(['lv1', 'lv2', 'rec'].map((id) => t.object(id).costume), ['보통', '고름', '보통2'], '단추의 모양');
    t.mouse(-80, -110).frames(2);
    same(t.object('lv2').costume, '고름', '올려도 고른 것은 그대로');
    t.mouse(-10, -110).frames(2);
    same(t.object('lv3').costume, '올림', '올린 단추');
    t.click('go').frames(8).shot('효과').frames(40);
    t.next(1).frames(60).shot('말');
    same([t.get('TALK'), t.get('TALK_WHO')], [1, '민수'], '둘째 말');
    t.next().shot('고르기').choose(2).frames(40).shot('고른 뒤').next().frames(10);
    same([t.get('end'), t.get('CHOICE'), t.get('TALK')], [2, 2, 0], '고른 것');
    t.restart().frames(3).click('go').frames(40).next().choose(3).next(1).frames(5);
    same(t.get('end'), 1, '다른 것을 고름');
}
