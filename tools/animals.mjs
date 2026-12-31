// Animals that are drawn and ready: pic.animal('cat', { pose: 'walk1', face: 'laugh' }). They look to the right; the same faces as
// people have. SVG texts (tools/svg.mjs draws them). Part of the Entry AI kit. Made by spyoham.
import { mix } from './colour.mjs';
import { svgPicture, css } from './svg.mjs';
import { dark, light } from './art.mjs';

const round = (v) => Math.round(v * 10) / 10;
const line = (c, w = 2) => `stroke="${dark(c, 0.55)}" stroke-width="${w}"`;
const P = (d, c, shade = null, w = 2) => `<path d="${d}" fill="${css(c)}" ${line(c, w)}/>${shade ? `<path d="${d}" fill="url(#${shade})" opacity=".7"/>` : ''}`;
const F = (d, c, o = 1) => `<path d="${d}" fill="${css(c)}"${o < 1 ? ` opacity="${o}"` : ''}/>`;
const E = (x, y, rx, ry, c, o = 1) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${css(c)}"${o < 1 ? ` opacity="${o}"` : ''}/>`;
const L = (d, c, w = 2, o = 1) => `<path d="${d}" fill="none" stroke="${css(c)}" stroke-width="${w}"${o < 1 ? ` opacity="${o}"` : ''}/>`;
const both = (f) => f(1) + f(-1);

/*
 * c: the colour, b: belly and muzzle, i: inside of the ears · ears(c, i): behind the head · marks(c, b): on the head, before the face ·
 * nose: drawn at the middle of the face · tail(c, b): behind the body, from (0, 0) · legs: 2 for birds · body: on the body
 * head: [half width, half height] · eyes: how far apart
 */
