// answers a question that is open already (three times), then one that comes later
export default function (t) {
    t.frames(5);
    const read = () => { const [a, b] = t.object('q').text.split(' x ').map(Number); return a * b; };
    for (let i = 0; i < 3; i++) t.answer(i === 1 ? 'x' : read()).frames(4);
    t.shot('물음');
    t.expect(t.get('asked') === 4 && t.get('right') === 2, `열린 물음에 답함: 물은 수 ${t.get('asked')} (4), 맞은 수 ${t.get('right')} (2)`);
    t.answer('0').frames(20).shot('숨은 것이 물음').answer('안녕').frames(3);
    t.expect(t.get('last') === '안녕', '다음 물음에 줄 답: ' + t.get('last'));
    for (const k of ['-', '=', '.', '/', ';', '[', 'backspace']) t.press(k, 2).frames(2);
    t.keyDown('shift').press('=', 2).keyUp('shift').frames(2).hold('-', '9').frames(5).hold().frames(2);
    t.expect(t.get('signs') === '- = . / ; [ backspace + - ' && t.get('held') === 5, `기호 키: ${t.get('signs')}, 함께 누른 것 ${t.get('held')}`);
    // the same numbers in the real Entry as in the runner of the kit
    const drawn = t.list('DRAWN').join(' ') + ' / ' + t.list('ORDER').join(' ');
    t.expect(drawn === WANT, '무작위 수의 순서: ' + drawn);
}
const WANT = '63 1 53 99 97 29 62 73 43 100 46 49 / 4 7 5 6 1 8 3 2';
