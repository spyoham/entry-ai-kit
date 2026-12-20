/**
 * Entry-exact arithmetic on doubles ("엔트리 연산" mode).
 *
 * Entry computes + - x / with bignumber.js 4.0.4: each double is first written out as its shortest
 * decimal (String(x)), the operation is done exactly in decimal (division is rounded half up at 20
 * decimal places) and the decimal result is read back as a double. This module returns the same
 * double, bit for bit, without building decimal numbers in the common cases:
 *
 *   - two safe integers: the native operation already is that result;
 *   - otherwise the distance from each double to its shortest decimal (delta) is worked out with
 *     error-free products, the native result is corrected by it, and the answer is accepted only
 *     when the correction cannot land near a rounding boundary;
 *   - whatever is left (about one case in a million, and numbers outside 1e-6..1e15 that are not
 *     integers) goes through a careful version or exact BigInt decimal arithmetic.
 *
 * test/exact-fuzz.mjs compares all of it with the real library.
 */

const F = new Float64Array(1);
const U = new Uint32Array(F.buffer);
const HI = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1 ? 1 : 0; // index of the high word
const LO = 1 - HI;
const SPLIT = 134217729; // 2^27 + 1
const MAXI = 9007199254740992; // 2^53

/** Exact powers of ten (10^22 is the largest one a double holds exactly) and their Dekker halves. */
const P10 = new Float64Array(23);
const P10H = new Float64Array(23);
const P10L = new Float64Array(23);
/** 1 / 10^j, rounded: good enough to scale a correction. */
const I10 = new Float64Array(23);
for (let i = 0; i <= 22; i++) {
    const c = Number('1e' + i);
    const t = SPLIT * c;
    P10[i] = c;
    P10H[i] = t - (t - c);
    P10L[i] = c - P10H[i];
    I10[i] = 1 / c;
}
const H22 = P10H[22];
const L22 = P10L[22];
/** TEN[n + 340] is the double of 1e<n>: x >= TEN[n + 340] exactly when String(x) has exponent >= n. */
const TEN = new Float64Array(650);
for (let n = -340; n <= 308; n++) TEN[n + 340] = Number('1e' + n);

/** How many slow (BigInt) answers were needed; the tests report it. */
export const stats = { slow: 0 };

/**
 * delta(x) = shortestDecimal(x) - x for a finite x > 0, or NaN when it cannot be told safely here.
 *
 * The shortest decimal has at most 17 digits, so the 15, 16 and 17 digit decimals nearest to x are
 * tried in turn: x * 10^j is formed as an exact pair (ph + pl), which gives the nearest integer and
 * how far it is from the product; the candidate is the answer when x + delta reads back as x.
 * This is the careful version: one product per candidate, ties, powers of two and scales past
 * 10^22. The kernels below carry a shorter copy for ordinary numbers and call this for the rest.
 */
