/**
 * Text boxes: measuring and painting them the way Entry's stage does (as it draws when "boost mode" is
 * off, which is what the site starts with).
 *
 * Three things are apart: the box (width, height: what the size blocks read and the background fills),
 * the letters (`layoutOf`: where each line is written; what other objects touch), and their ink (the
 * painted pixels: what the mouse is on).
 */

export const FALLBACK_FONTS = '"Nanum Gothic", "NanumGothic", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';

let measureContext = null;
function context() {
    if (!measureContext) {
        const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(4, 4) : document.createElement('canvas');
        measureContext = canvas.getContext('2d');
    }
    return measureContext;
}

export function fontOf(e, scale = 1) {
    const family = /^[\w -]+$/.test(e.fontFamily) ? `"${e.fontFamily}", ` : '';
    return `${e.fontItalic ? 'italic ' : ''}${e.fontBold ? 'bold ' : ''}${e.fontSize * scale}px ${family}${FALLBACK_FONTS}`;
}

/** Lines longer than this are measured and painted without their long runs of blanks (see `pieces`). */
const LONG_LINE = 64;

/**
 * A long line as pieces: [[text, x], ...] and the width of the whole line. Runs of eight or more
 * of one blank character (the empty parts of a picture's row, made of em spaces) are left out and
 * only counted: a blank has the same width wherever it stands, and thousands of them cost as much
 * to shape as visible glyphs do.
 */
const BLANK_RUN = /(\s)\1{7,}/g;
function pieces(ctx, line) {
    const out = [];
    let x = 0;
    let from = 0;
    BLANK_RUN.lastIndex = 0;
    for (let m; (m = BLANK_RUN.exec(line)); ) {
        if (m.index > from) { const part = line.slice(from, m.index); out.push([part, x]); x += ctx.measureText(part).width; }
        x += m[0].length * ctx.measureText(m[1]).width;
        from = m.index + m[0].length;
    }
    if (from === 0) return null; // no long blank run: the line as it is
    if (from < line.length) { const part = line.slice(from); out.push([part, x]); x += ctx.measureText(part).width; }
    return { parts: out, width: x };
}

function longWidth(ctx, line) {
    const p = pieces(ctx, line);
    return p ? p.width : ctx.measureText(line).width;
}

/** Paints one line; a long one piece by piece (see `pieces`), the same pixels for a fraction of the time. */
function paintLine(ctx, line, x, y) {
    const p = line.length > LONG_LINE ? pieces(ctx, line) : null;
    if (!p) { ctx.fillText(line, x, y); return; }
    const align = ctx.textAlign;
    const left = align === 'left' ? x : align === 'right' ? x - p.width : x - p.width / 2;
    ctx.textAlign = 'left';
    for (const [part, dx] of p.parts) ctx.fillText(part, left + dx, y);
    ctx.textAlign = align;
}

/** The fonts whose text Entry puts 10 lower in a box that breaks lines. */
const LOW_FONTS = new Set(['Nanum Gothic Coding', 'SDMapssi']);
/** Where a line begins, in its own widths from the place it is written at, by `textAlign`: in the middle, left, right. */
const BEGINS = [-0.5, 0, -1];
const HARD_BREAK = /\r\n|\r|\n/;

/** Counted up when a font has arrived: what was measured before it does not hold any more. */
let fontEpoch = 0;
export function fontsArrived() {
    fontEpoch++;
    letters.clear();
}

/** Font -> letter -> how wide it is. */
const letters = new Map();
function letterWidths(ctx) {
    let known = letters.get(ctx.font);
    if (!known) letters.set(ctx.font, known = new Map());
    return (ch) => {
        let width = known.get(ch);
        if (width === undefined) known.set(ch, width = ctx.measureText(ch).width);
        return width;
    };
}

/**
 * How high a line is. A text box begins with 20px Nanum Gothic, and Entry sets the height of a line (font size + 2) when it
 * changes the font: a box saved with just that font never gets one (`firstFontStill`), and its lines are 1.2 M high.
 */
function lineHeightOf(ctx, e) {
    if (!e.firstFontStill) return e.fontSize + 2;
    ctx.font = fontOf(e);
    return 1.2 * letterWidths(ctx)('M');
}

/**
 * The lines of a box that breaks them: filled letter by letter, not word by word, and a line that does
 * not fit into the box whole is left out, with all behind it.
 */
