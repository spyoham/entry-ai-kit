// Finds the beat of a piece of music: how fast it is, and when every beat falls. Works in the browser and in Node.
// (ref.mjs uses it.) Part of the Entry AI kit. Made by spyoham.

const SIZE = 1024, HOP = 128;

/** power of the frequencies of one piece, in place (radix 2) */
function fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t; } }
    for (let len = 2; len <= n; len <<= 1) {
        const a = (-2 * Math.PI) / len, cr = Math.cos(a), ci = Math.sin(a);
        for (let i = 0; i < n; i += len) {
            let wr = 1, wi = 0;
            for (let k = 0; k < len / 2; k++) {
                const p = i + k, q = p + len / 2, xr = re[q] * wr - im[q] * wi, xi = re[q] * wi + im[q] * wr;
                re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi;
                const w = wr * cr - wi * ci; wi = wr * ci + wi * cr; wr = w;
            }
        }
    }
}

/** how much new sound begins at each moment. -> { rate: moments a second, onset, loud } */
export function onsets(samples, rate) {
    // (about 11 kHz is enough)
    const skip = Math.max(1, Math.round(rate / 11025)), n = Math.floor(samples.length / skip), x = new Float32Array(n);
    for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < skip; k++) s += samples[i * skip + k]; x[i] = s / skip; }
    const r = rate / skip, count = Math.max(0, Math.floor((n - SIZE) / HOP) + 1), onset = new Float32Array(count), loud = new Float32Array(count);
    const window = Float32Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
    let was = new Float32Array(SIZE / 2);
    for (let t = 0; t < count; t++) {
        const re = new Float32Array(SIZE), im = new Float32Array(SIZE), now = new Float32Array(SIZE / 2);
        let e = 0, d = 0;
        for (let i = 0; i < SIZE; i++) { const v = x[t * HOP + i]; e += v * v; re[i] = v * window[i]; }
        fft(re, im);
        for (let k = 1; k < SIZE / 2; k++) { now[k] = Math.log1p(20 * Math.hypot(re[k], im[k])); if (t) d += Math.max(0, now[k] - was[k]); }
        onset[t] = d; loud[t] = Math.sqrt(e / SIZE);
        was = now;
    }
    // what stands out of its surroundings
    const each = r / HOP, half = Math.round(each * 0.4), out = new Float32Array(count);
    for (let t = 0; t < count; t++) { let s = 0, c = 0; for (let k = Math.max(0, t - half); k <= Math.min(count - 1, t + half); k++) { s += onset[k]; c++; } out[t] = Math.max(0, onset[t] - s / c); }
    const top = Math.max(...out, 1e-9);
    for (let t = 0; t < count; t++) out[t] /= top;
    // (a sound shows once it has come well into the piece that is looked at)
    return { rate: each, lead: (SIZE * 0.8) / r, onset: out, loud };
}

/** -> { bpm, beats: [seconds], strong: [seconds where something loud begins], sure: 0..1, seconds } */
export function beatsOf(samples, rate, { low = 60, high = 200 } = {}) {
    const { rate: each, lead, onset } = onsets(samples, rate), n = onset.length, seconds = samples.length / rate;
    const strong = [];
    for (let t = 1; t < n - 1; t++) if (onset[t] > 0.35 && onset[t] >= onset[t - 1] && onset[t] > onset[t + 1] && (!strong.length || t / each + lead - strong.at(-1) > 0.09)) strong.push(t / each + lead);
    if (n < each * 3) return { bpm: 0, beats: [], strong, sure: 0, seconds };
    // ---- how fast: the distance at which the sound is most like itself, near 120 a minute when in doubt
    const like = (lag) => { const a = Math.floor(lag), f = lag - a; let s = 0; for (let t = 0; t + a + 1 < n; t++) s += onset[t] * (onset[t + a] * (1 - f) + onset[t + a + 1] * f); return s / (n - a); };
    const zero = like(0) || 1;
    let best = 0, lag = 0;
    for (let bpm = low; bpm <= high; bpm += 0.5) {
        const l = (60 / bpm) * each, prior = Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.9) ** 2);
        const v = prior * (like(l) + 0.5 * like(l * 2) + 0.25 * like(l * 4));
        if (v > best) { best = v; lag = l; }
    }
    // finer, over several beats
    let fine = lag, most = -1;
    for (let l = lag * 0.985; l <= lag * 1.015; l += lag * 0.0005) { let v = 0; for (const k of [1, 2, 4, 8, 16]) if (l * k < n / 2) v += like(l * k); if (v > most) { most = v; fine = l; } }
    lag = fine;
    // ---- where: the row of moments, about one beat apart, that meets the most
    const score = new Float32Array(n), from = new Int32Array(n).fill(-1);
    for (let t = 0; t < n; t++) {
        let top = 0, at = -1;
        for (let k = Math.max(0, Math.round(t - lag * 1.6)); k <= t - lag * 0.6; k++) { const v = score[k] - 6 * Math.log((t - k) / lag) ** 2; if (v > top) { top = v; at = k; } }
        score[t] = onset[t] + top; from[t] = at;
    }
    let end = n - 1;
    for (let t = Math.max(0, Math.floor(n - lag)); t < n; t++) if (score[t] > score[end]) end = t;
    const beats = [];
    for (let t = end; t >= 0; t = from[t]) beats.unshift(t / each + lead);
    // the beats before the first sound are only counted back
    const heard = (t) => { const i = Math.round((t - lead) * each); let v = 0; for (let k = i - 3; k <= i + 3; k++) v = Math.max(v, onset[k] ?? 0); return v; };
    while (beats.length > 1 && (heard(beats[0]) < 0.12 || heard(beats[1]) < 0.12)) beats.shift();
    // the straight line that fits the beats best: first + k * gap (those that are far off it are left out)
    let gap = lag / each, first = beats[0] ?? 0;
    for (let round = 0; round < 4 && beats.length > 4; round++) {
        let c = 0, sk = 0, st = 0, kk = 0, kt = 0;
        for (const t of beats) { const k = Math.round((t - first) / gap); if (round && Math.abs(t - first - k * gap) > Math.max(0.02, gap * 0.08)) continue; c++; sk += k; st += t; kk += k * k; kt += k * t; }
        const under = c * kk - sk * sk;
        if (c < 4 || !under) break;
        gap = (c * kt - sk * st) / under; first = (st - gap * sk) / c;
    }
    return { bpm: Math.round(600 / gap) / 10, first, gap, beats: beats.map((b) => Math.round(b * 1000) / 1000), strong: strong.map((b) => Math.round(b * 1000) / 1000), sure: Math.min(1, like(lag) / zero), seconds };
}

/** the moments at which one picture is followed by a quite different one. d[i]: how different picture i + 1 is from picture i (0..255) */
export function cutsOf(d) {
    const out = [];
    for (let i = 0; i < d.length; i++) {
        const near = [...d.slice(Math.max(0, i - 6), i), ...d.slice(i + 1, i + 7)].sort((a, b) => a - b), usual = near[Math.floor(near.length / 2)] ?? 0;
        if (d[i] > 18 && d[i] > usual * 3.5 && d[i] >= Math.max(d[i - 1] ?? 0, d[i + 1] ?? 0)) out.push(i);
    }
    return out;
}