export function deltaCareful(x) {
    F[0] = x;
    const e2 = ((U[HI] >>> 20) & 2047) - 1023;
    if (e2 > 49 || e2 < -90) return NaN;
    let n = (e2 * 1233) >> 12;
    if (x >= TEN[n + 341]) n++;
    else if (x < TEN[n + 340]) n--;
    if (n > 14) return NaN;
    const t = SPLIT * x;
    const xh = t - (t - x);
    const xl = x - xh;
    const m = x * 1e-22;
    let j = 14 - n;
    for (let k = 0; k < 3; k++, j++) {
        let ph;
        let pl;
        if (j <= 22) {
            ph = x * P10[j];
            pl = ((xh * P10H[j] - ph) + xh * P10L[j] + xl * P10H[j]) + xl * P10L[j];
        } else {
            const h1 = x * 1e22;
            const l1 = ((xh * H22 - h1) + xh * L22 + xl * H22) + xl * L22;
            const c = P10[j - 22];
            const ch = P10H[j - 22];
            const cl = P10L[j - 22];
            const t1 = SPLIT * h1;
            const hh = t1 - (t1 - h1);
            const hl = h1 - hh;
            ph = h1 * c;
            pl = (((hh * ch - ph) + hh * cl + hl * ch) + hl * cl) + l1 * c;
        }
        const fl = Math.floor(ph);
        const f = (ph - fl) + pl;
        const rf = Math.round(f);
        let d10 = rf - f;
        if (d10 >= 0.4999999 || d10 <= -0.4999999) {
            // Two decimals are (almost) equally near. With 17 digits and an exact product the tie
            // is exact and String() takes the even one; anything else is left to the slow path.
            if (k === 2 && j <= 22 && ph >= MAXI && (d10 === 0.5 || d10 === -0.5)) {
                d10 = rf - 2 * Math.floor(rf / 2) !== 0 ? -0.5 : 0.5;
            } else if (k === 2 || x + d10 / TEN[j + 340] === x) return NaN;
        }
        let d = j <= 22 ? d10 / P10[j] : d10 / 1e22 / P10[j - 22];
        let a = x + (d + m);
        let b = x + (d - m);
        if (a === x) return b === x ? d : NaN;
        if (b === x) return NaN;
        if (d10 < 0) {
            // A power of two has a narrower gap below it than above: the nearest decimal can miss
            // while the next one up reads back.
            d10 += 1;
            d = j <= 22 ? d10 / P10[j] : d10 / 1e22 / P10[j - 22];
            a = x + (d + m);
            b = x + (d - m);
            if (a === x) return b === x ? d : NaN;
            if (b === x) return NaN;
        }
    }
    return NaN;
}
function carefulSigned(a) {
    return a < 0 ? -deltaCareful(-a) : deltaCareful(a);
}

/* ------------------------------------------------------------------ exact slow path (BigInt) --- */

/** A decimal string (as String(number) or a text that passed isNumber) -> [mantissa, exponent]. */
function partsOfText(s) {
    let e = 0;
    const ei = s.search(/[eE]/);
    if (ei >= 0) {
        e = Number(s.slice(ei + 1));
        s = s.slice(0, ei);
    }
    const dot = s.indexOf('.');
    if (dot >= 0) {
        e -= s.length - dot - 1;
        s = s.slice(0, dot) + s.slice(dot + 1);
    }
    return [BigInt(s), e];
}
function pow10n(k) {
    return 10n ** BigInt(k);
}
function partsOf(x) {
    return typeof x === 'string' ? partsOfText(x) : partsOfText(String(x));
}
function finite(x) {
    return typeof x === 'string' || (x - x === 0);
}
function numOf(x) {
    return typeof x === 'string' ? Number(x) : x;
}

/** Exact decimal sum; operands are numbers or decimal strings. */
export function slowAdd(a, b) {
    stats.slow++;
    if (!finite(a) || !finite(b)) return numOf(a) + numOf(b);
    const [m1, e1] = partsOf(a);
    const [m2, e2] = partsOf(b);
    const e = Math.min(e1, e2);
    const m = m1 * pow10n(e1 - e) + m2 * pow10n(e2 - e);
    return Number(m + 'e' + e);
}
export function slowMul(a, b) {
    stats.slow++;
    if (!finite(a) || !finite(b)) return a * b;
    const [m1, e1] = partsOf(a);
    const [m2, e2] = partsOf(b);
    const r = Number((m1 * m2) + 'e' + (e1 + e2));
    // The sign of a zero product follows the operands, as bignumber keeps it.
    return r === 0 ? a * b : r;
}
export function slowDiv(a, b) {
    stats.slow++;
    if (!finite(a) || !finite(b) || b === 0) return a / b;
    let [m1, e1] = partsOf(a);
    let [m2, e2] = partsOf(b);
    const neg = (m1 < 0n) !== (m2 < 0n);
    if (m1 < 0n) m1 = -m1;
    if (m2 < 0n) m2 = -m2;
    const sh = e1 - e2 + 20;
    if (sh >= 0) m1 *= pow10n(sh);
    else m2 *= pow10n(-sh);
    const q = (2n * m1 + m2) / (2n * m2);
    const r = Number(q + 'e-20');
    return neg ? -r : r;
}

