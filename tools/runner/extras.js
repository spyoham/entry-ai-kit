/**
 * Names a work can use to reach what the browser has and Entry does not. They are the names
 * tessvm gave them, so that a work written for it runs here unchanged; on Entry itself they are
 * ordinary variables that nothing touches.
 *
 *   $ACCEL               read   1 on this runner
 *   $TESSVM              read   1 when the runner behaves as tessvm does (see Vm's tessvm option)
 *   $GPU_STATE           read   2 while the graphics card runs a loop of a function named $GPU ..., 1 while that is being
 *                               got ready, 0 when the processor runs them all (see gpu.js)
 *   $GPU_LEFT            read   how many loops of such functions have been asked for and are still being got ready
 *   $GPU_LISTS           read   1: a list whose own name begins with $GPU stays on the card (see gpu.js)
 *   $GPU_SEND            write  changing it sends such lists to the card anew
 *   $M_BUTTONS           read   pressed mouse buttons as a bitmask   (also $MOUSE_BUTTONS)
 *   $M_LOCK              both   1 holds the pointer, 0 gives it back (also $MOUSE_LOCK)
 *   $DELTA_X, $DELTA_Y   read   pointer movement of the frame while held, stage units
 *   $SCROLL_X, $SCROLL_Y read   wheel movement of the frame (notches); the signal $SCROLL is raised
 *   $CURSOR              write  a css cursor keyword for the stage
 *   $CLIPBOARD           both   what the viewer pasted / what to copy
 *
 * A screen of pixels (the stage's own drawing is by strokes and sprites, which is no way to show a
 * photograph):
 *   $SCREEN  (a list)    write  a pixel an item, 0xRRGGBB (r * 65536 + g * 256 + b), row after row from the top
 *   $SCREEN_W, $SCREEN_H write  its size in pixels; 0 takes the screen away
 *   $SCREEN_FRAME        write  changing it shows what the list holds now. The picture fills the stage
 *                               (kept in proportion, black around it) behind every object.
 *
 * A file from the viewer's computer (it is read here and goes nowhere):
 *   $FILE    (a list)    read   the bytes of the file dropped on the stage or picked, a byte an item
 *   $FILE_NAME           read   its name
 *   $FILE_N              read   how many files have come since the start; the signal $FILE is raised too
 *   $FILE_OPEN           write  1, or the endings to offer such as ".jpg,.png": opens the window to pick a file
 *
 * A socket (a WebSocket to an address the work names; the viewer is asked before the first
 * connection to an address, and the answer is kept):
 *   $SOCKET_URL          write  "ws://..." or "wss://..." connects, anything else closes.
 *                               "http://..." or "https://..." connects to a socket.io server (sio.js):
 *                               there a text is the event 'say' and bytes are the event 'pic'
 *   $SOCKET_STATE        read   0 closed, 1 connecting (or the viewer is being asked), 2 open
 *   $SOCKET_IN  (a list) read   the bytes of the newest message of bytes (one that the work did not
 *                               get to see before the next came is dropped: the newest counts)
 *   $SOCKET_N            read   how many messages of bytes have come
 *   $SOCKET_TEXT         read   the newest message of text;  $SOCKET_TEXT_N  how many have come
 *   $SOCKET_OUT (a list) write  bytes to send;  $SOCKET_SEND  write 1: sends them now
 *   $SOCKET_SAY          write  a text: sends it (and is emptied)
 *   $SOCKET_BUSY         read   bytes that were sent and have not left yet
 *
 * The viewer's screen, as JPEG pictures (the browser asks the viewer what to show: the screen, a
 * window or a tab):
 *   $CAPTURE_ON          write  1 starts (2: a tab is offered first), 0 stops
 *   $CAPTURE_STATE       read   0 no, 1 the viewer is being asked, 2 running
 *   $CAPTURE_W           write  the widest picture in pixels (1280 when 0)
 *   $CAPTURE_Q           write  the JPEG quality, 1 to 100 (60 when 0)
 *   $CAPTURE_FPS         write  pictures a second (10 when 0)
 *   $CAPTURE    (a list) read   the bytes of the newest picture;  $CAPTURE_N  how many have come
 *   $CAPTURE_SEND        write  1: every picture also goes out through the socket at once. A work
 *                               could send them itself, but a page that is not seen stands still,
 *                               and the page is not seen while the viewer looks at what is shown.
 *
 * Only global variables count. The runtime's variables are plain closure variables, so what a
 * work wrote is found by looking at them after every frame.
 */
