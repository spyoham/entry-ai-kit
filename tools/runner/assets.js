/**
 * Pictures and sounds of a work, made ready for the renderer, the collision test and the audio.
 *
 * `resolve(asset, kind)` gives the bytes of one picture or sound: a Blob, or null when it cannot
 * be found. Where they come from (an .ent archive, the site) is the caller's business.
 */

const MASK_LIMIT = 512 * 512;

function canvasOf(width, height) {
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
}

function imageFromBlob(blob) {
    return new Promise((ok, fail) => {
        const url = URL.createObjectURL(blob);
        const image = new Image();
        image.onload = () => { URL.revokeObjectURL(url); ok(image); };
        image.onerror = () => { URL.revokeObjectURL(url); fail(new Error('그림을 읽지 못했습니다')); };
        image.src = url;
    });
}

/**
 * Whether these bytes are a vector picture. The bytes decide, not what the work says of the picture:
 * the site keeps a PNG beside every vector picture and hands that out, as Entry's own player asks.
 */
function isSvg(blob, head) {
    if (/svg/.test(blob.type)) return true;
    return /^\uFEFF?\s*(<\?xml|<svg|<!DOCTYPE\s+svg|<!--)/i.test(head);
}

/** Decodes one picture: sets source (for the texture), mask (alpha, for collisions) and its size. */
async function decodePicture(picture, blob) {
    const head = await blob.slice(0, 256).text().catch(() => '');
    let source;
    let naturalW;
    let naturalH;
    const vector = async () => {
        const typed = /svg/.test(blob.type) ? blob : new Blob([blob], { type: 'image/svg+xml' });
        const image = await imageFromBlob(typed);
        naturalW = picture.width || image.naturalWidth || image.width || 100;
        naturalH = picture.height || image.naturalHeight || image.height || 100;
        // vector pictures are rasterised finer than they are, so that they stay sharp enlarged
        const fine = Math.min(4, Math.max(1, 2048 / Math.max(naturalW, naturalH)));
        const canvas = canvasOf(Math.max(1, Math.round(naturalW * fine)), Math.max(1, Math.round(naturalH * fine)));
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        source = canvas;
    };
    const raster = async () => {
        try {
            source = await createImageBitmap(blob, { premultiplyAlpha: 'premultiply' });
        } catch {
            const image = await imageFromBlob(blob);
            const canvas = canvasOf(image.naturalWidth || 1, image.naturalHeight || 1);
            canvas.getContext('2d').drawImage(image, 0, 0);
            source = canvas;
        }
        naturalW = source.width;
        naturalH = source.height;
    };
    if (isSvg(blob, head)) await vector();
    else {
        try { await raster(); } catch (err) {
            // bytes that are no picture a browser reads, of a picture the work calls a vector one: one more try as that
            if (picture.imageType !== 'svg') throw err;
            await vector();
        }
    }
    if (!picture.width) picture.width = naturalW;
    if (!picture.height) picture.height = naturalH;
    picture.source = source;
    picture.tex = null;

    let mw = Math.max(1, Math.round(picture.width));
    let mh = Math.max(1, Math.round(picture.height));
    if (mw * mh > MASK_LIMIT) {
        const k = Math.sqrt(MASK_LIMIT / (mw * mh));
        mw = Math.max(1, Math.round(mw * k));
        mh = Math.max(1, Math.round(mh * k));
    }
    const canvas = canvasOf(mw, mh);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(source, 0, 0, mw, mh);
    const rgba = ctx.getImageData(0, 0, mw, mh).data;
    const data = new Uint8Array(mw * mh);
    let solid = true;
    for (let i = 0; i < data.length; i++) {
        const a = rgba[4 * i + 3];
        data[i] = a;
        if (a < 255) solid = false;
    }
    picture.mask = solid ? null : { w: mw, h: mh, data };
}

/**
 * @param model    the loaded model (its pictures and sounds are filled in place)
 * @param resolve  (asset, 'image' | 'sound') => Promise<Blob | null>
 * @param opts     { audio, onProgress(done, total), concurrency }
 * @returns { missing: [{ kind: 'image' | 'sound', name, why }] }  why: '' when there were no bytes, else what went wrong reading them
 */
export async function loadAssets(model, resolve, opts = {}) {
    const jobs = [];
    const missing = [];
    const seen = new Map();
    const key = (asset) => asset.filename || asset.fileurl || asset.id;
    for (const target of model.targets) {
        for (const picture of target.pictures) {
            const k = `i:${key(picture)}:${picture.width}x${picture.height}`;
            const first = seen.get(k);
            if (first) { jobs.push({ copy: picture, from: first }); continue; }
            seen.set(k, picture);
            jobs.push({ picture });
        }
        for (const sound of target.sounds) {
            const k = `s:${key(sound)}`;
            const first = seen.get(k);
            if (first) { jobs.push({ copy: sound, from: first, sound: true }); continue; }
            seen.set(k, sound);
            jobs.push({ sound });
        }
    }
    const work = jobs.filter((j) => !j.copy);
    let done = 0;
    let next = 0;
    const run = async () => {
        while (next < work.length) {
            const job = work[next++];
            const asset = job.picture ?? job.sound;
            const kind = job.picture ? 'image' : 'sound';
            try {
                const blob = await resolve(asset, kind);
                if (!blob) missing.push({ kind, name: asset.name, why: '' });
                else if (job.picture) await decodePicture(asset, blob);
                else if (opts.audio) await opts.audio.load(asset, blob);
            } catch (err) {
                missing.push({ kind, name: asset.name, why: String(err?.message ?? err) });
            }
            done++;
            opts.onProgress?.(done, work.length);
        }
    };
    await Promise.all(Array.from({ length: Math.min(opts.concurrency ?? 8, work.length) }, run));
    for (const job of jobs) {
        if (!job.copy) continue;
        const { copy, from } = job;
        if (job.sound) { copy.buffer = from.buffer; if (!copy.duration) copy.duration = from.duration; }
        else {
            copy.source = from.source;
            copy.mask = from.mask;
            copy.tex = null;
            if (!copy.width) copy.width = from.width;
            if (!copy.height) copy.height = from.height;
        }
    }
    return { missing };
}
