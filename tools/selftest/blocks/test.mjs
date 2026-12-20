export default function (t) {
    t.frames(120);
    t.expect(t.get('done') === 1, 'the start script did not finish');
}
