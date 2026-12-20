/**
 * Sounds, on the Web Audio API. The runtime calls these through its host.
 */
export class AudioOut {
    constructor() {
        this.ctx = null;
        this.gain = null;
        this.playing = new Set();
        this.bgm = null;
        this.volume = 1;
        this.speed = 1;
    }

    context() {
        if (!this.ctx) {
            const Ctx = globalThis.AudioContext ?? globalThis.webkitAudioContext;
            if (!Ctx) return null;
            this.ctx = new Ctx();
            this.gain = this.ctx.createGain();
            this.gain.gain.value = this.volume;
            this.gain.connect(this.ctx.destination);
        }
        return this.ctx;
    }

    /** Browsers keep audio suspended until the viewer does something: call this from a click. */
    resume() {
        const ctx = this.context();
        if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    }

    async load(sound, blob) {
        const ctx = this.context();
        if (!ctx) return;
        const bytes = await blob.arrayBuffer();
        sound.buffer = await ctx.decodeAudioData(bytes);
        if (!sound.duration) sound.duration = sound.buffer.duration;
    }

    start(sound, { owner = null, start = 0, duration = 0, bgm = false } = {}) {
        const ctx = this.context();
        if (!ctx || !sound.buffer) return null;
        const node = ctx.createBufferSource();
        node.buffer = sound.buffer;
        node.playbackRate.value = this.speed;
        node.connect(this.gain);
        const voice = { node, owner, bgm };
        node.onended = () => {
            this.playing.delete(voice);
            if (this.bgm === voice) this.bgm = null;
        };
        const offset = Math.min(Math.max(start, 0), sound.buffer.duration);
        if (duration > 0) node.start(0, offset, duration);
        else node.start(0, offset);
        this.playing.add(voice);
        return voice;
    }

    playSound(sound, opts) {
        this.start(sound, opts);
    }

    stopSounds(filter) {
        for (const voice of [...this.playing]) {
            if (filter?.only && voice.owner !== filter.only) continue;
            if (filter?.except && voice.owner === filter.except) continue;
            try { voice.node.stop(); } catch { /* already ended */ }
            this.playing.delete(voice);
        }
        if (this.bgm && !this.playing.has(this.bgm)) this.bgm = null;
    }

    playBgm(sound) {
        this.stopBgm();
        this.bgm = this.start(sound, { bgm: true });
    }

    stopBgm() {
        const voice = this.bgm;
        if (!voice) return;
        try { voice.node.stop(); } catch { /* already ended */ }
        this.playing.delete(voice);
        this.bgm = null;
    }

    setVolume(volume) {
        this.volume = volume;
        if (this.gain) this.gain.gain.value = volume;
    }

    setSpeed(speed) {
        this.speed = speed;
        for (const voice of this.playing) voice.node.playbackRate.value = speed;
    }

    reset() {
        this.stopSounds();
        this.setVolume(1);
        this.setSpeed(1);
    }
}
