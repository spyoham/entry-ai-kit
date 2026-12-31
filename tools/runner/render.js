/**
 * The stage, drawn with WebGL2.
 *
 * The display list of the current scene is drawn back to front: sprites and text boxes as textured
 * quads, pen strokes as instanced quads with mitred joints, pen fills as instanced triangles. The
 * pen records are the runtime's own buffers, uploaded as they are; a layer that only grew since the
 * last frame uploads only what was added.
 *
 * A work's screen of pixels (vm.screen, see extras.js) is one texture drawn first, behind it all.
 *
 * Stage units: x -240..240, y -135..135 (up). Everything is premultiplied alpha.
 */
import { paintTextBox, paintedSize, boxCorner } from './text.js';

/** Text boxes are repainted in one frame until this much time went into it; the rest wait (see `textTexture`). */
const TEXT_BUDGET_MS = 10;

const STAGE_W = 480;
const STAGE_H = 270;

const SPRITE_VS = `#version 300 es
layout(location = 0) in vec2 a_corner;
uniform vec4 u_xf;      // a b c d : local -> stage (y down)
uniform vec4 u_box;     // tx ty w h
uniform vec2 u_origin;
out vec2 v_uv;
void main() {
    vec2 p = a_corner * u_box.zw - u_origin;
    vec2 s = vec2(u_xf.x * p.x + u_xf.z * p.y + u_box.x, u_xf.y * p.x + u_xf.w * p.y + u_box.y);
    gl_Position = vec4(s.x / 240.0, -s.y / 135.0, 0.0, 1.0);
    v_uv = a_corner;
}`;

const SPRITE_FS = `#version 300 es
precision mediump float;
uniform sampler2D u_tex;
uniform mat3 u_color;
uniform float u_bright;
uniform float u_alpha;
uniform bool u_fx;
in vec2 v_uv;
out vec4 o;
void main() {
    vec4 c = texture(u_tex, v_uv);
    if (u_fx) {
        vec3 rgb = c.a > 0.0 ? c.rgb / c.a : vec3(0.0);
        rgb = clamp(rgb + u_bright, 0.0, 1.0);
        rgb = clamp(u_color * rgb, 0.0, 1.0);
        c.rgb = rgb * c.a;
    }
    o = c * u_alpha;
}`;

// The screen's pixels arrive as 0xFFRRGGBB numbers, whose bytes in memory are b, g, r, a.
const SCREEN_FS = `#version 300 es
precision mediump float;
uniform sampler2D u_tex;
in vec2 v_uv;
out vec4 o;
void main() { o = vec4(texture(u_tex, v_uv).bgr, 1.0); }`;

// One stroke segment per instance, nine vertices: the quad (mitred into its neighbours) and the
// bevel triangle that closes the joint at its far end when the mitre would be too long.
const BRUSH_VS = `#version 300 es
layout(location = 0) in vec2 a_p0;
layout(location = 1) in vec2 a_p1;
layout(location = 2) in vec2 a_prev;
layout(location = 3) in vec2 a_next;
layout(location = 4) in float a_thick;
layout(location = 5) in vec4 a_color;
out vec4 v_color;
vec2 perp(vec2 v) { return vec2(-v.y, v.x); }
// offset of a corner at a joint; d: this segment, e: its neighbour there (both in drawing direction)
vec2 corner(vec2 d, vec2 e, float side, float h, bool joined) {
    vec2 n = perp(d);
    if (!joined) return n * side * h;
    vec2 t = d + e;
    float len = length(t);
    if (len < 1e-4) return n * side * h;
    vec2 m = perp(t / len);
    float c = dot(m, n);
    if (c < 0.1) return n * side * h;   // mitre limit 10: bevel instead
    return m * side * h / c;
}
void main() {
    int id = gl_VertexID;
    vec2 seg = a_p1 - a_p0;
    float segLen = length(seg);
    vec2 d = segLen > 0.0 ? seg / segLen : vec2(1.0, 0.0);
    float h = a_thick * 0.5;
    vec2 pv = a_p0 - a_prev;
    vec2 nx = a_next - a_p1;
    float pl = length(pv);
    float nl = length(nx);
    bool hasPrev = pl > 0.0;
    bool hasNext = nl > 0.0;
    vec2 dPrev = hasPrev ? pv / pl : d;
    vec2 dNext = hasNext ? nx / nl : d;
    vec2 pos;
    if (id < 6) {
        // 0:(start,+) 1:(start,-) 2:(end,+) 3:(end,+) 4:(start,-) 5:(end,-)
        bool atEnd = id == 2 || id == 3 || id == 5;
        float side = (id == 1 || id == 4 || id == 5) ? -1.0 : 1.0;
        pos = atEnd ? a_p1 + corner(d, dNext, side, h, hasNext) : a_p0 + corner(d, dPrev, side, h, hasPrev);
    } else {
        pos = a_p1;
        if (hasNext && id > 6) {
            vec2 t = d + dNext;
            float len = length(t);
            float c = len < 1e-4 ? 0.0 : dot(perp(t / len), perp(d));
            if (c < 0.1) {
                float turn = d.x * dNext.y - d.y * dNext.x;
                float outer = turn > 0.0 ? -1.0 : 1.0;
                pos += perp(id == 7 ? d : dNext) * outer * h;
            }
        }
    }
    gl_Position = vec4(pos.x / 240.0, pos.y / 135.0, 0.0, 1.0);
    v_color = vec4(a_color.rgb * a_color.a, a_color.a);
}`;

