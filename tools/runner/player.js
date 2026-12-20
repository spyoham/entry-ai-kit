/**
 * The player: a stage with its controls in a page. It makes the runtime for a project, loads the
 * pictures and sounds, feeds the keyboard and the pointer in and runs the frames.
 *
 *   const player = new Player(element, { mode: 'entry', onChange });
 *   await player.load(projectJson, resolveAsset);     // resolveAsset(asset, 'image' | 'sound') -> Blob | null
 *   player.setMode('js');  player.start();  player.stop();
 *
 * Frames come at Entry's pace: a timer of floor(1000 / speed) ms, which is 62.5 frames a second
 * for a work of speed 60. A frame that takes longer than that is followed at once by the next. The
 * frames run from a timer of their own; the picture is drawn once per screen refresh, and only
 * when a frame ran since the last one, however long drawing takes.
 */
import { Vm } from './runtime.js';
import { Renderer, STAGE_W, STAGE_H } from './render.js';
import { Overlay, OVERLAY_CSS } from './ui.js';
import { loadAssets } from './assets.js';
import { AudioOut } from './audio.js';
import { Extras } from './extras.js';
import { Bridge } from './bridge.js';
import { measureTextBox } from './text.js';
import { pick } from './collide.js';

export const MODES = {
    entry: { label: '엔트리 연산', hint: '엔트리와 똑같은 계산 결과 (0.1 + 0.2 = 0.3)' },
    js: { label: 'JS 연산', hint: '자바스크립트 계산 그대로, 더 빠름 (0.1 + 0.2 = 0.30000000000000004)' },
};

export const PLAYER_CSS = `
.ea-player { display: flex; flex-direction: column; width: 100%; background: #1f2430; color: #e8eaf0; border-radius: 8px; overflow: hidden;
  font-family: "Nanum Gothic", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif; font-size: 13px; line-height: 1.4; user-select: none; }
.ea-player * { box-sizing: border-box; }
.ea-stage { position: relative; width: 100%; aspect-ratio: 16 / 9; background: #fff; overflow: hidden; touch-action: none; outline: none; }
.ea-stage canvas { position: absolute; left: 0; top: 0; width: 100%; height: 100%; display: block; }
.ea-player:fullscreen { border-radius: 0; justify-content: center; background: #000; }
.ea-player:fullscreen .ea-stage { width: min(100vw, calc((100vh - 40px) * 16 / 9)); align-self: center; }
.ea-cover { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px;
  background: rgba(20, 24, 34, 0.55); color: #fff; text-align: center; padding: 16px; }
.ea-cover[hidden] { display: none; }
.ea-cover button { width: 84px; height: 84px; border-radius: 50%; border: 0; background: #4f80ff; color: #fff; font-size: 34px; cursor: pointer;
  padding-left: 8px; box-shadow: 0 4px 18px rgba(0, 0, 0, 0.35); }
.ea-cover button:hover { background: #3d6ef0; }
.ea-cover .ea-progress { width: min(60%, 320px); height: 6px; border-radius: 3px; background: rgba(255, 255, 255, 0.25); overflow: hidden; }
.ea-cover .ea-progress i { display: block; height: 100%; width: 0; background: #4f80ff; }
.ea-bar { display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 8px; flex: none; }
.ea-bar button, .ea-bar select { height: 28px; border-radius: 6px; border: 1px solid #3a4152; background: #2b3242; color: inherit; font: inherit; cursor: pointer; padding: 0 10px; }
.ea-bar button:hover, .ea-bar select:hover { background: #343c4f; }
.ea-bar .ea-run { min-width: 68px; background: #4f80ff; border-color: #4f80ff; color: #fff; font-weight: bold; }
.ea-bar .ea-run.ea-on { background: #e5484d; border-color: #e5484d; }
.ea-side { display: inline-flex; align-items: center; gap: 6px; flex: none; }
.ea-bar label { display: flex; align-items: center; gap: 4px; cursor: pointer; white-space: nowrap; margin: 0; color: inherit; font: inherit; }
/* the page the player sits in may have reset its form controls: give them their looks back */
.ea-player select { appearance: auto; -webkit-appearance: menulist; padding-right: 4px; margin: 0; width: auto; }
.ea-player input[type=checkbox] { appearance: auto; -webkit-appearance: checkbox; position: static; opacity: 1; width: 14px; height: 14px; margin: 0; flex: none; }
.ea-player input[type=range] { appearance: auto; -webkit-appearance: auto; opacity: 1; padding: 0; border: 0; background: transparent; }
.ea-player button { margin: 0; text-transform: none; letter-spacing: normal; line-height: 1; min-width: 0; }
.ea-player canvas { max-width: none; }
.ea-bar .ea-info { margin-left: auto; color: #9aa3b5; font-variant-numeric: tabular-nums; white-space: nowrap; }
.ea-bar .ea-msg { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #c9cfdb; }
.ea-bar .ea-msg.ea-bad { color: #ff8f8f; }
.ea-toast { position: absolute; left: 50%; bottom: 14px; transform: translateX(-50%); max-width: 90%; background: rgba(20, 24, 34, 0.86); color: #fff;
  padding: 6px 12px; border-radius: 14px; font-size: 12px; pointer-events: none; opacity: 0; transition: opacity 0.2s; white-space: nowrap; }
.ea-toast.ea-show { opacity: 1; }
` + OVERLAY_CSS;

