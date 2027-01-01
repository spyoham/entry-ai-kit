// Where the things of a work stand: what hangs in the air over the floor of its background, what lies over a window the
// background has already, and texts in the middle of their plate. Part of the Entry AI kit. Made by spyoham.
import { visit } from './lower.mjs';

/** ready-made things (pic.thing) that stand on the ground */
export const STAND = new Set('tree pine palm bush flower tulip grass rock log mushroom cactus car truck bus train house tower shop counter door opendoor chest openchest box barrel sign trash lamp'.split(' '));
const MOVES = ['goto', 'setX', 'setY', 'moveX', 'moveY', 'move', 'gotoObject', 'glide', 'bounce', 'tileMoveX', 'tileMoveY', 'dragMe'];
const PENS = ['fillRect', 'fillQuad', 'fillTri', 'fillEllipse', 'line', 'penDown', 'stamp', 'fillStart'];
const calls = (scripts, id) => scripts.filter((s) => s.ids.includes(id));
/** the objects of a work that do something when they are clicked */
export function pressable(ast) {
    const out = new Set(), list = (a) => (a?.type === 'ArrayExpression' ? a.elements : [a]).map((x) => x?.value);
    for (const st of ast.body) {
        const c = st.type === 'ExpressionStatement' && st.expression.type === 'CallExpression' && st.expression.callee.name === 'on' ? st.expression.arguments : [];
        if (list(c[0]).includes('objectClick')) for (const id of list(c[1])) out.add(id);
    }
    return out;
}
/** the picture behind the text t on which it stands and that does something when it is clicked, or undefined. objects: front to back */
export function buttonUnder(t, objects, pressed, firstScene) {
    const inside = ([l, b, r, u]) => t.entity.x > l && t.entity.x < r && t.entity.y > b && t.entity.y < u;
    return objects.slice(objects.indexOf(t) + 1).find((o) => o?.kind === 'sprite' && pressed.has(o.id) && (o.scene ?? firstScene) === (t.scene ?? firstScene) && o.pictures[0]?.w > 1 && !(o.entity.rotation % 360) && inside(edges(o)));
}
/** texts that do nothing when they are clicked and stand on something that does: Map(text -> that) */
export function labels(objects, pressed, firstScene) {
    const out = new Map();
    for (const t of objects) { const on = t?.kind === 'textBox' && !t.source && !pressed.has(t.id) && buttonUnder(t, objects, pressed, firstScene); if (on) out.set(t.id, on.id); }
    return out;
}
/** its edges on the stage, once its picture is drawn: [left, bottom, right, top] */
function edges(o) {
    const p = o.pictures[0], d = p.density ?? 1, w = (p.w / d) * Math.abs(o.entity.scaleX) / 2, h = (p.h / d) * Math.abs(o.entity.scaleY) / 2;
    return [o.entity.x - w, o.entity.y - h, o.entity.x + w, o.entity.y + h];
}

/**
 * A display (hud) that says no scene stands in the one after the title. Where the numbers it shows change in another scene
 * only (a scene for choosing comes between), it goes there. loose: the objects without a scene of their own. -> the sentence, or null
 */