/* --------------------------------------------------------------------------------- kernels --- */

/**
 * Operands with at most six decimals (the usual case in a work: 0.1, 12.5, 3.14) are handled first,
 * as integers: a = ia / 1e6 exactly as a decimal when that division gives back the double a and
 * |a| < 2e9 (there decimals with six places are further apart than doubles, so no other decimal that
 * short reads back as a). Sum, difference and product of two such operands are exact integers, and
 * one division, which IEEE rounds correctly, gives what bignumber's toNumber gives.
 *
 * The four operations are built from one text so that the delta of each operand is worked out
 * inside the function itself: a call that passes doubles costs V8 an allocation per value, and a
 * helper this size is never inlined. For the same reason operands and result travel through the
 * scratch array S (S[0] op S[1] -> S[2]); add(a, b) and friends wrap that for ordinary callers.
 */
export const S = new Float64Array(4);
const E20H = (() => { const t = SPLIT * 1e20; return t - (t - 1e20); })();
const E20L = 1e20 - E20H;

/** Code that leaves delta(v) in a new variable `out` (0: safe integer, NaN: slow path). */
function deltaCode(v, out, tag) {
    const done = (expr) => '{ ' + out + ' = ' + expr + '; break ' + tag + '; }';
    const careful = 'carefulSigned(' + v + ')';
    const signed = '(' + v + ' < 0 ? -d : d)';
    const near = 'x + (d - m) === x && g < 0.4999999 && g > -0.4999999';
    return `let ${out};
    ${tag}: {
        if (${v} === Math.floor(${v}) && ${v} <= MAXI && ${v} >= -MAXI) ${done('0')}
        const x = ${v} < 0 ? -${v} : ${v};
        F[0] = x;
        const hi = U[HI];
        const e2 = ((hi >>> 20) & 2047) - 1023;
        // Powers of two (uneven gaps), tiny and huge numbers take the careful road.
        if (e2 > 49 || e2 < -19 || ((hi & 0xfffff) === 0 && U[LO] === 0)) ${done(careful)}
        let n = (e2 * 1233) >> 12;
        if (x >= TEN[n + 341]) n++;
        else if (x < TEN[n + 340]) n--;
        const j = 14 - n;
        if (j < 0 || j > 20) ${done(careful)}
        const t = SPLIT * x;
        const xh = t - (t - x);
        const xl = x - xh;
        const m = x * 1e-22;
        // x * 10^j as an exact pair gives the 15 digit candidate; its fractional offset times 10
        // and 100 gives the 16 and 17 digit ones.
        const p = x * P10[j];
        const f = (p - Math.floor(p)) + (((xh * P10H[j] - p) + xh * P10L[j] + xl * P10H[j]) + xl * P10L[j]);
        let g = Math.floor(f + 0.5) - f;
        let d = g * I10[j];
        if (x + (d + m) === x) ${done(near + ' ? ' + signed + ' : ' + careful)}
        if (x + (d - m) === x) ${done(careful)}
        let f2 = f * 10;
        g = Math.floor(f2 + 0.5) - f2;
        d = g * I10[j + 1];
        if (x + (d + m) === x) ${done(near + ' ? ' + signed + ' : ' + careful)}
        if (x + (d - m) === x) ${done(careful)}
        f2 = f * 100;
        g = Math.floor(f2 + 0.5) - f2;
        d = g * I10[j + 2];
        ${out} = x + (d + m) === x && ${near} ? ${signed} : ${careful};
    }`;
}

/**
 * Code that runs `body` when both operands have at most six decimals; there ia and ib are the
 * operands times 1e6, exact integers. A long tail is turned away by the first comparison, before
 * any division: a * 1e6 then is not within rounding of an integer.
 */