/** Entry's key numbers, from KeyboardEvent.code (Entry.Utils.inputToKeycode). */
const KEY_CODES = {
    ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Space: 32, Control: 17, ControlLeft: 17, ControlRight: 17,
    Shift: 16, Alt: 18, AltLeft: 18, AltRight: 18, Tab: 9, Escape: 27, Backspace: 8, Enter: 13,
    Left: 37, Up: 38, Right: 39, Down: 40, Spacebar: 32,
    ';': 186, Semicolon: 186, '=': 187, Equal: 187, ',': 188, Comma: 188, '-': 189, Minus: 189, '.': 190, Period: 190,
    '/': 191, Slash: 191, '`': 192, Backquote: 192, '[': 219, BracketLeft: 219, '\\': 220, Backslash: 220, ']': 221,
    BracketRight: 221, "'": 222, Quote: 222,
};
for (let i = 0; i < 26; i++) {
    KEY_CODES['Key' + String.fromCharCode(65 + i)] = 65 + i;
    KEY_CODES[String.fromCharCode(97 + i)] = 65 + i;
}
for (let i = 0; i < 10; i++) KEY_CODES[String(i)] = 48 + i;

export function keyCodeOf(event) {
    let code = event.code === undefined || event.code === '' ? event.key : event.code;
    if (!code) return null;
    code = code.replace('Digit', '').replace('Numpad', '');
    if (code.indexOf('Shift') > -1) code = code.replace('Left', '').replace('Right', '');
    return KEY_CODES[code] ?? null;
}

function el(tag, className, parent, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    if (parent) parent.appendChild(node);
    return node;
}

function installCss(doc) {
    if (doc.getElementById('ea-player-css')) return;
    const style = doc.createElement('style');
    style.id = 'ea-player-css';
    style.textContent = PLAYER_CSS;
    (doc.head ?? doc.documentElement).appendChild(style);
}

/**
 * Calls fn every ms milliseconds, also while the tab is hidden: a page's own timers are slowed to
 * one a second there, a worker's are not. Returns the function that stops it.
 */
