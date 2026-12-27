export default function (t) {
    t.frames(30);
    t.expect(t.get('yaw') > 5, '가만히 둘 때 스스로 돌지 않음');
    t.shot('처음');
    const yaw = t.get('yaw'), tilt = t.get('tilt');
    t.drag(0, 0, 100, 60);
    t.expect(t.get('yaw') > yaw + 40, '오른쪽으로 끌었는데 돌지 않음');
    t.expect(t.get('tilt') > tilt + 20, '위로 끌었는데 기울지 않음');
    t.shot('끌어서 돌림');
    t.frames(60);
    t.shot('놓은 뒤');
    t.expect(!t.object('hint').visible, '만진 뒤에도 도움말이 보임');
}