function shortCode(body) {
    return `const ta = a * 1e6;
    const ia = (ta + 6755399441055744) - 6755399441055744;
    const ua = ta - ia;
    if (ua * ua <= ia * ia * 5.3e-32) {
        const tb = b * 1e6;
        const ib = (tb + 6755399441055744) - 6755399441055744;
        if (ia / 1e6 === a && ib / 1e6 === b && ia < 2e15 && ia > -2e15 && ib < 2e15 && ib > -2e15) {
            ${body}
        }
    }`;
}

const KERNEL_SOURCE = `"use strict";
const { F, U, HI, LO, S, SPLIT, MAXI, P10, P10H, P10L, I10, TEN, E20H, E20L, carefulSigned, slowAdd, slowMul, slowDiv } = env;
function addS() {
    const a = S[0] || 0, b = S[1] || 0;
    ${shortCode('S[2] = (ia + ib) / 1e6; return;')}
    ${deltaCode('a', 'da', 'A')}
    ${deltaCode('b', 'db', 'B')}
    const r = a + b;
    if (da === 0 && db === 0) { S[2] = r; return; }
    if (da !== da || db !== db) { S[2] = slowAdd(a, b); return; }
    if (r === 0) { S[2] = 0; return; }
    const bb = r - a;
    const e = (a - (r - bb)) + (b - bb);
    const c = e + (da + db);
    const m = ((a < 0 ? -a : a) + (b < 0 ? -b : b)) * 4e-30;
    const t1 = r + (c + m);
    S[2] = t1 === r + (c - m) ? t1 : slowAdd(a, b);
}
function subS() {
    const a = S[0] || 0, b = S[1] || 0;
    ${shortCode('S[2] = (ia - ib) / 1e6; return;')}
    ${deltaCode('a', 'da', 'A')}
    ${deltaCode('b', 'db', 'B')}
    const r = a - b;
    if (da === 0 && db === 0) { S[2] = r; return; }
    if (da !== da || db !== db) { S[2] = slowAdd(a, -b); return; }
    if (r === 0) { S[2] = 0; return; }
    const bb = r - a;
    const e = (a - (r - bb)) - (b + bb);
    const c = e + (da - db);
    const m = ((a < 0 ? -a : a) + (b < 0 ? -b : b)) * 4e-30;
    const t1 = r + (c + m);
    S[2] = t1 === r + (c - m) ? t1 : slowAdd(a, -b);
}
function mulS() {
    const a = S[0] || 0, b = S[1] || 0;
    ${shortCode(`const ip = ia * ib;
            if (ip < 9e15 && ip > -9e15) { S[2] = ip / 1e12; return; }
            // Fewer decimals leave room for larger values: three places, then one.
            let ja = ia / 1e3, jb = ib / 1e3;
            if (ja === Math.floor(ja) && jb === Math.floor(jb)) {
                let jp = ja * jb;
                if (jp < 9e15 && jp > -9e15) { S[2] = jp / 1e6; return; }
                ja = ia / 1e5;
                jb = ib / 1e5;
                if (ja === Math.floor(ja) && jb === Math.floor(jb)) {
                    jp = ja * jb;
                    if (jp < 9e15 && jp > -9e15) { S[2] = jp / 1e2; return; }
                }
            }`)}
    ${deltaCode('a', 'da', 'A')}
    ${deltaCode('b', 'db', 'B')}
    const p = a * b;
    if (da !== da || db !== db) { S[2] = slowMul(a, b); return; }
    if ((da === 0 && db === 0) || p === 0) { S[2] = p; return; }
    let t = SPLIT * a;
    const ah = t - (t - a);
    const al = a - ah;
    t = SPLIT * b;
    const bh = t - (t - b);
    const bl = b - bh;
    const pe = ((ah * bh - p) + ah * bl + al * bh) + al * bl;
    const c = pe + (a * db + b * da);
    const m = (p < 0 ? -p : p) * 1e-29;
    const t1 = p + (c + m);
    S[2] = t1 === p + (c - m) ? t1 : slowMul(a, b);
}
function divS() {
    const a = S[0] || 0, b = S[1] || 0;
    if (b === 0 || a === 0) { S[2] = a / b; return; }
    ${shortCode(`// ia / ib is the quotient of the two decimals; q + t is its exact value.
            const q = ia / ib;
            let s = SPLIT * q;
            const qh = s - (s - q);
            const ql = q - qh;
            s = SPLIT * ib;
            const bh = s - (s - ib);
            const bl = ib - bh;
            const p = q * ib;
            const pe = ((qh * bh - p) + qh * bl + ql * bh) + ql * bl;
            const t = ((ia - p) - pe) / ib;
            const aq = q < 0 ? -q : q;
            if (aq >= 0.0009765625) {
                const w = 5.0000001e-21 + aq * 1e-28;
                const t1 = q + (t + w);
                if (t1 === q + (t - w)) { S[2] = t1; return; }
            }`)}
    ${deltaCode('a', 'da', 'A')}
    ${deltaCode('b', 'db', 'B')}
    if (da !== da || db !== db) { S[2] = slowDiv(a, b); return; }
    const q = a / b;
    // a - q*b exactly, then the true quotient is q + t.
    let s = SPLIT * q;
    const qh = s - (s - q);
    const ql = q - qh;
    s = SPLIT * b;
    const bh = s - (s - b);
    const bl = b - bh;
    const p = q * b;
    const pe = ((qh * bh - p) + qh * bl + ql * bh) + ql * bl;
    const t = (((a - p) - pe) + (da - q * db)) / b;
    const aq = q < 0 ? -q : q;
    if (aq >= 0.0009765625) {
        // Rounding at the 20th decimal moves the quotient by at most 5e-21: harmless unless a
        // rounding boundary of the double is that close.
        const w = 5.0000001e-21 + aq * 1e-28;
        const t1 = q + (t + w);
        if (t1 === q + (t - w)) { S[2] = t1; return; }
        if (aq >= 1000) { S[2] = slowDiv(a, b); return; }
    } else if (aq < 1e-200) { S[2] = slowDiv(a, b); return; }
    // |quotient| * 1e20 as an exact pair plus the correction, rounded half up to an integer.
    const ts = q < 0 ? -t : t;
    const ph = aq * 1e20;
    s = SPLIT * aq;
    const ah = s - (s - aq);
    const al = aq - ah;
    const pl = ((ah * E20H - ph) + ah * E20L + al * E20H) + al * E20L;
    const fl = Math.floor(ph);
    const f = (ph - fl) + pl + ts * 1e20;
    const g = f - Math.floor(f);
    const tie = 1e-7 + (f < 0 ? -f : f) * 1e-11 + aq * 1e-8;
    if (g > 0.5 - tie && g < 0.5 + tie) { S[2] = slowDiv(a, b); return; }
    const rf = Math.round(f);
    if (ph < 4503599627370496) {
        // The rounded integer fits a double: one correctly rounded division finishes it.
        const r = (fl + rf) / 1e20;
        S[2] = q < 0 ? -r : r;
        return;
    }
    const c = ts + (rf - f) / 1e20;
    const w = aq * 1e-26;
    const t1 = aq + (c + w);
    if (t1 !== aq + (c - w)) { S[2] = slowDiv(a, b); return; }
    S[2] = q < 0 ? -t1 : t1;
}
return { addS, subS, mulS, divS };
`;
export const { addS, subS, mulS, divS } = new Function('env', KERNEL_SOURCE)({
    F, U, HI, LO, S, SPLIT, MAXI, P10, P10H, P10L, I10, TEN, E20H, E20L, carefulSigned, slowAdd, slowMul, slowDiv,
});

