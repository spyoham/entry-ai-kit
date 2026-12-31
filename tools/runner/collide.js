/**
 * Collision between entities, the walls and the pointer.
 *
 * Entry compares the two shapes pixel by pixel inside the overlap of their bounding boxes and
 * counts a hit where both are more opaque than a threshold. Here the overlap is sampled once per
 * stage pixel and each sample is looked up in the pictures' alpha masks (a picture without a mask,
 * a text box and a wall are solid rectangles).
 *
 * Coordinates are the stage's with y pointing down (so y = -entity.y).
 */

const M = new Float64Array(12); // two inverse transforms
const BOX = new Float64Array(8);

/**
 * What others touch of a text box, from its position (y down): [left, top, right, bottom], or null when nothing is written.
 * That is where its letters are (`host.textBounds`, text.js); without somebody who knows letters, or as tessvm has it, the box.
 */
function textRect(e) {
    const vm = e.target.vm;
    if (vm.host.textBounds && !vm.tessvm) return vm.host.textBounds(e);
    const left = e.lineBreak || e.textAlign === 0 ? -e.width / 2 : e.textAlign === 1 ? 0 : -e.width;
    return [left, -e.height / 2, left + e.width, e.height / 2];
}

/** Bounding box of an entity on the stage: [minX, minY, maxX, maxY] written at `at` (the wrong way round, so that nothing overlaps it, when there is nothing). */
export function boundsOf(e, out = BOX, at = 0) {
    const r = (e.rotation * Math.PI) / 180;
    const cos = Math.cos(r);
    const sin = Math.sin(r);
    let x0 = -e.regX;
    let y0 = -e.regY;
    let x1 = e.width - e.regX;
    let y1 = e.height - e.regY;
    if (e.type === 'textBox') {
        const rect = textRect(e);
        if (rect === null) {
            out[at] = out[at + 1] = Infinity;
            out[at + 2] = out[at + 3] = -Infinity;
            return out;
        }
        [x0, y0, x1, y1] = rect;
    }
    const a = cos * e.scaleX;
    const b = sin * e.scaleX;
    const c = -sin * e.scaleY;
    const d = cos * e.scaleY;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let k = 0; k < 4; k++) {
        const px = k & 1 ? x1 : x0;
        const py = k & 2 ? y1 : y0;
        const x = e.x + a * px + c * py;
        const y = -e.y + b * px + d * py;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
    }
    out[at] = minX;
    out[at + 1] = minY;
    out[at + 2] = maxX;
    out[at + 3] = maxY;
    return out;
}

/** Inverse transform (stage -> picture pixels; of a text box: units from its position) of an entity, six numbers written at `at`. */
function inverseOf(e, at) {
    const r = (e.rotation * Math.PI) / 180;
    const cos = Math.cos(r);
    const sin = Math.sin(r);
    const rx = e.regX; // (0 for a text box)
    const ry = e.regY;
    const sx = e.scaleX || 1e-9;
    const sy = e.scaleY || 1e-9;
    // local = S^-1 R^-1 (p - t) + reg
    M[at] = cos / sx;
    M[at + 1] = sin / sx;
    M[at + 2] = -sin / sy;
    M[at + 3] = cos / sy;
    M[at + 4] = rx - (cos * e.x - sin * e.y) / sx; // uses y down: t = (x, -y)
    M[at + 5] = ry - (-sin * e.x - cos * e.y) / sy;
}

function alphaAt(e, at, x, y) {
    const lx = M[at] * x + M[at + 1] * y + M[at + 4];
    const ly = M[at + 2] * x + M[at + 3] * y + M[at + 5];
    if (lx < 0 || ly < 0 || lx >= e.width || ly >= e.height) return 0;
    const mask = e.picture?.mask;
    if (!mask) return 1;
    const mx = Math.floor((lx / e.width) * mask.w);
    const my = Math.floor((ly / e.height) * mask.h);
    return mask.data[my * mask.w + mx] / 255;
}

function sampleStep(w, h) {
    const area = w * h;
    return area > 40000 ? Math.sqrt(area / 40000) : 1;
}