import { SocketIo } from './sio.js';

const NAMES = {
    tessvm: ['$TESSVM'],
    accel: ['$ACCEL'],
    gpu: ['$GPU_STATE'],
    clipboard: ['$CLIPBOARD'],
    cursor: ['$CURSOR'],
    lock: ['$MOUSE_LOCK', '$M_LOCK'],
    buttons: ['$MOUSE_BUTTONS', '$M_BUTTONS'],
    deltaX: ['$DELTA_X'],
    deltaY: ['$DELTA_Y'],
    scrollX: ['$SCROLL_X'],
    scrollY: ['$SCROLL_Y'],
    screenW: ['$SCREEN_W'],
    screenH: ['$SCREEN_H'],
    screenFrame: ['$SCREEN_FRAME'],
    fileName: ['$FILE_NAME'],
    fileCount: ['$FILE_N'],
    fileOpen: ['$FILE_OPEN'],
    socketUrl: ['$SOCKET_URL'],
    socketState: ['$SOCKET_STATE'],
    socketCount: ['$SOCKET_N'],
    socketText: ['$SOCKET_TEXT'],
    socketTextCount: ['$SOCKET_TEXT_N'],
    socketSend: ['$SOCKET_SEND'],
    socketSay: ['$SOCKET_SAY'],
    socketBusy: ['$SOCKET_BUSY'],
    captureOn: ['$CAPTURE_ON'],
    captureState: ['$CAPTURE_STATE'],
    captureCount: ['$CAPTURE_N'],
    captureW: ['$CAPTURE_W'],
    captureQ: ['$CAPTURE_Q'],
    captureFps: ['$CAPTURE_FPS'],
    captureSend: ['$CAPTURE_SEND'],
};
const SOCKET_IN_LIST = '$SOCKET_IN';
const SOCKET_OUT_LIST = '$SOCKET_OUT';
const CAPTURE_LIST = '$CAPTURE';
/**
 * What is written into them here, as the compiler's types (compiler.js, TY): W a whole number, R any
 * number, T a text, 0 nothing (they are only read). With what the work itself writes it gives the kinds
 * of values each of them can hold; a variable of such a name that is not listed can hold anything.
 */
const W = 1;
const R = 3;
const T = 4;
export const WRITTEN = {
    variables: {
        $TESSVM: W, $ACCEL: W, $GPU_STATE: W, $GPU_LEFT: W, $GPU_LISTS: W, $GPU_SEND: 0, $CLIPBOARD: T, $CURSOR: 0, $MOUSE_LOCK: W, $M_LOCK: W, $MOUSE_BUTTONS: W, $M_BUTTONS: W,
        $DELTA_X: R, $DELTA_Y: R, $SCROLL_X: R, $SCROLL_Y: R, $SCREEN_W: 0, $SCREEN_H: 0, $SCREEN_FRAME: 0,
        $FILE_NAME: T, $FILE_N: W, $FILE_OPEN: W,
        $SOCKET_URL: 0, $SOCKET_STATE: W, $SOCKET_N: W, $SOCKET_TEXT: T, $SOCKET_TEXT_N: W, $SOCKET_SEND: W, $SOCKET_SAY: T, $SOCKET_BUSY: W,
        $CAPTURE_ON: W, $CAPTURE_STATE: W, $CAPTURE_N: W, $CAPTURE_W: 0, $CAPTURE_Q: 0, $CAPTURE_FPS: 0, $CAPTURE_SEND: 0,
    },
    lists: { $SCREEN: 0, $FILE: W, $SOCKET_IN: W, $SOCKET_OUT: 0, $CAPTURE: W },
};
/** Where the viewer's answers about sockets are kept (localStorage): this + the address's host. */
const SOCKET_ALLOWED = 'entry-accel-socket:';
/**
 * Makes the JPEG pictures of the screen, away from the page's own thread (which the work keeps
 * busy): it reads the frames as the browser has them and makes a picture of those that are due.
 * Nothing hangs on a timer or on the page being drawn, so it goes on while the page is not seen.
 */
