/**
 * Names a work can use to reach what the browser has and Entry does not. They are the names
 * tessvm gave them, so that a work written for it runs here unchanged; on Entry itself they are
 * ordinary variables that nothing touches.
 *
 *   $ACCEL               read   1 on this runner
 *   $TESSVM              read   1 when the runner behaves as tessvm does (see Vm's tessvm option)
 *   $M_BUTTONS           read   pressed mouse buttons as a bitmask   (also $MOUSE_BUTTONS)
 *   $M_LOCK              both   1 holds the pointer, 0 gives it back (also $MOUSE_LOCK)
 *   $DELTA_X, $DELTA_Y   read   pointer movement of the frame while held, stage units
 *   $SCROLL_X, $SCROLL_Y read   wheel movement of the frame (notches); the signal $SCROLL is raised
 *   $CURSOR              write  a css cursor keyword for the stage
 *   $CLIPBOARD           both   what the viewer pasted / what to copy
 *
 * Only global variables count. The runtime's variables are plain closure variables, so what a
 * work wrote is found by looking at them after every frame.
 */
const NAMES = {
    tessvm: ['$TESSVM'],
    accel: ['$ACCEL'],
    clipboard: ['$CLIPBOARD'],
    cursor: ['$CURSOR'],
    lock: ['$MOUSE_LOCK', '$M_LOCK'],
    buttons: ['$MOUSE_BUTTONS', '$M_BUTTONS'],
    deltaX: ['$DELTA_X'],
    deltaY: ['$DELTA_Y'],
    scrollX: ['$SCROLL_X'],
    scrollY: ['$SCROLL_Y'],
};
const SCROLL_MESSAGE = '$SCROLL';
const WHEEL_UNITS = [100, 3, 1]; // per notch, by WheelEvent.deltaMode

export const CURSORS = new Set([
    'auto', 'default', 'none', 'context-menu', 'help', 'pointer', 'progress', 'wait', 'cell', 'crosshair', 'text',
    'vertical-text', 'alias', 'copy', 'move', 'no-drop', 'not-allowed', 'grab', 'grabbing', 'all-scroll', 'col-resize',
    'row-resize', 'n-resize', 'e-resize', 's-resize', 'w-resize', 'ne-resize', 'nw-resize', 'se-resize', 'sw-resize',
    'ew-resize', 'ns-resize', 'nesw-resize', 'nwse-resize', 'zoom-in', 'zoom-out',
]);

const truthy = (v) => (typeof v === 'number' ? v !== 0 : typeof v === 'string' ? v !== '' && v !== '0' && v !== 'false' : Boolean(v));

/** Whether a project (as JSON) carries the variable a work asks to find out that it runs on tessvm. */
export function asksForTessvm(project) {
    return (project.variables ?? []).some((v) => v && v.name === '$TESSVM' && !v.object && (v.variableType ?? 'variable') !== 'list');
}

/** The slots a model carries: slot -> indices of the global variables. */
export function findExtras(model) {
    const slots = {};
    let any = false;
    for (const [slot, names] of Object.entries(NAMES)) {
        slots[slot] = [];
        model.globals.forEach((v, i) => { if (names.includes(v.name)) { slots[slot].push(i); any = true; } });
    }
    const message = model.messages.find((m) => m.name === SCROLL_MESSAGE);
    slots.scrollMessage = message ? message.id : null;
    slots.any = any || Boolean(message);
    return slots;
}

/** The part that needs no browser: a headless run still answers $TESSVM. */
export function markRunner(vm) {
    const slots = (vm.extraSlots ??= findExtras(vm.model));
    for (const i of slots.accel) vm.globalSet[i](1);
    if (vm.tessvm) for (const i of slots.tessvm) vm.globalSet[i](1);
    for (const i of slots.buttons) vm.globalSet[i](0);
    return slots;
}

