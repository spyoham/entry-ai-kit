export default function (t) {
    t.frames(30);
    const n = t.get('shown');
    t.expect(n >= 1 && n <= 3, `정육면체는 한 번에 면 1~3개가 보여야 함 (지금 ${n})`);
    const a0 = t.get('ay');
    t.mouseDown(0, 0).frames(2);
    t.mouse(40, 0).frames(2);
    t.mouseUp();
    t.expect(Math.abs(t.get('ay') - (a0 + 0.8 * 0 + 28)) < 1e-6, `40만큼 끌면 28도 돌아야 함 (돈 각 ${t.get('ay') - a0})`);
    t.frames(600);
    t.expect(t.object('pen').strokes <= 12, `선이 프레임마다 쌓임: 지우지 않고 있음 (선 ${t.object('pen').strokes})`);
}
