// What ref.mjs works out by itself: the beat of music, where a film is cut, the colours of a picture. Part of the Entry AI kit. Made by spyoham.
import { beatsOf, cutsOf } from '../beats.js';
import { mainColours, tellBeats } from '../ref.mjs';

export function checkRef() {
    const out = [], wrong = [];
    let seed = 7;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    // made-up music: drum, cymbal, a tune, a little noise
    const music = (bpm, first, seconds) => {
        const rate = 22050, x = new Float32Array(seconds * rate), step = 60 / bpm;
        const hit = (t, f, a, d) => { const s = Math.round(t * rate); for (let i = 0; i < d * rate && s + i < x.length; i++) x[s + i] += a * Math.sin((2 * Math.PI * f * i) / rate) * Math.exp(-i / (d * rate * 0.25)); };
        for (let k = 0, t = first; t < seconds; k++, t = first + k * step) { hit(t, k % 4 ? 90 : 60, 0.7, 0.16); hit(t + step / 2, 3000, 0.16, 0.04); if (k % 2) hit(t, 1800, 0.35, 0.09); hit(t + (rnd() < 0.4 ? step / 2 : 0), 220 * 2 ** (Math.floor(rnd() * 12) / 12), 0.25, step * 0.9); }
        for (let i = 0; i < x.length; i++) x[i] += (rnd() - 0.5) * 0.04;
        return [x, rate];
    };
    for (const [bpm, first] of [[128, 0.31], [90, 0.5], [140, 2.05], [103.5, 0.02]]) {
        const b = beatsOf(...music(bpm, first, 24)), step = 60 / bpm, off = b.beats.map((t) => Math.abs(t - first - Math.round((t - first) / step) * step));
        if (Math.abs(b.bpm - bpm) > 0.6 || Math.max(...off) > 0.03 || b.beats.length < (24 - first) / step - 4) wrong.push(`${bpm}박: ${b.bpm}박으로 앎, ${b.beats.length}박, 벗어남 ${Math.round(Math.max(...off) * 1000)} ms`);
        if (!/첫 박 .* 초마다|첫 박 .*초, 그 뒤/.test(tellBeats({ ...b, loud: [1] }).join('\n'))) wrong.push(`고른 박으로 말하지 않음: ${tellBeats({ ...b, loud: [1] })[1]}`);
    }
    if (beatsOf(new Float32Array(22050), 22050).bpm !== 0) wrong.push('1초짜리 고요에서 박을 찾음');
    const d = [1, 2, 1, 60, 2, 1, 3, 2, 45, 2, 1, 12, 1, 1, 14, 15, 14, 16, 15, 14, 16];
    if (cutsOf(d).join() !== '3,8') wrong.push(`장면이 바뀌는 곳: ${cutsOf(d)}`);
    const px = new Uint8Array(4000);
    for (let i = 0; i < 1000; i++) px.set(i < 700 ? [250 - (i % 3), 10, 10, 255] : [20, 30, 200 + (i % 5), 255], i * 4);
    const c = mainColours(px);
    if (c.length !== 2 || c[0][1] !== 0.7 || !/^#f90a0a$/.test(c[0][0])) wrong.push(`색: ${JSON.stringify(c)}`);
    out.push(['참고 자료: 박자, 장면이 바뀌는 곳, 색', wrong.join('\n     ')]);
    return out;
}