const PAINT_VS = `#version 300 es
layout(location = 0) in vec2 a_a;
layout(location = 1) in vec2 a_b;
layout(location = 2) in vec2 a_c;
layout(location = 3) in vec4 a_color;
out vec4 v_color;
void main() {
    vec2 pos = gl_VertexID == 0 ? a_a : gl_VertexID == 1 ? a_b : a_c;
    gl_Position = vec4(pos.x / 240.0, pos.y / 135.0, 0.0, 1.0);
    v_color = vec4(a_color.rgb * a_color.a, a_color.a);
}`;

const FLAT_FS = `#version 300 es
precision mediump float;
in vec4 v_color;
out vec4 o;
void main() { o = v_color; }`;

const IDENTITY = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);

/**
 * The colour effect of the effect block of older Entry versions: a turn of the hue by so many
 * degrees (createjs' ColorMatrix.adjustHue, which Entry draws it with; no further than half a turn).
 */
function hueMatrix(hue, out) {
    const turned = ((hue % 360) + 360) % 360;
    const r = (Math.min(180, Math.max(-180, turned)) / 180) * Math.PI;
    const cos = Math.cos(r);
    const sin = Math.sin(r);
    const R = 0.213;
    const G = 0.715;
    const B = 0.072;
    // column-major mat3; rows are createjs' matrix rows
    out[0] = R + cos * (1 - R) + sin * -R; out[3] = G + cos * -G + sin * -G; out[6] = B + cos * -B + sin * (1 - B);
    out[1] = R + cos * -R + sin * 0.143; out[4] = G + cos * (1 - G) + sin * 0.14; out[7] = B + cos * -B + sin * -0.283;
    out[2] = R + cos * -R + sin * -(1 - R); out[5] = G + cos * -G + sin * G; out[8] = B + cos * (1 - B) + sin * B;
    return out;
}
/** a × b of two column-major mat3 (b is applied to the colour first). */
function times(a, b, out) {
    for (let col = 0; col < 3; col++) {
        for (let row = 0; row < 3; row++) {
            out[col * 3 + row] = a[row] * b[col * 3] + a[3 + row] * b[col * 3 + 1] + a[6 + row] * b[col * 3 + 2];
        }
    }
    return out;
}

/** Entry's colour effect: a rotation in one of three colour planes, by thirds of the range. */
function colorMatrix(hsv, out) {
    const r = (hsv * 3.6 * 3 * Math.PI) / 180;
    const cos = Math.cos(r);
    const sin = Math.sin(r);
    let v = Math.abs(hsv / 100);
    if (v > 1) v -= Math.floor(v);
    // column-major mat3; rows are Entry's matrix rows
    if (v > 0 && v <= 0.33) {
        out[0] = 1; out[3] = 0; out[6] = 0;
        out[1] = 0; out[4] = cos; out[7] = sin;
        out[2] = 0; out[5] = -sin; out[8] = cos;
    } else if (v > 0 && v <= 0.66) {
        out[0] = cos; out[3] = 0; out[6] = sin;
        out[1] = 0; out[4] = 1; out[7] = 0;
        out[2] = sin; out[5] = 0; out[8] = cos;
    } else if (v > 0 && v <= 0.99) {
        out[0] = cos; out[3] = sin; out[6] = 0;
        out[1] = -sin; out[4] = cos; out[7] = 0;
        out[2] = 0; out[5] = 0; out[8] = 1;
    } else out.set(IDENTITY);
    return out;
}

