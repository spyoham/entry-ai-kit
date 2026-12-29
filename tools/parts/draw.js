// Part of the Entry AI kit. Made by spyoham.
// Shapes with the pen of the object that calls them. Filled shapes lie over or under each other in
// the order they are drawn; lines of the same object lie on another layer (see docs/02).

// 그림을 처음 크기의 가로 w %, 세로 h % 로 (100, 100 이 처음 모습. 몇 번을 불러도 어긋나지 않음)
function stretchTo(w, h) {
    resetSize();
    stretchW(size() * (w / 100 - 1));
    stretchH(size() * (h / 100 - 1));
}
// 선 하나
function line(x1, y1, x2, y2, color, width) {
    penUp();
    goto(x1, y1);
    penColorHex(color);
    penSize(width);
    penDown();
    goto(x2, y2);
    penUp();
}
// 채운 네모: (x, y)가 가운데
function fillRect(x, y, w, h, color) {
    let l = x - w / 2;
    let r = x + w / 2;
    let b = y - h / 2;
    let t = y + h / 2;
    fillQuad(l, b, r, b, r, t, l, t, color);
}
function fillTri(x1, y1, x2, y2, x3, y3, color) {
    goto(x1, y1);
    fillColorHex(color);
    fillStart();
    goto(x2, y2);
    goto(x3, y3);
    goto(x1, y1);
    fillStop();
}
function fillQuad(x1, y1, x2, y2, x3, y3, x4, y4, color) {
    goto(x1, y1);
    fillColorHex(color);
    fillStart();
    goto(x2, y2);
    goto(x3, y3);
    goto(x4, y4);
    goto(x1, y1);
    fillStop();
}
// 채운 타원 (rx와 ry가 같으면 원)
function fillEllipse(x, y, rx, ry, color) {
    let n = clamp(Math.round(Math.sqrt(rx + ry) * 2.5), 8, 36);
    let step = 360 / n;
    let a = step;
    goto(x + rx, y);
    fillColorHex(color);
    fillStart();
    for (const _ of rep(n)) {
        goto(x + rx * cosd(a), y + ry * sind(a));
        a += step;
    }
    fillStop();
}
function fillCircle(x, y, r, color) {
    fillEllipse(x, y, r, r, color);
}
// 막대 (체력, 게이지): (x, y)가 가운데, rate 0..1
function bar(x, y, w, h, rate, color, back) {
    let k = clamp(rate, 0, 1);
    fillRect(x, y, w, h, back);
    if (k > 0) { fillRect(x - w * (1 - k) / 2, y, w * k, h, color); }
}