/** The browser part: listens on the stage element and trades values with the work every frame. */
export class Extras {
    constructor(vm, view, notify) {
        this.vm = vm;
        this.view = view;
        this.notify = notify ?? (() => {});
        this.slots = vm.extraSlots ?? findExtras(vm.model);
        this.buttons = 0;
        this.moveX = 0;
        this.moveY = 0;
        this.wheelX = 0;
        this.wheelY = 0;
        this.wheeled = false;
        this.locked = false;
        this.wantLock = false;
        this.last = { clipboard: undefined, cursor: undefined, lock: undefined };
        this.cleanups = [];
        const s = this.slots;
        const on = (target, type, fn, opts) => {
            target.addEventListener(type, fn, opts);
            this.cleanups.push(() => target.removeEventListener(type, fn, opts));
        };
        if (s.buttons.length) {
            const set = (event) => { this.buttons = event.buttons; this.write('buttons', this.buttons); };
            on(view, 'pointerdown', set);
            on(window, 'pointerup', set);
            on(view, 'pointermove', (event) => { if (event.buttons !== this.buttons) set(event); });
            on(window, 'blur', () => { this.buttons = 0; this.write('buttons', 0); });
            on(view, 'contextmenu', (event) => event.preventDefault());
        }
        if (s.scrollX.length || s.scrollY.length || s.scrollMessage) {
            on(view, 'wheel', (event) => {
                if (!vm.running) return;
                event.preventDefault();
                const unit = WHEEL_UNITS[event.deltaMode] ?? 100;
                this.wheelX += event.deltaX / unit;
                this.wheelY += -event.deltaY / unit;
                this.wheeled = true;
            }, { passive: false });
        }
        if (s.lock.length) {
            on(document, 'pointerlockchange', () => this.lockChanged(document.pointerLockElement === view));
            on(document, 'pointerlockerror', () => this.lockChanged(false));
            on(document, 'mousemove', (event) => {
                if (document.pointerLockElement !== view) return;
                const rect = view.getBoundingClientRect();
                this.moveX += event.movementX * (rect.width ? 480 / rect.width : 1);
                this.moveY += -event.movementY * (rect.height ? 270 / rect.height : 1);
            });
            // the browser only hands the pointer over while the viewer is doing something
            on(view, 'pointerdown', () => { if (this.wantLock && !this.locked) this.requestLock(); });
        }
        if (s.clipboard.length) {
            on(document, 'paste', (event) => {
                if (!vm.running) return;
                const tag = event.target?.tagName;
                if (tag === 'INPUT' || tag === 'TEXTAREA') return;
                const text = event.clipboardData?.getData('text/plain');
                if (typeof text === 'string') {
                    this.write('clipboard', text);
                    this.last.clipboard = text;
                    this.notify('작품이 붙여 넣은 글을 받았습니다');
                }
            });
        }
    }

    read(slot) {
        const i = this.slots[slot][0];
        return i === undefined ? undefined : this.vm.globalGet[i]();
    }

    write(slot, value) {
        for (const i of this.slots[slot]) this.vm.globalSet[i](value);
    }

    requestLock() {
        try {
            const result = this.view.requestPointerLock();
            if (result && typeof result.catch === 'function') result.catch(() => {});
        } catch { /* refused */ }
    }

    lockChanged(on) {
        this.locked = on;
        this.write('lock', on ? 1 : 0);
        this.last.lock = on ? 1 : 0;
        if (!on) {
            this.wantLock = false;
            this.moveX = 0;
            this.moveY = 0;
            this.write('deltaX', 0);
            this.write('deltaY', 0);
        }
    }

    /** The work started: what the variables hold now is where it begins, not something it wrote. */
    started() {
        markRunner(this.vm);
        this.write('buttons', this.buttons);
        this.moveX = this.moveY = this.wheelX = this.wheelY = 0;
        this.wheeled = false;
        this.wantLock = false;
        this.last.clipboard = this.read('clipboard');
        this.last.cursor = this.read('cursor');
        this.last.lock = this.read('lock');
    }

    stopped() {
        this.buttons = 0;
        this.wantLock = false;
        if (document.pointerLockElement === this.view) document.exitPointerLock();
        this.view.style.cursor = '';
    }

    /** After a frame: what came in from the page goes in, what the work wrote goes out. */
    frame() {
        const s = this.slots;
        if (!s.any) return;
        if (this.wheeled) {
            this.wheeled = false;
            this.write('scrollX', this.wheelX);
            this.write('scrollY', this.wheelY);
            this.wheelX = 0;
            this.wheelY = 0;
            if (s.scrollMessage) this.vm.castQueue.push(s.scrollMessage);
        }
        if (this.locked) {
            this.write('deltaX', this.moveX);
            this.write('deltaY', this.moveY);
            this.moveX = 0;
            this.moveY = 0;
        }
        if (s.cursor.length) {
            const value = this.read('cursor');
            if (value !== this.last.cursor) {
                this.last.cursor = value;
                const keyword = String(value).trim().toLowerCase();
                this.view.style.cursor = CURSORS.has(keyword) ? keyword : '';
            }
        }
        if (s.clipboard.length) {
            const value = this.read('clipboard');
            if (value !== this.last.clipboard) {
                this.last.clipboard = value;
                const text = String(value);
                const done = navigator.clipboard?.writeText(text);
                if (done) done.then(() => this.notify('작품이 글을 복사했습니다'), () => {});
            }
        }
        if (s.lock.length) {
            const value = this.read('lock');
            if (value !== this.last.lock) {
                this.last.lock = value;
                const want = truthy(value);
                if (want && !this.locked) {
                    this.wantLock = true;
                    this.requestLock();
                    if (!navigator.userActivation?.isActive) this.notify('화면을 누르면 작품이 마우스를 잡습니다 (Esc 로 풀기)');
                } else if (!want) {
                    this.wantLock = false;
                    if (this.locked) document.exitPointerLock();
                }
            }
        }
    }

    dispose() {
        for (const fn of this.cleanups) fn();
        this.cleanups = [];
        this.stopped();
    }
}