export function whereItCounts(loose, objects, { ast, scripts }, scenes) {
    const shown = loose.filter((o) => o.counts);
    if (!shown.length || !(scenes?.length > 1)) return null;
    const vars = new Set(ast.body.flatMap((s) => (s.type === 'VariableDeclaration' && s.kind !== 'const' ? s.declarations.map((d) => d.id.name) : [])));
    const words = new Set(shown.flatMap((o) => o.counts.match(/[A-Za-z_$][\w$]*/g) ?? [])), names = new Set([...words].filter((n) => vars.has(n)));
    const sceneOf = new Map(objects.filter((o) => o?.id).map((o) => [o.id, o.scene ?? scenes[0]])), title = objects.find((o) => o?.world !== undefined), by = new Map();
    // (set to a number or a constant: that is only the beginning of a new game, which another scene may do)
    const goesOn = (n) => { let on = false; visit(n, (m) => { if (m.type === 'CallExpression' || (m.type === 'Identifier' && vars.has(m.name))) on = true; }); return on; };
    for (const { ids, bodies, calls: called } of scripts) {
        const changed = new Set();
        for (const b of bodies) visit(b, (n) => {
            const at = n.type === 'UpdateExpression' ? n.argument : n.type === 'AssignmentExpression' && (n.operator !== '=' || goesOn(n.right)) ? n.left : null, name = at?.type === 'MemberExpression' ? at.object.name : at?.name;
            if (names.has(name)) changed.add(name);
        });
        if (words.has('timer') && (called.has('timerReset') || called.has('timerStart'))) changed.add('timer()');
        for (const id of ids) { const s = sceneOf.get(id); if (s && s !== (title ? title.scene ?? scenes[0] : '')) by.set(s, new Set([...(by.get(s) ?? []), ...changed])); }
    }
    const now = shown[0].scene, best = scenes.filter((s) => by.get(s)?.size).sort((a, b) => by.get(b).size - by.get(a).size)[0];
    if (!best || by.get(now)?.size) return null;
    for (const o of shown) o.scene = best;
    return `work.mjs: hud 는 그 값(${[...by.get(best)].slice(0, 3).join(', ')})이 바뀌는 장면 '${best}' 에 놓았습니다 (다른 장면이면 hud([…], { scene: '…' }))`;
}

/** objects: those the work lists itself. -> what to tell */
export function standing(objects, { scripts }, firstScene) {
    const told = [], sceneOf = (o) => o.scene ?? firstScene;
    // (the size a script gives is not known here)
    const still = objects.filter((o) => o?.kind === 'sprite' && !o.source && o.pictures.length && o.pictures[0].w > 1 && !(o.entity.rotation % 360) && !calls(scripts, o.id).some((s) => [...MOVES, 'setSize', 'changeSize', 'stretchTo', 'setRotation', 'turn'].some((c) => s.calls.has(c))));
    for (const back of still.filter((o) => o.pictures[0].floor !== undefined && o.pictures.every((p) => p.floor === o.pictures[0].floor) && !o.entity.x && !o.entity.y && Math.abs(o.entity.scaleX - 1) < 0.01)) {
        const { floor, fixed = [], name } = back.pictures[0], here = still.filter((o) => o !== back && sceneOf(o) === sceneOf(back) && o.world === undefined);
        const drawn = scripts.some((s) => PENS.some((c) => s.calls.has(c)) && objects.some((o) => o && s.ids.includes(o.id) && sceneOf(o) === sceneOf(back)));
        const air = drawn ? [] : here.filter((o) => {
            if (!o.pictures.some((p) => p.stands)) return false;
            const [left, low, right] = edges(o), x = (left + right) / 2;
            return low > floor + 14 && !here.some((q) => { if (q === o) return false; const e = edges(q); return e[2] - e[0] < 470 && x > e[0] && x < e[2] && e[3] >= low - 6 && e[1] < low; });
        });
        if (air.length) told.push(`work.mjs: 공중에 떠 있음: ${air.slice(0, 5).map((o) => `${o.id} (아래 끝 y ${Math.round(edges(o)[1])})`).join(', ')}. 이 배경은 y ${Math.round(floor)} 부터 아래가 바닥입니다: ${air.slice(0, 5).map((o) => `${o.id} 의 y 를 ${Math.round(floor - 6 + (edges(o)[3] - edges(o)[1]) / 2)}`).join(', ')} 쯤으로`);
        const over = fixed.map(([what, ...r]) => [what, here.filter((o) => {
            // (people, animals and texts may stand before it)
            if (o.pictures[0].plate || (o.pictures[0].stands && !STAND.has(o.pictures[0].name))) return false;
            const e = edges(o), w = Math.min(e[2], r[2]) - Math.max(e[0], r[0]), h = Math.min(e[3], r[3]) - Math.max(e[1], r[1]), area = (q) => (q[2] - q[0]) * (q[3] - q[1]);
            return w > 3 && h > 3 && area(e) < 90000 && w * h > 0.06 * Math.min(area(e), area(r)) && w * h < 0.92 * area(r);
        })]).filter(([, l]) => l.length);
        if (over.length) told.push(`work.mjs: 배경에 그려져 있는 ${over.map(([what, l]) => `${what} 에 ${l.slice(0, 3).map((o) => `'${o.id}'`).join(', ')}`).join(', ')} 이(가) 걸쳐 겹쳐 보임: pic.scene('${name}', { bare: true }) 이면 벽이 비어 있습니다`);
    }
    return told;
}