const CAPTURE_WORKER = `
let fps = 10, limit = 1280, quality = 0.6, next = 0, canvas = null;
onmessage = async (event) => {
    const d = event.data;
    if (d.fps) { fps = d.fps; limit = d.limit; quality = d.quality; }
    if (!d.readable) return;
    const reader = d.readable.getReader();
    for (;;) {
        let got;
        try { got = await reader.read(); } catch (err) { break; }
        if (got.done) break;
        const frame = got.value;
        // (the frames come a little early or late: one is taken when it is nearer to its time than the next would be)
        const now = performance.now(), every = 1000 / fps;
        if (now < next - every / 2) { frame.close(); continue; }
        next = Math.max(next + every, now + every / 2);
        const fw = frame.displayWidth, fh = frame.displayHeight;
        const scale = Math.min(1, limit / fw);
        const w = Math.max(2, Math.round(fw * scale)), h = Math.max(2, Math.round(fh * scale));
        if (!canvas || canvas.width !== w || canvas.height !== h) canvas = new OffscreenCanvas(w, h);
        // (a canvas kept in memory: one on the graphics card has to be read back for every picture)
        canvas.getContext('2d', { willReadFrequently: true, alpha: false }).drawImage(frame, 0, 0, w, h);
        frame.close();
        try {
            const buffer = await (await canvas.convertToBlob({ type: 'image/jpeg', quality })).arrayBuffer();
            postMessage({ jpeg: buffer }, [buffer]);
        } catch (err) { /* this one is left out */ }
    }
    postMessage({ end: true });
};
`;
/** The longest message a work is given. */
export const SOCKET_LIMIT = 64 * 1024 * 1024;
const SCREEN_LIST = '$SCREEN';
const FILE_LIST = '$FILE';
const FILE_MESSAGE = '$FILE';
/** The longest file a work is given: every byte becomes an item of a list. */
export const FILE_LIMIT = 256 * 1024 * 1024;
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
    const fileMessage = model.messages.find((m) => m.name === FILE_MESSAGE);
    slots.fileMessage = fileMessage ? fileMessage.id : null;
    slots.screenList = model.lists.findIndex((v) => v.name === SCREEN_LIST);
    slots.fileList = model.lists.findIndex((v) => v.name === FILE_LIST);
    slots.socketIn = model.lists.findIndex((v) => v.name === SOCKET_IN_LIST);
    slots.socketOut = model.lists.findIndex((v) => v.name === SOCKET_OUT_LIST);
    slots.captureList = model.lists.findIndex((v) => v.name === CAPTURE_LIST);
    slots.any = any || Boolean(message) || slots.screenList >= 0 || slots.fileList >= 0;
    return slots;
}