function program(gl, vs, fs) {
    const make = (type, source) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(`shader: ${gl.getShaderInfoLog(shader)}`);
        return shader;
    };
    const p = gl.createProgram();
    gl.attachShader(p, make(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, make(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`program: ${gl.getProgramInfoLog(p)}`);
    return p;
}

export class Renderer {
    /**
     * @param canvas  the stage canvas
     * @param vm      the runtime
     * @param opts    { textCanvas: () => canvas }
     */
    constructor(canvas, vm, opts = {}) {
        this.canvas = canvas;
        this.vm = vm;
        this.opts = opts;
        this.frame = 0;
        this.fontEpoch = 0;
        this.scale = 1; // device pixels per stage unit
        this.layers = new Map(); // PenLayer -> gl state
        this.texts = new Map(); // entity or stamp -> text texture
        this.solids = new Map(); // colour -> texture of it
        this.pictures = new Set(); // pictures that hold a texture
        this.matrix = new Float32Array(9);
        this.matrixHue = new Float32Array(9);
        this.matrixBoth = new Float32Array(9);
        this.stats = { draws: 0, segments: 0, triangles: 0, uploads: 0 };
        this.lost = false;
        canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); this.lost = true; });
        canvas.addEventListener('webglcontextrestored', () => { this.init(); this.lost = false; });
        this.init();
    }

    init() {
        const gl = this.canvas.getContext('webgl2', { alpha: false, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
        if (!gl) throw new Error('이 브라우저에서는 WebGL2 를 쓸 수 없습니다');
        this.gl = gl;
        this.layers.clear();
        this.texts.clear();
        this.solids.clear();
        for (const p of this.pictures) p.tex = null;
        this.pictures.clear();

        this.sprite = program(gl, SPRITE_VS, SPRITE_FS);
        this.spriteU = {};
        for (const name of ['u_xf', 'u_box', 'u_origin', 'u_tex', 'u_color', 'u_bright', 'u_alpha', 'u_fx']) {
            this.spriteU[name] = gl.getUniformLocation(this.sprite, name);
        }
        this.screenProg = program(gl, SPRITE_VS, SCREEN_FS);
        this.screenU = {};
        for (const name of ['u_xf', 'u_box', 'u_origin', 'u_tex']) this.screenU[name] = gl.getUniformLocation(this.screenProg, name);
        this.screenTex = null;
        this.screenSeen = { version: -1, w: 0, h: 0 };
        this.maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE);
        this.brush = program(gl, BRUSH_VS, FLAT_FS);
        this.paint = program(gl, PAINT_VS, FLAT_FS);

        this.quadVao = gl.createVertexArray();
        gl.bindVertexArray(this.quadVao);
        const quad = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, quad);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.bindVertexArray(null);

        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.CULL_FACE);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        this.current = null;
        this.boundTex = null;
    }

    /** Drops what was made for the runtime shown so far and draws another one from now on. */
    bind(vm) {
        const gl = this.gl;
        for (const state of this.layers.values()) { gl.deleteBuffer(state.buffer); gl.deleteVertexArray(state.vao); }
        this.layers.clear();
        for (const rec of this.texts.values()) if (rec.tex) gl.deleteTexture(rec.tex);
        this.texts.clear();
        for (const tex of this.solids.values()) gl.deleteTexture(tex);
        this.solids.clear();
        for (const p of this.pictures) { if (p.tex) gl.deleteTexture(p.tex); p.tex = null; }
        this.pictures.clear();
        if (this.screenTex) { gl.deleteTexture(this.screenTex); this.screenTex = null; }
        this.screenSeen.version = -1;
        this.boundTex = null;
        this.vao = null;
        this.vm = vm;
    }

    /** Sizes the drawing buffer; `width` and `height` in device pixels. */
    resize(width, height) {
        const w = Math.max(1, Math.round(width));
        const h = Math.max(1, Math.round(height));
        if (this.canvas.width !== w || this.canvas.height !== h) {
            this.canvas.width = w;
            this.canvas.height = h;
        }
        this.scale = w / STAGE_W;
    }

    fontsChanged() {
        this.fontEpoch++;
    }

    use(p) {
        if (this.current !== p) {
            this.gl.useProgram(p);
            this.current = p;
        }
    }

    /* ------------------------------------------------------------------- textures --- */

    textureFrom(source, mipmaps) {
        const gl = this.gl;
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        this.boundTex = tex;
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        if (mipmaps) {
            gl.generateMipmap(gl.TEXTURE_2D);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        return tex;
    }

    pictureTexture(picture) {
        if (picture.tex) return picture.tex;
        if (!picture.source) return null;
        picture.tex = this.textureFrom(picture.source, true);
        this.pictures.add(picture);
        return picture.tex;
    }

    /** The texture of a text box (or of a stamp of one), repainted when the text or its look changed. */
    textTexture(item) {
        let rec = this.texts.get(item);
        // Text is painted at the size it is shown, in steps of two so that a box that grows
        // smoothly is not repainted every frame.
        const need = this.scale * Math.max(Math.abs(item.scaleX), Math.abs(item.scaleY), 0.01);
        let raster = 1;
        while (raster < need && raster < 8) raster *= 2;
        const limit = 4096 / paintedSize(item);
        if (raster > limit) raster = Math.max(limit, 0.25);
        if (!rec) {
            rec = { tex: null, canvas: this.opts.textCanvas ? this.opts.textCanvas() : document.createElement('canvas'), version: -1, epoch: -1, raster: 0, info: null, used: 0 };
            this.texts.set(item, rec);
        }
        if (rec.version !== item.textVersion || rec.epoch !== this.fontEpoch || rec.raster !== raster || rec.w !== item.width || rec.h !== item.height) {
            // Painting a very long text takes tens of milliseconds. When many of them are due in one
            // frame (a work that shows dozens of pictures written as text at once) the rest wait for
            // the next frames, so that the page does not stand still: a box waits with what it showed
            // before, a new one comes a few frames late.
            if (this.textSpent > TEXT_BUDGET_MS) { this.textWaiting++; return rec.tex ? rec : null; }
            const began = performance.now();
            rec.info = paintTextBox(rec.canvas, item, raster);
            const gl = this.gl;
            if (!rec.tex) rec.tex = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, rec.tex);
            this.boundTex = rec.tex;
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, rec.canvas);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            rec.version = item.textVersion;
            rec.epoch = this.fontEpoch;
            rec.raster = raster;
            rec.w = item.width;
            rec.h = item.height;
            this.stats.uploads++;
            this.textSpent += performance.now() - began;
        }
        rec.used = this.frame;
        return rec;
    }

    /** A texture of one colour, for the background of a text box (which can be far wider than the stage). */
    solidTexture(colour) {
        const gl = this.gl;
        let tex = this.solids.get(colour);
        if (tex) return tex;
        if (this.solids.size >= 64) { // a work that writes another colour every frame
            const [oldest, old] = this.solids.entries().next().value;
            gl.deleteTexture(old);
            this.solids.delete(oldest);
        }
        const canvas = this.solidCanvas ??= this.opts.textCanvas ? this.opts.textCanvas() : document.createElement('canvas');
        canvas.width = canvas.height = 1;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = colour;
        ctx.fillRect(0, 0, 1, 1);
        tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        this.boundTex = tex;
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        this.solids.set(colour, tex);
        return tex;
    }

    /* -------------------------------------------------------------------- drawing --- */

    drawQuad(item, tex, w, h, originX, originY) {
        const gl = this.gl;
        const U = this.spriteU;
        this.use(this.sprite);
        if (this.vao !== this.quadVao) {
            gl.bindVertexArray(this.quadVao);
            this.vao = this.quadVao;
        }
        if (this.boundTex !== tex) {
            gl.bindTexture(gl.TEXTURE_2D, tex);
            this.boundTex = tex;
        }
        const r = (item.rotation * Math.PI) / 180;
        const cos = Math.cos(r);
        const sin = Math.sin(r);
        gl.uniform4f(U.u_xf, cos * item.scaleX, sin * item.scaleX, -sin * item.scaleY, cos * item.scaleY);
        gl.uniform4f(U.u_box, item.x, -item.y, w, h);
        gl.uniform2f(U.u_origin, originX, originY);
        gl.uniform1f(U.u_alpha, item.alpha === undefined ? 1 : item.alpha);
        const hue = item.hue || 0;
        const fx = item.hsv !== 0 || item.brightness !== 0 || hue !== 0;
        gl.uniform1i(U.u_fx, fx ? 1 : 0);
        if (fx) {
            let color = colorMatrix(item.hsv || 0, this.matrix);
            if (hue !== 0) color = times(color, hueMatrix(hue, this.matrixHue), this.matrixBoth); // Entry: the hue first
            gl.uniformMatrix3fv(U.u_color, false, color);
            gl.uniform1f(U.u_bright, Math.max(-100, Math.min(100, item.brightness || 0)) / 255);
        }
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        this.stats.draws++;
    }

    /** The work's screen of pixels: as large as fits the stage, in the middle. */
    drawScreen(screen) {
        const gl = this.gl;
        const { w, h } = screen;
        if (w > this.maxTexture || h > this.maxTexture) return;
        const seen = this.screenSeen;
        if (!this.screenTex || seen.version !== screen.version) {
            const fresh = !this.screenTex || seen.w !== w || seen.h !== h;
            if (!this.screenTex) this.screenTex = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, this.screenTex);
            this.boundTex = this.screenTex;
            const bytes = screen.canvas ?? new Uint8Array(screen.pixels.buffer, screen.pixels.byteOffset, w * h * 4);
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
            if (fresh) {
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
            } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
            // shown smaller than it is (a large photograph on a small stage), it would shimmer without these
            gl.generateMipmap(gl.TEXTURE_2D);
            seen.version = screen.version;
            seen.w = w;
            seen.h = h;
            this.stats.uploads++;
        }
        const U = this.screenU;
        this.use(this.screenProg);
        if (this.vao !== this.quadVao) {
            gl.bindVertexArray(this.quadVao);
            this.vao = this.quadVao;
        }
        if (this.boundTex !== this.screenTex) {
            gl.bindTexture(gl.TEXTURE_2D, this.screenTex);
            this.boundTex = this.screenTex;
        }
        const k = Math.min(STAGE_W / w, STAGE_H / h);
        gl.uniform4f(U.u_xf, 1, 0, 0, 1);
        gl.uniform4f(U.u_box, 0, 0, w * k, h * k);
        gl.uniform2f(U.u_origin, (w * k) / 2, (h * k) / 2);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        this.stats.draws++;
    }

    drawEntity(item) {
        if (!item.visible) return;
        if (item.alpha !== undefined && item.alpha <= 0) return;
        if (item.type === 'textBox') {
            if (String(item.bgColor)[0] === '#') {
                const [left, top] = boxCorner(item);
                this.drawQuad(item, this.solidTexture(item.bgColor), item.width, item.height, -left, -top);
            }
            const rec = this.textTexture(item);
            if (rec) this.drawQuad(item, rec.tex, rec.info.width, rec.info.height, -rec.info.left, -rec.info.top);
            return;
        }
        const picture = item.picture;
        if (!picture) return;
        const tex = this.pictureTexture(picture);
        if (!tex) return;
        this.drawQuad(item, tex, item.width, item.height, item.regX, item.regY);
    }

    layerState(layer) {
        const gl = this.gl;
        let state = this.layers.get(layer);
        if (!state) {
            const vao = gl.createVertexArray();
            const buffer = gl.createBuffer();
            gl.bindVertexArray(vao);
            this.vao = vao;
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            const stride = layer.stride * 4;
            const attr = (loc, size, offset) => {
                gl.enableVertexAttribArray(loc);
                gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset * 4);
                gl.vertexAttribDivisor(loc, 1);
            };
            const color = (loc, offset) => {
                gl.enableVertexAttribArray(loc);
                gl.vertexAttribPointer(loc, 4, gl.UNSIGNED_BYTE, true, stride, offset * 4);
                gl.vertexAttribDivisor(loc, 1);
            };
            if (layer.kind === 'brush') {
                attr(0, 2, 0); attr(1, 2, 2); attr(2, 2, 4); attr(3, 2, 6); attr(4, 1, 8); color(5, 9);
            } else {
                attr(0, 2, 0); attr(1, 2, 2); attr(2, 2, 4); color(3, 6);
            }
            state = { vao, buffer, capacity: 0, uploaded: 0, epoch: -1, used: 0 };
            this.layers.set(layer, state);
        }
        state.used = this.frame;
        return state;
    }

    drawLayer(layer) {
        const count = layer.count;
        if (count === 0) return;
        const gl = this.gl;
        const state = this.layerState(layer);
        const stride = layer.stride;
        const bytes = count * stride * 4;
        if (state.epoch !== layer.epoch || state.uploaded > count || bytes > state.capacity) {
            gl.bindBuffer(gl.ARRAY_BUFFER, state.buffer);
            if (bytes > state.capacity) {
                let capacity = Math.max(state.capacity, 4096);
                while (capacity < bytes) capacity *= 2;
                state.capacity = capacity;
            }
            // a fresh store, so that the driver need not wait for the frame that still reads the old one
            gl.bufferData(gl.ARRAY_BUFFER, state.capacity, gl.DYNAMIC_DRAW);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, layer.u, 0, count * stride);
            state.uploaded = count;
            state.epoch = layer.epoch;
            this.stats.uploads++;
        } else if (state.uploaded < count) {
            // only what was added (and the record before it, whose joint the new stroke changed)
            const from = Math.max(0, state.uploaded - 1);
            gl.bindBuffer(gl.ARRAY_BUFFER, state.buffer);
            gl.bufferSubData(gl.ARRAY_BUFFER, from * stride * 4, layer.u, from * stride, (count - from) * stride);
            state.uploaded = count;
            this.stats.uploads++;
        }
        if (this.vao !== state.vao) {
            gl.bindVertexArray(state.vao);
            this.vao = state.vao;
        }
        if (layer.kind === 'brush') {
            this.use(this.brush);
            gl.drawArraysInstanced(gl.TRIANGLES, 0, 9, count);
            this.stats.segments += count;
        } else {
            this.use(this.paint);
            gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, count);
            this.stats.triangles += count;
        }
        this.stats.draws++;
    }

    draw() {
        if (this.lost) return;
        const gl = this.gl;
        this.frame++;
        this.textSpent = 0;
        this.textWaiting = 0;
        this.stats.draws = 0;
        this.stats.segments = 0;
        this.stats.triangles = 0;
        this.stats.uploads = 0;
        gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        const screen = this.vm.screen;
        const shown = Boolean(screen && screen.w > 0 && (screen.canvas || screen.pixels));
        if (shown) gl.clearColor(0, 0, 0, 1);
        else gl.clearColor(1, 1, 1, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        this.vao = null;
        if (shown) this.drawScreen(screen);
        const list = this.vm.displayList;
        for (let i = 0; i < list.length; i++) {
            const item = list[i];
            if (item.kind === 'entity' || item.kind === 'stamp') this.drawEntity(item);
            else this.drawLayer(item);
        }
        gl.bindVertexArray(null);
        this.vao = null;
        if (this.frame % 240 === 0) this.sweep();
    }

    /** Frees what has not been drawn for a while (layers and texts of clones that are gone). */
    sweep() {
        const gl = this.gl;
        const old = this.frame - 240;
        for (const [layer, state] of this.layers) {
            if (state.used < old) {
                gl.deleteBuffer(state.buffer);
                gl.deleteVertexArray(state.vao);
                this.layers.delete(layer);
            }
        }
        for (const [item, rec] of this.texts) {
            if (rec.used < old) {
                gl.deleteTexture(rec.tex);
                this.texts.delete(item);
            }
        }
    }

    /** The picture of the stage as a PNG data URL (drawn afresh, the buffer is not kept between frames). */
    snapshot() {
        this.draw();
        return this.canvas.toDataURL('image/png');
    }
}

export { STAGE_W, STAGE_H };