/** ambient('bubbles') before a sea with a sky over it: they come up to the water's edge and no further */
export function inWater(objects, firstScene) {
    for (const o of objects) {
        if (o?.air !== 'bubbles' || typeof o.source !== 'string') continue;
        const edge = objects.find((b) => b?.kind === 'sprite' && b.pictures[0]?.water !== undefined && (b.scene ?? firstScene) === (o.scene ?? firstScene))?.pictures[0].water;
        if (edge !== undefined) o.source = o.source.replace('rand(-135, 135)', `rand(-135, ${Math.round(edge - 8)})`).replace('y() > 146', `y() > ${Math.round(edge - 5)}`);
    }
}

/** Texts of several lines on a plate of their own (textBox(…, { lineBreak: true, plate })): the lines in the middle of it, one line or three. Entry begins at the top */
export function centred(objects, { scripts, own }) {
    for (const o of objects) {
        if (!o?.middle) continue;
        const its = calls(scripts, o.id), { y, width, height, fontSize } = o.entity;
        if (its.some((s) => [...MOVES, 'shake', 'hopUp', 'cloneSelf', 'textSize'].some((c) => s.calls.has(c))) || own.has('write') || scripts.some((s) => s.calls.has('cloneOf'))) continue;
        // (as text.js of the runner found it in Entry: the middle of the first line, from the middle of the box, and the height of a line)
        const line = fontSize + 2, high = 0.5 * fontSize - height / 2 + 5, first = Math.abs(high) <= 10 ? 0 : high, most = Math.max(1, Math.floor(height / line));
        const place = (rows) => Math.round((y + first + ((Math.min(rows, most) - 1) * line) / 2) * 10) / 10;
        let writes = scripts.some((s) => s.bodies.some((b) => { let to = false; visit(b, (n) => { if (n.type === 'CallExpression' && n.callee.name === 'write' && n.arguments.length === 2 && (n.arguments[0].type !== 'Literal' || n.arguments[0].value === o.id)) to = true; }); return to; }));
        for (const s of its) for (const b of s.bodies) visit(b, (n) => { if (n.type === 'CallExpression' && /^(write|textAppend|textPrepend|writeText)$/.test(n.callee.name ?? '')) writes = true; });
        if (!writes) { o.entity.y = place(String(o.text).split('\n').length); continue; }
        // (how many letters go into a line, about)
        const row = Math.max(1, Math.round(width / (fontSize * 0.77)));
        o.source = `on(['start', 'scene'], '${o.id}', function () {
    // 글이 한 줄이든 여러 줄이든 판의 가운데에 오게
    let was = ' ';
    for (;;) {
        let now = \`\${textOf('${o.id}')} \`;
        if (now != was) {
            was = now;
            let rows = 0, from = 1, at = 1;
            while (at > 0) {
                at = indexOf(substr(now, from, strlen(now)), '\\n');
                rows += Math.max(1, Math.ceil((at > 0 ? at - 1 : strlen(now) - from) / ${row}));
                from += at;
            }
            setY(${place(1)} + (Math.min(rows, ${most}) - 1) * ${line / 2});
        }
    }
});
`;
    }
}