function makeTicker(fn, ms, report = () => {}) {
    let fallback = 0;
    const plain = () => { if (!fallback) { fallback = setInterval(fn, ms); report('timer'); } };
    let worker = null;
    let url = '';
    try {
        url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${ms});`], { type: 'text/javascript' }));
        worker = new Worker(url);
        let first = true;
        worker.onmessage = () => { if (first) { first = false; report('worker'); } fn(); };
        worker.onerror = (event) => { event.preventDefault?.(); worker?.terminate(); worker = null; plain(); };
    } catch {
        plain();
    }
    return () => {
        worker?.terminate();
        if (url) URL.revokeObjectURL(url);
        if (fallback) clearInterval(fallback);
    };
}

export class Player {
    /**
     * @param root  an element to fill
     * @param opts  { mode, turbo, tessvm, user: { id, nickname }, onChange(player), vmOptions }
     */
    constructor(root, opts = {}) {
        this.root = root;
        this.opts = opts;
        this.mode = opts.mode === 'js' ? 'js' : 'entry';
        this.turbo = opts.turbo === true;
        this.tessvm = opts.tessvm ?? 'auto';
        this.vm = null;
        this.project = null;
        this.resolve = null;
        this.blobs = new Map();
        this.audio = new AudioOut();
        this.renderer = null;
        this.overlay = null;
        this.extras = null;
        this.building = 0;
        this.nextTick = 0;
        this.stat = { ticks: 0, tickTime: 0, since: 0, tps: 0, ms: 0 };
        this.disposers = [];

        installCss(root.ownerDocument);
        root.classList.add('ea-player');
        this.stage = el('div', 'ea-stage', root);
        this.stage.tabIndex = 0;
        this.canvas = el('canvas', '', this.stage);
        this.cover = el('div', 'ea-cover', this.stage);
        this.coverText = el('div', '', this.cover, '작품을 불러오는 중…');
        this.progress = el('div', 'ea-progress', this.cover);
        this.progressBar = el('i', '', this.progress);
        this.playButton = el('button', '', this.cover, '▶');
        this.playButton.type = 'button';
        this.playButton.title = '시작하기';
        this.playButton.hidden = true;
        this.toastNode = el('div', 'ea-toast', this.stage);

        const bar = el('div', 'ea-bar', root);
        this.runButton = el('button', 'ea-run', bar, '▶ 시작');
        this.runButton.type = 'button';
        this.modeSelect = el('select', '', bar);
        for (const [value, m] of Object.entries(MODES)) {
            const option = el('option', '', this.modeSelect, m.label);
            option.value = value;
            option.title = m.hint;
        }
        this.modeSelect.value = this.mode;
        this.modeSelect.title = '계산 방식';
        const turboLabel = el('label', '', bar);
        turboLabel.title = '프레임 제한 없이 가능한 만큼 빨리 돌립니다 (게임이 빨라집니다)';
        this.turboBox = el('input', '', turboLabel);
        this.turboBox.type = 'checkbox';
        this.turboBox.checked = this.turbo;
        el('span', '', turboLabel, '터보');
        this.message = el('span', 'ea-msg', bar);
        // where an extension written for tessvm's bar puts its badge (Entry Sync looks for this class)
        this.side = el('span', 'ea-side tessvm-bar-right', bar);
        this.info = el('span', 'ea-info', bar);
        this.fullButton = el('button', '', bar, '⛶');
        this.fullButton.type = 'button';
        this.fullButton.title = '전체 화면';

        this.listen();
        this.dirty = true;
        this.frame = this.frame.bind(this);
        this.raf = requestAnimationFrame(this.frame);
        // The frames have a timer of their own: they do not wait for the screen, and they go on in a
        // hidden tab (which gets no animation frames).
        this.lastDraw = 0;
        this.drawMs = 0;
        this.pumpFree = 0;
        /** What drives the frames: 'worker' (goes on in a hidden tab) or 'timer' (the page did not allow a worker). */
        this.ticker = '';
        this.stopTicker = makeTicker(() => this.pump(), 4, (kind) => { this.ticker = kind; });
    }

    /* ------------------------------------------------------------------- loading --- */

    /**
     * @param project  Entry project JSON
     * @param resolve  (asset, 'image' | 'sound') => Promise<Blob | null>
     */
    async load(project, resolve) {
        this.project = project;
        this.resolve = resolve;
        this.blobs.clear();
        await this.build();
    }

    /** Makes the runtime anew for the mode chosen (the pictures and sounds fetched before are reused). */
    async build() {
        const ticket = ++this.building;
        if (this.vm?.running) this.vm.stop();
        this.overlay?.dispose();
        this.extras?.dispose();
        this.overlay = null;
        this.extras = null;
        this.vm = null;
        this.bridge = null;
        this.unexpose();
        this.setMessage('');
        this.showCover('작품을 준비하는 중…', 0);
        await new Promise((r) => setTimeout(r, 0)); // let the cover show before the compiler takes the thread
        if (ticket !== this.building) return;

        let vm;
        const began = performance.now();
        try {
            vm = new Vm(this.project, { mode: this.mode, tessvm: this.tessvm, host: this.host(), ...(this.opts.vmOptions ?? {}) });
        } catch (err) {
            this.showCover(`작품을 읽지 못했습니다: ${err.message}`, null);
            this.setMessage(`오류: ${err.message}`, true);
            throw err;
        }
        this.compileMs = performance.now() - began;
        const cached = (asset, kind) => {
            const key = `${kind}:${asset.filename || asset.fileurl || asset.id}`;
            if (!this.blobs.has(key)) this.blobs.set(key, Promise.resolve(this.resolve ? this.resolve(asset, kind) : null).catch(() => null));
            return this.blobs.get(key);
        };
        const { missing } = await loadAssets(vm.model, cached, {
            audio: this.audio,
            onProgress: (done, total) => { if (ticket === this.building) this.showCover('그림과 소리를 불러오는 중…', total ? done / total : 1); },
        });
        if (ticket !== this.building) return;
        this.vm = vm;
        this.bridge = new Bridge(vm, { start: () => this.startNow(), stop: () => this.stopNow() });
        vm.reset();
        this.expose();
        if (!this.renderer) this.renderer = new Renderer(this.canvas, vm);
        else this.renderer.bind(vm);
        this.overlay = new Overlay(this.stage, vm);
        this.stage.appendChild(this.cover); // the cover and the notice stay on top of the boxes
        this.stage.appendChild(this.toastNode);
        this.extras = new Extras(vm, this.stage, (text) => this.toast(text));
        this.layout();
        this.draw();
        const notes = [];
        if (vm.unknown.length) notes.push(`지원하지 않는 블록 ${vm.unknown.length}종: ${vm.unknown.slice(0, 4).map(([type]) => type).join(', ')}${vm.unknown.length > 4 ? ' …' : ''}`);
        if (missing.length) notes.push(`못 불러온 그림·소리 ${missing.length}개`);
        this.setMessage(notes.join(' · '), notes.length > 0);
        this.showCover(null);
        this.sync();
        document.fonts?.ready.then(() => { if (this.vm === vm) this.fontsReady(); });
    }

    fontsReady() {
        const vm = this.vm;
        if (!vm) return;
        this.renderer?.fontsChanged();
        this.dirty = true;
        if (!vm.running) for (const item of vm.displayList) if (item.kind === 'entity' && item.type === 'textBox') measureTextBox(item);
    }

    host() {
        const user = this.opts.user ?? {};
        return {
            measureText: measureTextBox,
            showAsk: () => this.overlay?.showAsk(),
            hideAsk: () => this.overlay?.hideAsk(),
            playSound: (sound, opts) => this.audio.playSound(sound, opts),
            stopSounds: (filter) => this.audio.stopSounds(filter),
            playBgm: (sound) => this.audio.playBgm(sound),
            stopBgm: () => this.audio.stopBgm(),
            setVolume: (v) => this.audio.setVolume(v),
            setSpeed: (v) => this.audio.setSpeed(v),
            reset: () => { this.audio.reset(); this.bridge?.afterReset(); },
            beforeStop: () => this.bridge?.beforeStop(),
            started: () => { this.extras?.started(); this.sync(); },
            stopped: () => { this.extras?.stopped(); this.sync(); },
            error: (message, where) => this.setMessage(`오류로 멈춤: ${message}${where ? ` (${where})` : ''}`, true),
            userId: user.id !== undefined ? () => user.id : undefined,
            nickname: user.nickname !== undefined ? () => user.nickname : undefined,
            deviceType: () => (matchMedia('(pointer: coarse)').matches ? 'mobile' : 'desktop'),
            touchSupported: () => navigator.maxTouchPoints > 0,
            ...(this.opts.host ?? {}),
        };
    }

    /* ------------------------------------------------------------------ controls --- */

    get running() { return this.vm?.running === true; }

    /** The start button (through the bridge, so that what an extension put around start runs too). */
    start() {
        if (!this.vm || this.vm.running) return;
        this.bridge.start();
    }

    stop() {
        if (!this.vm || !this.vm.running) return;
        this.bridge.stop();
    }

    startNow() {
        const vm = this.vm;
        if (!vm || vm.running) return;
        this.audio.resume();
        this.setMessage('');
        this.nextTick = performance.now();
        vm.start();
        this.stage.focus({ preventScroll: true });
        this.sync();
    }

    stopNow() {
        const vm = this.vm;
        if (!vm || !vm.running) return;
        vm.stop();
        this.dirty = true;
        this.sync();
    }

    /**
     * Leaves the handles on the page: window.entryAccel (this player) and, when nothing else has
     * taken the name, window.tessvm in tessvm's shape for the extensions that look for it.
     */
    expose() {
        if (this.opts.expose === false) return;
        const win = this.root.ownerDocument.defaultView;
        const player = this;
        const handle = {
            accel: true,
            vm: this.bridge.vm,
            projectId: this.project?.id ?? null,
            get state() { return player.running ? 'run' : 'stop'; },
            start: () => this.start(),
            stop: () => this.stop(),
        };
        this.handle = handle;
        try {
            win.entryAccel = { player: this, get vm() { return player.vm; } };
            if (!win.tessvm || win.tessvm.accel) win.tessvm = handle;
        } catch { /* a page that does not let its window be written to */ }
    }

    unexpose() {
        const win = this.root.ownerDocument.defaultView;
        try {
            if (this.handle && win.tessvm === this.handle) delete win.tessvm;
            if (win.entryAccel?.player === this && !this.project) delete win.entryAccel;
        } catch { /* nothing to take back */ }
        this.handle = null;
    }

    async setMode(mode) {
        mode = mode === 'js' ? 'js' : 'entry';
        if (mode === this.mode && this.vm) return;
        this.mode = mode;
        this.modeSelect.value = mode;
        if (this.project) await this.build();
        this.opts.onChange?.(this);
    }

    /** Makes the runtime anew with the settings as they are now. */
    async rebuild() {
        if (this.project) await this.build();
    }

    setTurbo(on) {
        this.turbo = on === true;
        this.turboBox.checked = this.turbo;
        this.nextTick = performance.now();
        this.opts.onChange?.(this);
    }

    /** Brings the buttons in line with what the runtime is doing. */
    sync() {
        const on = this.running;
        this.runButton.textContent = on ? '■ 정지' : '▶ 시작';
        this.runButton.classList.toggle('ea-on', on);
        if (this.vm) {
            this.cover.hidden = on;
            this.playButton.hidden = on;
            if (!on) { this.coverText.textContent = ''; this.progress.hidden = true; }
        }
        this.opts.onChange?.(this);
    }

    /** text: what the cover says (null: ready, show the start button). progress: 0..1, or null for none. */
    showCover(text, progress = null) {
        this.cover.hidden = false;
        if (text === null) {
            this.coverText.textContent = '';
            this.progress.hidden = true;
            this.playButton.hidden = false;
            return;
        }
        this.coverText.textContent = text;
        this.playButton.hidden = true;
        this.progress.hidden = progress === null;
        if (progress !== null) this.progressBar.style.width = `${Math.round(progress * 100)}%`;
    }

    setMessage(text, bad = false) {
        this.message.textContent = text;
        this.message.title = text;
        this.message.classList.toggle('ea-bad', bad);
    }

    toast(text) {
        this.toastNode.textContent = text;
        this.toastNode.classList.add('ea-show');
        clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => this.toastNode.classList.remove('ea-show'), 2200);
    }

    /* --------------------------------------------------------------------- input --- */

    listen() {
        const on = (target, type, fn, opts) => {
            target.addEventListener(type, fn, opts);
            this.disposers.push(() => target.removeEventListener(type, fn, opts));
        };
        const win = this.root.ownerDocument.defaultView;
        on(this.runButton, 'click', () => (this.running ? this.stop() : this.start()));
        on(this.playButton, 'click', (event) => { event.stopPropagation(); this.start(); });
        on(this.modeSelect, 'change', () => { this.setMode(this.modeSelect.value).catch(() => {}); });
        on(this.turboBox, 'change', () => this.setTurbo(this.turboBox.checked));
        on(this.fullButton, 'click', () => {
            const doc = this.root.ownerDocument;
            if (doc.fullscreenElement) doc.exitFullscreen();
            else this.root.requestFullscreen?.().catch(() => {});
        });

        const place = (event) => {
            const rect = this.stage.getBoundingClientRect();
            if (!rect.width || !rect.height || !this.vm) return;
            this.vm.mouseMove(((event.clientX - rect.left) / rect.width) * STAGE_W - STAGE_W / 2,
                STAGE_H / 2 - ((event.clientY - rect.top) / rect.height) * STAGE_H);
        };
        on(win, 'pointermove', place);
        on(this.stage, 'pointerdown', (event) => {
            const vm = this.vm;
            this.audio.resume();
            if (!vm || !vm.running) return;
            if (event.target.closest?.('.ea-ask-box, .ea-mon input, .ea-list')) return;
            place(event);
            this.stage.focus({ preventScroll: true });
            vm.mouseDown(pick(vm.displayList, vm.mouse.x, vm.mouse.y));
        });
        on(win, 'pointerup', (event) => {
            const vm = this.vm;
            if (!vm || !vm.mouse.down) return;
            place(event);
            vm.mouseUp();
        });
        on(win, 'pointercancel', () => { if (this.vm?.mouse.down) this.vm.mouseUp(); });

        const typing = (event) => {
            const t = event.target;
            if (!t || t === this.stage) return false;
            return t.isContentEditable || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || (t.tagName === 'INPUT' && t.type !== 'range' && t.type !== 'checkbox');
        };
        on(win, 'keydown', (event) => {
            const vm = this.vm;
            if (!vm || typing(event)) return;
            const code = keyCodeOf(event);
            if (code === null) return;
            if (vm.running) {
                // the page must not scroll or act on the keys the work is played with
                if (!event.ctrlKey && !event.metaKey) event.preventDefault();
                vm.keyDown(code);
            } else vm.keys.add(code);
        }, true);
        on(win, 'keyup', (event) => {
            const code = keyCodeOf(event);
            if (code !== null) this.vm?.keyUp(code);
        }, true);
        on(win, 'blur', () => { this.vm?.keys.clear(); });

        if (typeof ResizeObserver !== 'undefined') {
            const observer = new ResizeObserver(() => this.layout());
            observer.observe(this.stage);
            this.disposers.push(() => observer.disconnect());
        }
        on(win, 'resize', () => this.layout());
    }

    layout() {
        const rect = this.stage.getBoundingClientRect();
        if (!rect.width) return;
        const win = this.root.ownerDocument.defaultView;
        const ratio = Math.min(win.devicePixelRatio || 1, 4096 / rect.width);
        this.renderer?.resize(rect.width * ratio, (rect.width * ratio * STAGE_H) / STAGE_W);
        this.overlay?.setScale(rect.width / STAGE_W);
        this.dirty = true;
    }

    /* -------------------------------------------------------------------- frames --- */

    /** Entry's timer period for the work's speed (a whole number of ms; tessvm: exactly 1 / speed s). */
    get tickMs() {
        const fps = this.vm?.fps || 60;
        return this.vm?.tessvm ? 1000 / fps : Math.max(1, Math.floor(1000 / fps));
    }

    /** Runs the frames that are due. `budget`: how long (ms) this call may take. */
    advance(now, budget) {
        const vm = this.vm;
        if (!vm || !vm.running) return 0;
        const began = performance.now();
        const drive = this.bridge;
        let n = 0;
        if (this.turbo) {
            do {
                drive.tick();
                this.extras?.frame();
                n++;
            } while (vm.running && performance.now() - began < budget);
            this.nextTick = performance.now();
        } else {
            const step = this.tickMs;
            if (now - this.nextTick > 8 * step) this.nextTick = now - 8 * step; // far behind (a long frame, a hidden tab): do not replay it all
            while (vm.running && now >= this.nextTick) {
                drive.tick();
                this.extras?.frame();
                this.nextTick += step;
                n++;
                if (performance.now() - began >= budget) break;
            }
        }
        if (n === 0) return 0;
        const spent = performance.now() - began;
        this.stat.ticks += n;
        this.stat.tickTime += spent;
        this.dirty = true;
        if (!vm.running) this.sync();
        return n;
    }

    /**
     * The frame timer. With turbo it runs frames in slices of 12 ms with a pause of 4 ms after
     * each, in which the browser draws and takes input (without the pause the page would stop
     * answering: the timer's calls would follow each other with nothing in between).
     */
    pump() {
        if (!this.vm?.running) return;
        const now = performance.now();
        if (!this.turbo) { this.advance(now, this.root.ownerDocument.hidden ? 100 : 24); return; }
        if (now < this.pumpFree) return;
        this.advance(now, this.root.ownerDocument.hidden ? 60 : 12);
        this.pumpFree = performance.now() + 4;
    }

    frame(now) {
        this.raf = requestAnimationFrame(this.frame);
        if (!this.vm) return;
        if (!this.turbo) this.advance(performance.now(), 24);
        // With turbo the time goes to the frames: the picture is drawn 30 times a second at most,
        // and less often when drawing is slow, so that it takes no more than a fifth of the time.
        if (this.dirty && (!this.turbo || now - this.lastDraw >= Math.max(30, 5 * this.drawMs))) {
            this.dirty = false;
            this.lastDraw = now;
            const began = performance.now();
            this.draw();
            this.drawMs = this.drawMs * 0.6 + (performance.now() - began) * 0.4;
        }
        if (now - this.stat.since >= 500) {
            const s = this.stat;
            s.tps = (s.ticks * 1000) / (now - s.since);
            s.ms = s.ticks ? s.tickTime / s.ticks : 0;
            s.ticks = 0;
            s.tickTime = 0;
            s.since = now;
            this.info.textContent = this.running ? `${s.tps.toFixed(0)} 프레임/초 · ${s.ms < 10 ? s.ms.toFixed(2) : s.ms.toFixed(0)} ms` : '';
        }
    }

    draw() {
        if (!this.vm || !this.renderer) return;
        this.renderer.draw();
        this.overlay?.update();
    }

    dispose() {
        cancelAnimationFrame(this.raf);
        this.stopTicker();
        if (this.vm?.running) this.vm.stop();
        this.project = null;
        this.unexpose();
        this.overlay?.dispose();
        this.extras?.dispose();
        this.audio.reset();
        for (const fn of this.disposers) fn();
        this.disposers = [];
        this.root.textContent = '';
        this.root.classList.remove('ea-player');
    }
}
