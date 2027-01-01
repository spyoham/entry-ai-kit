export default function (t) {
    const same = (got, want, what) => t.expect(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)} (바란 것 ${JSON.stringify(want)})`);
    t.frames(5);
    same([t.get('sumX'), t.get('far').trim()], [61, '50 90'], 'x(이름), y(이름)');
    same(t.get('heard'), '가', '계산한 신호');
    t.press('left', 3);
    same(t.get('last'), 3, "key(KEYS[i])");
    t.press('x', 3).press('e', 3);
    same([t.get('last'), t.get('letter')], [2, 'e'], 'key(charAt(…))');
    t.press('a', 2).frames(3).press('s', 2).press('d', 2).frames(3);
    same([t.get('heard'), t.get('shots'), t.get('bombs')], ['가나', 30, 20], '계산한 신호와 복제');
    t.press('w', 2).frames(4);
    same([t.object('label').text, t.object('say1').text, t.object('say2').text, t.object('enemy1').vars.hits], ['멀리서', '10', '20', 4], '다른 곳에서 쓰기, let 없는 오브젝트 변수');
    t.press('c', 2).frames(2).expect('shot.fills > 0', '계산한 색으로 채우기').press('r', 2).frames(3).click('card').frames(3).click('paper').frames(3);
    same([t.object('label').text, t.get('papers')], ['스스로', 2], '스스로 쓰기, 글 아래의 것이 눌림');
    t.press('g', 2).frames(2);
    same([t.object('enemy2').x, t.object('enemy2').y], [-100, 5], 'gotoObject(이름)');
    t.press('f', 2).frames(3);
    same(t.get('where'), '둘째', 'scene(이름)');
}
