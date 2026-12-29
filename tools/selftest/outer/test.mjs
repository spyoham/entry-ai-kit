export default function (t) {
    t.frames(5);
    t.expect(t.get('begun') === 1 && t.get('started') === 1 && t.get('came') === 0, `시작: ${t.get('begun')} ${t.get('started')} ${t.get('came')}`);
    for (const k of ['q', 'a', '2', 'space']) t.press(k, 2).frames(3);
    t.expect(t.get('word') === 'qa<2><space>', '글자 키: ' + t.get('word')).expect(t.object('typed').text === 'qa<2><space>', '글상자: ' + t.object('typed').text);
    t.click('pad3').frames(3).click('pad4').frames(3);
    t.expect(t.get('last') === 4 && t.get('sum') === 70, `단추: ${t.get('last')} ${t.get('sum')}`);
    t.set('sum', 0).press('enter', 2).frames(4);
    t.expect(t.get('sum') === 19, '신호: ' + t.get('sum'));
    t.set('word', '').click('right').frames(4);
    t.expect(t.get('side') === 1 && t.get('word') === 'xyz(right)', `양쪽: ${t.get('side')} ${t.get('word')}`).shot('처음');
    t.press('down', 2).frames(5);
    t.expect(t.get('word') === '둘째', '둘째 장면: ' + t.get('word'));
    const seen = t.get('rounds');
    t.expect(t.get('now').startsWith('1-1 09:00:0'), '시험이 시작하는 시각: ' + t.get('now'));
    t.clock(7, 29, 59).frames(30);
    t.expect(t.get('now') === '1-1 07:29:59', '맞춘 시각: ' + t.get('now')).frames(60);
    t.expect(t.get('now') === '1-1 07:30:00' && t.object('wall').text === '1-1 07:30:00', '1초 뒤: ' + t.get('now')).shot('시각');
    t.press('up', 2).frames(10).clock('2026-12-31 23:59:59').frames(63);
    t.expect(t.get('now') === '1-1 00:00:00', '새해: ' + t.get('now'));
    t.expect(t.get('heard') === 1, '시각을 바꾸는 동안 난 소리의 끝: ' + t.get('heard'));
    t.expect(t.get('rounds') === seen + 165, `한 프레임에 한 바퀴가 아님: 165프레임에 ${t.get('rounds') - seen}바퀴`);
    t.expect(Math.abs(t.get('passed') - t.get('rounds') / 60) < 0.1, `초시계가 시각을 따라감: ${t.get('passed')}`);
    t.click('back').frames(5);
    t.expect(t.get('begun') === 2 && t.get('started') === 1 && t.get('came') === 1, `돌아옴: ${t.get('begun')} ${t.get('started')} ${t.get('came')}`);
}
