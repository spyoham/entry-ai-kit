// Part of the Entry AI kit. Made by spyoham.
// Functions a work gets by calling them (tools/parts.mjs puts in only what is called).

// a의 b제곱
function pow(a, b) {
    let r = 1;
    let n = Math.abs(b);
    if (n == Math.floor(n) && n <= 64) {
        while (n > 0) { r *= a; n -= 1; }
        if (b < 0) { r = 1 / r; }
    } else {
        if (a <= 0) { r = 0; } else { r = expo(b * Math.log(a)); }
    }
    return r;
}
// e의 x제곱
function expo(x) {
    let n = Math.floor(x * 1.4426950408889634 + 0.5);
    let r = x - n * 0.6931471805599453;
    let v = 1 + r * (1 + r * (0.5 + r * (0.16666666666666666 + r * (0.041666666666666664 + r * (0.008333333333333333 + r * (0.001388888888888889 + r * 0.0001984126984126984))))));
    while (n > 0) { v *= 2; n -= 1; }
    while (n < 0) { v /= 2; n += 1; }
    return v;
}
// 점 (x, y)가 있는 쪽의 각 (도, 오른쪽이 0, 시계 반대 방향, -180..180)
function atan2d(y, x) {
    let r = 0;
    if (x == 0) {
        if (y > 0) { r = 90; } else { if (y < 0) { r = -90; } }
    } else {
        r = atand(y / x);
        if (r > 90) { r -= 180; }
        if (x < 0) { if (y < 0) { r -= 180; } else { r += 180; } }
    }
    return r;
}
// 두 점 사이의 거리
function dist(x1, y1, x2, y2) {
    return Math.sqrt(sqr(x1 - x2) + sqr(y1 - y2));
}
function hypot(a, b) {
    return Math.sqrt(sqr(a) + sqr(b));
}
function sign(v) {
    let r = 0;
    if (v > 0) { r = 1; }
    if (v < 0) { r = -1; }
    return r;
}
function trunc(v) {
    let r = Math.floor(v);
    if (v < 0) { r = Math.ceil(v); }
    return r;
}
function log2(v) {
    return Math.log(v) * 1.4426950408889634;
}
function cbrt(v) {
    let r = expo(Math.log(Math.max(Math.abs(v), 1e-300)) / 3);
    if (v < 0) { r = 0 - r; }
    if (v == 0) { r = 0; }
    return r;
}
// lo와 hi 사이로
function clamp(v, lo, hi) {
    let r = v;
    if (r < lo) { r = lo; }
    if (r > hi) { r = hi; }
    return r;
}
// a에서 b로 t만큼 (0..1)
function lerp(a, b, t) {
    return a + (b - a) * t;
}
// v를 목표까지 한 번에 step만큼만 다가가게
function approach(v, target, step) {
    let r = target;
    if (v < target - step) { r = v + step; }
    if (v > target + step) { r = v - step; }
    return r;
}
// 두 각의 차 (-180..180): 가까운 쪽으로 돌릴 때
function angleDiff(from, to) {
    return mod(to - from + 540, 360) - 180;
}
// 소수 무작위 (a 이상 b 이하)
function randf(a, b) {
    return a + (b - a) * (rand(0, 1000000) / 1000000);
}
// 백분율 확률
function chance(percent) {
    let r = 0;
    if (rand(1, 10000) <= percent * 100) { r = 1; }
    return r;
}
// 0..1 의 시간을 부드럽게: 천천히 시작, 천천히 끝, 둘 다, 조금 넘었다가, 통통
function easeIn(t) {
    return t * t * t;
}
function easeOut(t) {
    let u = 1 - t;
    return 1 - u * u * u;
}
function easeInOut(t) {
    return t * t * (3 - 2 * t);
}
function easeBack(t) {
    let u = t - 1;
    return 1 + u * u * (2.70158 * u + 1.70158);
}
function easeBounce(t) {
    let u = t;
    let r = 0;
    if (u < 0.36363636) { r = 7.5625 * u * u; } else {
        if (u < 0.72727273) { u -= 0.54545455; r = 7.5625 * u * u + 0.75; } else {
            if (u < 0.90909091) { u -= 0.81818182; r = 7.5625 * u * u + 0.9375; } else { u -= 0.95454545; r = 7.5625 * u * u + 0.984375; }
        }
    }
    return r;
}
// 색: h 0..360, s와 v 0..100 -> '#rrggbb'
function hsv(h, s, v) {
    let sector = mod(h, 360) / 60;
    let i = Math.floor(sector);
    let f = sector - i;
    let top = v * 2.55;
    let low = top * (1 - s / 100);
    let down = top * (1 - s / 100 * f);
    let up = top * (1 - s / 100 * (1 - f));
    let r = top;
    let g = up;
    let b = low;
    if (i == 1) { r = down; g = top; b = low; }
    if (i == 2) { r = low; g = top; b = up; }
    if (i == 3) { r = low; g = down; b = top; }
    if (i == 4) { r = up; g = low; b = top; }
    if (i == 5) { r = top; g = low; b = down; }
    return rgb(Math.round(r), Math.round(g), Math.round(b));
}
// 앞을 0으로 채운 글자: pad(7, 3) -> 007
function pad(n, width) {
    let s = str(n, '');
    while (strlen(s) < width) { s = str('0', s); }
    return s;
}
// 1:05 처럼
function clock(seconds) {
    let t = Math.max(0, Math.floor(seconds));
    let m = idiv(t, 60);
    return str(m, ':', pad(t - m * 60, 2));
}
// 세 자리마다 쉼표: 1,234,567
function comma(n) {
    let left = str(Math.floor(Math.abs(n)), '');
    let s = '';
    while (strlen(left) > 3) {
        s = str(',', substr(left, strlen(left) - 2, strlen(left)), s);
        left = substr(left, 1, strlen(left) - 3);
    }
    s = str(left, s);
    if (n <= -1) { s = str('-', s); }
    return s;
}
// 큰 수를 한국어로 읽기 쉽게: 123456789 → 1억 2345만 (큰 두 자리만. 키우기 게임의 점수)
function big(n) {
    let head = Math.floor(n);
    let low = 0;
    let k = 0;
    while (head >= 10000 && k < 8) {
        low = mod(head, 10000);
        head = idiv(head, 10000);
        k += 1;
    }
    if (k == 0) { return head; }
    let text = `${head}${charAt('만억조경해자양구', k)}`;
    if (low > 0) {
        text = `${text} ${low}`;
        if (k > 1) { text = `${text}${charAt('만억조경해자양구', k - 1)}`; }
    }
    return text;
}
// 최대공약수
function gcd(a, b) {
    let m = Math.abs(a);
    let n = Math.abs(b);
    while (n > 0) {
        let r = mod(m, n);
        m = n;
        n = r;
    }
    return m;
}
// 최소공배수
function lcm(a, b) { return a == 0 || b == 0 ? 0 : Math.abs(a / gcd(a, b) * b); }
// 소수면 1
function isPrime(n) {
    if (n < 2 || n != Math.floor(n)) { return 0; }
    if (n < 4) { return 1; }
    if (mod(n, 2) == 0 || mod(n, 3) == 0) { return 0; }
    for (let i = 5; i * i <= n; i += 6) {
        if (mod(n, i) == 0 || mod(n, i + 2) == 0) { return 0; }
    }
    return 1;
}
// n제곱근: root(27, 3) → 3
function root(v, n) {
    if (v < 0 && mod(n, 2) == 1) { return 0 - Math.pow(0 - v, 1 / n); }
    return Math.pow(v, 1 / n);
}
