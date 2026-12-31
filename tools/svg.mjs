// Pictures written as SVG. The browser that takes the pictures of the check draws them, twice as fine as the stage;
// what was drawn once is kept in out/.cache. Part of the Entry AI kit. Made by spyoham.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './credit.mjs';
import { colour } from './colour.mjs';
import { openBrowser } from './browser.mjs';

/** pixels of a picture for one stage unit. Entry's stage has 640 pixels for 480 units; other players have more */
export const DENSITY = 2;
const VERSION = 1;          // another one: everything is drawn anew
export const FONT = "'Nanum Gothic','Malgun Gothic','Apple SD Gothic Neo','Noto Sans KR','Noto Sans CJK KR',sans-serif";

/** a colour of work.mjs as SVG wants it */
export const css = (c) => { const [r, g, b, a] = colour(c).map(Math.round); return a === 255 ? '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('') : `rgba(${r},${g},${b},${(a / 255).toFixed(3)})`; };
export const safe = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// what every picture may use without saying it first
const DEFS = `<defs>
<filter id="shadow" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="2" stdDeviation="1.6" flood-color="#000" flood-opacity=".38"/></filter>
<filter id="glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<filter id="blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3"/></filter>
<radialGradient id="ball" cx=".35" cy=".28" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".65"/><stop offset=".35" stop-color="#fff" stop-opacity=".12"/><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".38"/></radialGradient>
<linearGradient id="top" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></linearGradient>
</defs>`;

/** w, h: the size on the stage. markup: what goes between <svg> and </svg> (a whole <svg> is fine too). fit: as large as what is in it, with this edge */
export function svgPicture(w, h, markup, { name = 'svg', fit = null } = {}) {
    let inner = String(markup).trim();
    let box = fit === null ? `0 0 ${w} ${h}` : '0 0 10 10';
    const whole = inner.match(/^(?:<\?xml[^>]*>\s*)?<svg\b([^>]*)>([\s\S]*)<\/svg>\s*$/);
    if (whole) { inner = whole[2]; box = whole[1].match(/viewBox\s*=\s*["']([^"']+)["']/i)?.[1] ?? box; }
    if (!(w > 0 && h > 0) && fit === null) throw new Error("pic.svg(너비, 높이, `<circle …/> …`, { name }) 처럼 씁니다");
    return { name, w, h, fit, svg: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w || 10}" height="${h || 10}" viewBox="${box}" font-family="${FONT}" stroke-linejoin="round" stroke-linecap="round">${DEFS}${inner}</svg>` };
}

/** a picture inside another drawing: at (x, y), w x h large. '' for one that is no SVG with a size of its own */
export const inlay = (p, x, y, w, h, more = '') => (p?.svg && p.fit === null ? p.svg.replace(/^<svg\b([^>]*?) width="[^"]*" height="[^"]*"/, (_, a) => `<svg${a} x="${x}" y="${y}" width="${w}" height="${h}" ${more}`) : '');

const keep = path.join(ROOT, 'out', '.cache', 'svg');
const fileOf = (p) => path.join(keep, crypto.createHash('sha1').update(`${VERSION} ${DENSITY} ${p.w} ${p.h} ${p.fit} ${p.svg}`).digest('hex') + '.png');

/** pictures: those of a work. Every one with .svg gets .buf, and .w .h in pixels. -> things to tell. Throws when there is no browser. */
export async function drawSvgs(pictures) {
    const told = [];
    const all = [...new Set(pictures.filter((p) => p?.svg && !p.buf))];
    const missing = new Map();
    for (const p of all) if (!fs.existsSync(fileOf(p))) missing.set(fileOf(p), p);
    if (missing.size) {
        const { browser, why } = await openBrowser();
        if (!browser) throw new Error(`pic.svg, pic.text, button … 은 브라우저가 그립니다: ${why}`);
        const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
        try {
            await page.setContent('<!doctype html><meta charset="utf-8"><body style="margin:0"><div id="here"></div>');
            const list = [...missing.values()];
            fs.mkdirSync(keep, { recursive: true });
            for (let i = 0; i < list.length; i += 24) {
                const part = list.slice(i, i + 24);
                const drawn = await page.evaluate(draw, { list: part.map(({ svg, w, h, fit }) => ({ svg, w, h, fit })), density: DENSITY });
                drawn.forEach((r, k) => {
                    if (r.wrong) told.push(`그림 '${part[k].name}': SVG 를 잘못 적었습니다 (${r.wrong})${r.png ? '. 고쳐서 그렸지만 그림을 확인합니다' : ''}`);
                    if (!r.png) throw new Error(told.at(-1) ?? `그림 '${part[k].name}' 을 그리지 못했습니다`);
                    if (r.empty) told.push(`그림 '${part[k].name}': 아무것도 보이지 않는 SVG 입니다`);
                    fs.writeFileSync(fileOf(part[k]), Buffer.from(r.png.split(',')[1], 'base64'));
                });
            }
        } finally { page.close().catch(() => {}); }      // (the browser stays for the rest of the tool: letGo() at its end)
    }
    for (const p of all) {
        p.buf = fs.readFileSync(fileOf(p));
        p.w = p.buf.readUInt32BE(16);
        p.h = p.buf.readUInt32BE(20);
        p.density = DENSITY;
    }
    return told;
}

/** in the page */
async function draw({ list, density }) {
    const here = document.getElementById('here');
    const out = [];
    for (const { svg, w, h, fit } of list) {
        const wrong = new DOMParser().parseFromString(svg, 'image/svg+xml').querySelector('parsererror')?.textContent.replace(/\s+/g, ' ').replace(/^.*?error on line \d+ at column \d+: /, '').replace(/Below is a rendering.*$/, '').trim().slice(0, 140) ?? null;
        here.innerHTML = svg;
        const root = here.firstElementChild;
        let wide = w, high = h;
        // texts that must not be wider than this
        for (const t of root.querySelectorAll('text[data-fit]')) {
            const most = Number(t.getAttribute('data-fit')), is = t.getComputedTextLength();
            if (is > most) t.setAttribute('font-size', (parseFloat(getComputedStyle(t).fontSize) * most) / is);
        }
        if (fit !== null) {
            const b = root.querySelector('g').getBBox();
            wide = Math.ceil(b.width + fit * 2);
            high = Math.ceil(b.height + fit * 2);
            root.setAttribute('viewBox', `${b.x - fit} ${b.y - fit} ${wide} ${high}`);
        }
        const W = Math.max(1, Math.round(wide * density)), H = Math.max(1, Math.round(high * density));
        root.setAttribute('width', W);
        root.setAttribute('height', H);
        const image = new Image();
        image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(root));
        try { await image.decode(); } catch { out.push({ wrong: wrong ?? '그릴 수 없음' }); continue; }
        const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
        const cx = canvas.getContext('2d', { willReadFrequently: true });
        cx.drawImage(image, 0, 0, W, H);
        const { data } = cx.getImageData(0, 0, W, H);
        let empty = true;
        for (let i = 3; i < data.length && empty; i += 4) if (data[i] > 8) empty = false;
        out.push({ png: canvas.toDataURL('image/png'), wrong, empty });
    }
    return out;
}
