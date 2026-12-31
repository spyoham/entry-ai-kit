// Part of the Entry AI kit. Made by spyoham.
// A camera over a flat world larger than the stage: nearer and farther, turned, shaken, with a background that
// moves less. One object calls camera(...) once a frame; everything of the world puts itself there with camPut(...).

let CAM_X = 0;          // the point of the world in the middle of the stage (with a tilemap: the same names)
let CAM_Y = 0;
let CAM_ZOOM = 1;       // 2: everything twice as large
let CAM_TURN = 0;       // degrees the picture is turned, clockwise
let camKick = 0;
let camOffX = 0;
let camOffY = 0;
let camSin = 0;
let camCos = 1;

// 한 프레임에 한 번: 카메라가 세상의 점 (tx, ty)를 따라감. soft: 1이면 딱 붙어서, 0.1이면 천천히. 흔들림도 여기서 셈함
function camera(tx, ty, soft = 0.15) {
    CAM_X -= camOffX;                   // (without the shaking of the last frame)
    CAM_Y -= camOffY;
    camOffX = 0;
    camOffY = 0;
    CAM_X += (tx - CAM_X) * soft;
    CAM_Y += (ty - CAM_Y) * soft;
    if (camKick > 0) {
        camOffX = randf(-camKick, camKick) / CAM_ZOOM;
        camOffY = randf(-camKick, camKick) / CAM_ZOOM;
        camKick = camKick * 0.86 - 0.1;
        CAM_X += camOffX;
        CAM_Y += camOffY;
    }
    camSin = sind(CAM_TURN);
    camCos = cosd(CAM_TURN);
}
// 화면을 흔듦 (power: 처음에 몇 픽셀까지, 저절로 잦아듦)
function camShake(power = 8) {
    if (power > camKick) { camKick = power; }
}
// 카메라가 세상 밖을 보지 않게: 세상의 왼쪽, 아래, 오른쪽, 위. camera(...) 다음에 부름
function camLimit(left, low, right, high) {
    let w = 240 / CAM_ZOOM;
    let h = 135 / CAM_ZOOM;
    if (right - left > w * 2) { CAM_X = clamp(CAM_X, left + w, right - w); } else { CAM_X = (left + right) / 2; }
    if (high - low > h * 2) { CAM_Y = clamp(CAM_Y, low + h, high - h); } else { CAM_Y = (low + high) / 2; }
}
// 이 오브젝트를 세상의 점 (wx, wy)에 놓음. s: 배율이 1일 때의 크기(0이면 크기를 그대로 둠), turned: 도는 각, depth: 카메라를 따라 움직이는 정도(1 땅, 0.4 먼 산, 1.5 눈앞의 풀)
function camPut(wx, wy, s = 0, turned = 0, depth = 1) {
    let dx = (wx - CAM_X * depth) * CAM_ZOOM;
    let dy = (wy - CAM_Y * depth) * CAM_ZOOM;
    goto(dx * camCos + dy * camSin, dy * camCos - dx * camSin);
    if (s > 0) { setSize(s * CAM_ZOOM); }
    setRotation(turned + CAM_TURN);
}
// 끝없이 이어지는 배경: 너비 w(480 이상)인 그림을 depth만큼만 따라 움직이며 되풀이함. 오브젝트 둘이 하나씩 맡음 (n은 0과 1)
function camLoop(n, w, y, depth = 0.5) {
    goto(mod(w - CAM_X * depth + n * w, w * 2) - w, y);
}
// 무대의 점 (sx, sy)가 세상의 어디인지: 결과는 CAM_WX, CAM_WY (마우스로 세상의 것을 고를 때 camSpot(mouseX(), mouseY()))
function camSpot(sx, sy) {
    CAM_WX = CAM_X + (sx * camCos - sy * camSin) / CAM_ZOOM;
    CAM_WY = CAM_Y + (sx * camSin + sy * camCos) / CAM_ZOOM;
}
let CAM_WX = 0;
let CAM_WY = 0;