function brokenLines(ctx, e, lineHeight) {
    const limit = e.width;
    const letter = letterWidths(ctx);
    const lines = [];
    let widest = 0;
    const full = () => (lines.length + 1) * lineHeight > e.height;
    const add = (line, width) => { lines.push(line); if (width > widest) widest = width; };
    // A picture written as text has hundreds of long lines and many of them are the same (blank) line.
    let seen = null;
    for (const line of String(e.text).split(HARD_BREAK)) {
        let width;
        if (line.length > LONG_LINE) {
            seen ??= new Map();
            width = seen.get(line);
            if (width === undefined) seen.set(line, width = longWidth(ctx, line));
        } else width = ctx.measureText(line).width;
        let part = line;
        if (width > limit) {
            let from = 0;
            width = letter(line[0]);
            let i = 1;
            for (; i < line.length && !full(); i++) {
                const w = letter(line[i]);
                if (width + w > limit) { add(line.slice(from, i), width); from = i; width = w; } else width += w;
            }
            part = line.slice(from, i);
        }
        if (full()) break;
        add(part, width);
    }
    return { lines, widest };
}

/** The middle of the first line in a box that breaks lines, from the middle of the box: Entry moves it only when it is more than 10 away. */
function firstLine(ctx, e) {
    const made = e.firstFont ?? e; // (worked out when the box is made; another font later leaves it where it is)
    ctx.font = fontOf(made);
    const line = 1.2 * letterWidths(ctx)('M');
    const want = line / 2 - e.height / 2 + 5;
    if (made.moved) return want + 5;
    const start = made.fontFamily === 'Nanum Gothic Coding' ? (line - made.fontSize - 2) / 2 + 10 : 0;
    if (Math.abs(want - start) <= 10) return start;
    return LOW_FONTS.has(made.fontFamily) ? want + 10 : want;
}

/** To be called before the font of a box changes while the work runs (see `firstLine`). */
export function keepFirstFont(e) {
    if (e.lineBreak && !e.firstFont) e.firstFont = { fontFamily: e.fontFamily, fontBold: e.fontBold, fontItalic: e.fontItalic, fontSize: e.fontSize, moved: false };
}

const layouts = new WeakMap();
/**
 * How the letters of a text box (or of a stamp of one) lie, in stage units from the entity's position, y down:
 * { lines, widest: of the lines, lineHeight, x: where a line is written (`textAlign` says which way it goes from there),
 * y: the middle of the first line }. Without line breaks the first line is in the middle of the box and the others hang below it.
 */
export function layoutOf(e) {
    let at = layouts.get(e);
    if (at && at.version === e.textVersion && at.epoch === fontEpoch && at.w === e.width && at.h === e.height) return at;
    const ctx = context();
    const lineHeight = lineHeightOf(ctx, e);
    if (e.lineBreak) {
        const y = firstLine(ctx, e);
        ctx.font = fontOf(e);
        at = { ...brokenLines(ctx, e, lineHeight), lineHeight, x: e.textAlign === 1 ? -e.width / 2 : e.textAlign === 2 ? e.width / 2 : 0, y };
    } else {
        ctx.font = fontOf(e);
        const lines = String(e.text).split(HARD_BREAK);
        let widest = 0;
        for (const line of lines) widest = Math.max(widest, line.length > LONG_LINE ? longWidth(ctx, line) : ctx.measureText(line).width);
        at = { lines, widest, lineHeight, x: 0, y: 0 };
    }
    at.version = e.textVersion;
    at.epoch = fontEpoch;
    at.w = e.width;
    at.h = e.height;
    layouts.set(e, at);
    return at;
}

/**
 * Sets the size of a text box that does not break lines (the runtime's `host.measureText`). Its width follows the text,
 * and Entry measures all of it in one piece, so several lines make it as wide as they are one behind the other; its
 * height is the one the work was saved with, however many lines are written, until the font changes (`font`).
 */
export function measureTextBox(e, font = false) {
    if (e.type !== 'textBox') return;
    if (e.lineBreak) {
        if (font && e.firstFont && e.fontFamily === 'Nanum Gothic Coding') e.firstFont = { fontFamily: e.fontFamily, fontBold: e.fontBold, fontItalic: e.fontItalic, fontSize: e.fontSize, moved: true };
        return;
    }
    const ctx = context();
    ctx.font = fontOf(e);
    const text = String(e.text);
    e.width = text.length > LONG_LINE ? longWidth(ctx, text) : ctx.measureText(text).width;
    if (font || !(e.height > 0)) e.height = (e.fontSize + 2) * text.split(HARD_BREAK).length;
}