/** a + b as Entry's calc_basic PLUS gives it for two numbers (NaN counts as 0, as getNumberValue does). */
export function add(a, b) { S[0] = a; S[1] = b; addS(); return S[2]; }
export function sub(a, b) { S[0] = a; S[1] = b; subS(); return S[2]; }
export function mul(a, b) { S[0] = a; S[1] = b; mulS(); return S[2]; }
export function div(a, b) { S[0] = a; S[1] = b; divS(); return S[2]; }

/** The fractional part block ("unnatural"). */
export function frac(v) {
    let r = sub(v, Math.floor(v));
    if (v < 0 && r !== 0) r = 1 - r;
    return r;
}

/* ----------------------------------------------------------------------- change_variable --- */

const NUMBER_RE = /^-?\d+\.?\d*(?:[eE][+-]?\d+)?$/;
/** Entry.Utils.isNumber */
export function isNumber(v) {
    return typeof v === 'number' || (typeof v === 'string' && NUMBER_RE.test(v));
}

/** Decimals of a short number (shortest form has them, no exponent form), or -1 when unsure. */
function shortDecimals(x) {
    if (x === Math.floor(x)) return x <= 1e15 && x >= -1e15 ? 0 : -1;
    const ax = x < 0 ? -x : x;
    if (ax < 1e-6 || ax >= 1e9) return -1;
    for (let d = 1; d <= 6; d++) {
        const r = Math.round(x * P10[d]);
        if (r / P10[d] === x) return d;
    }
    return -1;
}

