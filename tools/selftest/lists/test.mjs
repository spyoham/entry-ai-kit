export default function (t) {
    t.frames(5);
    const want = [7, 0, 16, 0, '1 3 3 5 7 9', '9-7-5-3-3-1', 'a,b,c', 133579, 6, 7, 128, 100, 1, 9, 23154, 820, 40, 1, 1, '2 2 2 2 9', 9, 4, 2, 3, 2, '6 6 6 6', 0, 0, 1, 0, '가1다-312-30 10 20 20 40', 60, '|***||b||yes|b|||<x||two|0|0101', 0, 1];
    const got = t.list('OUT');
    want.forEach((w, i) => t.expect(String(got[i]) === String(w), `${i + 1}번째 값 ${got[i]} (${w} 여야 함)`));
    t.expect(got.length === want.length, `값 ${got.length}개`);
    t.press('x', 3);
    t.expect(t.get('pressed') === '레', '누른 글쇠 ' + t.get('pressed'));
    t.press('c', 3);
    t.expect(t.get('pressed') === '미' && t.get('done') === 1, '누른 글쇠 ' + t.get('pressed'));
    // a list and a variable set from here, then everything from the beginning again
    t.set('ORDER', [4, 'x', 2]).set('done', 5).frames(1);
    t.expect(t.list('ORDER').join() === '4,x,2' && t.get('done') === 5, '넣은 값 ' + t.list('ORDER'));
    const before = t.frame;
    t.restart().frames(5);
    t.expect(t.get('done') === 1 && t.get('pressed') === '' && t.list('ORDER').join('') === '23154' && t.list('OUT').length === want.length, `다시 시작한 뒤 ${t.get('done')} ${t.get('pressed')} ${t.list('OUT').length}`);
    t.expect(t.frame === before + 5, '프레임 ' + t.frame);
    t.shot('다시 시작');
}
