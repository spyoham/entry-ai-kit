// EJS: a small JavaScript subset compiled to Entry blocks.
// Part of the Entry AI kit. Made by spyoham.
// The language is described in docs/01-언어.md and docs/02-내장-함수.md.
import * as acorn from 'acorn';
import { expandPagedSource, rewritePaged } from './paged.mjs';

const ALPHA = 'abcdefghijklmnopqrstuvwxyz0123456789';

// options
//   consts        names the sources may use as constants
//   objects       ids of the work's objects, scenes: { name: id }, pictures / sounds: names (for checks)
//   tessvm        true: shape the blocks for the tessvm runner (numbers made by `- 0`, x + 3 as x - (-3))
//   fastPlus, constPool, skipZeroInit, funcWeights: see docs/06-최적화.md
export function compileProgram(sources, { consts: extConsts = {}, funcWeights = {}, tessvm = false, fastPlus = false, constPool = false, plainNumbers = !tessvm, skipZeroInit = false, objects = null, scenes = {} } = {}) {
    const objectId = (node, v, extra = []) => { if (objects && !objects.includes(v) && !extra.includes(v)) err(node, `unknown object '${v}' (objects: ${objects.join(', ')})`); return v; };
    const sceneId = (node, v) => { if (!(v in scenes)) err(node, `unknown scene '${v}' (scenes: ${Object.keys(scenes).join(', ')})`); return scenes[v]; };
    const { src, paged } = expandPagedSource(sources.join('\n'));
    const ast = rewritePaged(acorn.parse(src, { ecmaVersion: 2022, sourceType: 'script', locations: true }), paged);
    const err = (node, msg) => { throw new Error(`${msg} (line ${node.loc ? node.loc.start.line : '?'})`); };

    // ---------------- ids ----------------
    const used = new Set();
    const newId = (n = 4) => { let id; do { id = Array.from({ length: n }, () => ALPHA[Math.floor(Math.random() * 36)]).join(''); } while (used.has(id) || /^\d/.test(id)); used.add(id); return id; };

    // ---------------- collect declarations ----------------
    const consts = { ...extConsts };
    const globals = new Map();   // name -> { id, init }
    const lists = new Map();     // name -> { id, init }
    const funcs = new Map();     // name -> { id, node, params, value, locals, paramIds }
    const handlers = [];         // { event, object, body }
    const evalConst = (node) => {
        switch (node.type) {
            case 'Literal': return node.value;
            case 'Identifier': if (node.name in consts) return consts[node.name]; err(node, 'not a constant: ' + node.name);
            case 'UnaryExpression': { const v = evalConst(node.argument); if (node.operator === '-') return -v; if (node.operator === '+') return +v; if (node.operator === '!') return !v; break; }
            case 'BinaryExpression': {
                const a = evalConst(node.left), b = evalConst(node.right);
                switch (node.operator) { case '+': return a + b; case '-': return a - b; case '*': return a * b; case '/': return a / b; case '%': return a % b; case '**': return a ** b; }
                break;
            }
            case 'CallExpression':
                if (node.callee.type === 'MemberExpression' && node.callee.object.name === 'Math') return Math[node.callee.property.name](...node.arguments.map(evalConst));
                break;
        }
        err(node, 'not a constant expression');
    };
    const isConstExpr = (node) => { try { evalConst(node); return true; } catch { return false; } };

    for (const st of ast.body) {
        if (st.type === 'VariableDeclaration') {
            for (const d of st.declarations) {
                const name = d.id.name;
                if (st.kind === 'const') { consts[name] = evalConst(d.init); continue; }
                if (d.init && d.init.type === 'ArrayExpression') lists.set(name, { id: newId(), init: d.init.elements.map(evalConst) });
                // `let obj$name` is a variable of object `obj` alone: every
                // clone of it gets its own copy (Entry's object-scoped variable)
                else globals.set(name, { id: newId(), init: d.init ? evalConst(d.init) : 0, object: name.includes('$') && !name.startsWith('$') ? name.slice(0, name.indexOf('$')) : null });
            }
        } else if (st.type === 'FunctionDeclaration') {
            const name = st.id.name;
            const body = st.body.body;
            const last = body[body.length - 1];
            const value = !!(last && last.type === 'ReturnStatement' && last.argument);
            funcs.set(name, { id: newId(), name, node: st, params: st.params.map(p => p.name), paramIds: st.params.map(() => newId(4)), value, locals: new Map() });
        } else if (st.type === 'ExpressionStatement' && st.expression.type === 'CallExpression' && st.expression.callee.name === 'on') {
            const [ev, obj, fn] = st.expression.arguments;
            if (!ev || !obj || !fn || ev.type !== 'Literal' || obj.type !== 'Literal' || !/Function/.test(fn.type)) err(st, "on('event', 'object', function () { ... })");
            objectId(st, obj.value);
            handlers.push({ event: ev.value, object: obj.value, body: fn.body.body, node: fn });
        } else if (st.type === 'EmptyStatement') {
        } else err(st, 'unsupported top-level statement ' + st.type);
    }

    // ---------------- block builders ----------------
    let curLine = 0;
    const blockLines = {};
    const B = (type, params = [], statements = []) => { const id = newId(); blockLines[id] = curLine; return { id, x: 0, y: 0, type, params, statements, movable: null, deletable: 1, emphasized: false, readOnly: null, copyable: true, assemble: true, extensions: [] }; };
    const num = (v) => B('number', [String(v)]);
    // tessvm reads a work through its own source language, and its decompiler takes a text that is
    // exactly true or false (any case) for the yes / no value: 'true' in the code became a boolean,
    // == 'true' never held and 'false' printed as FALSE. Such a text is made of two halves instead.
    const txt = (v) => /^(true|false)$/i.test(String(v))
        ? B('combine_something', [null, B('text', [String(v).slice(0, 2)]), null, B('text', [String(v).slice(2)]), null])
        : B('text', [String(v)]);
    const isNumLit = (b) => b && b.type === 'number' && /^-?\d+(\.\d+)?$/.test(String(b.params[0]));
    const negLit = (b) => num(-Number(b.params[0]));
    const calc = (a, op, b) => {
        // x + 3 -> x - (-3): tessvm reads a PLUS operand as text first (it
        // may be a join) but a MINUS operand as a number; same value for numbers
        if (tessvm && op === 'PLUS' && isNumLit(b)) return B('calc_basic', [a, 'MINUS', negLit(b)]);
        if (tessvm && op === 'PLUS' && isNumLit(a)) return B('calc_basic', [b, 'MINUS', negLit(a)]);
        // a + b*c -> a - (0 - b)*c, a + b -> a - (0 - b): a PLUS costs tessvm about twice a MINUS
        // (it first asks whether either side is text). Numbers only: `fastPlus` is off for joins
        if (op === 'PLUS' && fastPlus) {
            if (b.type === 'calc_basic' && b.params[1] === 'MULTI') {
                const [p, , q] = b.params;
                if (isNumLit(p)) return B('calc_basic', [a, 'MINUS', B('calc_basic', [negLit(p), 'MULTI', q])]);
                if (isNumLit(q)) return B('calc_basic', [a, 'MINUS', B('calc_basic', [p, 'MULTI', negLit(q)])]);
                return B('calc_basic', [a, 'MINUS', B('calc_basic', [B('calc_basic', [num(0), 'MINUS', p]), 'MULTI', q])]);
            }
            return B('calc_basic', [a, 'MINUS', B('calc_basic', [num(0), 'MINUS', b])]);
        }
        return B('calc_basic', [a, op, b]);
    };
    // see above: a number literal that would be kept as text
    // plainNumbers: a number stays the number block it is. In plain Entry that is the
    // cheapest thing there is; what tessvm loses by reading its text is little next to that.
    const numify = (b) => (isNumLit(b) && !plainNumbers ? B('calc_basic', [b, 'MINUS', num(0)]) : b);
    function poolConst(b, scope, cmpSlot = false) {
        if (!isNumLit(b) || plainNumbers) return b;
        if (!scope.fn) return numify(b);
        // nor in a function without a loop: each number is read once there
        if (!constPool || scope.fn.noPool) return cmpSlot ? b : numify(b);
        const name = '$k' + String(b.params[0]).replace('-', 'm').replace('.', 'p');
        declareLocal(scope, name, null);
        (scope.fn.pool ||= new Map()).set(name, Number(b.params[0]));
        return getRef(localRef(scope, name));
    }
    const trick = () => B('wait_until_true', [B('boolean_not', [null, B('continue_repeat', [null]), null]), null]);

    // ---------------- per-scope compile ----------------
    // scope: { fn (func record or null), handlerKey, temps }
    let tempCounter = 0;
    function compileBody(stmts, scope) {
        const out = [];
        for (const s of stmts) compileStmt(s, scope, out);
        return out;
    }
    function localRef(scope, name) {
        if (scope.fn) {
            const f = scope.fn;
            if (f.locals.has(name)) return { kind: 'local', id: f.locals.get(name) };
            const pi = f.params.indexOf(name);
            if (pi >= 0) return { kind: 'param', id: f.paramIds[pi] };
        } else if (scope.hlocals && scope.hlocals.has(name)) {
            return { kind: 'global', id: scope.hlocals.get(name) };
        }
        if (globals.has(name)) return { kind: 'global', id: globals.get(name).id };
        return null;
    }
    function declareLocal(scope, name, node) {
        if (scope.fn) {
            if (scope.fn.params.includes(name) && !(scope.shadow && scope.shadow.has(name))) err(node, 'local shadows param ' + name);
            // the function's id and the local's number in it (Entry finds the function by the part
            // before the _; four random letters each made the work 0.1 MB larger)
            if (!scope.fn.locals.has(name)) scope.fn.locals.set(name, `${scope.fn.id}_${scope.fn.locals.size.toString(36)}`);
        } else {
            if (!scope.hlocals.has(name)) {
                const gname = `${scope.handlerKey}$${name}`;
                const id = newId();
                globals.set(gname, { id, init: 0, hidden: true });
                scope.hlocals.set(name, id);
            }
        }
    }
    function newTemp(scope) {
        const name = `$t${tempCounter++}`;
        declareLocal(scope, name, null);
        return name;
    }
    function setRef(ref, valueBlock, node, scope) {
        if (!ref) err(node, 'unknown variable');
        valueBlock = scope ? poolConst(valueBlock, scope) : numify(valueBlock);
        if (ref.kind === 'local') return B('set_func_variable', [ref.id, valueBlock, null]);
        if (ref.kind === 'global') return B('set_variable', [ref.id, valueBlock, null]);
        err(node, 'cannot assign to a parameter');
    }
    function getRef(ref) {
        if (ref.kind === 'local') return B('get_func_variable', [ref.id, null]);
        if (ref.kind === 'param') return B(`stringParam_${ref.id}`, []);
        return B('get_variable', [ref.id, null]);
    }
    const OPS = { '+': 'PLUS', '-': 'MINUS', '*': 'MULTI', '/': 'DIVIDE' };
    const CMP = { '==': 'EQUAL', '===': 'EQUAL', '!=': 'NOT_EQUAL', '!==': 'NOT_EQUAL', '<': 'LESS', '<=': 'LESS_OR_EQUAL', '>': 'GREATER', '>=': 'GREATER_OR_EQUAL' };
    const MATH1 = { floor: 'floor', ceil: 'ceil', round: 'round', abs: 'abs', sqrt: 'root', log: 'ln' };
    const TRIG = { sind: 'sin', cosd: 'cos', tand: 'tan', atand: 'atan_radian', asind: 'asin_radian', acosd: 'acos_radian' };

    // expression -> block; pre-statements pushed to `pre`
    function expr(node, scope, pre) {
        switch (node.type) {
            case 'Literal':
                if (typeof node.value === 'number') return num(node.value);
                if (typeof node.value === 'string') return txt(node.value);
                if (typeof node.value === 'boolean') return B(node.value ? 'True' : 'False', []);
                err(node, 'bad literal');
            case 'TemplateLiteral': {
                // `a${x}b` -> combine chain
                let acc = null;
                const push = (b) => { acc = acc ? B('combine_something', [null, acc, null, b, null]) : b; };
                node.quasis.forEach((q, i) => {
                    if (q.value.cooked) push(txt(q.value.cooked));
                    if (i < node.expressions.length) push(expr(node.expressions[i], scope, pre));
                });
                return acc || txt('');
            }
            case 'Identifier': {
                if (node.name in consts) { const v = consts[node.name]; return typeof v === 'string' ? txt(v) : num(v); }
                const r = localRef(scope, node.name);
                if (!r) err(node, 'unknown identifier ' + node.name);
                return getRef(r);
            }
            case 'UnaryExpression':
                if (isConstExpr(node)) { const v = evalConst(node); return typeof v === 'number' ? num(v) : txt(v); }
                if (node.operator === '-') return calc(num(0), 'MINUS', expr(node.argument, scope, pre));
                if (node.operator === '!') return B('boolean_not', [null, expr(node.argument, scope, pre), null]);
                err(node, 'unary ' + node.operator);
            case 'BinaryExpression': {
                if (isConstExpr(node)) { const v = evalConst(node); return typeof v === 'number' ? num(v) : txt(v); }
                const op = node.operator;
                if (OPS[op]) return calc(expr(node.left, scope, pre), OPS[op], expr(node.right, scope, pre));
                if (op === '%') return B('quotient_and_mod', [null, expr(node.left, scope, pre), null, expr(node.right, scope, pre), null, 'MOD']);
                if (CMP[op]) return B('boolean_basic_operator', [poolConst(expr(node.left, scope, pre), scope, true), CMP[op], poolConst(expr(node.right, scope, pre), scope, true)]);
                err(node, 'binary ' + op);
            }
            case 'LogicalExpression':
                return B('boolean_and_or', [expr(node.left, scope, pre), node.operator === '&&' ? 'AND' : 'OR', expr(node.right, scope, pre)]);
            case 'MemberExpression': {
                const obj = node.object.name;
                if (node.computed) {
                    if (!lists.has(obj)) err(node, 'unknown list ' + obj);
                    return B('value_of_index_from_list', [null, lists.get(obj).id, null, poolConst(expr(node.property, scope, pre), scope), null]);
                }
                if (node.property.name === 'length' && lists.has(obj)) return B('length_of_list', [null, lists.get(obj).id, null]);
                err(node, 'member');
            }
            case 'CallExpression': return callExpr(node, scope, pre, true);
            case 'ConditionalExpression': {
                // hoisted: t = b; if (c) t = a
                const t = newTemp(scope); const r = localRef(scope, t);
                pre.push(B('if_else', [expr(node.test, scope, pre), null, null], [
                    withPre(scope, (p2) => setRef(r, expr(node.consequent, scope, p2))),
                    withPre(scope, (p2) => setRef(r, expr(node.alternate, scope, p2))),
                ]));
                return getRef(r);
            }
        }
        err(node, 'unsupported expression ' + node.type);
    }
    // compile one statement-producing callback with its own pre list, return [..pre, stmt]
    function withPre(scope, f) { const p = []; const s = f(p); return [...p, ...(Array.isArray(s) ? s : [s])]; }

    function callExpr(node, scope, pre, asValue) {
        const c = node.callee;
        const args = node.arguments;
        const A = (i) => expr(args[i], scope, pre);
        if (c.type === 'MemberExpression' && !c.computed) {
            const o = c.object.name, m = c.property.name;
            if (o === 'Math') {
                if (MATH1[m]) return B('calc_operation', [null, A(0), null, MATH1[m]]);
                if (m === 'min' || m === 'max') {
                    const t = newTemp(scope); const r = localRef(scope, t);
                    pre.push(setRef(r, A(0)));
                    for (let i = 1; i < args.length; i++) {
                        const bi = A(i);
                        // if (b < t) t = b   (value evaluated twice; fine for simple operands)
                        const t2 = newTemp(scope); const r2 = localRef(scope, t2);
                        pre.push(setRef(r2, bi));
                        pre.push(B('_if', [B('boolean_basic_operator', [getRef(r2), m === 'min' ? 'LESS' : 'GREATER', getRef(r)]), null], [[setRef(r, getRef(r2))]]));
                    }
                    return getRef(r);
                }
                err(node, 'Math.' + m);
            }
            if (lists.has(o)) {
                const lid = lists.get(o).id;
                if (m === 'push') return B('add_value_to_list', [poolConst(A(0), scope), lid, null]);
                if (m === 'removeAt') return B('remove_value_from_list', [A(0), lid, null]);
                if (m === 'insertAt') return B('insert_value_to_list', [A(1), lid, A(0), null]);
                if (m === 'includes') return B('is_included_in_list', [null, lid, null, A(0), null]);
                err(node, 'list method ' + m);
            }
            err(node, 'member call');
        }
        const name = c.name;
        if (funcs.has(name)) {
            const f = funcs.get(name);
            if (asValue && !f.value) err(node, `function ${name} has no value`);
            if (args.length !== f.params.length) err(node, `arity ${name}`);
            return B(`func_${f.id}`, [...args.map((a, i) => poolConst(A(i), scope)), null]);
        }
        if (TRIG[name]) return B('calc_operation', [null, A(0), null, TRIG[name]]);
        switch (name) {
            // ---- values ----
            case 'mod': return B('quotient_and_mod', [null, A(0), null, A(1), null, 'MOD']);
            case 'idiv': return B('quotient_and_mod', [null, A(0), null, A(1), null, 'QUOTIENT']);
            case 'frac': return B('calc_operation', [null, A(0), null, 'unnatural']);
            case 'sqr': return B('calc_operation', [null, A(0), null, 'square']);
            case 'rand': return B('calc_rand', [null, A(0), null, A(1), null]);
            case 'str': { let acc = A(0); for (let i = 1; i < args.length; i++) acc = B('combine_something', [null, acc, null, A(i), null]); return acc; }
            case 'key': return B('is_press_some_key', [String(evalConst(args[0])), null]);
            case 'mouseX': return B('coordinate_mouse', [null, 'x', null]);
            case 'mouseY': return B('coordinate_mouse', [null, 'y', null]);
            case 'mouseDown': return B('is_clicked', [null]);
            case 'timer': return B('get_project_timer_value', [null, 0]);
            case 'charAt': return B('char_at', [null, A(0), null, A(1), null]);
            case 'strlen': return B('length_of_string', [null, A(0), null]);
            case 'indexOf': return B('index_of_string', [null, A(0), null, A(1), null]);
            case 'substr': return B('substring', [null, A(0), null, A(1), null, A(2), null]);
            // every `old` in the text becomes `new`
            case 'replace': return B('replace_string', [null, A(0), null, A(1), null, A(2), null]);
            case 'rgb': return B('change_rgb_to_hex', [A(0), A(1), A(2)]);
            // the text in lower case
            case 'lower': return B('change_string_case', [null, A(0), null, 'toLowerCase', null]);
            case 'bool': return A(0);
            case 'upper': return B('change_string_case', [null, A(0), null, 'toUpperCase', null]);
            case 'reverse': return B('reverse_of_string', [null, A(0), null]);
            case 'countOf': return B('count_match_string', [A(0), null, A(1), null]);
            case 'isNumber': return B('is_type', [A(0), null, 'number', null]);
            // ---- this object and the others ----
            case 'x': return B('coordinate_object', [null, objectId(node, args.length ? evalConst(args[0]) : 'self', ['self']), null, 'x']);
            case 'y': return B('coordinate_object', [null, objectId(node, args.length ? evalConst(args[0]) : 'self', ['self']), null, 'y']);
            case 'rotation': return B('coordinate_object', [null, objectId(node, args.length ? evalConst(args[0]) : 'self', ['self']), null, 'rotation']);
            case 'direction': return B('coordinate_object', [null, objectId(node, args.length ? evalConst(args[0]) : 'self', ['self']), null, 'direction']);
            case 'size': return B('coordinate_object', [null, objectId(node, args.length ? evalConst(args[0]) : 'self', ['self']), null, 'size']);
            case 'costumeIndex': return B('coordinate_object', [null, objectId(node, args.length ? evalConst(args[0]) : 'self', ['self']), null, 'picture_index']);
            case 'costumeName': return B('coordinate_object', [null, objectId(node, args.length ? evalConst(args[0]) : 'self', ['self']), null, 'picture_name']);
            case 'touching': return B('reach_something', [null, objectId(node, evalConst(args[0]), ['mouse', 'wall', 'wall_up', 'wall_down', 'wall_left', 'wall_right']), null]);
            case 'distanceTo': return B('distance_something', [null, objectId(node, evalConst(args[0]), ['mouse']), null]);
            case 'objectClicked': return B('is_object_clicked', [null]);
            case 'textOf': return B('text_read', [objectId(node, args.length ? evalConst(args[0]) : 'self', ['self'])]);
            case 'volumeNow': return B('get_sound_volume', [null]);
            case 'setX': return B('locate_x', [A(0), null]);
            case 'setY': return B('locate_y', [A(0), null]);
            case 'moveX': return B('move_x', [A(0), null]);
            case 'moveY': return B('move_y', [A(0), null]);
            case 'move': return B('move_direction', [A(0), null]);
            case 'gotoObject': return B('locate', [objectId(node, evalConst(args[0]), ['mouse']), null]);
            case 'glide': return B('locate_xy_time', [A(0), A(1), A(2), null]);
            case 'setRotation': return B('rotate_absolute', [A(0), null]);
            case 'turn': return B('rotate_relative', [A(0), null]);
            case 'setDirection': return B('direction_absolute', [A(0), null]);
            case 'turnDirection': return B('direction_relative', [A(0), null]);
            case 'lookAt': return B('see_angle_object', [objectId(node, evalConst(args[0]), ['mouse']), null]);
            case 'bounce': return B('bounce_wall', [null]);
            case 'flipX': return B('flip_x', [null]);
            case 'flipY': return B('flip_y', [null]);
            case 'changeSize': return B('change_scale_size', [A(0), null]);
            case 'nextCostume': return B('change_to_next_shape', ['next', null]);
            case 'prevCostume': return B('change_to_next_shape', ['prev', null]);
            case 'addEffect': return B('add_effect_amount', [String(evalConst(args[0])), A(1), null]);
            case 'say': return B('dialog', [A(0), 'speak', null]);
            case 'think': return B('dialog', [A(0), 'think', null]);
            case 'sayFor': return B('dialog_time', [A(0), A(1), 'speak', null]);
            case 'sayOff': return B('remove_dialog', [null]);
            case 'append': return B('text_append', [A(0), null]);
            case 'cloneOf': return B('create_clone', [objectId(node, evalConst(args[0])), null]);
            case 'deleteAllClones': return B('remove_all_clones', [null]);
            case 'scene': return B('start_scene', [sceneId(node, evalConst(args[0])), null]);
            case 'nextScene': return B('start_neighbor_scene', ['next', null]);
            case 'prevScene': return B('start_neighbor_scene', ['pre', null]);
            case 'restart': return B('restart_project', [null]);
            case 'stopOthers': return B('stop_object', ['otherThread', null]);
            case 'stopObject': return B('stop_object', ['thisObject', null]);
            case 'soundWait': return B('sound_something_wait_with_block', [A(0), null]);
            case 'changeVolume': return B('sound_volume_change', [A(0), null]);
            case 'changePenSize': return B('change_thickness', [A(0), null]);
            case 'varShow': case 'varHide': {
                const g = args[0] && globals.get(args[0].name);
                if (!g) err(node, 'unknown variable ' + (args[0] && args[0].name));
                return B(name === 'varShow' ? 'show_variable' : 'hide_variable', [g.id, null]);
            }
            // ---- statements ----
            case 'stamp': return B('brush_stamp', [null]);
            case 'eraseAll': return B('brush_erase_all', [null]);
            case 'costume': return B('change_to_some_shape', [A(0), null]);
            case 'goto': return B('locate_xy', [A(0), A(1), null]);
            case 'resetSize': return B('reset_scale_size', [null]);
            case 'stretchW': return B('stretch_scale_size', ['WIDTH', A(0), null]);
            case 'stretchH': return B('stretch_scale_size', ['HEIGHT', A(0), null]);
            case 'setSize': return B('set_scale_size', [A(0), null]);
            case 'show': return B('show', [null]);
            case 'hide': return B('hide', [null]);
            case 'effect': return B('change_effect_amount', [String(evalConst(args[0])), A(1), null]);
            case 'clearEffects': return B('erase_all_effects', [null]);
            case 'cloneSelf': return B('create_clone', ['self', null]);
            case 'deleteClone': return B('delete_clone', [null]);
            case 'sound': return B('sound_something_with_block', [A(0), null]);
            case 'stopSounds': return B('sound_silent_all', ['all', null]);
            case 'volume': return B('sound_volume_set', [A(0), null]);
            // playback rate of every sound (Entry and tessvm clamp it to 0.5 .. 2)
            case 'soundSpeed': return B('sound_speed_set', [A(0), null]);
            // ask and wait for a typed answer
            case 'ask': return B('ask_and_wait', [A(0), null]);
            case 'answer': return B('get_canvas_input_value', [null]);
            case 'hideAnswer': return B('set_visible_answer', ['HIDE', null]);
            // the signed-in player's nickname (a space, or 'guest', when nobody is)
            case 'nickname': return B('get_nickname', []);
            case 'write': return B('text_write', [A(0), null]);
            // a list's window on the stage
            case 'listShow': case 'listHide': {
                const l = lists.get(args[0].name);
                if (!l) err(node, 'unknown list ' + args[0].name);
                return B(name === 'listShow' ? 'show_list' : 'hide_list', [l.id, null]);
            }
            case 'textColor': return B('text_change_font_color', [B('color', [String(evalConst(args[0]))]), null]);
            case 'textColorHex': return B('text_change_font_color', [A(0), null]);
            case 'dateSec': return B('get_date', [null, 'SECOND', null]);
            case 'dateMin': return B('get_date', [null, 'MINUTE', null]);
            case 'dateHour': return B('get_date', [null, 'HOUR', null]);
            case 'dateDay': return B('get_date', [null, 'DAY', null]);
            // (Entry's MONTH is 1-12)
            case 'dateMonth': return B('get_date', [null, 'MONTH', null]);
            case 'dateYear': return B('get_date', [null, 'YEAR', null]);
            case 'broadcast': return B('message_cast', [messageId(evalConst(args[0])), null]);
            case 'timerReset': return B('choose_project_timer_action', [null, 'RESET', null, null]);
            case 'timerStart': return B('choose_project_timer_action', [null, 'START', null, null]);
            case 'timerHide': return B('set_visible_project_timer', [null, 'HIDE', null, null]);
            case 'toFront': return B('change_object_index', ['FRONT', null]);
            case 'toBack': return B('change_object_index', ['BACK', null]);
            case 'penDown': return B('start_drawing', [null]);
            case 'penUp': return B('stop_drawing', [null]);
            case 'penColor': return B('set_color', [B('color', [String(evalConst(args[0]))]), null]);
            case 'penColorHex': return B('set_color', [A(0), null]);
            case 'fillColorHex': return B('set_fill_color', [A(0), null]);
            case 'fillStart': return B('start_fill', [null]);
            case 'fillStop': return B('stop_fill', [null]);
            case 'penSize': return B('set_thickness', [A(0), null]);
            // transparency of everything the pen draws next, 0 (solid) .. 100 %
            case 'penAlpha': return B('set_brush_tranparency', [A(0), null]);
            case 'stopAll': return B('stop_object', ['all', null]);
            case 'stopThread': return B('stop_object', ['thisThread', null]);
            case 'waitSec': return B('wait_second', [A(0), null]);
            case 'waitUntil': return B('wait_until_true', [A(0), null]);
        }
        err(node, `unknown function ${name} (the builtins are listed in docs/02-내장-함수.md)`);
    }
    const messages = new Map();
    function messageId(name) { if (!messages.has(name)) messages.set(name, newId()); return messages.get(name); }

    function compileStmt(s, scope, out) {
        if (s.loc) curLine = s.loc.start.line;
        switch (s.type) {
            case 'VariableDeclaration':
                for (const d of s.declarations) {
                    declareLocal(scope, d.id.name, d);
                    if (d.init && !d.zeroSkip) { const pre = []; const v = expr(d.init, scope, pre); out.push(...pre, setRef(localRef(scope, d.id.name), v, d, scope)); }
                }
                return;
            case 'ExpressionStatement': {
                const e = s.expression;
                if (e.type === 'AssignmentExpression' || e.type === 'UpdateExpression') { out.push(...assign(e, scope)); return; }
                if (e.type === 'CallExpression') {
                    // a value block cannot stand as a statement in Entry (the
                    // project fails to load, or the block never runs)
                    if (e.callee.type === 'Identifier' && funcs.has(e.callee.name) && funcs.get(e.callee.name).value) err(s, 'value function used as a statement: ' + e.callee.name);
                    const pre = []; const b = callExpr(e, scope, pre, false); out.push(...pre, b); return;
                }
                err(s, 'expression statement ' + e.type);
            }
            case 'IfStatement': {
                const pre = [];
                const c = expr(s.test, scope, pre);
                const th = compileBody(s.consequent.type === 'BlockStatement' ? s.consequent.body : [s.consequent], scope);
                if (s.alternate) {
                    const el = compileBody(s.alternate.type === 'BlockStatement' ? s.alternate.body : [s.alternate], scope);
                    out.push(...pre, B('if_else', [c, null, null], [th, el]));
                } else out.push(...pre, B('_if', [c, null], [th]));
                return;
            }
            case 'WhileStatement': {
                const pre = [];
                const c = expr(s.test, scope, pre);
                const body = compileBody(s.body.body, scope);
                out.push(...pre, B('repeat_while_true', [c, 'while', null], [[...body, ...cloneBlocks(pre), trick()]]));
                return;
            }
            case 'ForOfStatement': {
                // for (const _ of rep(n)) { ... }: counted loop, n evaluated once
                const r = s.right;
                if (!(r.type === 'CallExpression' && r.callee.name === 'rep')) err(s, 'only for (const _ of rep(n)) is supported');
                const pre = [];
                const cnt = expr(r.arguments[0], scope, pre);
                const body = compileBody(s.body.body, scope);
                out.push(...pre, B('repeat_basic', [cnt, null], [[...body, trick()]]));
                return;
            }
            case 'ForStatement': {
                if (!s.init && !s.test && !s.update) {  // for (;;) -> repeat_inf (yields)
                    out.push(B('repeat_inf', [null, null], [compileBody(s.body.body, scope)]));
                    return;
                }
                if (s.init) {
                    if (s.init.type === 'VariableDeclaration') compileStmt(s.init, scope, out);
                    else out.push(...assign(s.init, scope));
                }
                const pre = [];
                const c = s.test ? expr(s.test, scope, pre) : B('True', []);
                const body = compileBody(s.body.body, scope);
                const upd = s.update ? assign(s.update, scope) : [];
                out.push(...pre, B('repeat_while_true', [c, 'while', null], [[...body, ...upd, ...cloneBlocks(pre), trick()]]));
                return;
            }
            case 'BreakStatement': out.push(B('stop_repeat', [null])); return;
            case 'BlockStatement': out.push(...compileBody(s.body, scope)); return;
            case 'ReturnStatement': err(s, 'return only allowed as the last statement of a value function');
            case 'EmptyStatement': return;
        }
        err(s, 'unsupported statement ' + s.type);
    }
    function cloneBlocks(bs) { return JSON.parse(JSON.stringify(bs), (k, v) => (k === 'id' && typeof v === 'string' ? newId() : v)); }

    function assign(e, scope) {
        // `A = []` empties a list: the last item off until none is left (Entry has no clear block)
        if (e.type === 'AssignmentExpression' && e.operator === '=' && e.left.type === 'Identifier' && lists.has(e.left.name) && e.right.type === 'ArrayExpression' && e.right.elements.length === 0) {
            const lid = lists.get(e.left.name).id;
            const len = () => B('length_of_list', [null, lid, null]);
            return [B('repeat_while_true', [B('boolean_basic_operator', [len(), 'GREATER', num(0)]), 'while', null], [[B('remove_value_from_list', [len(), lid, null]), trick()]])];
        }
        const pre = [];
        let target = e.type === 'UpdateExpression' ? e.argument : e.left;
        let op = e.type === 'UpdateExpression' ? (e.operator === '++' ? '+=' : '-=') : e.operator;
        let rhs = e.type === 'UpdateExpression' ? num(1) : expr(e.right, scope, pre);
        if (target.type === 'Identifier') {
            const r = localRef(scope, target.name);
            if (!r) err(e, 'unknown variable ' + target.name);
            if (op === '=') return [...pre, setRef(r, rhs, e, scope)];
            if (false && r.kind === 'global' && (op === '+=' || op === '-=')) {
                if (op === '-=') rhs = (rhs.type === 'number') ? num(-Number(rhs.params[0])) : calc(num(0), 'MINUS', rhs);
                return [...pre, B('change_variable', [r.id, rhs, null])];
            }
            const bop = { '+=': 'PLUS', '-=': 'MINUS', '*=': 'MULTI', '/=': 'DIVIDE' }[op];
            if (!bop) err(e, 'assign op ' + op);
            return [...pre, setRef(r, calc(getRef(r), bop, rhs), e)];
        }
        if (target.type === 'MemberExpression' && target.computed) {
            const l = lists.get(target.object.name);
            if (!l) err(e, 'unknown list ' + target.object.name);
            const idx = poolConst(expr(target.property, scope, pre), scope);
            if (op === '=') return [...pre, B('change_value_list_index', [l.id, idx, poolConst(rhs, scope), null])];
            const bop = { '+=': 'PLUS', '-=': 'MINUS', '*=': 'MULTI', '/=': 'DIVIDE' }[op];
            const cur = B('value_of_index_from_list', [null, l.id, null, cloneBlocks([idx])[0], null]);
            return [...pre, B('change_value_list_index', [l.id, idx, calc(cur, bop, rhs), null])];
        }
        err(e, 'assignment target');
    }

    // ---------------- usage weights (Entry finds variables/locals linearly) ----------------
    const use = new Map();
    const LOOPS = new Set(['repeat_while_true', 'repeat_basic', 'repeat_inf']);
    const LISTSLOT = { value_of_index_from_list: 1, length_of_list: 1, add_value_to_list: 1, remove_value_from_list: 1, insert_value_to_list: 1, change_value_list_index: 0, is_included_in_list: 1 };
    function weigh(b, w) {
        if (!b || typeof b !== 'object') return;
        if (Array.isArray(b)) { for (const x of b) weigh(x, w); return; }
        const t = b.type;
        if (t === 'get_func_variable' || t === 'set_func_variable' || t === 'get_variable' || t === 'set_variable' || t === 'change_variable') use.set(b.params[0], (use.get(b.params[0]) || 0) + w);
        if (t in LISTSLOT) use.set(b.params[LISTSLOT[t]], (use.get(b.params[LISTSLOT[t]]) || 0) + w);
        if (b.params) for (const p of b.params) if (p && typeof p === 'object') weigh(p, w);
        if (b.statements) for (const st of b.statements) weigh(st, LOOPS.has(t) ? w * 8 : w);
    }

    // ---------------- functions ----------------
    const outFunctions = [];
    for (const f of funcs.values()) {
        // parameters that get assigned are copied to a local of the same name
        const shadow = new Set();
        (function scan(n) {
            if (!n || typeof n !== 'object') return;
            if (Array.isArray(n)) { n.forEach(scan); return; }
            if ((n.type === 'AssignmentExpression' && n.left.type === 'Identifier') || (n.type === 'UpdateExpression' && n.argument.type === 'Identifier')) {
                const nm = (n.left || n.argument).name;
                if (f.params.includes(nm)) shadow.add(nm);
            }
            for (const k in n) if (k !== 'loc' && n[k] && typeof n[k] === 'object') scan(n[k]);
        })(f.node.body);
        f.noPool = !/"type":"(While|For|ForOf)Statement"/.test(JSON.stringify(f.node.body, (k, v) => (k === 'loc' ? undefined : v)));
        const scope = { fn: f, shadow };
        const pre0 = [];
        for (const nm of shadow) {
            const pr = { kind: 'param', id: f.paramIds[f.params.indexOf(nm)] };
            declareLocal(scope, nm, null);
            pre0.push(setRef(localRef(scope, nm), getRef(pr)));
        }
        const body = f.node.body.body;
        const stmts = f.value ? body.slice(0, -1) : body;
        // a function's locals start at 0 on every call in Entry and tessvm: `let x = 0` at
        // the top of the body needs no block
        if (skipZeroInit) for (const st of stmts) if (st.type === 'VariableDeclaration') for (const d of st.declarations) if (d.init && d.init.type === 'Literal' && d.init.value === 0) d.zeroSkip = true;
        const bodyBlocks = compileBody(stmts, scope);
        let retBlock = null;
        if (f.value) { const pre = []; retBlock = expr(body[body.length - 1].argument, scope, pre); bodyBlocks.push(...pre); }
        // the numbers this function compares with, made once on entry
        const poolInit = [...(f.pool || new Map())].map(([nm, v]) => B('set_func_variable', [f.locals.get(nm), B('calc_basic', [num(v), 'MINUS', num(0)]), null]));
        const blocks = [...pre0, ...poolInit, ...bodyBlocks];
        // an Entry function whose body is empty does not finish in the frame
        // it is called (a value function then costs a whole frame): keep one
        // statement in it
        if (!blocks.length) blocks.push(B('_if', [B('False', []), null], [[]]));
        // parameter chain
        let chain = null;
        for (let i = f.params.length - 1; i >= 0; i--) {
            chain = { ...B('function_field_string', [B(`stringParam_${f.paramIds[i]}`, []), chain]), copyable: false, assemble: false };
        }
        const label = { ...B('function_field_label', [f.name, chain]), copyable: false };
        const header = B(f.value ? 'function_create_value' : 'function_create', f.value ? [label, null, null, retBlock] : [label, null], [blocks]);
        header.x = 50; header.y = 30;
        weigh(header, funcWeights[f.name] || 1);
        const locs = [...f.locals.entries()].sort((a, b) => (use.get(b[1]) || 0) - (use.get(a[1]) || 0));
        outFunctions.push({
            id: f.id, type: f.value ? 'value' : 'normal',
            localVariables: locs.map(([name, id]) => ({ name, value: 0, id })),
            useLocalVariables: f.locals.size > 0,
            content: JSON.stringify([[header]]),
        });
    }

    // ---------------- handlers ----------------
    const objectScripts = {};   // object -> [thread...]
    handlers.forEach((h, i) => {
        const scope = { fn: null, handlerKey: `h${i}`, hlocals: new Map() };
        let hat;
        if (h.event === 'start') hat = B('when_run_button_click', [null]);
        else if (h.event === 'scene') hat = B('when_scene_start', [null]);
        else if (h.event === 'clone') hat = B('when_clone_start', [null]);
        else if (h.event === 'click') hat = B('mouse_clicked', [null]);
        else if (h.event === 'clickEnd') hat = B('mouse_click_cancled', [null]);
        else if (h.event === 'objectClick') hat = B('when_object_click', [null]);
        else if (h.event === 'objectClickEnd') hat = B('when_object_click_canceled', [null]);
        else if (h.event.startsWith('key:')) hat = B('when_some_key_pressed', [null, h.event.slice(4)]);
        else if (h.event.startsWith('msg:')) hat = B('when_message_cast', [null, messageId(h.event.slice(4))]);
        else throw new Error(`unknown event '${h.event}' (start, scene, clone, click, clickEnd, objectClick, objectClickEnd, key:<code>, msg:<name>)`);
        hat.x = 50; hat.y = 30 + i * 10;
        const body = compileBody(h.body, scope);
        weigh(body, 1);
        (objectScripts[h.object] ||= []).push([hat, ...body]);
    });

    const variables = [];
    const entryName = (n) => n;
    // (a start value or list item of exactly true / false would come back a boolean in tessvm: see txt)
    for (const [name, g] of globals) if (/^(true|false)$/i.test(String(g.init))) throw new Error(`${name}: a start value of true / false reads as a boolean in tessvm`);
    for (const [name, l] of lists) if (l.init.some(v => /^(true|false)$/i.test(String(v)))) throw new Error(`${name}: an item true / false reads as a boolean in tessvm`);
    for (const [name, g] of globals) variables.push({ name: entryName(name), id: g.id, value: g.init, variableType: 'variable', visible: false, isCloud: false, isRealTime: false, cloudDate: false, object: g.object || null, x: 0, y: 0 });
    for (const [name, l] of lists) variables.push({ name: entryName(name), id: l.id, value: 0, variableType: 'list', visible: false, isCloud: false, isRealTime: false, cloudDate: false, object: null, x: 0, y: 0, width: 100, height: 120,
        array: l.init.map((v, i) => ({ id: `${l.id}_${i}`, data: v })) });
    variables.sort((a, b) => (use.get(b.id) || 0) - (use.get(a.id) || 0));
    return {
        blockLines, srcLines: src.split(String.fromCharCode(10)),
        use: (name) => use.get((globals.get(name) || lists.get(name) || {}).id) || 0,
        variables, functions: outFunctions, objectScripts,
        messages: [...messages.entries()].map(([name, id]) => ({ id, name })),
        listIdOf: (n) => lists.get(n).id, varIdOf: (n) => globals.get(n).id, consts,
        stats: { globals: globals.size, lists: lists.size, functions: funcs.size, handlers: handlers.length },
    };
}

