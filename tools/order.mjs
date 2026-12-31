// A scene begins: Entry starts the scripts of its objects one after the other, the foremost object first. A script that asks for
// a value which an object further back sets anew at its own beginning still finds the old one: `while (left > 0)` is over before
// the game has begun. Such a script starts one frame later. Part of the Entry AI kit. Made by spyoham.
import { visit, forever } from './lower.mjs';

/**
 * handlers: [{ event, object, node, body }]; order: the ids of the objects, the foremost first; sceneOf(id); names: the variables
 * and lists of the work; funcs: name -> its statements; waits(node): does something in it give the frame up?
 * Puts a nextFrame() before the first statement that asks too early. -> what was done: [{ node, object, names: [...], by: the object that sets them }]
 */
export function startLater(handlers, { order, sceneOf, names, funcs, waits }) {
    const place = new Map(order.map((id, i) => [id, i])), told = [];
    /** what these statements set to something new before a frame is given up, also through the functions they call */
    const sets = (body, out = new Set(), deep = 0) => {
        for (const s of body) {
            const e = s.type === 'ExpressionStatement' ? s.expression : null;
            for (const x of e?.type === 'SequenceExpression' ? e.expressions : [e]) {
                if (x?.type === 'AssignmentExpression' && x.operator === '=' && x.left.type === 'Identifier' && names.has(x.left.name)) out.add(x.left.name);
                else if (x?.type === 'CallExpression' && funcs.has(x.callee.name) && deep < 4) sets(funcs.get(x.callee.name), out, deep + 1);
            }
            if (waits(s)) break;
        }
        return out;
    };
    /** what a statement asks for in the frame in which it is reached */
    const asks = (s) => {
        const out = new Set(), inside = new Set();
        const look = (n) => visit(n, (x, parent) => {
            if (x.type === 'CallExpression' && funcs.has(x.callee.name) && !inside.has(x.callee.name)) { inside.add(x.callee.name); look(funcs.get(x.callee.name)); }
            if (x.type === 'Identifier' && names.has(x.name) && !(parent?.type === 'AssignmentExpression' && parent.operator === '=' && parent.left === x)) out.add(x.name);
        });
        if (!waits(s)) look(s);
        else if (/^(While|If)Statement$/.test(s.type)) look(s.test);
        else if (s.type === 'ForStatement') { look(s.init); look(s.test); }
        // (waitUntil(left > 0) waits for the new value)
        else if (s.type === 'ExpressionStatement' && s.expression.type === 'CallExpression' && s.expression.callee.name !== 'waitUntil' && !funcs.has(s.expression.callee.name)) look(s.expression.arguments);
        return out;
    };
    const begin = handlers.map((h, i) => ({ h, i })).filter(({ h }) => /^(start|scene)$/.test(h.event) && place.has(h.object)).map((x) => ({ ...x, sets: sets(x.h.body) }));
    for (const a of begin) {
        const after = begin.filter((b) => b.h.event === a.h.event && sceneOf(b.h.object) === sceneOf(a.h.object) && (place.get(b.h.object) - place.get(a.h.object) || b.i - a.i) > 0);
        const own = new Set();
        for (const [i, s] of a.h.body.entries()) {
            if (forever(s)) break;          // (asks again in every frame)
            const early = [...asks(s)].filter((n) => !own.has(n) && after.some((b) => b.sets.has(n)));
            if (early.length) {
                const { loc } = s;
                a.h.body = [...a.h.body.slice(0, i), { type: 'ExpressionStatement', loc, expression: { type: 'CallExpression', loc, callee: { type: 'Identifier', name: 'nextFrame', loc }, arguments: [], optional: false } }, ...a.h.body.slice(i)];
                told.push({ node: s, object: a.h.object, names: early, by: after.find((b) => b.sets.has(early[0])).h.object });
                break;
            }
            if (waits(s)) break;
            sets([s], own);
        }
    }
    return told;
}
