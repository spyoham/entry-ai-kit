/**
 * What the blocks do. `makeOps(vm)` returns the functions the compiled code calls.
 * Functions written as generators are the blocks that wait.
 */
import { STOP, Entity, PenLayer, MAX_CLONES } from './runtime.js';
import { hex2rgb, isNumber, madeValue } from './helpers.js';
import * as C from './collide.js';
import { keepFirstFont } from './text.js';
import { makeTableOps } from './table.js';
import { makeExpansion } from './expansion.js';
import { makeExpansionNow } from './expansionnow.js';
import { HATS } from './compiler.js';

/** What Entry's block counter leaves out: the plain values. */
const UNCOUNTED = new Set(['number', 'angle', 'True', 'False', 'text', 'ai_True', 'boolean_shell']);

const FLOAT_RE = /\d+\.{1}\d+$/;

/** Entry.convertToRoundedDecimals(value, 3) */
function rounded(value) {
    if (!isNumber(value) || !FLOAT_RE.test(value)) return value;
    return Number(`${Math.round(`${value}e3`)}e-3`);
}
function dialogText(message) {
    if (message === '') return '    ';
    if (typeof message === 'boolean') return message ? 'True' : 'False';
    return String(rounded(`${message}`));
}
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function isConvex(pts) {
    const n = pts.length / 2;
    let sign = 0;
    for (let i = 0; i < n; i++) {
        const ax = pts[2 * i], ay = pts[2 * i + 1];
        const bx = pts[2 * ((i + 1) % n)], by = pts[2 * ((i + 1) % n) + 1];
        const cx = pts[2 * ((i + 2) % n)], cy = pts[2 * ((i + 2) % n) + 1];
        const cross = (bx - ax) * (cy - by) - (by - ay) * (cx - bx);
        if (cross !== 0) {
            const s = cross > 0 ? 1 : -1;
            if (sign === 0) sign = s;
            else if (s !== sign) return false;
        }
    }
    return true;
}
/** Ear clipping of a simple polygon: index triples, or null when it does not work out. */
function triangulate(pts) {
    const n = pts.length / 2;
    let area = 0;
    for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        area += pts[2 * i] * pts[2 * j + 1] - pts[2 * j] * pts[2 * i + 1];
    }
    if (area === 0) return null;
    const ccw = area > 0;
    const idx = [];
    for (let i = 0; i < n; i++) idx.push(i);
    const out = [];
    let guard = n * n;
    while (idx.length > 3 && guard-- > 0) {
        let clipped = false;
        for (let k = 0; k < idx.length; k++) {
            const i0 = idx[(k + idx.length - 1) % idx.length];
            const i1 = idx[k];
            const i2 = idx[(k + 1) % idx.length];
            const ax = pts[2 * i0], ay = pts[2 * i0 + 1];
            const bx = pts[2 * i1], by = pts[2 * i1 + 1];
            const cx = pts[2 * i2], cy = pts[2 * i2 + 1];
            const cross = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
            if (ccw ? cross <= 0 : cross >= 0) continue;
            let inside = false;
            for (let m = 0; m < idx.length && !inside; m++) {
                const im = idx[m];
                if (im === i0 || im === i1 || im === i2) continue;
                const px = pts[2 * im], py = pts[2 * im + 1];
                const d1 = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
                const d2 = (cx - bx) * (py - by) - (cy - by) * (px - bx);
                const d3 = (ax - cx) * (py - cy) - (ay - cy) * (px - cx);
                inside = ccw ? d1 >= 0 && d2 >= 0 && d3 >= 0 : d1 <= 0 && d2 <= 0 && d3 <= 0;
            }
            if (inside) continue;
            out.push(i0, i1, i2);
            idx.splice(k, 1);
            clipped = true;
            break;
        }
        if (!clipped) return null;
    }
    if (idx.length !== 3) return null;
    out.push(idx[0], idx[1], idx[2]);
    return out;
}

