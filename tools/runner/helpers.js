/**
 * Value helpers of the compiled code: Entry's conversions and the blocks that are pure functions.
 * One set per running project; `exact` selects Entry's arithmetic (mode 'entry') or plain
 * JavaScript arithmetic (mode 'js') where the two differ.
 */
import * as EXACT from './exact.js';

const NUMERIC_RE = /^-?\d+\.?\d*(?:[eE][+-]?\d+)?$/;
const FLOAT_RE = /\d+\.{1}\d+$/;
const EN_RE = /^[a-zA-Z]+$/;
const KO_RE = /^[ㄱ-ㅎ|ㅏ-ㅣ|가-힣]+$/;

/** Entry.Utils.isNumber */
export function isNumber(v) {
    return typeof v === 'number' || (typeof v === 'string' && NUMERIC_RE.test(v));
}
/**
 * What a variable holds when Entry makes it from a value (Entry.Variable's constructor): a text that
 * reads as a number becomes that number unless it starts with 0, and nothing ("" , false, null)
 * becomes 0. Entry does this to the start value of the project file and again to every variable
 * of an object when a clone gets its own copies.
 */
export function madeValue(v) {
    if (typeof v === 'number') return v;
    if (typeof v === 'string') {
        if (NUMERIC_RE.test(v)) return v.charCodeAt(0) === 48 ? v : Number(v);
        return v === '' ? 0 : v;
    }
    return v === true ? true : v === undefined || v === null || v === false ? 0 : v;
}
/** The number a text stands for when storing it as a number changes nothing a block can see. */
export function canonical(v) {
    if (typeof v === 'string' && NUMERIC_RE.test(v)) {
        const n = Number(v);
        if (n - n === 0 && String(n) === v) return n;
    }
    return v;
}

const SQRT3 = Math.sqrt(3);
function trigTable(entries) {
    const t = new Float64Array(361).fill(NaN);
    for (const [deg, value] of entries) t[deg] = value;
    return t;
}
const S2 = Math.SQRT2 / 2;
const S3 = SQRT3 / 2;
const SIN = trigTable([[0, 0], [30, 0.5], [45, S2], [60, S3], [90, 1], [120, S3], [135, S2], [150, 0.5], [180, 0],
    [210, -0.5], [225, -S2], [240, -S3], [270, -1], [300, -S3], [315, -S2], [330, -0.5], [360, 0]]);
const COS = trigTable([[0, 1], [30, S3], [45, S2], [60, 0.5], [90, 0], [120, -0.5], [135, -S2], [150, -S3], [180, -1],
    [210, -S3], [225, -S2], [240, -0.5], [270, 0], [300, 0.5], [315, S2], [330, S3], [360, 1]]);
const TAN = trigTable([[0, 0], [30, SQRT3 / 3], [45, 1], [60, SQRT3], [90, Infinity], [120, -SQRT3], [135, -1],
    [150, -SQRT3 / 3], [180, 0], [210, SQRT3 / 3], [225, 1], [240, SQRT3], [270, -Infinity], [300, -SQRT3],
    [315, -1], [330, -SQRT3 / 3], [360, 0]]);
/** The same tables for the WebAssembly code (wasm.js); a NaN stands for an angle that has no value of its own. */
export const TRIG_TABLES = [SIN, COS, TAN];
function trig(table, fn) {
    return (deg) => {
        const a = deg % 360;
        if ((a | 0) === a && a >= 0) {
            const t = table[a];
            if (t === t) return t;
        }
        return fn((a * Math.PI) / 180);
    };
}

const factorialMemo = new Map();
function factorial(n) {
    // Entry.factorial (memoized, recursive). A value that never reaches 0 or 1 overflows the stack there.
    if (n === 0 || n == 1) return 1;
    const hit = factorialMemo.get(n);
    if (hit !== undefined) return hit;
    if (!(n > 0) || n !== Math.floor(n) || n > 5000) throw new RangeError('Maximum call stack size exceeded');
    let r = 1;
    for (let i = 2; i <= n; i++) {
        r *= i;
        if (!factorialMemo.has(i)) factorialMemo.set(i, r);
    }
    return r;
}

