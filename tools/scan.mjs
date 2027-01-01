// What the scripts of every object call, through the functions they call too: for what the build puts into a work
// by itself (effects, the dialogue box, sounds). Part of the Entry AI kit. Made by spyoham.
import { acorn } from './need.mjs';
import { visit, writeOut, bodyOf, forever, withoutLastFrame } from './lower.mjs';
import { namesFor, textsOf } from './names.mjs';
import { atWords } from './lines.mjs';

/** source: all of a work's code; values: the constants and lists of work.mjs. -> { ast, own: names of its functions, scripts: [{ ids, bodies: [nodes], calls: Set of names }] } */
export function scan(source, values = {}) {
    const ast = acorn.parse(source, { ecmaVersion: 2022, sourceType: 'script', locations: true });
    writeOut(ast, { fail: () => {}, values });
    const functions = new Map(ast.body.filter((s) => s.type === 'FunctionDeclaration').map((s) => [s.id.name, s.body]));
    const callsIn = (node) => { const out = new Set(); visit(node, (n) => { if (n.type === 'CallExpression' && n.callee.type === 'Identifier') out.add(n.callee.name); }); return out; };
    const scripts = [];
    for (const st of ast.body) {
        const call = st.type === 'ExpressionStatement' && st.expression.type === 'CallExpression' && st.expression.callee.name === 'on' ? st.expression : null;
        if (!call || !call.arguments[2]) continue;
        const ids = (call.arguments[1]?.type === 'ArrayExpression' ? call.arguments[1].elements : [call.arguments[1]]).map((x) => x?.value);
        const bodies = [call.arguments[2]], calls = new Set();
        for (let i = 0; i < bodies.length; i++) for (const name of callsIn(bodies[i])) if (!calls.has(name)) { calls.add(name); if (functions.has(name)) bodies.push(functions.get(name)); }
        scripts.push({ ids, bodies, calls });
    }
    const frames = [];          // (what withoutLastFrame leaves out)
    visit(ast, (n) => { if (n.type === 'ForStatement' && forever(n)) withoutLastFrame(bodyOf(n.body), frames); });
    return { ast, own: new Set(functions.keys()), scripts, frames };
}

/**
 * Texts that are written into a box of several lines, or spoken, just as they stand in the source: broken at the spaces, where
 * Entry would break them within the words. boxes: id -> [width, height, size of the letters] · says: the same for talk(…)
 */
