// Part of the Entry AI kit. Made by spyoham.
// Keeping time with music. The clock is timer() (real seconds: it goes on when frames are late):
// timerReset(); timerStart(); sound('snd/song.mp3');

// 초시계가 sec초가 될 때까지 기다림
function untilTime(sec) {
    waitUntil(timer() >= sec);
}
// 지금이 몇 번째 박인지 (0부터, 첫 박 전에는 음수). first: 첫 박의 때(초), gap: 박 사이(초)
function beatNow(first, gap) {
    return idiv(timer() - first, gap);
}
// 박마다 1이 되었다가 다음 박까지 0으로 줄어드는 값: 크기나 밝기에 더하면 음악에 맞춰 들썩임
function beatPulse(first, gap) {
    let k = 1 - frac((timer() - first) / gap);
    return k * k;
}
// 가장 가까운 박에서 몇 초 벗어났는지 (늦으면 +): 리듬 게임의 판정
function beatOff(first, gap) {
    let k = (timer() - first) / gap;
    return (k - Math.round(k)) * gap;
}
