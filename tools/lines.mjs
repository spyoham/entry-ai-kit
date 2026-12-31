// How wide a text is, and where its lines break. Part of the Entry AI kit. Made by spyoham.

/** about how wide a text is (its longest line), rather too wide than too narrow */
export const wide = (text, fontSize) => Math.max(...String(text).split('\n').map((l) => [...l].reduce((w, c) => w + (/[\u1100-\uffff]/.test(c) ? 0.95 : /[A-Z0-9%@&+=]/.test(c) ? 0.66 : c === ' ' ? 0.32 : 0.54), 0))) * fontSize;

/**
 * A text for a box of several lines: Entry fills the lines letter by letter and breaks them within the words. Here they are
 * broken at the spaces, as long as the box is high enough for the lines that makes.
 */
export function atWords(text, width, height, fontSize) {
    const rows = [];
    for (const line of String(text).split('\n')) {
        let row = '';
        for (const word of line.match(/\s*\S+/g) ?? [line]) {
            if (row && wide(row + word, fontSize) > width) { rows.push(row); row = word.trimStart(); } else row += word;
        }
        rows.push(row);
    }
    return rows.length * (fontSize + 2) > height ? String(text) : rows.join('\n');
}
/**
 * What goes over the edge of the stage: '왼쪽으로 5만큼 (x 를 -113 이상으로)', or '' when all of it is inside. edges: left, bottom, right, top;
 * x, y: its place now; more: how much is to stay free at the edge
 */
export function beyond([left, bottom, right, top], x, y, more = 3) {
    const out = [];
    if (left < -240 && right <= 240) out.push([-240 - left, '왼쪽', 'x', x - 240 - left + more, '이상']);
    if (right > 240 && left >= -240) out.push([right - 240, '오른쪽', 'x', x - (right - 240) - more, '이하']);
    if (bottom < -135 && top <= 135) out.push([-135 - bottom, '아래', 'y', y - 135 - bottom + more, '이상']);
    if (top > 135 && bottom >= -135) out.push([top - 135, '위', 'y', y - (top - 135) - more, '이하']);
    return out.filter(([n]) => n > 1.5).map(([n, side, axis, to, way]) => `${side}${side === '위' || side === '아래' ? '로' : '으로'} ${Math.round(n)}만큼 (${axis} 를 ${way === '이상' ? Math.ceil(to) : Math.floor(to)} ${way}${way === '이상' ? '으로' : '로'})`).join(', ');
}
/** the text as it was before atWords broke it */
export const whole = (text, width, height, fontSize) => { const flat = String(text).replaceAll('\n', ' '); return flat !== text && atWords(flat, width, height, fontSize) === text ? flat : text; };
