// A picture of the stage made very small, to tell whether two of them show the same: what the check drew and what the real
// Entry shows (entry.mjs). Part of the Entry AI kit. Made by spyoham.
const W = 64, H = 36;
/** in a browser. image: an address (data:…) -> the colours of 64 x 36 places, as text */
export async function tiny(image) {
    const img = Object.assign(new Image(), { src: image });
    await img.decode();
    // (in steps of a half: every pixel counts)
    let from = img, w = img.naturalWidth, h = img.naturalHeight;
    const to = (a, b) => { const c = document.createElement('canvas'); c.width = a; c.height = b; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(from, 0, 0, a, b); from = c; return g; };
    while (w > W * 2) to(w = Math.round(w / 2), h = Math.round(h / 2));
    const { data } = to(W, H).getImageData(0, 0, W, H);
    let out = '';
    for (let i = 0; i < data.length; i += 4) out += String.fromCharCode(data[i], data[i + 1], data[i + 2]);
    return btoa(out);
}
/** the share of the stage (0 … 1) that looks different in two of them. Letters are drawn a little differently: a place may be out by a little */
export function unlike(a, b) {
    const [p, q] = [a, b].map((t) => atob(t));
    let n = 0;
    for (let i = 0; i < p.length; i += 3) if ([0, 1, 2].reduce((s, k) => s + Math.abs(p.charCodeAt(i + k) - q.charCodeAt(i + k)), 0) > 75) n++;
    return n / (W * H);
}
