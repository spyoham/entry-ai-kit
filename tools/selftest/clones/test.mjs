export default function (t) {
    t.frames(4);
    t.shot('처음');
    t.frames(90);
    const log = t.list('LOG').map(String);
    const first = log.filter((s) => /[짝홀]$/.test(s));
    const want = [1, 2].flatMap((k) => ['gun', 'ship'].flatMap((w) => [1, 2, 3].map((i) => `${w} ${k}${i} ${i % 2 ? '홀' : '짝'}`)));
    t.expect(first.slice(0, 6).sort().join() === want.slice(0, 6).sort().join() && first.slice(6).sort().join() === want.slice(6).sort().join(), '처음 값: ' + first.join(' / '));
    t.expect(log.filter((s) => s.endsWith('ok')).length === 12 && !log.some((s) => s.endsWith('mixed')), '나중 값: ' + log.join(' / '));
    const sparks = log.filter((s) => s.startsWith('spark'));
    t.expect(sparks.slice(0, 7).sort().join() === 'spark 1 7,spark 2 5,spark 2 6,spark 3 10,spark 3 10,spark 3 11,spark 3 11', '갈라짐: ' + sparks.join(' / '));
    t.expect(sparks.at(-1) === 'spark 3 200' && sparks.length === 8, '지운 뒤: ' + sparks.join(' / '));
    t.expect(t.get('late') === 2 && t.list('shot에게_who').length === 0, '장면 뒤 ' + t.get('late') + ' ' + t.list('shot에게_who').length);
}