export function breakTexts(source, { scripts }, boxes, says) {
    const edits = new Map();
    const put = (n, box) => {
        if (n?.type === 'ConditionalExpression') { put(n.consequent, box); put(n.alternate, box); return; }
        const t = n?.type === 'Literal' && typeof n.value === 'string' ? n.value : n?.type === 'TemplateLiteral' && !n.expressions.length ? n.quasis[0].value.cooked : '';
        // (a value that was put in from elsewhere does not stand here)
        if (!t || t.includes('\n') || !/['"`]/.test(source[n.start]) || !source.slice(n.start, n.end).includes(t.slice(0, 6))) return;
        const broken = atWords(t, ...box);
        if (broken !== t) edits.set(n.start, [n.end, JSON.stringify(broken)]);
    };
    for (const { ids, bodies } of scripts) for (const [i, b] of bodies.entries()) visit(b, (n) => {
        if (n.type !== 'CallExpression') return;
        if (n.callee.name === 'write' && n.arguments.length === 2) { const box = boxes[n.arguments[0]?.value]; if (box) put(n.arguments[1], box); }
        else if (n.callee.name === 'write' && i === 0 && ids.every((id) => boxes[id])) put(n.arguments[0], boxes[ids[0]]);
        if (n.callee.name === 'talk') put(n.arguments[1], says);
    });
    let out = '', at = 0;
    for (const [from, [to, t]] of [...edits].sort((a, b) => a[0] - b[0])) { out += source.slice(at, from) + t; at = to; }
    return out + source.slice(at);
}

const BY_CODE = ['show', 'hide', 'goto', 'setX', 'setY', 'moveX', 'moveY', 'move', 'gotoObject', 'glide', 'bounce', 'setSize', 'changeSize', 'stretchW', 'stretchH', 'effect', 'addEffect', 'toFront', 'toBack', 'setRotation', 'turn', 'dragMe'];
/**
 * A background over the whole stage that stands in front of other things of its scene, and that no code moves or hides,
 * hides them for good: it goes behind them. -> what was done
 */
export function backgroundsBehind(objects, { scripts }, firstScene) {
    const told = [], sceneOf = (o) => o.scene ?? firstScene;
    // (pictures made of points are looked at: is there one that lets something through?)
    const covers = (p) => { if (p.covers === undefined && p.rgba) { p.covers = true; for (let i = 3; i < p.rgba.length && p.covers; i += 4) p.covers = p.rgba[i] > 250; } return p.covers; };
    const fills = (o) => o?.kind === 'sprite' && !o.source && o.entity.visible && !(o.entity.rotation % 360) && o.pictures.length > 0 && o.pictures.every((p) => Math.abs(o.entity.x) + 240 <= (p.w * Math.abs(o.entity.scaleX)) / 2 + 1 && Math.abs(o.entity.y) + 135 <= (p.h * Math.abs(o.entity.scaleY)) / 2 + 1 && covers(p));
    for (const p of objects.filter(fills)) {
        if (scripts.some((s) => s.ids.includes(p.id) && BY_CODE.some((c) => s.calls.has(c)))) continue;
        const at = objects.indexOf(p), hidden = objects.filter((o, i) => i > at && o && sceneOf(o) === sceneOf(p) && !fills(o));
        if (!hidden.length) continue;
        objects.splice(at, 1);
        objects.splice(objects.indexOf(hidden.at(-1)) + 1, 0, p);
        told.push(`work.mjs: 배경 '${p.id}' 이(가) ${hidden.slice(0, 5).map((o) => `'${o.id}'`).join(', ')}${hidden.length > 5 ? ` 등 ${hidden.length}개` : ''} 을(를) 늘 가리게 되어 맨 뒤로 옮겨 만들었습니다 (objects 는 앞에 있는 것부터)`);
    }
    return told;
}

/**
 * A plate (pic.panel) that no code touches and that stands in front of a text hides it for good: it goes behind what is to
 * be read and pressed on it. -> what was done
 */
export function platesBehind(objects, { scripts }, firstScene) {
    const coded = new Set(scripts.flatMap((s) => s.ids)), told = [], sceneOf = (o) => o.scene ?? firstScene;
    for (const p of objects.filter((o) => o?.kind === 'sprite' && !o.source && o.pictures.length === 1 && o.pictures[0].plate && o.entity.visible && !o.entity.rotation && !coded.has(o.id))) {
        const { x, y, scaleX, scaleY } = p.entity, w = (p.pictures[0].w * scaleX) / 2, h = (p.pictures[0].h * scaleY) / 2, at = objects.indexOf(p);
        const on = objects.filter((o, i) => i > at && o && sceneOf(o) === sceneOf(p) && (o.kind === 'textBox' || (o.kind === 'sprite' && (o.source || o.pictures[0]?.words))) && Math.abs(o.entity.x - x) < w && Math.abs(o.entity.y - y) < h);
        if (!on.length) continue;
        objects.splice(at, 1);
        objects.splice(objects.indexOf(on.at(-1)) + 1, 0, p);
        told.push(`work.mjs: 판 '${p.id}' 이(가) ${on.map((o) => `'${o.id}'`).join(', ')} 을(를) 늘 가리게 되어 그 뒤로 옮겨 만들었습니다 (objects 는 앞에 있는 것부터)`);
    }
    return told;
}

/** face(...) in the code of an object: it turns left and right only */
export function turnSideways({ scripts, own }, objects) {
    if (own.has('face')) return;
    for (const { ids, calls } of scripts) if (calls.has('face')) for (const o of objects) if (ids.includes(o?.id) && o.kind === 'sprite') o.rotateMethod = 'vertical';
}

/**
 * sound('coin') in the code of an object that has no such sound: the sound of that name of another object, or the
 * ready-made one, is given to it. For a name that is worked out (sound(NOTE[i]), sound(`${n}4`)): all it can be, by the
 * texts of the code and of data, unless the work gave the object sounds itself.
 * ready(name): the ready-made sound or null, names: those there are. -> things to tell
 */
export function giveSounds({ ast, scripts }, objects, { ready, names: readyNames, data = {} }) {
    const byId = new Map(objects.map((o) => [o?.id, o]));
    const known = new Map(objects.flatMap((o) => (o?.sounds ?? []).map((s) => [s.name, s])));
    const told = [], own = new Set(objects.filter((o) => o?.sounds?.length && !o.source).map((o) => o.id));
    let texts = null;
    for (const { ids, bodies } of scripts) {
        const names = new Set(), worked = [];
        for (const b of bodies) visit(b, (n) => {
            if (n.type !== 'CallExpression' || !/^(sound|soundWait|music)$/.test(n.callee.name ?? '')) return;
            // (sound(good ? 'coin' : 'hurt'): both of them)
            (function values(x) { if (x?.type === 'Literal' && typeof x.value === 'string') names.add(x.value); else if (x?.type === 'ConditionalExpression') { values(x.consequent); values(x.alternate); } else if (x) worked.push(x); })(n.arguments[0]);
        });
        const can = new Set();
        if (worked.length) {
            texts ??= textsOf(ast, data);
            const all = [...new Set([...known.keys(), ...readyNames])];
            for (const x of worked) {
                let found = namesFor(x, all, texts);
                // (`${name}${octave}`: the notes that begin like one of the texts)
                if (!found.length) found = all.filter((n) => /^[A-G]#?\d$/.test(n) && texts.has(n.slice(0, -1)));
                for (const n of found) can.add(n);
                if (!found.length && ids.some((id) => byId.has(id) && !own.has(id))) told.push({ node: x, message: `sound(…): 어떤 소리인지 미리 알 수 없어 넣지 못했습니다. work.mjs 에서 오브젝트 '${ids[0]}' 에 sounds: notes('C4', 'B4') 나 [sfx('coin')] 처럼 적습니다` });
            }
        }
        for (const id of ids) {
            const o = byId.get(id);
            if (!o || o.kind === 'model') continue;
            for (const name of [...names, ...(own.has(id) ? [] : can)]) {
                if ((o.sounds ?? []).some((s) => s.name === name)) continue;
                const s = known.get(name) ?? ready(name);
                if (s) o.sounds = [...(o.sounds ?? []), { ...s }];
            }
        }
    }
    return told;
}