export function hex2rgb(text) {
    // "#rrggbb", the form a work that draws every frame writes thousands of times: read without a pattern
    if (typeof text === 'string' && text.length === 7 && text.charCodeAt(0) === 35) {
        let v = 0;
        for (let i = 1; i < 7; i++) {
            const c = text.charCodeAt(i);
            let d;
            if (c >= 48 && c <= 57) d = c - 48;
            else {
                const lower = c | 32;
                if (lower < 97 || lower > 102) { v = -1; break; }
                d = lower - 87;
            }
            v = v * 16 + d;
        }
        if (v >= 0) return { r: v >> 16, g: (v >> 8) & 255, b: v & 255 };
    }
    return hex2rgbSlow(text);
}
function hex2rgbSlow(text) {
    const s = String(text);
    let hex = s[0] === '#' ? s : `#${s}`;
    if (hex.length === 4) hex = `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
    if (!/^#[0-9a-f]{6}?$/i.test(hex)) hex = '#000000';
    const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return m ? { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16) } : { r: 0, g: 0, b: 0 };
}

export function makeHelpers({ exact = true, random = Math.random, X = EXACT, today = () => new Date(), strict = true } = {}) {
    // (kit) strict: a list block that misses the list stops the work, as it does in Entry itself
    const miss = (message, list, index, does) => { if (strict) throw Object.assign(new Error(message), { list, index, does }); };
    const lmiss = (L, i) => { miss('can not insert value to array', L, i, '를 읽음'); return 0; };
    const num = exact
        ? (v) => (typeof v === 'number' ? v || 0 : parseFloat(v) || 0)
        : (v) => (typeof v === 'number' ? v : parseFloat(v) || 0);
    const bool = (v) => {
        if (v === true) return true;
        if (v === false || v === undefined) return false;
        const n = Number(v);
        return n !== n ? true : n !== 0;
    };
    const cv = (v) => {
        if (typeof v === 'string' && v.length) {
            const n = Number(v);
            return n !== n ? v : n;
        }
        return v;
    };
    const getNumber = (v) => parseFloat(v) || 0;
    const plusA = (a, b) => {
        // a number goes through parseFloat in Entry, which only changes NaN (and -0) to 0
        const l = typeof a === 'number' ? a || 0 : isNumber(a) ? getNumber(a) : a;
        const r = typeof b === 'number' ? b || 0 : isNumber(b) ? getNumber(b) : b;
        return typeof l === 'number' && typeof r === 'number' ? X.add(l, r) : l + r;
    };
    const plusB = (a, b) => {
        const l = typeof a === 'number' ? a : isNumber(a) ? getNumber(a) : a;
        const r = typeof b === 'number' ? b : isNumber(b) ? getNumber(b) : b;
        return l + r;
    };
    const chgB = (cur, v) => {
        if (typeof cur === 'number' && typeof v === 'number') return cur + v;
        if (v === false) throw new Error('Type is not correct');
        if (!isNumber(v) || !isNumber(cur)) return `${cur}${v}`;
        return Number(cur) + Number(v);
    };
    /** getBooleanValue as the value it is (the old and/or blocks hand it on): false, true or a number */
    const bval = (v) => {
        if (v === undefined || v === null) return false;
        const n = Number(v);
        return n !== n ? true : n;
    };
    const slide = (v, min, max) => {
        const n = Number(v);
        return n < min ? min : n > max ? max : n;
    };

    /* lists (plain arrays of values, indexes from 1) */
    const realIndex = (L, i) => {
        if (typeof i === 'number') return i;
        if (typeof i === 'string') {
            if (NUMERIC_RE.test(i)) return Number(i);
            if (i === 'FIRST') return 1;
            if (i === 'LAST') return L.length;
            if (i === 'RANDOM') return Math.floor(random() * L.length) + 1;
        }
        return NaN;
    };
    const lget = (L, i) => {
        const v = L[realIndex(L, i) - 1];
        return v === undefined ? lmiss(L, i) : v;
    };
    const lset = (L, i, v) => {
        const k = realIndex(L, i);
        if ((k | 0) === k && k > 0 && k <= L.length) L[k - 1] = v;
        else miss('can not insert value to array', L, i, '를 바꿈');
    };
    const lins = (L, i, v) => {
        const k = realIndex(L, i);
        if (k !== k || k == 0 || k > L.length + 1) return miss('can not insert value to array', L, i, '에 넣음');
        if (k === L.length + 1) L.push(v);
        else L.splice(k - 1, 0, v);
    };
    const lrem = (L, i) => {
        const k = realIndex(L, i);
        if (k !== k || k > L.length) return miss('can not remove value from array', L, i, '를 지움');
        if (k === L.length) L.pop();
        else L.splice(k - 1, 1);
    };
    const lhas = (L, s) => {
        const n = canonical(s);
        if (typeof n === 'number') {
            for (let i = 0; i < L.length; i++) {
                const item = L[i];
                if (item === n || (typeof item !== 'number' && String(item) === s)) return true;
            }
            return false;
        }
        for (let i = 0; i < L.length; i++) {
            const item = L[i];
            if (item === s || (typeof item !== 'string' && String(item) === s)) return true;
        }
        return false;
    };

    const randInt = (a, b) => {
        const lo = a < b ? a : b;
        const hi = a < b ? b : a;
        return Math.floor(random() * (hi - lo + 1) + lo);
    };
    const randomOf = (keepText) => (a, b) => {
        const lo = Math.min(a, b);
        const hi = Math.max(a, b);
        if (FLOAT_RE.test(a) || FLOAT_RE.test(b)) {
            const fixed = (random() * (hi - lo) + lo).toFixed(2);
            return keepText ? canonical(fixed) : Number(fixed);
        }
        return Math.floor(random() * (hi - lo + 1) + lo);
    };

    return {
        num, bool, bval, land: (a, b) => a && b, lor: (a, b) => a || b, cv, plusA, plusB, chgA: X.chg, chgB, slide,
        subA: X.sub, mulA: X.mul, divA: X.div, addA: X.add,
        lget, lset, lins, lrem, lhas, lmiss, lidx: realIndex,
        randInt, rand: randomOf(true), randB: randomOf(false),
        sin: trig(SIN, Math.sin), cos: trig(COS, Math.cos), tan: trig(TAN, Math.tan),
        fracA: X.frac,
        fracB: (v) => {
            const r = v - Math.floor(v);
            return v < 0 && r !== 0 ? 1 - r : r;
        },
        factorial,
        isType: (s, type) => (type === 'number' ? isNumber(s) : type === 'en' ? EN_RE.test(s) : type === 'ko' ? KO_RE.test(s) : false),
        date: (part) => {
            const d = today();
            switch (part) {
                case 'YEAR': return d.getFullYear();
                case 'MONTH': return d.getMonth() + 1;
                case 'DAY': return d.getDate();
                case 'HOUR': return d.getHours();
                case 'MINUTE': return d.getMinutes();
                case 'DAY_OF_WEEK': return d.getDay();
                default: return d.getSeconds();
            }
        },
        reverse: (s) => s.split('').reverse().join(''),
        charAt: (s, i) => {
            const ch = s[i - 1];
            if (ch === undefined) miss(`charAt: 글자 범위 밖 ("${s.length > 20 ? s.slice(0, 20) + '…' : s}"의 ${i}번째)`);
            return ch === undefined ? '' : ch;
        },
        substring: (s, a, b) => {
            if (!(a >= 1 && a <= s.length && b >= 1 && b <= s.length)) miss(`substr: 글자 범위 밖 ("${s.length > 20 ? s.slice(0, 20) + '…' : s}"의 ${a}~${b}번째)`);
            return s.substring(Math.min(a, b) - 1, Math.max(a, b));
        },
        changeCase: (s, how) => (how === 'toUpperCase' ? s.toUpperCase() : s.toLowerCase()),
        rgbToHex: (r, g, b) => `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`,
        hexToRgb: (hex, channel) => {
            const v = hex2rgb(hex)[channel];
            return v === undefined ? 0 : v;
        },
        isNumber,
    };
}
