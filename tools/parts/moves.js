// 나타나고 사라지고 튀는 짧은 움직임: 끝날 때까지 기다립니다 (열두 프레임쯤)
// Part of the Entry AI kit. Made by spyoham.

// 톡 튀어나오며 나타남
function popIn(frames = 12) {
    let full = size();
    setSize(full * 0.2);
    show();
    for (let i = 1; i <= frames; i++) { setSize(full * (0.2 + 0.8 * easeBack(i / frames))); nextFrame(); }
    setSize(full);
}
// 작아지며 사라짐 (숨은 다음 크기는 처음대로)
function popOut(frames = 8) {
    let full = size();
    for (let i = 1; i <= frames; i++) { setSize(full * (1 - 0.9 * i / frames)); nextFrame(); }
    hide();
    setSize(full);
}
// 한 번 커졌다가 돌아옴: 눌렀을 때, 얻었을 때
function bop(percent = 25, frames = 10) {
    let full = size();
    for (let i = 1; i <= frames; i++) { setSize(full * (1 + percent / 100 * sind(180 * i / frames))); nextFrame(); }
    setSize(full);
}
// 물건 끌기: on('objectClick', …) 안에서 부르면 맨 앞으로 나와 마우스를 뗄 때까지 따라다님(무대 밖으로는 나가지 않음). 그 다음 줄이 놓은 때
function dragMe() {
    let dx = x() - mouseX(), dy = y() - mouseY();
    toFront();
    while (mouseDown()) { goto(clamp(mouseX() + dx, -230, 230), clamp(mouseY() + dy, -125, 125)); nextFrame(); }
}
// 좌우로 떨림: 맞았을 때, 틀렸을 때
function shake(far = 6, frames = 14) {
    let from = 0;
    for (let i = 1; i <= frames; i++) { let now = i == frames ? 0 : far * (1 - i / frames) * sind(i * 130); moveX(now - from); from = now; nextFrame(); }
}
// 위로 폴짝 뛰었다가 제자리로: 기뻐할 때
function hopUp(high = 26, frames = 22) {
    let from = 0;
    for (let i = 1; i <= frames; i++) { let now = high * sind(180 * i / frames); moveY(now - from); from = now; nextFrame(); }
}
