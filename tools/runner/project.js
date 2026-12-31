/**
 * Entry project JSON -> the model the compiler and the runtime work on.
 */
import { canonical, madeValue } from './helpers.js';
import { parseScript } from './compiler.js';
import { loadRows } from './table.js';

export function parseFont(font) {
    const parts = String(font ?? '').trim().split(/\s+/).filter(Boolean);
    let bold = false;
    let italic = false;
    while (parts.length && (parts[0] === 'bold' || parts[0] === 'italic')) {
        if (parts[0] === 'bold') bold = true;
        else italic = true;
        parts.shift();
    }
    const size = parseFloat(parts.shift() ?? '');
    const family = parts.join(' ').trim() || 'Nanum Gothic';
    return { size: size || 20, family, bold, italic };
}

const value = (v) => (v === undefined || v === null ? 0 : canonical(v));
const dataOf = (item) => (item && typeof item === 'object' ? item.data : item);
/** Where a list holds the text "0" (kept apart from the number, see the compiler's rawKeys). */
function textZerosOf(array) {
    let out = null;
    for (let i = 0; i < array.length; i++) if (dataOf(array[i]) === '0') (out ??= []).push(i);
    return out;
}

/**
 * What tessvm makes of a start value. It does not load the work as it is: it writes it out as
 * Tess text and compiles that back, and on the way a text that looks like a plain decimal number
 * becomes that number ("007" is 7, "1.50" is 1.5), true and false become "TRUE" and "FALSE", and
 * nothing at all becomes the empty text.
 */
const PLAIN_DECIMAL = /^-?\d+(\.\d+)?$/;
function tessStart(v) {
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
    if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
    const t = String(v ?? '');
    if (t === 'TRUE' || t === 'true') return 'TRUE';
    if (t === 'FALSE' || t === 'false') return 'FALSE';
    return PLAIN_DECIMAL.test(t) ? Number(t) + 0 : t;
}

function variableModel(raw, tess) {
    const type = String(raw.variableType ?? 'variable');
    if (tess) {
        return {
            ...variableModel(raw, false),
            value: canonical(tessStart(raw.value)),
            array: (raw.array ?? []).map((item) => canonical(tessStart(dataOf(item)))),
            textZero: false,
            textZeros: null,
        };
    }
    return {
        id: String(raw.id),
        name: String(raw.name ?? ''),
        type,
        isList: type === 'list',
        object: raw.object ? String(raw.object) : null,
        value: canonical(madeValue(raw.value)),
        array: (raw.array ?? []).map((item) => value(dataOf(item))),
        textZero: raw.value === '0',
        textZeros: textZerosOf(raw.array ?? []),
        visible: raw.visible !== false && raw.visible !== undefined ? Boolean(raw.visible) : false,
        x: Number(raw.x ?? 0),
        y: Number(raw.y ?? 0),
        width: Number(raw.width ?? 100),
        height: Number(raw.height ?? 120),
        minValue: Number(raw.minValue ?? 0),
        maxValue: Number(raw.maxValue ?? 100),
        isCloud: Boolean(raw.isCloud),
        isRealTime: Boolean(raw.isRealTime),
    };
}

/** opts.tessvm: start values as tessvm makes them (see tessStart; a function's own variables start at 0). */
export function loadModel(project, opts = {}) {
    const tess = opts.tessvm === true;
    const scenes = (project.scenes ?? []).map((s) => ({ id: String(s.id), name: String(s.name ?? '') }));
    if (!scenes.length) scenes.push({ id: 'scene', name: '장면 1' });
    const variables = (project.variables ?? []).map((v) => variableModel(v, tess));
    const globals = variables.filter((v) => !v.object && (v.type === 'variable' || v.type === 'slide'));
    const lists = variables.filter((v) => !v.object && v.type === 'list');
    // (the editor always saves these two; Entry makes them, hidden, where a file has none)
    const timer = variables.find((v) => v.type === 'timer') ?? variableModel({ id: 'timer', name: '초시계', variableType: 'timer', x: 134, y: -70 }, tess);
    const answer = variables.find((v) => v.type === 'answer') ?? variableModel({ id: 'answer', name: '대답', variableType: 'answer', x: 150, y: -100 }, tess);

    const targets = (project.objects ?? []).map((raw, index) => {
        const sprite = raw.sprite ?? {};
        const pictures = (sprite.pictures ?? []).map((p) => ({
            id: String(p.id),
            name: String(p.name ?? ''),
            fileurl: p.fileurl ?? null,
            filename: p.filename ?? null,
            imageType: p.imageType ?? 'png',
            width: Number(p.dimension?.width ?? 0),
            height: Number(p.dimension?.height ?? 0),
            scale: Number(p.scale ?? 100),
        }));
        const sounds = (sprite.sounds ?? []).map((s) => ({
            id: String(s.id),
            name: String(s.name ?? ''),
            fileurl: s.fileurl ?? null,
            filename: s.filename ?? null,
            ext: s.ext ?? '.mp3',
            duration: Number(s.duration ?? 0),
        }));
        const id = String(raw.id);
        const selected = raw.selectedPictureId;
        return {
            id,
            index,
            name: String(raw.name ?? ''),
            objectType: raw.objectType === 'textBox' ? 'textBox' : 'sprite',
            sceneId: String(raw.scene ?? scenes[0].id),
            rotateMethod: String(raw.rotateMethod ?? 'free'),
            pictures,
            sounds,
            defaultPicture: (selected ? pictures.find((p) => p.id === selected) : null) ?? pictures[0] ?? null,
            entity: raw.entity ?? {},
            text: raw.text,
            scripts: parseScript(raw.script),
            locals: variables.filter((v) => v.object === id && (v.type === 'variable' || v.type === 'slide' || v.type === 'list')),
        };
    });

    const tables = (project.tables ?? []).map((t) => ({
        id: String(t.id),
        name: String(t.name ?? ''),
        fields: (t.fields ?? []).slice(),
        rows: loadRows(t.data, (t.fields ?? []).length),
        charts: Array.isArray(t.chart) ? t.chart : [], // what the "open chart" block shows
    }));

    return {
        name: String(project.name ?? ''),
        speed: Number(project.speed) > 0 ? Number(project.speed) : 60,
        scenes,
        messages: (project.messages ?? []).map((m) => ({ id: String(m.id), name: String(m.name ?? '') })),
        globals,
        lists,
        timer,
        answer,
        targets,
        tables,
        functions: (project.functions ?? []).map((f) => ({
            id: String(f.id),
            content: f.content,
            localVariables: (f.localVariables ?? []).map((l) => (tess
                ? { id: String(l.id), name: l.name, value: 0, textZero: false }
                : { id: String(l.id), name: l.name, value: value(l.value), textZero: l.value === '0' })),
        })),
        helpers: null,
    };
}