/** The part that needs no browser: a headless run still answers $TESSVM. */
export function markRunner(vm) {
    const slots = (vm.extraSlots ??= findExtras(vm.model));
    for (const i of slots.accel) vm.globalSet[i](1);
    for (const i of slots.gpu) vm.globalSet[i](vm.gpu?.state ?? 0);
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
        this.last = { clipboard: undefined, cursor: undefined, lock: undefined, screenFrame: undefined, socketUrl: undefined, captureOn: undefined };
        this.cleanups = [];
        /** What the renderer draws behind the objects: { w, h, pixels (Uint32Array, 0xFFRRGGBB), version }, or canvas in place of pixels: a picture of the graphics card, its bytes in the same order. */
        this.screen = vm.screen = { w: 0, h: 0, pixels: null, canvas: null, version: 0 };
        this.fileCount = 0;
        this.fileTicket = 0;
        this.wantFile = false;
        this.accept = '';
        this.picker = null;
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
            // a second button pressed while one is held, or one of two let go, is no pointerdown and no
            // pointerup; the mouse events tell of each button (the release also away from the stage)
            on(view, 'mousedown', set);
            on(window, 'mouseup', (event) => { if (this.buttons) set(event); });
            on(view, 'pointercancel', () => { this.buttons = 0; this.write('buttons', 0); });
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
        if (s.fileList >= 0) {
            const hasFile = (event) => Array.from(event.dataTransfer?.types ?? []).includes('Files');
            // (a work that is not running leaves the file to the page: the player's own page opens works dropped on it)
            on(view, 'dragover', (event) => {
                if (!vm.running || !hasFile(event)) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = 'copy';
            });
            on(view, 'drop', (event) => {
                if (!vm.running || !hasFile(event)) return;
                event.preventDefault();
                event.stopPropagation();
                const file = event.dataTransfer.files[0];
                if (file) this.takeFile(file);
            });
            const picker = (this.picker = document.createElement('input'));
            picker.type = 'file';
            picker.style.display = 'none';
            view.appendChild(picker);
            this.cleanups.push(() => picker.remove());
            on(picker, 'change', () => {
                const file = picker.files[0];
                picker.value = '';
                if (file) this.takeFile(file);
            });
            // the browser only opens the window while the viewer is doing something
            on(view, 'pointerdown', () => { if (this.wantFile) this.openPicker(); });
            on(window, 'keydown', () => { if (this.wantFile) this.openPicker(); });
        }
        // the socket and the screen
        this.socket = null;
        this.socketAsk = null; // the box that asks the viewer
        this.socketBytes = null; // the newest message of bytes that the work has not been given
        this.socketTexts = [];
        this.socketCount = 0;
        this.socketTextCount = 0;
        this.capture = null; // { stream, worker, key }
        this.captureWant = 0;
        this.captureBytes = null;
        this.captureCount = 0;
        if (s.captureOn.length) {
            // the browser only asks what to show while the viewer is doing something
            on(view, 'pointerdown', () => { if (this.captureWant) this.startCapture(); });
            on(window, 'keydown', () => { if (this.captureWant) this.startCapture(); });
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

    openPicker() {
        this.wantFile = false;
        if (!this.picker) return;
        this.picker.accept = this.accept;
        try { this.picker.click(); } catch { /* refused */ }
    }

    /** The bytes of a file into the list $FILE; the work hears of it through $FILE_N and the signal. */
    takeFile(file) {
        const vm = this.vm;
        if (!vm.running) { this.notify('작품을 시작한 뒤에 파일을 넣어 주세요'); return; }
        if (file.size > FILE_LIMIT) { this.notify(`파일이 너무 큽니다 (${Math.round(FILE_LIMIT / 1048576)} MB 까지)`); return; }
        const ticket = ++this.fileTicket;
        file.arrayBuffer().then((buffer) => {
            if (ticket !== this.fileTicket || !vm.running) return;
            const bytes = new Uint8Array(buffer);
            vm.fillList(this.slots.fileList, bytes);
            this.write('fileName', file.name);
            this.fileCount++;
            this.write('fileCount', this.fileCount);
            if (this.slots.fileMessage) vm.castQueue.push(this.slots.fileMessage);
        }, () => this.notify('파일을 읽지 못했습니다'));
    }

    /* ---------------------------------------------------------------- the socket --- */

    setSocketState(n) { this.write('socketState', n); }

    closeSocket() {
        this.socketAsk?.remove();
        this.socketAsk = null;
        const ws = this.socket;
        this.socket = null;
        if (ws) { ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null; try { ws.close(); } catch { /* gone */ } }
        this.socketBytes = null;
        this.socketTexts = [];
        if (this.slots.socketState.length) this.setSocketState(0);
    }

    /** The work named an address: the viewer is asked once for each host. */
    wantSocket(value) {
        this.closeSocket();
        const text = typeof value === 'string' ? value.trim() : '';
        let url = null;
        try { url = new URL(text); } catch { /* not an address */ }
        if (!url || !['ws:', 'wss:', 'http:', 'https:'].includes(url.protocol)) {
            if (text !== '' && text !== '0') this.notify('소켓 주소는 ws:// · wss:// (웹소켓) 또는 http:// · https:// (socket.io) 로 시작해야 합니다');
            return;
        }
        this.setSocketState(1);
        let allowed = false;
        try { allowed = localStorage.getItem(SOCKET_ALLOWED + url.host) === '1'; } catch { /* no storage */ }
        if (allowed) { this.openSocket(url.href); return; }
        const box = (this.socketAsk = document.createElement('div'));
        box.className = 'ea-socket-ask';
        box.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:40;max-width:80%;padding:14px 16px;border-radius:10px;' +
            'background:#1c2333;color:#fff;font:13px/1.5 "Nanum Gothic","Malgun Gothic",sans-serif;text-align:center;box-shadow:0 6px 24px rgba(0,0,0,.5);pointer-events:auto;';
        const line = document.createElement('div');
        line.textContent = '이 작품이 아래 주소에 연결하려고 합니다. 작품이 보내는 것이 그 서버로 갑니다.';
        const where = document.createElement('div');
        where.textContent = url.href;
        where.style.cssText = 'margin:6px 0 10px;font-weight:bold;word-break:break-all;';
        box.append(line, where);
        const button = (label, color, fn) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.textContent = label;
            b.style.cssText = `margin:0 4px;padding:5px 16px;border:0;border-radius:14px;background:${color};color:#fff;font:inherit;cursor:pointer;`;
            b.addEventListener('click', (event) => { event.stopPropagation(); box.remove(); this.socketAsk = null; fn(); });
            b.addEventListener('pointerdown', (event) => event.stopPropagation());
            box.appendChild(b);
            return b;
        };
        button('연결', '#4f80ff', () => {
            try { localStorage.setItem(SOCKET_ALLOWED + url.host, '1'); } catch { /* no storage */ }
            this.openSocket(url.href);
        }).className = 'ea-socket-yes';
        button('거절', '#5b6478', () => { this.setSocketState(0); this.notify('연결하지 않았습니다'); }).className = 'ea-socket-no';
        this.view.appendChild(box);
    }

    /**
     * Chrome asks the viewer before a page of a public site reaches a server on this computer or in
     * this house ("local network access"), and refuses when they said no: -> 'granted', 'prompt',
     * 'denied', or '' where the browser has no such rule (or the address is not a local one).
     */
    async localAccess(href) {
        let name = '';
        try { name = new URL(href).hostname.replace(/^\[|\]$/g, ''); } catch { return ''; }
        const loop = name === 'localhost' || name.endsWith('.localhost') || /^127\./.test(name) || name === '::1';
        const near = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(name) || name.endsWith('.local');
        if (!loop && !near) return '';
        if (!/^https?:$/.test(location.protocol) || /^(localhost|127\.|\[::1\])/.test(location.hostname)) return '';
        for (const permission of [loop ? 'loopback-network' : 'local-network', 'local-network-access']) {
            try { return (await navigator.permissions.query({ name: permission })).state; } catch { /* not a name this browser knows */ }
        }
        return '';
    }

    openSocket(href) {
        let ws;
        try { ws = /^http/.test(href) ? new SocketIo(href) : new WebSocket(href); } catch {
            this.setSocketState(0);
            // (an https page may only use ws:// for this computer itself)
            this.notify(location.protocol === 'https:' && /^(ws|http):/.test(href)
                ? 'https 페이지에서는 다른 컴퓨터에 ws:// · http:// 로 연결할 수 없습니다. wss:// 나 https:// 주소가 필요합니다'
                : '소켓을 열지 못했습니다');
            return;
        }
        const LOCAL_HOW = '주소 표시줄 왼쪽의 사이트 설정에서 "로컬 네트워크 액세스"(이 기기의 앱)를 허용한 뒤 다시 연결해 주세요';
        this.localAccess(href).then((state) => {
            if (this.socket !== ws || ws.readyState !== 0) return;
            if (state === 'prompt') this.notify('크롬이 이 컴퓨터의 서버에 연결해도 되는지 물으면 [허용]을 눌러 주세요');
            else if (state === 'denied') this.notify('크롬이 이 컴퓨터의 서버로 가는 연결을 막고 있습니다. ' + LOCAL_HOW);
        });
        ws.binaryType = 'arraybuffer';
        this.socket = ws;
        ws.onopen = () => { if (this.socket === ws) this.setSocketState(2); };
        ws.onmessage = (event) => {
            if (this.socket !== ws) return;
            if (typeof event.data === 'string') {
                if (this.socketTexts.length < 1000) this.socketTexts.push(event.data);
            } else if (event.data.byteLength <= SOCKET_LIMIT) this.socketBytes = new Uint8Array(event.data);
        };
        ws.onclose = () => { if (this.socket === ws) { this.socket = null; this.setSocketState(0); } };
        ws.onerror = () => {
            if (this.socket !== ws) return;
            const opened = ws.readyState === 1;
            this.localAccess(href).then((state) => {
                if (state === 'denied') this.notify('크롬이 이 컴퓨터의 서버로 가는 연결을 막았습니다. ' + LOCAL_HOW);
                else this.notify(opened ? '소켓 연결에 문제가 생겼습니다' : '서버에 연결하지 못했습니다. 서버가 켜져 있는지, 주소가 맞는지 확인해 주세요');
            });
        };
    }

    /* ---------------------------------------------------------------- the screen --- */

    stopCapture() {
        this.captureWant = 0;
        const c = this.capture;
        this.capture = null;
        this.captureBytes = null;
        if (c) {
            c.worker.terminate();
            for (const track of c.stream.getTracks()) { track.onended = null; track.stop(); }
        }
        if (this.slots.captureState.length) this.write('captureState', 0);
    }

    startCapture() {
        const kind = this.captureWant;
        this.captureWant = 0;
        const ask = navigator.mediaDevices?.getDisplayMedia;
        if (!ask || typeof MediaStreamTrackProcessor !== 'function') { this.notify('이 브라우저에서는 화면을 보낼 수 없습니다'); this.captureGone(); return; }
        const fps = Math.min(60, Math.max(1, Number(this.read('captureFps')) || 10));
        const ticket = (this.captureTicket = (this.captureTicket ?? 0) + 1);
        ask.call(navigator.mediaDevices, { video: { displaySurface: kind === 2 ? 'browser' : 'monitor', frameRate: { ideal: fps, max: 60 } }, audio: false }).then((stream) => {
            if (ticket !== this.captureTicket || !this.vm.running) { for (const t of stream.getTracks()) t.stop(); return; }
            const track = stream.getVideoTracks()[0];
            const readable = new MediaStreamTrackProcessor({ track }).readable;
            const worker = new Worker(URL.createObjectURL(new Blob([CAPTURE_WORKER], { type: 'text/javascript' })));
            const c = (this.capture = { stream, worker, key: '' });
            worker.onmessage = (event) => {
                if (event.data.jpeg) this.captured(c, event.data.jpeg);
                else if (event.data.end && this.capture === c) { this.notify('화면 보내기가 끝났습니다'); this.captureGone(); }
            };
            track.onended = () => { if (this.capture === c) { this.notify('화면 보내기가 끝났습니다'); this.captureGone(); } };
            this.captureSettings();
            worker.postMessage({ readable }, [readable]);
            this.write('captureState', 2);
        }, () => { if (ticket === this.captureTicket) { this.notify('화면을 고르지 않았습니다'); this.captureGone(); } });
    }

    /** The capture ended by itself: the work sees 0 in $CAPTURE_ON as well. */
    captureGone() {
        this.stopCapture();
        this.write('captureOn', 0);
        this.last.captureOn = 0;
    }

    /** The worker made a picture: for the work at its next frame, and out through the socket now. */
    captured(c, buffer) {
        if (this.capture !== c) return;
        this.captureBytes = new Uint8Array(buffer);
        const ws = this.socket;
        // (a socket that does not keep up gets the next picture, not this one too)
        if (truthy(this.read('captureSend')) && ws && ws.readyState === 1 && ws.bufferedAmount < 4 * 1048576) ws.send(buffer);
    }

    /** What the work wants of the pictures, to the worker when it changed. */
    captureSettings() {
        const c = this.capture;
        if (!c) return;
        const fps = Math.min(60, Math.max(1, Number(this.read('captureFps')) || 10));
        const limit = Math.min(4096, Math.max(16, Math.floor(Number(this.read('captureW')) || 1280)));
        const quality = Math.min(100, Math.max(1, Number(this.read('captureQ')) || 60)) / 100;
        const key = fps + '/' + limit + '/' + quality;
        if (key === c.key) return;
        c.key = key;
        c.worker.postMessage({ fps, limit, quality });
        c.stream.getVideoTracks()[0]?.applyConstraints({ frameRate: { ideal: fps, max: 60 } }).catch(() => {});
    }

    /** Copies the list $SCREEN, as it is now, to where the renderer takes the picture from. (Or the graphics card has it, and it goes there without a way round.) */
    showScreen() {
        const screen = this.screen;
        const w = Math.floor(Number(this.read('screenW')) || 0);
        const h = Math.floor(Number(this.read('screenH')) || 0);
        screen.version++;
        screen.canvas = this.vm.gpu?.picture(this.slots.screenList, w, h) ?? null;
        if (screen.canvas) { screen.w = w; screen.h = h; return; }
        const L = this.slots.screenList >= 0 ? this.vm.listItems(this.slots.screenList) : null;
        if (!L || !(w > 0) || !(h > 0) || w * h > L.length) { screen.w = 0; screen.h = 0; return; }
        const n = w * h;
        if (!screen.pixels || screen.pixels.length !== n) screen.pixels = new Uint32Array(n);
        const px = screen.pixels;
        for (let i = 0; i < n; i++) px[i] = L[i] | 0xff000000;
        screen.w = w;
        screen.h = h;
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
        this.last.screenFrame = this.read('screenFrame');
        this.screen.w = 0;
        this.screen.h = 0;
        this.screen.version++;
        this.fileCount = 0;
        this.fileTicket++;
        this.wantFile = false;
        this.write('fileCount', 0);
        this.closeSocket();
        this.stopCapture();
        this.socketCount = this.socketTextCount = this.captureCount = 0;
        this.write('socketCount', 0);
        this.write('socketTextCount', 0);
        this.write('captureCount', 0);
        this.last.socketUrl = this.read('socketUrl');
        this.last.captureOn = this.read('captureOn');
        // (an address the work starts with is as good as one it writes)
        if (this.slots.socketUrl.length && typeof this.last.socketUrl === 'string' && /^(wss?|https?):/.test(this.last.socketUrl.trim())) this.wantSocket(this.last.socketUrl);
    }

    stopped() {
        this.buttons = 0;
        this.wantLock = false;
        if (document.pointerLockElement === this.view) document.exitPointerLock();
        this.view.style.cursor = '';
        this.wantFile = false;
        this.fileTicket++;
        if (this.screen.w) { this.screen.w = 0; this.screen.h = 0; this.screen.version++; }
        this.closeSocket?.();
        this.stopCapture?.();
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
        if (s.screenFrame.length) {
            const value = this.read('screenFrame');
            if (value !== this.last.screenFrame) {
                this.last.screenFrame = value;
                this.showScreen();
            }
        }
        if (s.fileOpen.length) {
            const value = this.read('fileOpen');
            if (truthy(value)) {
                this.write('fileOpen', 0);
                this.accept = typeof value === 'string' && value.trim().startsWith('.') ? value.trim() : '';
                this.wantFile = true;
                if (navigator.userActivation?.isActive) this.openPicker();
                else this.notify('화면을 누르면 파일을 고르는 창이 열립니다');
            }
        }
        if (s.socketUrl.length) {
            const value = this.read('socketUrl');
            if (value !== this.last.socketUrl) {
                this.last.socketUrl = value;
                this.wantSocket(value);
            }
            const ws = this.socket;
            const open = ws && ws.readyState === 1;
            if (s.socketSend.length && truthy(this.read('socketSend'))) {
                this.write('socketSend', 0);
                if (open && s.socketOut >= 0) ws.send(Uint8Array.from(this.vm.listItems(s.socketOut), (x) => Number(x) & 255));
            }
            if (s.socketSay.length) {
                const say = this.read('socketSay');
                if (say !== '' && say !== 0) {
                    this.write('socketSay', '');
                    if (open) ws.send(String(say));
                }
            }
            if (s.socketBusy.length) this.write('socketBusy', ws ? ws.bufferedAmount : 0);
            if (this.socketTexts.length) {
                // (one a frame, so that the work sees every one of them)
                this.write('socketText', this.socketTexts.shift());
                this.write('socketTextCount', ++this.socketTextCount);
            }
            if (this.socketBytes && s.socketIn >= 0) {
                const bytes = this.socketBytes;
                this.socketBytes = null;
                this.vm.fillList(s.socketIn, bytes);
                this.write('socketCount', ++this.socketCount);
            }
        }
        if (s.captureOn.length) {
            const value = this.read('captureOn');
            if (value !== this.last.captureOn) {
                this.last.captureOn = value;
                this.stopCapture();
                if (truthy(value)) {
                    this.captureWant = Number(value) === 2 ? 2 : 1;
                    this.write('captureState', 1);
                    if (navigator.userActivation?.isActive) this.startCapture();
                    else this.notify('화면을 누르면 보낼 화면을 고르는 창이 열립니다');
                }
            }
            this.captureSettings();
            if (this.captureBytes && s.captureList >= 0) {
                const bytes = this.captureBytes;
                this.captureBytes = null;
                this.vm.fillList(s.captureList, bytes);
                this.write('captureCount', ++this.captureCount);
            }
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