const point = (i) => (c) => both((s) => `<g transform="scale(${s} 1)">${P('M7 -16 L20 -33 Q25 -20 23 -6 z', c)}${F('M12 -17 L19 -27 Q22 -18 20 -10 z', i)}</g>`);
const round_ = (i, r = 7.5, x = 17, y = -17) => (c) => both((s) => `<circle cx="${s * x}" cy="${y}" r="${r}" fill="${css(c)}" ${line(c)}/><circle cx="${s * x}" cy="${y}" r="${r * 0.55}" fill="${css(i)}"/>`);
const muzzle = (rx, ry, y = 9) => (c, b) => E(0, y, rx, ry, b);
const nose = (c = '#3a2a2a', w = 3.4) => `<path d="M${-w} 3.500 q${w} -3 ${2 * w} 0 q-1 4.500 ${-w} 5 q${-w + 1} -.5 ${-w} -5 z" fill="${c}"/>`;
const thin = (d, w = 6) => (c) => L(d, dark(c, 0.55), w + 4) + L(d, c, w);
const KINDS = {
    cat: { c: '#f2a65a', b: '#fff3e2', ears: point('#ffb8b0'), marks: (c, b) => F('M-4 -21 q1.500 9 4 9 q2.500 0 4 -9 z M-11 -19 q0 6 2.500 7 l2 -8 z M11 -19 q0 6 -2.500 7 l-2 -8 z', dark(c, 0.2)) + E(-5, 9, 6.5, 5, b) + E(5, 9, 6.5, 5, b) + L('M-14 7 l-13 -2 M-14 10 l-12 2 M14 7 l13 -2 M14 10 l12 2', dark(c, 0.45), 1.2, 0.8), nose: nose('#e8747c', 2.8), tail: thin('M0 0 Q-16 -4 -14 -20 Q-13 -27 -7 -26', 6) },
    dog: { c: '#c98f55', b: '#fff1dc', ears: (c) => both((s) => `<g transform="scale(${s} 1)">${P('M11 -17 Q26 -24 29 -6 Q30 9 22 11 Q17 6 18 -6 z', dark(c, 0.28))}</g>`), over: true, marks: (c, b) => E(-9, -3, 8, 8.5, dark(c, 0.25)) + E(0, 10, 11, 8, b), nose: nose('#2b2020', 4.2), tail: thin('M0 0 Q-12 -4 -13 -17', 7) },
    rabbit: { c: '#f6f1ee', b: '#ffffff', ears: (c) => both((s) => `<g transform="scale(${s} 1)">${P('M4 -17 C2 -48 20 -52 18 -16 z', c)}${F('M8 -19 C7 -40 15 -42 14 -18 z', '#ffb3c1')}</g>`), up: 24, marks: (c, b) => E(0, 9, 9, 6, b), nose: nose('#f2768a', 2.6), teeth: true, tail: (c) => `<circle cx="-4" cy="-2" r="7" fill="#fff" ${line(c)}/>` },
    bear: { c: '#9a6a44', b: '#e9c9a0', ears: round_('#d9a87a'), marks: muzzle(10.5, 8), nose: nose('#2b2020', 4), tail: (c) => `<circle cx="-3" cy="-1" r="5" fill="${css(c)}" ${line(c)}/>` },
    panda: { c: '#fbfbfb', b: '#ffffff', limb: '#2f3140', ears: () => both((s) => `<circle cx="${s * 17}" cy="-17" r="7.500" fill="#2f3140"/>`), marks: () => `<g fill="#2f3140"><ellipse cx="-9" cy="1" rx="6.500" ry="8" transform="rotate(24 -9 1)"/><ellipse cx="9" cy="1" rx="6.500" ry="8" transform="rotate(-24 9 1)"/></g>`, white: true, nose: nose('#2b2020', 3), tail: () => '<circle cx="-3" cy="-1" r="4.500" fill="#2f3140"/>' },
    fox: { c: '#ee7b36', b: '#fff4e6', up: 19, ears: (c) => both((s) => `<g transform="scale(${s} 1)">${P('M6 -16 L22 -36 Q26 -20 23 -5 z', c)}${F('M16 -25 L21.500 -33 Q24 -26 23 -20 z', '#3a2a2a')}</g>`), marks: (c, b) => F('M-22 3 Q-14 -2 0 8 Q14 -2 22 3 Q18 21 0 21 Q-18 21 -22 3 z', b), nose: nose('#2b2020', 3), tail: (c, b) => P('M0 2 C-10 4 -30 0 -26 -20 C-24 -30 -14 -32 -12 -24 C-10 -14 -4 -10 2 -6 z', c) + F('M-26 -18 C-25 -29 -15 -32 -12 -24 q0 4 -4 4 q-4 -2 -10 2 z', b) },
    pig: { c: '#ffb3c0', b: '#ffd5dc', ears: (c) => both((s) => `<g transform="scale(${s} 1)">${P('M7 -18 L22 -27 L21 -9 z', dark(c, 0.1))}</g>`), over: true, marks: () => '', nose: '<ellipse cx="0" cy="7" rx="8.500" ry="6.500" fill="#f58ba0" stroke="#a84d61" stroke-width="1.800"/><ellipse cx="-3" cy="7" rx="1.600" ry="2.600" fill="#8f3f52"/><ellipse cx="3" cy="7" rx="1.600" ry="2.600" fill="#8f3f52"/>', low: 5, tail: thin('M0 -2 q-9 -2 -7 -8 q4 -4 5 1 q0 6 -9 3', 3) },
    mouse: { c: '#b9bfcc', b: '#eceff5', ears: round_('#ffb8c4', 11.5, 19, -16), marks: (c, b) => E(0, 9, 8, 5.5, b) + L('M-12 8 l-12 -1 M-12 10 l-11 3 M12 8 l12 -1 M12 10 l11 3', dark(c, 0.4), 1.2, 0.8), nose: nose('#f2768a', 2.8), tail: thin('M0 0 Q-10 2 -14 -6 T-26 -10', 3) },
    hamster: { c: '#e9b06a', b: '#fff6e8', ears: round_('#ffb8b0', 6, 16, -18), marks: (c, b) => F('M0 -20 C8 -8 22 -4 22 4 C20 17 10 21 0 21 C-10 21 -20 17 -22 4 C-22 -4 -8 -8 0 -20 z', b), nose: nose('#e8747c', 2.6), teeth: true, tail: (c, b) => E(-2, 0, 4, 4, b) },
    lion: { c: '#f2b54c', b: '#fff0d0', ears: () => `<g fill="#b5622a" stroke="#6b3714" stroke-width="2">${Array.from({ length: 14 }, (_, i) => `<circle cx="${round(Math.cos((i / 14) * 6.283) * 25)}" cy="${round(Math.sin((i / 14) * 6.283) * 23 - 1)}" r="8"/>`).join('')}</g><circle cy="-1" r="26" fill="#b5622a"/>`, down: 10, marks: (c, b) => E(0, 10, 10, 7.5, b), nose: nose('#7a3a2a', 3.6), tail: (c) => thin('M0 0 Q-16 2 -17 -16', 4)(c) + '<circle cx="-17" cy="-19" r="5.500" fill="#b5622a" stroke="#6b3714" stroke-width="2"/>' },
    tiger: { c: '#f59b34', b: '#fff6e8', ears: round_('#fff6e8', 7, 17, -17), marks: (c, b) => F('M-3 -21 h6 l-1.500 9 h-3 z M-12 -19 l4 0 l1 7 z M12 -19 l-4 0 l-1 7 z M-22 -3 l9 2 l-9 3 z M22 -3 l-9 2 l9 3 z M-20 8 l8 0 l-6 4 z M20 8 l-8 0 l6 4 z', '#33261f') + E(0, 10, 10, 7.5, b), nose: nose('#e8747c', 3.4), tail: (c) => thin('M0 0 Q-16 -2 -15 -20', 6)(c) + L('M-10 -5 l4 4 M-15 -12 h5 M-17 -19 h5', '#33261f', 2.6), body: () => F('M-16 -12 l3 9 l3 -9 z M-7 -14 l3 10 l3 -10 z M3 -13 l2.500 8 l2.500 -8 z', '#33261f') },
    cow: { c: '#fbf7f2', b: '#ffc9c0', ears: (c) => both((s) => `<g transform="scale(${s} 1)">${P('M8 -18 Q10 -30 18 -31 Q17 -22 14 -16 z', '#f1dfae')}${P('M16 -12 Q30 -20 31 -7 Q22 -2 17 -5 z', c)}</g>`), marks: (c, b) => F('M-21 -4 C-21 -20 -8 -21 -4 -20 C-2 -8 -10 4 -20 3 z', '#3b3440') + `<ellipse cy="12" rx="13" ry="8" fill="${css(b)}" stroke="#a8665c" stroke-width="1.600"/>`, white: true, nose: '<ellipse cx="-4.500" cy="9" rx="1.700" ry="2.400" fill="#9a4f48"/><ellipse cx="4.500" cy="9" rx="1.700" ry="2.400" fill="#9a4f48"/>', low: 5, tail: (c) => thin('M0 0 Q-12 2 -13 14', 3)(c) + E(-13, 16, 3.4, 4.6, '#3b3440'), body: () => F('M-14 -13 q10 -3 11 5 q-2 9 -10 6 q-8 -2 -1 -11 z M8 -4 q8 -4 9 4 q-4 7 -9 4 z', '#3b3440') },
    sheep: { c: '#f3dcc6', b: '#fff', wool: true, limb: '#5a4a48', ears: (c) => both((s) => `<g transform="scale(${s} 1)">${P('M15 -7 Q30 -12 30 -1 Q22 4 16 1 z', c)}</g>`), marks: () => `<g fill="#fff" stroke="#a39c94" stroke-width="1.800">${[[-14, -14], [-5, -20], [6, -20], [14, -14]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7.500"/>`).join('')}</g><path d="M-16 -11 h32 v-6 h-32 z" fill="#fff"/>`, nose: nose('#7a5148', 2.8), tail: () => '<circle cx="-3" cy="-2" r="6" fill="#fff" stroke="#a39c94" stroke-width="1.800"/>' },
    monkey: { c: '#94623c', b: '#f3d0a4', ears: (c) => both((s) => `<circle cx="${s * 23}" cy="0" r="8.500" fill="${css(c)}" ${line(c)}/><circle cx="${s * 23}" cy="0" r="4.600" fill="#f3d0a4"/>`), marks: (c, b) => F('M0 -6 C6 -16 20 -12 18 0 C22 14 10 20 0 20 C-10 20 -22 14 -18 0 C-20 -12 -6 -16 0 -6 z', b), nose: '<path d="M-2.500 6 q2.500 -2 5 0" fill="none" stroke="#6b4226" stroke-width="1.800"/>', tail: thin('M0 0 Q-20 4 -20 -12 Q-19 -22 -11 -18 Q-8 -12 -14 -11', 4) },
    koala: { c: '#a3abb8', b: '#e6e9ef', ears: round_('#f1e4e6', 11, 21, -13), marks: () => '', nose: '<ellipse cy="5" rx="5.500" ry="7.500" fill="#33343f"/><ellipse cx="-1.500" cy="2" rx="1.400" ry="2.200" fill="#fff" opacity=".6"/>', low: 6, tail: () => '' },
    elephant: { c: '#9fb0c8', b: '#c9d4e3', ears: (c) => both((s) => `<g transform="scale(${s} 1)">${P('M12 -16 C34 -30 42 -4 32 10 C26 17 17 10 16 2 z', dark(c, 0.08))}${F('M17 -12 C31 -22 35 -4 28 6 C23 10 19 5 19 0 z', '#f3b9c4', 0.8)}</g>`), marks: () => '', nose: '', trunk: true, tail: thin('M0 0 Q-10 0 -11 10', 3) },
    frog: { c: '#6cbf4b', b: '#e9f7c8', ears: (c) => both((s) => `<circle cx="${s * 12}" cy="-17" r="9.500" fill="${css(c)}" ${line(c)}/><circle cx="${s * 12}" cy="-18" r="6.500" fill="#fff"/>`), eyesAt: [12, -18], marks: (c, b) => E(0, 13, 13, 6, b), nose: '<path d="M-2.500 0 v.1 M2.500 0 v.1" stroke="#2c5a22" stroke-width="2"/>', low: -3, wide: 1.5, tail: () => '' },
    chick: { legs: 2, c: '#ffd84d', b: '#fff1b0', ears: () => L('M-2 -20 q-4 -8 -8 -7 M1 -20 q0 -9 4 -11', '#c98a12', 3), marks: () => '', beak: '#ff9f1c', tail: (c) => P('M4 2 L-10 -6 L-6 8 z', c) },
    duck: { legs: 2, c: '#fbfbf6', b: '#ffffff', ears: () => '', marks: () => '', beak: '#ffa62b', bill: true, tail: (c) => P('M4 4 L-12 -8 L-8 8 z', c) },
    penguin: { legs: 2, c: '#39456b', b: '#ffffff', ears: () => '', marks: (c, b) => F('M0 -8 C6 -16 19 -12 17 2 C16 14 8 20 0 20 C-8 20 -16 14 -17 2 C-19 -12 -6 -16 0 -8 z', b), beak: '#ffa62b', tail: () => '' },
    owl: { legs: 2, c: '#a9764a', b: '#f0d9b5', ears: (c) => both((s) => `<g transform="scale(${s} 1)">${P('M8 -17 L20 -30 L21 -10 z', c)}</g>`), marks: (c, b) => both((s) => `<circle cx="${s * 8.5}" cy="-1" r="9.500" fill="${css(b)}" stroke="${dark(c, 0.3)}" stroke-width="1.600"/>`), beak: '#ffa62b', tail: (c) => P('M4 2 L-8 6 L-2 12 z', c) },
};
export const ANIMALS = Object.keys(KINDS);

const FACES = ['smile', 'calm', 'laugh', 'sad', 'angry', 'surprised', 'wink', 'sleep', 'worried'];
/** eyes, nose and mouth of k. low: how much further down the mouth is */
function faceOf(k, face, blink) {
    const [ex, ey] = k.eyesAt ?? [9, -1], white = k.white && k.limb, col = '#22263a', arc = (x) => `<path d="M${x - 3.6} ${ey + 1.5} q3.600 -5 7.200 0" fill="none" stroke="${white ? '#fff' : col}" stroke-width="2.200"/>`, shut = (x) => `<path d="M${x - 3.6} ${ey} q3.600 4 7.200 0" fill="none" stroke="${white ? '#fff' : col}" stroke-width="2.200"/>`;
    const big = face === 'surprised' ? 1.25 : 1, open = (x) => (white ? `<ellipse cx="${x}" cy="${ey}" rx="${3.6 * big}" ry="${4.4 * big}" fill="#fff"/><ellipse cx="${x}" cy="${ey + 0.4}" rx="2.500" ry="3.200" fill="${col}"/>` : `<ellipse cx="${x}" cy="${ey}" rx="${3.3 * big}" ry="${4.3 * big}" fill="${col}"/>`) + `<circle cx="${x + 1.2}" cy="${ey - 1.7}" r="1.300" fill="#fff"/>`;
    const eyes = blink || face === 'sleep' ? shut(-ex) + shut(ex) : face === 'laugh' ? arc(-ex) + arc(ex) : face === 'wink' ? open(-ex) + arc(ex) : open(-ex) + open(ex);
    const brow = { angry: 1, sad: -1, worried: -1 }[face], brows = brow ? both((s) => `<path d="M${s * (ex - 4)} ${ey - 7 + brow * 1.5} L${s * (ex + 4)} ${ey - 7 - brow * 2}" stroke="${dark(k.limb ?? k.c, 0.7)}" stroke-width="2.400"/>`) : '';
    if (k.beak) {
        const b = k.beak, d = face === 'laugh' || face === 'surprised' ? (k.bill ? 'M-9 6 Q0 2 9 6 Q0 10 -9 6 z M-6 8 Q0 17 6 8 Q0 11 -6 8 z' : 'M-6 5 Q0 1 6 5 L0 9 z M-4.500 8 Q0 15 4.500 8 L0 10 z') : k.bill ? 'M-10 6 Q0 1 10 6 Q8 12 0 12 Q-8 12 -10 6 z' : 'M-6 5 Q0 1.500 6 5 Q3 11 0 12 Q-3 11 -6 5 z';
        return eyes + brows + P(d, b, null, 1.6) + (face === 'sad' || face === 'sleep' || k.bill ? '' : E(-15, 8, 3.4, 2.2, '#ff6b7d', 0.45) + E(15, 8, 3.4, 2.2, '#ff6b7d', 0.45)) + (face === 'sad' ? `<path d="M${ex + 3} 5 q-3 5.500 0 6.500 q3.200 -1 0 -6.500 z" fill="#5cc8ff"/>` : '');
    }
    const y = 8.4 + (k.low ?? 0), w = k.wide ?? 1;
    const mouth = { laugh: `<path d="M${-6 * w} ${y} h${12 * w} q-1 9 ${-6 * w} 9 q${-5 * w} 0 ${-6 * w} -9 z" fill="#8a2a3a" stroke="#4a1822" stroke-width="1.600"/><path d="M-3 ${y + 6.2} q3 -2.500 6 0 q-1 2.500 -3 2.500 q-2 0 -3 -2.500 z" fill="#ff8a95"/>`, surprised: `<ellipse cy="${y + 4}" rx="3" ry="4" fill="#8a2a3a" stroke="#4a1822" stroke-width="1.400"/>`, sad: L(`M${-5 * w} ${y + 5} q${5 * w} -5 ${10 * w} 0`, '#3a2226', 1.9), worried: L(`M${-5 * w} ${y + 4} q2.500 -3 5 -.5 q2.500 2.500 5 -.5`, '#3a2226', 1.9), angry: L(`M${-5 * w} ${y + 4} q${5 * w} -3 ${10 * w} 0`, '#3a2226', 1.9), sleep: L(`M-3 ${y + 2} q3 2 6 0`, '#3a2226', 1.9) }[face]
        ?? (k.wide ? L(`M${-9 * w} ${y} q${9 * w} 9 ${18 * w} 0`, '#3a2226', 1.9) : L(`M-6.500 ${y + 1} q3.200 4.500 6.500 0 q3.200 4.500 6.500 0`, '#3a2226', 1.9));
    const teeth = k.teeth && !['sad', 'angry', 'worried', 'surprised', 'laugh'].includes(face) ? `<path d="M-2.400 ${y + 2.4} h4.800 v4 h-4.800 z M0 ${y + 2.4} v4" fill="#fff" stroke="#6b5a5a" stroke-width="1"/>` : '';
    const trunk = k.trunk ? L('M0 3 Q0 14 5 18 Q10 21 13 16', dark(k.c, 0.55), 12) + L('M0 3 Q0 14 5 18 Q10 21 13 16', k.c, 8.5) + L('M-3 9 h6 M-1 14 l5 -3', dark(k.c, 0.3), 1.4, 0.7) : '';
    return (face === 'sad' || face === 'angry' ? '' : E(-15, 7 + (k.low ?? 0) * 0.5, 3.6, 2.3, '#ff6b7d', 0.42) + E(15, 7 + (k.low ?? 0) * 0.5, 3.6, 2.3, '#ff6b7d', 0.42)) + eyes + brows + (k.trunk ? '' : mouth) + teeth + (k.nose ?? '') + trunk + (face === 'sad' ? `<path d="M${ex + 3} 4 q-3 5.500 0 6.500 q3.200 -1 0 -6.500 z" fill="#5cc8ff"/>` : '');
}

/**
 * An animal. size: its height on the stage (the same for every pose). view: 'full', or 'face' (only the head) · pose: stand walk1 walk2 jump sit sleep
 * face: smile calm laugh sad angry surprised wink sleep worried · color: another colour · blink: true (eyes shut)
 */
export function animal(kind, { size = 70, view = 'full', pose = 'stand', face = pose === 'sleep' ? 'sleep' : 'smile', color = null, blink = false, name = `${pose === 'stand' ? '' : pose + ' '}${face}` } = {}) {
    if (!Object.hasOwn(KINDS, kind)) throw new Error(`pic.animal('${kind}') 는 없습니다. 있는 것: ${ANIMALS.join(' ')} (작은 동물과 괴물은 pic.thing: bird fish bee butterfly crab turtle octopus dino snail slime …)`);
    if (!FACES.includes(face)) throw new Error(`pic.animal: face '${face}' 는 없습니다 (${FACES.join(', ')})`);
    const own = KINDS[kind], k = { ...own, c: color ?? own.c }, { c, b } = k, limb = k.limb ?? c, up = Math.max(k.up ?? 0, 15);
    const skull = 'M-23 -1 C-23 -26 23 -26 23 -1 C23 15 12 22 0 22 C-12 22 -23 15 -23 -1 z';
    const ears = k.ears(c, k.i), head = `${k.over ? '' : ears}<path d="${skull}" fill="${css(c)}" ${line(c)}/><clipPath id="h"><path d="${skull}"/></clipPath><g clip-path="url(#h)">${kind === 'sheep' ? '' : k.marks(c, b)}<ellipse cx="-6" cy="-15" rx="14" ry="6" fill="#fff" opacity=".22"/></g>${kind === 'sheep' ? k.marks(c, b) : ''}<path d="${skull}" fill="none" ${line(c)}/>${k.over ? ears : ''}${faceOf(k, face, blink)}`;
    if (view === 'face') { const h = 47 + up + (k.down ?? 0), w = 78, s = size / h; return svgPicture(round(w * s), round(size), `<g transform="scale(${round(s * 1000) / 1000}) translate(${w / 2} ${up + 23})">${head}</g>`, { name }); }
    const poses = { stand: [0, 0, 0, 0], walk1: [22, -20, 20, -22], walk2: [-20, 22, -22, 20], jump: [38, 30, -38, -30], sit: null, sleep: null };
    if (!Object.hasOwn(poses, pose)) throw new Error(`pic.animal: pose '${pose}' 는 없습니다 (${Object.keys(poses).join(', ')})`);
    const turns = poses[pose], leg = (x, a, back) => `<g transform="rotate(${a} ${x} -14)"><rect x="${x - 4.5}" y="-17" width="9" height="17" rx="4.500" fill="${css(back ? mix(limb, '#101020', 0.16) : limb)}" ${line(limb)}/></g>`;
    let all;                                  // (0, 0) of what follows: on the ground, under the middle of the body
    const W = k.legs === 2 ? 78 : 106, H = 74 + up;         // (all poses are as large, so that changing them does not move the animal)
    if (k.legs === 2) {                       // birds stand on two legs
        const foot = (x, a) => `<path d="M${x} -7 v4 M${x - 5} 0 l5 -3.500 l6 3.500" fill="none" stroke="#e07b12" stroke-width="3.200" transform="rotate(${a} ${x} -7)"/>`;
        const [p, q] = turns ?? [0, 0], wing = pose === 'jump' ? -120 : pose === 'walk2' ? -22 : 0;
        const body = 'M-17 -20 C-19 -40 19 -40 17 -20 C17 -8 9 -4 0 -4 C-9 -4 -17 -8 -17 -20 z';
        const low = turns ? 0 : 3.5;
        all = `${turns ? foot(-6, p * 0.6) + foot(6, q * 0.6) : ''}<g transform="translate(0 ${low})"><g transform="translate(-15 -14)">${k.tail(c, b)}</g><path d="${body}" fill="${css(c)}" ${line(c)}/><path d="M-6 -30 C6 -36 15 -26 14 -18 C13 -9 7 -6 1 -6 C-7 -6 -11 -22 -6 -30 z" fill="${css(b)}"/><path d="${body}" fill="url(#top)" opacity=".5"/><g transform="rotate(${wing} -8 -26)">${P('M-10 -29 C-20 -22 -18 -10 -8 -11 C-1 -14 -1 -26 -10 -29 z', dark(c, 0.08))}</g><g transform="translate(3 ${pose === 'sleep' ? -40 : -48}) scale(.92)">${head}</g></g>${turns ? '' : '<path d="M-2 0 q3 -6 6 0 z M5 0 q3 -6 6 0 z" fill="#ffa62b" stroke="#a8590a" stroke-width="1.400"/>'}`;
    } else if (!turns) {                      // sitting, or lying asleep
        const lying = pose === 'sleep', body = lying ? 'M-30 -8 C-32 -28 -6 -30 12 -24 C26 -20 28 0 14 -1 H-20 C-28 -1 -30 -4 -30 -8 z' : 'M-18 -6 C-24 -30 -8 -42 6 -38 C20 -34 20 -8 16 -1 H-12 q-5 0 -6 -5 z';
        all = `<g transform="translate(${lying ? -27 : -16} ${lying ? -13 : -8})">${k.tail(c, b)}</g><path d="${body}" fill="${css(k.wool ? '#ffffff' : c)}" ${line(k.wool ? '#cfc8c0' : c)}/>${lying ? '' : E(7, -18, 8, 14, b, 0.9)}<path d="${body}" fill="url(#top)" opacity=".5"/>${lying ? '' : leg(3, 0) + leg(13, 0)}<g transform="translate(${lying ? 14 : 6} ${lying ? round(-21 - (k.down ?? 0) * 0.8) : -49}) scale(.92)">${head}</g>`;
    } else {
        const body = 'M-27 -24 C-28 -38 -10 -39 4 -37 C20 -36 23 -28 22 -20 C20 -9 10 -8 -4 -8 C-18 -8 -26 -12 -27 -24 z', hop = pose === 'jump' ? -5 : 0;
        const wool = k.wool ? `<g fill="#fff" stroke="#a39c94" stroke-width="1.800">${[[-22, -26], [-14, -35], [-2, -37], [10, -34], [16, -24], [-20, -15], [-8, -11], [6, -12]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9"/>`).join('')}</g><path d="M-22 -30 H14 V-13 H-20 z" fill="#fff"/>` : '';
        all = `<g transform="translate(0 ${hop})">${leg(-13, turns[1], true)}${leg(15, turns[3], true)}<g transform="translate(-25 -26)">${k.tail(c, b)}</g>${wool || `<path d="${body}" fill="${css(c)}" ${line(c)}/><clipPath id="t"><path d="${body}"/></clipPath><g clip-path="url(#t)">${E(-1, -9, 20, 8, b, 0.85)}<g transform="translate(-4 -22)">${k.body?.() ?? ''}</g></g><path d="${body}" fill="url(#top)" opacity=".5"/>`}${leg(-19, turns[0])}${leg(9, turns[2])}<g transform="translate(13 -47) scale(.92)">${head}</g></g>`;
    }
    const s = size / H, middle = k.legs === 2 ? 36 : 57;
    // (a large one stands on the ground: placing.mjs)
    return Object.assign(svgPicture(round(W * s), round(size), `<g transform="scale(${round(s * 1000) / 1000}) translate(${middle} ${H - 2})"><ellipse cy="0" rx="22" ry="2.600" fill="#000" opacity=".18"/>${all}</g>`.replace(/(\.\d)00(?=\D)/g, '$1'), { name }), size >= 80 && pose !== 'jump' ? { stands: true } : {});
}