export function makeOps(vm) {
    const O = {};
    const H = vm.H;
    const host = vm.host;
    const fps = () => vm.fps;

    /* ------------------------------------------------------------------ threads --- */

    O.die = () => { throw STOP; };
    O.spin = () => {
        if (vm.spinLimit > 0 && performance.now() - vm.frameStart > vm.spinLimit) {
            throw new Error('한 프레임이 끝나지 않습니다 (기다리지 않는 반복이 너무 오래 돕니다)');
        }
    };
    /** Around the loops of the functions named for the graphics card (gpu.js): whether it has done them, what it has
        added up, what it has given a variable last (or else what that held), and the loop's end. The I is for the types of wasm.js: whole numbers. */
    O.gpu = (id, ...args) => vm.gpu.enter(id, args);
    O.gpuBack = O.gpuBackI = (k) => vm.gpu.sums[k];
    O.gpuLast = O.gpuLastI = (k, old) => vm.gpu.lasts[k] ?? old;
    O.gpuEnd = (id) => vm.gpu.end(id);
    /** The functions that keep the work's values (save.js): the call that waits until they are written, and the one that does not. */
    O.saveWait = function* () {
        let done = false;
        vm.saves.write(vm).then(() => { done = true; });
        do yield; while (!done);
    };
    O.save = () => { vm.saves.write(vm); };
    /**
     * The clock behind "say for some seconds" and "play and wait". Entry looks at it after the scripts of a
     * frame, so what waits for it goes on in the frame after that one (the block that only waits has another
     * clock). wait.over: somebody ended the waiting.
     */
    const engineWait = function* (ms, wait = null) {
        const end = vm.now() + (ms > 0 ? ms : 0);
        if (vm.tessvm) { do { yield; } while (!wait?.over && vm.now() < end); return; }
        for (let due = false; !due && !wait?.over;) { due = vm.now() >= end; yield; }
    };
    O.wait = function* (sec) {
        const end = vm.now() + (60 / vm.fps) * sec * 1000;
        yield;
        while (vm.now() < end) yield;
    };
    const killEntity = (e) => {
        const list = e.target.threads;
        for (let i = 0; i < list.length; i++) if (list[i].e === e) list[i].done = true;
    };
    O.stopAll = () => { for (const t of vm.targets) vm.clearThreads(t); };
    O.stopEntity = (e) => killEntity(e);
    O.stopTarget = (e) => vm.clearThreads(e.target);
    O.stopOtherThreads = (e) => {
        // Entry takes them out of the list it is walking (see the scheduler's note).
        const list = e.target.threads;
        const me = vm.current;
        for (let i = 0; i < list.length; i++) {
            const thread = list[i];
            if (thread !== me && thread.e === e) {
                thread.done = true;
                list.splice(i--, 1);
            }
        }
    };
    O.stopOtherTargets = (e) => { for (const t of vm.targets) if (t !== e.target) vm.clearThreads(t); };
    O.restart = () => { O.stopAll(); vm.pending = 'restart'; };
    O.stopRun = () => { O.stopAll(); vm.pending = 'stop'; };

    /* ------------------------------------------------------------------- clones --- */

    const displayOf = (e) => vm.display.get(e.target.sceneId);
    const layerCount = (e) => (e.brushLayer ? 1 : 0) + (e.paintLayer ? 1 : 0);
    function removeItem(list, item) {
        const i = list.indexOf(item);
        if (i >= 0) list.splice(i, 1);
    }
    function removeLayers(e) {
        const list = displayOf(e);
        if (e.brushLayer) { removeItem(list, e.brushLayer); e.brushLayer = null; }
        if (e.paintLayer) { removeItem(list, e.paintLayer); e.paintLayer = null; }
        e.brush = null;
        e.paint = null;
    }
    function removeStamps(e) {
        if (!e.stamps.length) return;
        const list = displayOf(e);
        for (const s of e.stamps) removeItem(list, s);
        e.stamps = [];
    }
    function destroyClone(e) {
        if (e.removed) return;
        e.removed = true;
        killEntity(e);
        removeStamps(e);
        removeLayers(e);
        e.dialog = null;
        removeItem(displayOf(e), e);
    }
    const cut = (v) => Math.round(v * 100) / 100;
    O.createClone = (e, which) => {
        const target = which === 'self' ? e.target : vm.targetById.get(which);
        if (!target) return;
        if (target.clones.length > MAX_CLONES) { (vm.tooManyClones ??= new Set()).add(target.id); return; }
        const src = which === 'self' ? e : target.entity;
        const c = new Entity(target, true);
        c.scaleX = src.scaleX; c.scaleY = src.scaleY;
        if (vm.tessvm) {
            c.x = src.x; c.y = src.y; c.regX = src.regX; c.regY = src.regY;
            c.rotation = src.rotation; c.direction = src.direction; c.width = src.width; c.height = src.height;
            c.scaleOriginX = src.scaleOriginX; c.scaleOriginY = src.scaleOriginY;
        } else {
            // Entry writes the object down as in a work's file and reads that: all but the scale with two decimals,
            // and the size it has now is the clone's first one (what "back to the first size" gives)
            c.x = cut(src.x); c.y = cut(src.y); c.regX = cut(src.regX); c.regY = cut(src.regY);
            c.setRotation(cut(src.rotation)); c.setDirection(cut(src.direction), true); c.width = cut(src.width); c.height = cut(src.height);
            c.scaleOriginX = src.scaleX; c.scaleOriginY = src.scaleY;
        }
        c.visible = src.visible; c.flip = src.flip;
        c.picture = src.picture; c.hsv = src.hsv; c.hue = src.hue; c.brightness = src.brightness; c.alpha = src.alpha; c.filters = src.filters; paint(c);
        c.text = src.text || src.type !== 'textBox' || vm.tessvm ? src.text : target.firstText; c.colour = src.colour; c.bgColor = src.bgColor; c.fontSize = src.fontSize;
        c.fontFamily = src.fontFamily; c.fontBold = src.fontBold; c.fontItalic = src.fontItalic;
        c.firstFontStill = !vm.tessvm && src.fontSize === 20 && src.fontFamily === 'Nanum Gothic' && !src.fontBold && !src.fontItalic;
        c.underLine = src.underLine; c.strike = src.strike; c.textAlign = src.textAlign; c.lineBreak = src.lineBreak;
        // (a text box without line breaks is measured anew: as wide as the other, not rounded)
        if (!vm.tessvm && c.type === 'textBox' && !c.lineBreak) { c.width = src.width; if (c.text !== src.text) textChanged(c); }
        vm.raiseOn(c, 'clone');
        const v = src.v;
        const copy = new Array(v.length);
        // Entry makes the clone's variables anew from the values (see madeValue): "" becomes 0, "12" becomes 12
        for (let i = 0; i < v.length; i++) {
            const x = v[i];
            copy[i] = typeof x === 'number' ? x : Array.isArray(x) ? x.slice() : vm.tessvm ? x : madeValue(x);
        }
        c.v = copy;
        target.clones.push(c);
        const list = displayOf(src);
        // Entry puts the clone below the object's pen, fill and stamps, which it takes to lie right under the object. When
        // the object went to the back without them there is no such place, and the clone comes to lie over everything.
        const index = list.indexOf(src) - layerCount(src) - src.stamps.length;
        list.splice(index < 0 ? list.length : index, 0, c);
        if (src.brush) {
            const b = src.brush;
            c.brush = { r: b.r, g: b.g, b: b.b, opacity: b.opacity, thickness: b.thickness, stop: b.stop, has: false, x: 0, y: 0, last: -1 };
            c.brushLayer = new PenLayer(c, 'brush');
            list.splice(list.indexOf(c), 0, c.brushLayer);
        }
    };
    O.deleteClone = (e) => {
        removeItem(e.target.clones, e);
        destroyClone(e);
    };
    O.removeAllClones = (e) => {
        const clones = e.target.clones;
        e.target.clones = [];
        for (const c of clones) destroyClone(c);
        if (e.removed) throw STOP;
    };

    /* ------------------------------------------------------- messages and scenes --- */

    O.cast = (id) => { if (vm.messageIds.has(id)) vm.castQueue.push(id); };
    O.castWait = function* (id) {
        if (!vm.messageIds.has(id)) return;
        const started = vm.raise('message', id);
        yield;
        for (;;) {
            let busy = false;
            for (let i = 0; i < started.length; i++) if (!started[i].done) { busy = true; break; }
            if (!busy) return;
            yield;
        }
    };
    O.raise = (id) => { if (vm.messageIds.has(id)) vm.raise('message', id); return ''; };

    function leaveScene() {
        // Entry puts the entities of the scene back to how the run started and drops what runs on them.
        const old = vm.sceneTargets;
        const list = vm.displayList;
        for (const target of old) {
            vm.clearThreads(target);
            for (const c of target.clones) destroyClone(c);
            target.clones = [];
            const was = target.entity;
            removeStamps(was);
            removeLayers(was);
            const e = target.makeMain();
            e.v = was.v;
            const at = list.indexOf(was);
            if (at >= 0) list[at] = e;
            target.entity = e;
            vm.mains[target.index] = e;
            host.measureText?.(e, vm.tessvm || target.fontApart);
        }
        if (vm.askToken) { vm.askToken = null; host.hideAsk?.(); }
    }
    function selectScene(id) {
        leaveScene();
        if (vm.sceneId !== id) vm.setScene(id);
        vm.raise('scene');
    }
    O.startScene = (id) => {
        if (!vm.scenes.some((s) => s.id === id)) return false;
        selectScene(id);
        return true;
    };
    O.neighborScene = (which) => {
        const index = vm.scenes.findIndex((s) => s.id === vm.sceneId);
        const next = which === 'next' ? index + 1 : index - 1;
        if (next < 0 || next >= vm.scenes.length || (which !== 'next' && index <= 0)) return false;
        selectScene(vm.scenes[next].id);
        return true;
    };
    O.entityOf = (id) => vm.targetById.get(id)?.entity ?? null;

    /* --------------------------------------------------------- variables, asking --- */

    O.showVar = (e, id, visible) => {
        const m = vm.monitorById.get(id);
        if (m && m.visible !== visible) { m.visible = visible; vm.monitorVersion++; }
    };
    /* Real-time variables and lists (see cloud.js). A write as Entry does it gives the thread a job to wait for. */
    const cloud = vm.cloud;
    O.rtSet = (i, v, raf, now) => cloud.set(i, v, raf, now);
    O.rtAdd = (i, v) => { cloud.append(i, v); };
    O.rtAddWait = (i, v, raf) => cloud.appendWait(i, v, raf);
    O.rtDel = function* (i, at, raf) { const job = cloud.remove(i, at, raf); if (job) yield job; };
    O.rtIns = function* (i, at, v, raf) { const job = cloud.insert(i, at, v, raf); if (job) yield job; };
    O.rtPut = (i, v) => { cloud.put(i, v); };
    O.rtPutAt = function* (i, at, v, raf) { const job = cloud.replace(i, at, v, raf); if (job) yield job; };
    // as tessvm does them: at once
    O.rtAddNow = (i, v) => { cloud.add(i, v); };
    O.rtDelNow = (i, at) => { cloud.removeNow(i, at); };
    O.rtInsNow = (i, at, v) => { cloud.insertNow(i, at, v); };
    O.rtPutAtNow = (i, at, v) => { cloud.replaceNow(i, at, v); };
    /*
     * Calls of a function that can hold such a write. Entry runs the rest of the function from an
     * animation frame once the write is done; when the function ends there, its caller goes on in
     * the next frame (a script) or from the next animation frame (another function).
     * backL, backLF: the call is the last block of a loop's round; true: no frame break is due.
     */
    const RAF = vm.RAF;
    O.backS = function* (g) { yield* g; if (vm.raf) yield; };
    O.backF = function* (g) { yield* g; if (vm.raf) yield RAF; };
    O.backSV = function* (g) { const v = yield* g; if (vm.raf) yield; return v; };
    O.backFV = function* (g) { const v = yield* g; if (vm.raf) yield RAF; return v; };
    O.backL = function* (g) { yield* g; if (!vm.raf) return false; yield; return true; };
    O.backLF = function* (g) { yield* g; if (!vm.raf) return false; yield RAF; return true; };
    O.ask = function* (e, message) {
        if (!message) throw new Error('message can not be empty');
        const previous = vm.askOwner;
        if (previous && previous !== e && previous.dialog?.mode === 'ask') previous.dialog = null;
        const token = { done: false };
        vm.askToken = token;
        vm.askOwner = e;
        e.dialog = { text: String(rounded(message)), mode: 'ask' };
        host.showAsk?.(e, e.dialog.text);
        if (host.answer) {
            const given = host.answer(e.dialog.text);
            if (given !== undefined) vm.submitAnswer(String(given));
        }
        do { yield; } while (!token.done && vm.askToken === token);
        if (e.dialog?.mode === 'ask') e.dialog = null;
    };
    O.answer = () => vm.answerValue;
    O.showAnswer = (visible) => {
        const m = vm.answerMonitor;
        if (m && m.visible !== visible) { m.visible = visible; vm.monitorVersion++; }
    };

    /* ------------------------------------------------------------------- moving --- */

    const pen = (e) => {
        const b = e.brush;
        if (b !== null && !b.stop) lineTo(e, b);
        const p = e.paint;
        if (p !== null && !p.stop) fillTo(e, p);
    };
    O.moveDirection = (e, v) => {
        const rad = ((e.rotation + e.direction - 90) / 180) * Math.PI;
        e.x += v * Math.cos(rad);
        e.y -= v * Math.sin(rad);
        if (e.brush !== null || e.paint !== null) pen(e);
    };
    O.moveX = (e, v) => { e.x += v; if (e.brush !== null || e.paint !== null) pen(e); };
    O.moveY = (e, v) => { e.y += v; if (e.brush !== null || e.paint !== null) pen(e); };
    O.moveToAngle = (e, v, angle) => {
        const rad = ((angle - 90) / 180) * Math.PI;
        e.x += v * Math.cos(rad);
        e.y -= v * Math.sin(rad);
        if (e.brush !== null || e.paint !== null) pen(e);
    };
    O.locateX = (e, v) => { e.x = v; if (e.brush !== null || e.paint !== null) pen(e); };
    O.locateY = (e, v) => { e.y = v; if (e.brush !== null || e.paint !== null) pen(e); };
    O.locateXY = (e, x, y) => { e.x = x; e.y = y; if (e.brush !== null || e.paint !== null) pen(e); };
    const pointOf = (id) => {
        if (id === 'mouse') return vm.mouse;
        return vm.targetById.get(id)?.entity ?? null;
    };
    O.locateTo = (e, id) => {
        const p = pointOf(id);
        if (!p) return;
        e.x = Number(p.x);
        e.y = Number(p.y);
        pen(e);
    };
    O.moveXYTime = function* (e, sec, dx, dy) {
        let n = Math.max(Math.floor(sec * fps()), 1);
        const sx = dx / n;
        const sy = dy / n;
        if (n === 1) { e.x += sx; e.y += sy; pen(e); return; }
        while (n !== 0) { e.x += sx; e.y += sy; n--; pen(e); yield; }
    };
    O.locateXYTime = function* (e, sec, x, y) {
        let n = Math.max(Math.floor(sec * fps()), 1);
        const step = () => {
            e.x += (x - e.x) / n;
            e.y += (y - e.y) / n;
            n--;
            pen(e);
        };
        if (n === 1) { step(); return; }
        while (n !== 0) { step(); yield; }
    };
    O.locateObjectTime = function* (e, sec, id) {
        const p = pointOf(id);
        if (!p) return;
        let n = Math.floor(sec * fps());
        if (n === 0) { e.x = Number(p.x); e.y = Number(p.y); pen(e); return; }
        const sx = (p.x - e.x) / n;
        const sy = (p.y - e.y) / n;
        while (n !== 0) { e.x += sx; e.y += sy; n--; pen(e); yield; }
    };
    O.rotateByTime = function* (e, sec, angle) {
        let n = Math.max(Math.floor(sec * fps()), 1);
        const d = angle / n;
        if (n === 1) { e.setRotation(e.rotation + d); return; }
        while (n !== 0) { e.setRotation(e.rotation + d); n--; yield; }
    };
    O.directionByTime = function* (e, sec, angle) {
        let n = Math.max(Math.floor(sec * fps()), 1);
        const d = angle / n;
        if (n === 1) { e.setDirection(e.direction + d); return; }
        while (n !== 0) { e.setDirection(e.direction + d); n--; yield; }
    };
    O.setRotation = (e, v) => e.setRotation(v);
    /* blocks of older Entry versions */
    O.oldTrueOrFalse = () => { throw new TypeError("Cannot read properties of undefined (reading '0')"); };
    O.seeDirectionOld = (e, id) => {
        const p = vm.targetById.get(id)?.entity;
        if (!p) throw new TypeError("Cannot read properties of undefined (reading 'getX')"); // Entry stops the work too
        const dx = p.x - e.x;
        const dy = p.y - e.y;
        e.setRotation((Math.atan(dy / dx) / Math.PI) * 180 + (dx >= 0 ? 90 : 270));
    };
    O.seeAngleDirectionOld = (e, v) => { e.setRotation(e.rotation + v - (e.direction + e.rotation)); };
    // "turn by … in … seconds" of older Entry versions, which takes the angle for the seconds as
    // well: so many degrees in as many seconds (and for ever when the angle is negative).
    O.rotateByAngleTimeOld = function* (e, seconds, angle) {
        let n = Math.floor(seconds * fps());
        const d = angle / n;
        while (n !== 0) { e.setRotation(e.rotation + d); n--; yield; }
    };
    O.setDirection = (e, v) => e.setDirection(v);
    O.seeAngleObject = (e, id) => {
        if (e.target.id === id) return;
        const p = pointOf(id);
        if (!p) return;
        const dx = p.x - e.x;
        const dy = p.y - e.y;
        let value;
        if (dx === 0 && dy === 0) value = e.direction + e.rotation;
        else if (dx >= 0) value = (-Math.atan(dy / dx) / Math.PI) * 180 + 90;
        else value = (-Math.atan(dy / dx) / Math.PI) * 180 + 270;
        if (e.target.rotateMethod === 'free') e.setRotation(e.rotation + value - (e.direction + e.rotation));
        else e.setDirection(value);
    };
    O.bounceWall = (e) => {
        const free = e.target.rotateMethod === 'free';
        let angle;
        if (free) angle = e.target.wrap(e.rotation + e.direction);
        else angle = e.direction;
        const check = (wall, flag, turn) => {
            const skip = e.collision === flag;
            let hit = C.touchesWall(e, wall, 0);
            if (!hit && skip) e.collision = 0;
            if (hit && skip) hit = false;
            if (hit) {
                if (free) e.setRotation(-e.rotation - e.direction * 2 + turn);
                else e.setDirection(-e.direction + (turn || 360));
                e.collision = flag;
            }
            return hit;
        };
        // flags: 1 up, 2 right, 3 left, 4 down
        if ((angle < 90 && angle >= 0) || (angle < 360 && angle >= 270)) {
            if (!check('wall_up', 1, 180)) check('wall_down', 4, 180);
        } else if (angle < 270 && angle >= 90) {
            if (!check('wall_down', 4, 180)) check('wall_up', 1, 180);
        }
        if (angle < 360 && angle >= 180) {
            if (!check('wall_left', 3, 0)) check('wall_right', 2, 0);
        } else if (angle < 180 && angle >= 0) {
            if (!check('wall_right', 2, 0)) check('wall_left', 3, 0);
        }
    };

    /* -------------------------------------------------------------------- looks --- */

    O.setVisible = (e, visible) => { e.visible = visible; };
    O.dialog = (e, message, mode) => { e.dialog = { text: dialogText(message), mode: mode === 'think' ? 'think' : 'speak' }; };
    O.dialogTime = function* (e, message, sec, mode) {
        const wait = { over: false };
        O.dialog(e, message, mode);
        e.dialogWait = wait;
        yield* engineWait(sec * 1000, wait);
        if (e.dialog) e.dialog = e.dialogWait = null;
    };
    // taking the bubble away also ends the waiting of the script that showed it for some seconds
    O.removeDialog = (e) => { if (e.dialogWait) e.dialogWait.over = true; e.dialog = null; };
    O.setPicture = (e, value) => {
        if (e.type !== 'sprite') return;
        e.setImage(e.target.getPicture(value));
        paint(e);
    };
    // (kit) Entry's own words for it say nothing: a text box has no effects and no pictures, the work stops there
    const none = (e, what) => { if (e.type === 'textBox') throw new Error(`글상자에는 ${what} 없습니다 (엔트리에서는 여기서 작품이 멈춤)`); };
    O.nextPicture = (e, which) => {
        none(e, '다음 모양이');
        const pictures = e.target.pictures;
        const n = pictures.length;
        if (!n) return;
        const index = pictures.indexOf(e.picture);
        if (which !== 'prev') e.setImage(pictures[index === n - 1 ? 0 : index + 1]);
        else e.setImage(pictures[index === 0 ? n - 1 : index - 1] ?? pictures[n - 1]);
        paint(e);
    };
    // (the transparency is kept between its limits, the brightness goes on beyond them: only what is drawn has a limit)
    const applyEffect = (e) => { e.alpha = clamp(e.alpha, 0, 1); };
    // (for the check) with a colour or a brightness on it a picture is painted anew, dot by dot, whenever an effect or the picture changes:
    // vm.painted, how many dots for which object. effect: the one that was set (Entry puts its filter on even when it is 0)
    const paint = (e, effect) => {
        if (effect) e.filters = (e.hsv !== 0 || effect === 'color') + (e.hue !== 0) + (e.brightness !== 0 || effect === 'brightness');
        if (e.filters > 0) (vm.painted ??= new Map()).set(e.target.id, (vm.painted.get(e.target.id) ?? 0) + e.filters * e.width * e.height);
    };
    O.addEffect = (e, effect, v) => {
        none(e, '효과가');
        if (effect === 'color') e.hsv = v + e.hsv;
        else if (effect === 'brightness') e.brightness = v + e.brightness;
        else if (effect === 'transparency') e.alpha -= v / 100;
        applyEffect(e);
        paint(e, effect);
    };
    O.setEffect = (e, effect, v) => {
        none(e, '효과가');
        if (effect === 'color') e.hsv = v;
        else if (effect === 'brightness') e.brightness = v;
        else if (effect === 'transparency') e.alpha = 1 - v / 100;
        applyEffect(e);
        paint(e, effect);
    };
    O.resetEffects = (e) => {
        if (e.type !== 'sprite') return;
        e.hsv = 0;
        e.hue = 0;
        e.brightness = 0;
        e.alpha = 1;
        e.filters = 0;
    };
    // The effect blocks of older Entry versions, two that set and two that add. Their colour is a turn of the hue
    // in degrees (the newer blocks' is another filter); two of them know "opacity", how opaque the object is, two "transparency".
    O.oldEffect = (e, block, effect, v) => {
        const set = block === 'set_effect' || block === 'set_entity_effect';
        const opaque = block === 'set_effect' || block === 'set_effect_volume';
        if (effect === 'color') e.hue = set ? v : v + e.hue;
        else if (effect === 'brightness') e.brightness = set ? v : v + e.brightness;
        else if (effect === 'opacity' && opaque) e.alpha = set ? v / 100 : e.alpha + v / 100;
        else if (effect === 'transparency' && !opaque) e.alpha = set ? 1 - v / 100 : e.alpha - v / 100;
        applyEffect(e);
    };
    O.getSize = (e) => e.getSize();
    O.setSize = (e, v) => e.setSize(v);
    O.stretchSize = (e, dimension, v) => {
        const size = e.getSize();
        const scale = Math.max(1, size + v) / size;
        if (dimension === 'WIDTH') e.scaleX *= scale;
        else e.scaleY *= scale;
        // (for the check) what was added is taken away again, but the size is not what it was: it goes wrong bit by bit
        const p = ((e.pulled ??= {})[dimension] ??= { sum: 0, by: 1 });
        p.sum += v;
        p.by *= scale;
        if (Math.abs(p.sum) < 0.01 && Math.abs(p.by - 1) > 0.03) (vm.drifted ??= new Map()).set(e.target.id, { by: p.by, wide: dimension === 'WIDTH' });
    };
    O.resetSize = (e) => { e.scaleX = e.scaleOriginX; e.scaleY = e.scaleOriginY; e.pulled = null; };
    // two blocks of older Entry versions: so many percent of the size the object had at the start (a clone too), and so
    // many percent more than now. Neither has a least size, and a number below 0 turns the picture over.
    O.setScalePercent = (e, v) => { e.scaleX = (v / 100) * e.target.entity.scaleOriginX; e.scaleY = (v / 100) * e.target.entity.scaleOriginY; };
    O.changeScalePercent = (e, v) => { const s = (v + 100) / 100; e.scaleX *= s; e.scaleY *= s; };
    O.flip = (e, axis) => {
        if (axis === 'y') e.scaleY = -e.scaleY;
        else e.scaleX = -e.scaleX;
    };
    O.changeIndex = (e, where) => {
        const list = displayOf(e);
        const current = list.indexOf(e);
        if (current < 0) return;
        const max = list.length - 1;
        let target = current;
        const offset = 1 + layerCount(e);
        switch (where) {
            case 'FRONT': target = max; break;
            case 'FORWARD': {
                if (current === max) break;
                const front = list[current + 1].owner;
                target += offset + front.stamps.length;
                break;
            }
            case 'BACKWARD': {
                const back = list[target - offset + e.stamps.length];
                if (!back) { target = 0; break; }
                target -= offset + back.owner.stamps.length;
                break;
            }
            case 'BACK': target = 0; break;
            default: return;
        }
        // (-1: one step back over its own pen and stamps when nothing else is below. Entry does not move it then)
        if (target === current || target === -1) return;
        list.splice(current, 1);
        list.splice(clamp(target, 0, list.length), 0, e);
    };

    /* --------------------------------------------------------------- text boxes --- */

    const textChanged = (e, font = false) => { e.textVersion++; if (font) e.firstFontStill = false; host.measureText?.(e, font); };
    // (a text box shows every decimal; only what is said in a bubble is rounded to 3)
    O.setText = (e, text) => { e.text = String(text); textChanged(e); };
    O.appendText = (e, text) => { e.text = `${e.text}${text}`; textChanged(e); };
    O.prependText = (e, text) => { e.text = `${text}${e.text}`; textChanged(e); };
    O.textEffect = (e, effect, mode) => {
        const on = mode === 'on';
        if (effect === 'fontItalic' || effect === 'fontBold') keepFirstFont(e);
        if (effect === 'strike') e.strike = on;
        else if (effect === 'underLine') e.underLine = on;
        else if (effect === 'fontItalic') e.fontItalic = on;
        else if (effect === 'fontBold') e.fontBold = on;
        textChanged(e, effect === 'fontItalic' || effect === 'fontBold');
    };
    O.textFont = (e, family) => { keepFirstFont(e); e.fontFamily = String(family); textChanged(e, true); };
    const colorText = (c) => (c[0] === '#' || (vm.tessvm && !/^[0-9a-f]{3,8}$/i.test(c)) ? c : `#${c}`);
    O.textColor = (e, c) => { e.colour = colorText(c); textChanged(e); };
    O.textBgColor = (e, c) => { e.bgColor = colorText(c); textChanged(e); };
    O.readText = (e, id) => {
        const t = id === 'self' ? e : vm.targetById.get(id)?.entity;
        return t ? String(t.text).replace(/\n/g, ' ') : '';
    };

    /* -------------------------------------------------------------------- sound --- */

    const soundOf = (e, id) => { const s = e.target.getSound(id); if (!s) (vm.missingSounds ??= new Map()).set(`${e.target.id}\n${id}`, [e.target.id, id]); return s; };
    const durationMs = (ms) => {
        const end = vm.now() + ms;
        return function* () { do { yield; } while (vm.now() < end); };
    };
    /** A mistake in a slot nobody waits for (compiler.js, slotsOf): not said, and the script goes on. */
    O.dropped = (err) => { if (!(err instanceof Error)) throw err; };
    O.playSound = (e, id, from, seconds) => {
        const s = soundOf(e, id);
        if (s && seconds === Infinity) throw new TypeError("Failed to execute 'start' on 'AudioBufferSourceNode': The provided double value is non-finite."); // (as the browser says to Entry)
        if (s) host.playSound?.(s, { owner: e, start: 0, duration: seconds > 0 ? seconds : 0 });
    };
    O.playSoundRange = (e, id, a, b) => {
        const s = soundOf(e, id);
        if (!s) return;
        const start = Math.max(Math.min(a, b), 0);
        host.playSound?.(s, { owner: e, start, duration: Math.max(Math.max(a, b) - start, 0) });
    };
    // seconds: null for the whole sound. Otherwise it is cut off when they have passed (a faster sound gets further in them).
    O.playSoundWait = function* (e, id, seconds) {
        const s = soundOf(e, id);
        if (!s) { yield; return; }
        if (seconds === null) host.playSound?.(s, { owner: e, start: 0, duration: 0 });
        else if (seconds > 0) host.playSound?.(s, { owner: e, start: 0, duration: seconds * vm.speed });
        yield* engineWait(seconds === null ? Math.floor((s.duration * 1000) / vm.speed) : seconds * 1000);
    };
    // The sound blocks of older Entry versions. seconds: null for the whole sound. A time that is
    // not above 0 stops the sound as soon as it starts; "play and wait" with no such sound waits
    // for ever, as in Entry.
    O.playSoundOld = (e, id, seconds) => {
        const s = soundOf(e, id);
        if (s && seconds > 0) host.playSound?.(s, { owner: e, start: 0, duration: seconds * vm.speed });
    };
    O.playSoundWaitOld = function* (e, id, seconds) {
        const s = soundOf(e, id);
        if (!s) { for (;;) yield; }
        if (seconds === null) {
            host.playSound?.(s, { owner: e, start: 0, duration: 0 });
            yield* durationMs(Math.floor((s.duration * 1000) / vm.speed))();
        } else {
            if (seconds > 0) host.playSound?.(s, { owner: e, start: 0, duration: seconds * vm.speed });
            yield* durationMs(seconds > 0 ? seconds * 1000 : 0)();
        }
    };
    O.playSoundRangeWait = function* (e, id, a, b) {
        const s = soundOf(e, id);
        if (!s) { yield; return; }
        const start = Math.max(Math.min(a, b), 0);
        const length = Math.max(Math.max(a, b) - start, 0);
        host.playSound?.(s, { owner: e, start, duration: length });
        yield* engineWait(Math.abs(a - b) * 1000); // (whatever the speed of the sounds is)
    };
    O.volume = () => vm.volume * 100;
    O.setVolume = (v) => { vm.volume = clamp(v / 100, 0, 1); host.setVolume?.(vm.volume); };
    O.changeVolume = (v) => { vm.volume = clamp(v / 100 + vm.volume, 0, 1); host.setVolume?.(vm.volume); };
    O.speed = () => vm.speed;
    O.setSpeed = (v) => { vm.speed = clamp(v, 0.5, 2); host.setSpeed?.(vm.speed); };
    O.changeSpeed = (v) => O.setSpeed(vm.speed + v);
    O.stopSounds = (e, which) => host.stopSounds?.(which === 'thisOnly' ? { only: e } : which === 'other_objects' ? { except: e } : undefined);
    O.playBgm = (e, id) => { const s = soundOf(e, id); if (s) host.playBgm?.(s); };
    O.stopBgm = () => host.stopBgm?.();
    O.soundDuration = (e, id) => soundOf(e, id)?.duration ?? 0;

    /* ---------------------------------------------------------------------- pen --- */

    function packColor(s) {
        const a = Math.round(clamp(1 - s.opacity / 100, 0, 1) * 255);
        return ((a << 24) | (s.b << 16) | (s.g << 8) | s.r) >>> 0;
    }
    function insertLayer(e, kind) {
        const layer = new PenLayer(e, kind);
        const list = displayOf(e);
        const at = list.indexOf(e);
        list.splice(at < 0 ? list.length : at, 0, layer);
        return layer;
    }
    function basicBrush(e) {
        e.brush = { r: 255, g: 0, b: 0, opacity: 0, thickness: 1, stop: false, has: false, x: 0, y: 0, last: -1 };
        e.brushLayer = insertLayer(e, 'brush');
    }
    function basicPaint(e) {
        e.paint = { r: 255, g: 0, b: 0, opacity: 0, stop: false, filling: true, pts: null, start: 0 };
        e.paintLayer = insertLayer(e, 'paint');
    }
    const moveTo = (e, b) => { b.has = true; b.x = e.x; b.y = e.y; b.last = -1; };
    function lineTo(e, b) {
        const x = e.x;
        const y = e.y;
        if (!b.has) { b.has = true; b.x = x; b.y = y; b.last = -1; return; }
        const x0 = b.x;
        const y0 = b.y;
        if (x0 === x && y0 === y) return;
        const layer = e.brushLayer;
        if ((layer.count + 1) * 40 > layer.buffer.byteLength) layer.grow();
        const f = layer.f;
        const o = layer.count * 10;
        f[o] = x0; f[o + 1] = y0; f[o + 2] = x; f[o + 3] = y;
        f[o + 6] = x; f[o + 7] = y;
        if (b.last >= 0) {
            const q = b.last * 10;
            f[o + 4] = f[q]; f[o + 5] = f[q + 1];
            f[q + 6] = x; f[q + 7] = y;
        } else {
            f[o + 4] = x0; f[o + 5] = y0;
            // (for the check) a thick line begun anew just where one like it ended: they are not joined, a gap shows
            const q = o - 10;
            if (q >= 0 && b.thickness >= 4 && f[q + 2] === Math.fround(x0) && f[q + 3] === Math.fround(y0) && f[q + 8] === Math.fround(b.thickness) && layer.u[q + 9] === packColor(b)) {
                const s = (vm.seams ??= new Map()).get(e.target.id) ?? { n: 0, width: 0 };
                s.n++;
                s.width = Math.max(s.width, b.thickness);
                vm.seams.set(e.target.id, s);
            }
        }
        f[o + 8] = b.thickness;
        layer.u[o + 9] = packColor(b);
        b.last = layer.count++;
        b.x = x;
        b.y = y;
    }
    function closeFill(e, p) {
        const pts = p.pts;
        p.pts = null;
        if (!pts || pts.length <= 6 || isConvex(pts)) return;
        const tris = triangulate(pts);
        if (!tris) return;
        const layer = e.paintLayer;
        const f = layer.f;
        for (let t = 0; t < tris.length / 3; t++) {
            const o = (p.start + t) * 7;
            for (let k = 0; k < 3; k++) {
                f[o + 2 * k] = pts[2 * tris[3 * t + k]];
                f[o + 2 * k + 1] = pts[2 * tris[3 * t + k] + 1];
            }
        }
        layer.epoch++;
    }
    function fillFrom(e, p) {
        closeFill(e, p);
        p.pts = [e.x, e.y];
        p.start = e.paintLayer.count;
    }
    function fillTo(e, p) {
        if (!p.filling) return;
        const pts = p.pts;
        if (!pts) { p.pts = [e.x, e.y]; p.start = e.paintLayer.count; return; }
        const x = e.x;
        const y = e.y;
        const n = pts.length;
        if (pts[n - 2] === x && pts[n - 1] === y) return;
        pts.push(x, y);
        if (n < 4) return;
        const layer = e.paintLayer;
        if ((layer.count + 1) * 28 > layer.buffer.byteLength) layer.grow();
        const f = layer.f;
        const o = layer.count * 7;
        f[o] = pts[0]; f[o + 1] = pts[1];
        f[o + 2] = pts[n - 2]; f[o + 3] = pts[n - 1];
        f[o + 4] = x; f[o + 5] = y;
        layer.u[o + 6] = packColor(p);
        layer.count++;
    }
    const needBrush = (e) => { if (!e.brush) { basicBrush(e); e.brush.stop = true; } return e.brush; };
    const needPaint = (e) => { if (!e.paint) { basicPaint(e); e.paint.stop = true; e.paint.filling = true; } return e.paint; };
    const restyle = (e, b) => moveTo(e, b);
    const refill = (e, p) => { p.filling = true; fillFrom(e, p); };

    O.startDrawing = (e) => {
        if (e.brush) e.brush.stop = false;
        else basicBrush(e);
        moveTo(e, e.brush);
    };
    O.stopDrawing = (e) => { if (e.brush) e.brush.stop = true; };
    O.startFill = (e) => {
        if (e.paint) { e.paint.stop = false; e.paint.filling = true; }
        else basicPaint(e);
        fillFrom(e, e.paint);
    };
    O.stopFill = (e) => {
        const p = e.paint;
        if (!p) return;
        closeFill(e, p);
        p.filling = false;
        p.stop = true;
    };
    const setRgb = (s, rgb) => { s.r = rgb.r; s.g = rgb.g; s.b = rgb.b; };
    O.setPenColor = (e, colour) => {
        const b = needBrush(e);
        setRgb(b, hex2rgb(colour));
        restyle(e, b);
    };
    const randomRgb = () => ({ r: Math.floor(vm.random() * 256), g: Math.floor(vm.random() * 256), b: Math.floor(vm.random() * 256) });
    O.setRandomPenColor = (e) => {
        const b = needBrush(e);
        setRgb(b, randomRgb());
        restyle(e, b);
        const p = needPaint(e);
        setRgb(p, randomRgb());
        refill(e, p);
    };
    O.setFillColor = (e, colour) => {
        const p = needPaint(e);
        setRgb(p, hex2rgb(colour));
        refill(e, p);
    };
    O.changeThickness = (e, v) => {
        const b = needBrush(e);
        b.thickness += v;
        if (b.thickness < 1) b.thickness = 1;
        restyle(e, b);
    };
    O.setThickness = (e, v) => {
        const b = needBrush(e);
        b.thickness = v;
        restyle(e, b);
    };
    O.changePenOpacity = (e, v) => {
        const b = needBrush(e);
        const p = needPaint(e);
        b.opacity = clamp(b.opacity + v, 0, 100);
        restyle(e, b);
        p.opacity = clamp(p.opacity + v, 0, 100);
        refill(e, p);
    };
    // the old opacity blocks: the pen only, and the number is how opaque
    O.changeOldOpacity = (e, v) => { const b = needBrush(e); b.opacity = clamp(b.opacity + v, 0, 100); restyle(e, b); };
    O.setOldOpacity = (e, v) => { const b = needBrush(e); b.opacity = clamp(v, 0, 100); restyle(e, b); };
    O.setPenOpacity = (e, v) => {
        const b = needBrush(e);
        const opacity = clamp(v, 0, 100);
        b.opacity = opacity;
        restyle(e, b);
        const p = needPaint(e);
        p.opacity = opacity;
        refill(e, p);
    };
    O.eraseAll = (e) => {
        if (e.brush) {
            // The cleared stroke has no current point: the next move only sets it.
            e.brushLayer.clear();
            e.brush.has = false;
            e.brush.last = -1;
        }
        if (e.paint) {
            e.paintLayer.clear();
            e.paint.pts = null;
            e.paint.filling = false;
        }
        removeStamps(e);
    };
    O.stamp = (e) => {
        const s = {
            kind: 'stamp', owner: e, type: e.type, target: e.target, visible: true, removed: false,
            x: e.x, y: e.y, regX: e.regX, regY: e.regY, scaleX: e.scaleX, scaleY: e.scaleY, rotation: e.rotation,
            width: e.width, height: e.height, picture: e.picture, hsv: e.hsv, hue: e.hue, brightness: e.brightness, alpha: e.alpha,
            text: e.text, colour: e.colour, bgColor: e.bgColor, fontSize: e.fontSize, fontFamily: e.fontFamily,
            fontBold: e.fontBold, fontItalic: e.fontItalic, underLine: e.underLine, strike: e.strike,
            textAlign: e.textAlign, lineBreak: e.lineBreak, textVersion: e.textVersion, firstFont: e.firstFont, firstFontStill: e.firstFontStill,
        };
        const list = displayOf(e);
        const at = list.indexOf(e);
        list.splice(at < 0 ? list.length : at, 0, s);
        e.stamps.push(s);
    };

    /* ------------------------------------------------------------ sensing, time --- */

    O.isClicked = () => vm.mouse.down;
    O.isObjectClicked = (e) => vm.mouse.clicked === e;
    O.isKeyPressed = (key) => vm.keys.has(Number(key));
    O.mouseX = () => vm.mouse.x;
    O.mouseY = () => vm.mouse.y;
    O.touching = (e, id) => {
        if (!e.visible) return false;
        if (typeof id === 'string' && id.indexOf('wall') >= 0) return C.touchesWall(e, id, 0.2);
        if (id === 'mouse') return vm.mouse.moved && C.hitsPoint(e, vm.mouse.x, vm.mouse.y); // (before that nothing touches it, though it reads 0, 0)
        const target = vm.targetById.get(id);
        if (!target) return false;
        const main = target.entity;
        const clones = target.clones;
        if (main.type === 'textBox' || e.type === 'textBox') {
            if (C.boxesOverlap(e, main)) return true;
            for (let i = 0; i < clones.length; i++) if (clones[i].visible && C.boxesOverlap(e, clones[i])) return true;
            return false;
        }
        if (main.visible && C.touchesEntity(e, main, 0.2)) return true;
        for (let i = 0; i < clones.length; i++) if (clones[i].visible && C.touchesEntity(e, clones[i], 0.2)) return true;
        return false;
    };
    O.objProp = (e, id, prop) => {
        const t = id === 'self' ? e : vm.targetById.get(id)?.entity;
        if (!t) return 0;
        switch (prop) {
            case 'x': return t.x;
            case 'y': return t.y;
            case 'rotation': return t.rotation;
            case 'direction': return t.direction;
            case 'picture_index': return t.target.pictures.indexOf(t.picture) + 1;
            case 'size': return Number(t.getSize().toFixed(1));
            case 'picture_name': return t.picture?.name ?? '';
            default: return 0;
        }
    };
    O.distanceTo = (e, id) => {
        const p = pointOf(id);
        if (!p) return 0;
        return Math.sqrt(Math.pow(e.x - p.x, 2) + Math.pow(e.y - p.y, 2));
    };
    O.timerValue = () => {
        const t = vm.timer;
        if (t.init && !t.paused) t.value = Math.max((vm.now() - t.start - t.pausedTime) / 1000, 0);
        return t.value;
    };
    O.timerAction = (action) => {
        const t = vm.timer;
        const now = vm.now();
        if (action === 'START') {
            if (!t.init) { t.start = now; t.init = true; t.paused = false; t.pausedTime = 0; }
            else if (t.paused) {
                if (t.pauseStart) t.pausedTime += now - t.pauseStart;
                t.pauseStart = 0;
                t.paused = false;
            }
        } else if (action === 'STOP') {
            if (t.init && !t.paused) { O.timerValue(); t.paused = true; t.pauseStart = now; }
        } else if (action === 'RESET') {
            if (!t.init) return;
            t.pauseStart = 0;
            t.value = 0;
            t.pausedTime = 0;
            t.start = now;
            if (t.paused) { t.init = false; t.start = 0; }
        }
    };
    O.showTimer = (visible) => {
        const m = vm.timerMonitor;
        if (m && m.visible !== visible) { m.visible = visible; vm.monitorVersion++; }
    };
    // tessvm shows an id the way the site shows someone else's ("ab****"), and "guest" when nobody is signed in
    const masked = (id) => id.slice(0, 2) + '*'.repeat(Math.max(0, id.length - 2));
    O.userId = () => {
        const id = host.userId?.();
        if (!vm.tessvm) return id ?? ' ';
        return id ? masked(String(id)) : 'guest';
    };
    O.nickname = () => host.nickname?.() ?? (vm.tessvm ? 'guest' : ' ');
    O.isBoost = () => true;
    O.isDevice = (type) => (host.deviceType?.() ?? 'desktop') === type;
    O.isTouch = () => host.touchSupported?.() ?? false;

    /* -------------------------------------------------------- speech, translate --- */

    O.speak = (e, text) => { host.speak?.(e, text); };
    O.speakWait = function* (e, text) {
        if (vm.opts.now) { const end = vm.clockMs + (host.speak?.(e, text) ?? 0) * 1000; while (vm.clockMs < end) yield; return; }
        const done = host.speak?.(e, text);
        yield;
        if (done && typeof done.then === 'function') {
            let finished = false;
            done.then(() => { finished = true; }, () => { finished = true; });
            while (!finished) yield;
        }
    };
    O.setVoice = (e, speaker, speed, pitch) => { e.voice = { speaker, speed, pitch, volume: 1 }; };
    // (kit) opts.now: the check, whose frames run one after the other without a pause: what a server would answer is there
    // at once (tools/samples.mjs), and the thread goes on when the frame is over, as it would
    const awaited = function* (promise, fallback) {
        if (vm.opts.now) { yield; return promise ?? fallback; }
        if (!promise || typeof promise.then !== 'function') return promise ?? fallback;
        let state = 0;
        let value = fallback;
        promise.then((v) => { value = v; state = 1; }, () => { state = 1; });
        while (state === 0) yield;
        return value;
    };
    O.translate = function* (from, text, to) { return yield* awaited(host.translate?.(from, text, to), text); };

    /* ---------------------------------------------------------- expansion blocks --- */

    const expansion = vm.opts.now ? makeExpansionNow(vm) : makeExpansion(vm);
    vm.expansion = expansion;
    /** The value of an expansion block: the thread waits for the server's answer (a frame at least). */
    /**
     * A value that is a promise in Entry. The thread waits outside the frames; when the value has
     * come the runtime wakes it at once (Entry does what is left of the block then), and when it
     * fails the work stops at once. fn: inside a function, which then goes on out of the frames.
     */
    const promised = function* (promise, fn) {
        const job = { done: false, raf: false, fn, late: vm.raf, value: undefined };
        const thread = vm.current;
        const run = vm.runs;
        if (vm.opts.now) vm.answered.push(() => { job.value = promise; job.done = true; vm.wake(thread, job, run); });
        else promise.then((v) => { job.value = v; job.done = true; vm.wake(thread, job, run); }, (err) => { vm.failLater(err, thread, run); });
        yield job;
        return job.value;
    };
    O.expansion = function* (fn, type, ...args) { return yield* promised(expansion.run[type](...args), fn); };
    O.expansionNow = (type, ...args) => expansion.run[type](...args);

    /* --------------------------------------------------------------- block count --- */

    let counts = null;
    const countBlocks = () => {
        const one = (block) => {
            if (block === null || typeof block !== 'object' || typeof block.type !== 'string' || UNCOUNTED.has(block.type)) return 0;
            let n = 1;
            for (const q of block.params ?? []) n += one(q);
            for (const inner of block.statements ?? []) for (const b of inner ?? []) n += one(b);
            return n;
        };
        // only the stacks that start with an event block count
        const of = (t) => t.scripts.reduce((sum, stack) => sum + (stack[0] && HATS[stack[0].type] ? stack.reduce((s, b) => s + one(b), 0) : 0), 0);
        const byTarget = new Map(vm.model.targets.map((t) => [t.id, of(t)]));
        const byScene = new Map();
        for (const t of vm.model.targets) byScene.set(t.sceneId, (byScene.get(t.sceneId) ?? 0) + byTarget.get(t.id));
        let all = 0;
        for (const n of byTarget.values()) all += n;
        return { byTarget, byScene, all };
    };
    const blockCount = (e, which) => {
        if (!which) return 0;
        counts ??= countBlocks();
        const key = String(which);
        if (key.startsWith('scene-')) return counts.byScene.get(key.slice(6)) ?? 0;
        if (key === 'all') return counts.all;
        if (key === 'self') return counts.byTarget.get(e.target.id) ?? 0;
        // an object that is not there: Entry then counts them all
        if (key.startsWith('object-')) return counts.byTarget.get(key.slice(7)) ?? counts.all;
        return 0;
    };
    /** "blocks of …": Entry counts once and keeps the answer, and answers with a promise. */
    O.blockCount = function* (fn, e, which) { return yield* promised(vm.opts.now ? blockCount(e, which) : Promise.resolve(blockCount(e, which)), fn); };
    O.detectLanguage = function* (text) { return yield* awaited(host.detectLanguage?.(text), 'ko'); };

    Object.assign(O, makeTableOps(vm));
    return O;
}