/** The left and upper edge of the box (what the background fills), from the entity's position, y down. */
export function boxCorner(e) {
    return [e.lineBreak || e.textAlign === 0 ? -e.width / 2 : e.textAlign === 1 ? 0 : -e.width, -e.height / 2];
}

/** What another object touches: not the box but the letters, line by line: [left, top, right, bottom] (y down), or null when nothing is written. */
export function textBounds(e) {
    if (e.text === '') return null;
    const { lines, widest, lineHeight, x, y } = layoutOf(e);
    const left = x + widest * BEGINS[e.textAlign];
    const top = y - 0.4 * lineHeight;
    return [left, top, left + widest, top + lines.length * lineHeight];
}

/** Writes the lines from `from` to before `to`; the context's transform has the entity's position as its origin. */
function paintLines(ctx, e, { lines, lineHeight, x, y }, from, to) {
    ctx.font = fontOf(e);
    ctx.fillStyle = e.colour || '#000000';
    ctx.textBaseline = 'middle';
    ctx.textAlign = e.textAlign === 1 ? 'left' : e.textAlign === 2 ? 'right' : 'center';
    for (let i = from; i < to; i++) {
        const at = y + i * lineHeight;
        paintLine(ctx, lines[i], x, at);
        if (e.underLine || e.strike) {
            const long = ctx.measureText(lines[i]).width;
            const start = x + long * BEGINS[e.textAlign];
            if (e.underLine) ctx.fillRect(start, at + lineHeight * 0.4 - 0.5, long, 1);
            if (e.strike) ctx.fillRect(start, at - 0.5, long, 1);
        }
    }
}

/**
 * Paints the letters of a text box into `canvas` at `scale` pixels per stage unit (the background is not among them).
 * The canvas is as large as the lines are, with a little room on every side (letters hang over).
 * Returns { width, height, left, top } in stage units: its size, and its corner from the entity's position (y down).
 */
export function paintTextBox(canvas, e, scale) {
    const layout = layoutOf(e);
    const { lines, widest, lineHeight, x, y } = layout;
    const pad = Math.ceil(e.fontSize * 0.35) + 2;
    const width = Math.max(widest, 1) + pad * 2;
    const height = Math.max(lines.length, 1) * lineHeight + pad * 2;
    const left = x + widest * BEGINS[e.textAlign] - pad;
    const top = y - lineHeight / 2 - pad;
    canvas.width = Math.max(1, Math.ceil(width * scale));
    canvas.height = Math.max(1, Math.ceil(height * scale));
    const ctx = canvas.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
    paintLines(ctx, e, layout, 0, lines.length);
    return { width, height, left, top };
}

/** How large the painted letters are at most, for the canvas they go into. */
export function paintedSize(e) {
    const { lines, widest, lineHeight } = layoutOf(e);
    return Math.max(widest, lines.length * lineHeight) + e.fontSize + 8;
}

let inkContext = null;
/**
 * Whether something of a text box is drawn at a point of the stage (y up, as the mouse has it). The mouse is on a text box
 * without a background only where a letter is: between them it is on what lies behind. Entry draws the one pixel of its
 * stage (4/3 of them to a unit) that begins at the mouse and looks whether anything is in it, and so does this.
 */
export function inkAt(e, x, y) {
    if (!e.scaleX || !e.scaleY) return false;
    if (!inkContext) {
        const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
        canvas.width = canvas.height = 1;
        inkContext = canvas.getContext('2d', { willReadFrequently: true });
    }
    const ctx = inkContext;
    const turned = (e.rotation * Math.PI) / 180;
    const cos = Math.cos(turned);
    const sin = Math.sin(turned);
    const k = 4 / 3;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, 1, 1);
    ctx.globalAlpha = e.alpha;
    ctx.setTransform(cos * e.scaleX * k, sin * e.scaleX * k, -sin * e.scaleY * k, cos * e.scaleY * k, (e.x - x) * k, (y - e.y) * k);
    if (String(e.bgColor)[0] === '#') {
        ctx.fillStyle = e.bgColor;
        ctx.fillRect(...boxCorner(e), e.width, e.height);
        if (ctx.getImageData(0, 0, 1, 1).data[3] > 1) return true;
    }
    if (e.text === '') return false;
    // only the lines around the point: a picture written as text has hundreds
    const layout = layoutOf(e);
    const near = Math.floor((((x - e.x) * -sin + (e.y - y) * cos) / e.scaleY - layout.y) / layout.lineHeight);
    paintLines(ctx, e, layout, Math.max(near - 1, 0), Math.min(near + 3, layout.lines.length));
    return ctx.getImageData(0, 0, 1, 1).data[3] > 1;
}