function floatPoint(v) {
    const n = String(v);
    const idx = n.indexOf('.');
    return idx === -1 ? 0 : n.length - (idx + 1);
}

/**
 * The value a variable holds after "change variable by v" in Entry: a text made by toFixed, or the
 * concatenation when either side is not a number. A text that is exactly String(number) is given
 * back as that number: no block can tell the two apart, and numbers stay fast.
 */
export function chg(cur, v) {
    if (typeof cur === 'number' && typeof v === 'number') {
        const dc = shortDecimals(cur);
        const dv = dc < 0 ? -1 : shortDecimals(v);
        if (dv >= 0) {
            const d = dc > dv ? dc : dv;
            const sum = Math.round(cur * P10[dc]) * P10[d - dc] + Math.round(v * P10[dv]) * P10[d - dv];
            if (sum < 1e15 && sum > -1e15) {
                if (d === 0) return sum;
                const r = sum / P10[d];
                return sum % 10 !== 0 ? r : r.toFixed(d);
            }
        }
    } else {
        if (v === false) throw new Error('Type is not correct');
        if (!isNumber(v) || !isNumber(cur)) return `${cur}${v}`;
    }
    // Entry.parseNumber keeps a text that starts with 0 as the text, so bignumber reads its digits.
    const pv = typeof v === 'string' && v[0] !== '0' ? Number(v) : v;
    const pc = typeof cur === 'string' && cur[0] !== '0' ? Number(cur) : cur;
    const fixed = Math.min(Math.max(floatPoint(pv), floatPoint(cur)), 20);
    let sum;
    if (typeof pv === 'number' && typeof pc === 'number') {
        // bignumber keeps NaN and Infinity as they are here (no "|| 0" in this block).
        sum = pv - pv === 0 && pc - pc === 0 ? add(pv, pc) : pv + pc;
    } else sum = slowAddAny(pv, pc);
    const text = sum.toFixed(fixed);
    return sum - sum === 0 && String(sum) === text ? sum : text;
}
function slowAddAny(a, b) {
    // Texts here always are finite decimals; numbers may be NaN or infinite.
    if (typeof a === 'number' && !(a - a === 0)) return a + Number(b);
    if (typeof b === 'number' && !(b - b === 0)) return Number(a) + b;
    return slowAdd(typeof a === 'number' ? a || 0 : a, typeof b === 'number' ? b || 0 : b);
}