/** Whether an entity has a pixel more opaque than `threshold` inside a rectangle of the stage. */
export function touchesRect(e, x0, y0, x1, y1, threshold) {
    boundsOf(e, BOX, 0);
    const minX = Math.max(BOX[0], x0);
    const minY = Math.max(BOX[1], y0);
    const maxX = Math.min(BOX[2], x1);
    const maxY = Math.min(BOX[3], y1);
    if (!(minX < maxX && minY < maxY)) return false;
    if (e.type === 'textBox' || !e.picture?.mask) return true;
    inverseOf(e, 0);
    const step = sampleStep(maxX - minX, maxY - minY);
    for (let y = minY + step / 2; y < maxY; y += step) {
        for (let x = minX + step / 2; x < maxX; x += step) {
            if (alphaAt(e, 0, x, y) > threshold) return true;
        }
    }
    return false;
}

const WALLS = {
    wall_up: [-240, -165, 240, -135],
    wall_down: [-240, 135, 240, 165],
    wall_right: [240, -135, 270, 135],
    wall_left: [-270, -135, -240, 135],
};
export function touchesWall(e, which, threshold) {
    if (which === 'wall') {
        return touchesWall(e, 'wall_up', threshold) || touchesWall(e, 'wall_down', threshold) ||
            touchesWall(e, 'wall_left', threshold) || touchesWall(e, 'wall_right', threshold);
    }
    const w = WALLS[which];
    return w ? touchesRect(e, w[0], w[1], w[2], w[3], threshold) : false;
}

/** Bounding boxes only (when one of the two is a text box). In Entry they touch as soon as their edges meet. */
export function boxesOverlap(a, b) {
    boundsOf(a, BOX, 0);
    boundsOf(b, BOX, 4);
    if (!a.target.vm.tessvm) return BOX[0] <= BOX[6] && BOX[4] <= BOX[2] && BOX[1] <= BOX[7] && BOX[5] <= BOX[3];
    return BOX[0] < BOX[6] && BOX[4] < BOX[2] && BOX[1] < BOX[7] && BOX[5] < BOX[3];
}

/** Pixel collision of two sprites. */
export function touchesEntity(a, b, threshold) {
    boundsOf(a, BOX, 0);
    boundsOf(b, BOX, 4);
    const minX = Math.max(BOX[0], BOX[4]);
    const minY = Math.max(BOX[1], BOX[5]);
    const maxX = Math.min(BOX[2], BOX[6]);
    const maxY = Math.min(BOX[3], BOX[7]);
    if (!(minX < maxX && minY < maxY)) return false;
    inverseOf(a, 0);
    inverseOf(b, 6);
    const step = sampleStep(maxX - minX, maxY - minY);
    for (let y = minY + step / 2; y < maxY; y += step) {
        for (let x = minX + step / 2; x < maxX; x += step) {
            if (alphaAt(a, 0, x, y) > threshold && alphaAt(b, 6, x, y) > threshold) return true;
        }
    }
    return false;
}

/** Whether a point of the stage (y up, as the mouse reports it) lies on a visible pixel of the entity. */
export function hitsPoint(e, x, y) {
    inverseOf(e, 0);
    if (e.type === 'textBox') {
        // without a background only the letters themselves are there: beside them one clicks what lies behind
        const drawn = e.target.vm.host.textInk;
        if (drawn) return drawn(e, x, y);
        const lx = M[0] * x - M[1] * y + M[4];
        const ly = M[2] * x - M[3] * y + M[5];
        const left = e.lineBreak || e.textAlign === 0 ? -e.width / 2 : e.textAlign === 1 ? 0 : -e.width;
        return lx >= left && lx < left + e.width && ly >= -e.height / 2 && ly < e.height / 2;
    }
    return alphaAt(e, 0, x, -y) > 0;
}

/** The topmost visible entity under a point (y up). */
export function pick(displayList, x, y) {
    for (let i = displayList.length - 1; i >= 0; i--) {
        const item = displayList[i];
        if (item.kind !== 'entity' || !item.visible || item.removed || item.alpha <= 0) continue;
        if (hitsPoint(item, x, y)) return item;
    }
    return null;
}
