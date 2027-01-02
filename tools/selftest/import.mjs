// Works that were made elsewhere (tools/import.mjs): what is written out for them, built again, is the same file block by block, does
// the same as the work itself frame by frame, and a change in the code changes just that place. The kit's own works, and one that is made here of whatever is awkward. Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { ROOT } from '../credit.mjs';
import { buildWork } from '../build.mjs';
import { loadEnt, Run } from '../check.mjs';
import { readEnt } from '../runner/ent.js';
import { writeWork, pairsOf } from '../import.mjs';
import { sameRun } from '../same.mjs';
import { firstDifference } from '../exact.mjs';

// ---- blocks by hand
let ids = 0;
const B = (type, params = [], ...statements) => ({ id: `b${(ids++).toString(36)}`, x: 0, y: 0, type, params, statements });
const V = (v) => (typeof v === 'number' ? B('number', [String(v)]) : typeof v === 'string' ? B('text', [v]) : v);
const get = (id) => B('get_variable', [id, null]), set = (id, v) => B('set_variable', [id, V(v), null]), change = (id, v) => B('change_variable', [id, V(v), null]);
const calc = (a, op, b) => B('calc_basic', [V(a), op, V(b)]), is = (a, op, b) => B('boolean_basic_operator', [V(a), op, V(b)]), not = (c) => B('boolean_not', [null, c, null]);
const item = (l, i) => B('value_of_index_from_list', [null, l, null, V(i), null]), log = (v) => B('add_value_to_list', [V(v), 'LOG', null]);
const wait = (s) => B('wait_second', [V(s), null]), iff = (c, ...b) => B('_if', [c, null], b), either = (c, a, b) => B('if_else', [c, null, null], a, b);
const times = (n, ...b) => B('repeat_basic', [V(n), null], b), ever = (...b) => B('repeat_inf', [null, null], b), till = (c, how, ...b) => B('repeat_while_true', [c, how, null], b);
const next = () => B('continue_repeat', [null]), leave = () => B('stop_repeat', [null]), trick = () => B('wait_until_true', [not(next()), null]);
const own = (what) => B('coordinate_object', [null, 'self', null, what]);
/** a function. parts: texts and parameters ({ id, yes }); make: () => [blocks], back: its value */
function fn(id, parts, body, { back, locals = [] } = {}) {
    let label = null;
    for (const p of [...parts].reverse()) label = typeof p === 'string' ? B('function_field_label', [p, label]) : B(p.yes ? 'function_field_boolean' : 'function_field_string', [B(p.id), label]);
    return { id, type: back === undefined ? 'normal' : 'value', localVariables: locals.map(([lid, name]) => ({ id: lid, name, value: 0 })), useLocalVariables: locals.length > 0,
        content: JSON.stringify([[back === undefined ? B('function_create', [label, null], body) : B('function_create_value', [label, null, null, V(back)], body)]]) };
}
const call = (id, ...values) => B(`func_${id}`, [...values.map(V), null]);
const variable = (id, name, more = {}) => ({ id, name, visible: false, value: 0, variableType: 'variable', isCloud: false, isRealTime: false, cloudDate: false, object: null, x: 0, y: 0, ...more });
const list = (id, name, items, more = {}) => variable(id, name, { variableType: 'list', array: items.map((data) => ({ data })), width: 100, height: 120, ...more });
const RED = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="#f00"/></svg>').toString('base64');
const looks = (...names) => names.map((name, i) => ({ id: `p${name}${i}`, name, fileurl: RED, imageType: 'svg', scale: 100, dimension: { width: 20 + i, height: 20 } }));
const thing = (id, name, scene, script, pictures, entity = {}, more = {}) => ({ id, name, scene, objectType: 'sprite', rotateMethod: 'free', lock: false, selectedPictureId: pictures[0].id, sprite: { pictures, sounds: [] }, script: JSON.stringify(script),
    entity: { x: 0, y: 0, regX: 10, regY: 10, scaleX: 1, scaleY: 1, rotation: 0, direction: 90, width: 20, height: 20, visible: true, font: 'undefinedpx ', ...entity }, ...more });

/** A work with much of what people's works have and the kit itself would not write. */
function awkward() {
    const start = (...b) => [B('when_run_button_click', [null]), ...b], scene = (...b) => [B('when_scene_start', [null]), ...b];
    const variables = [
        variable('v1', '점수 1', { visible: true, x: -200, y: 100 }), variable('v2', '점수-1', { value: '0.75' }), variable('v3', 'for'), variable('v4', '1등', { value: '007' }), variable('v5', '', { value: 'true' }),
        variable('v6', '최고', { isCloud: true, value: 3 }), variable('v7', '밀대', { variableType: 'slide', minValue: 0, maxValue: 10, value: 5, visible: true, x: 10, y: -20 }), variable('v8', '힘', { object: 'o1', value: 2 }),
        variable('v9', '힘', { object: 'o2', value: 9 }), variable('va', 'timer'), variable('vb', 'x'), list('LOG', '점수 1', []), list('L2', '표', ['', 0, '01', 'a b', 5.5]), list('L3', '짐', [1, 2], { object: 'o1' }),
        variable('vt', '초시계', { variableType: 'timer', visible: true, x: 150, y: -70 }), variable('vc', '대답', { variableType: 'answer', x: 150, y: -100 }),
    ];
    const functions = [
        fn('nil', ['아무것도'], []), fn('nilv', ['빈 값'], [], { back: 7 }), fn('move', ['move'], [B('move_x', [V(3), null])]),
        fn('two', ['나누기', { id: 'stringParam_a' }, '을', { id: 'stringParam_b' }, '로'], [set('v3', B('quotient_and_mod', [null, B('stringParam_a'), null, B('stringParam_b'), null, 'QUOTIENT']))]),
        fn('yes', ['만약', { id: 'booleanParam_c', yes: true }], [either(B('booleanParam_c'), [log('예')], [log('아니오')])]),
        fn('loc', ['비우기', { id: 'stringParam_d' }], [B('set_func_variable', ['loc_1', B('stringParam_d'), null]), log(B('get_func_variable', ['loc_1', null])), B('set_func_variable', ['loc_1', calc(B('get_func_variable', ['loc_1', null]), 'PLUS', 1), null]), log(B('get_func_variable', ['loc_1', null]))], { locals: [['loc_1', '값']] }),
        fn('sum', ['합', { id: 'stringParam_e' }], [either(is(B('stringParam_e'), 'LESS_OR_EQUAL', 0), [B('set_func_variable', ['sum_1', V(0), null])], [B('set_func_variable', ['sum_1', calc(B('stringParam_e'), 'PLUS', call('sum', calc(B('stringParam_e'), 'MINUS', 1))), null])])], { back: B('get_func_variable', ['sum_1', null]), locals: [['sum_1', 'sum']] }),
        fn('ease', ['미끄러지기', { id: 'stringParam_f' }], [B('set_func_variable', ['ease_1', own('x'), null]), times(B('stringParam_f'), B('locate_x', [calc(B('get_func_variable', ['ease_1', null]), 'PLUS', B('stringParam_f')), null]), B('set_func_variable', ['ease_1', own('x'), null]))], { locals: [['ease_1', "x'"]] }),
    ];
    const one = [
        start(log('시작'), change('v2', '0.75'), log(get('v2')), change('v2', '점'), log(get('v2')), set('v1', calc('3', 'PLUS', 'a')), log(get('v1')), set('v1', calc(0.1, 'PLUS', 0.2)), log(get('v1')), log(calc(get('v4'), 'PLUS', 1)), log(get('v5'))),
        start(call('nil'), log('빈 함수'), log(call('nilv')), call('two', 17, 5), log(get('v3')), call('yes', is(get('v3'), 'EQUAL', 3)), call('yes', B('False')), call('loc', ''), call('loc', 4), log(call('sum', 5)), call('move'), log(own('x')), call('ease', 4), log(own('x'))),
        start(times(4, set('vb', calc(get('vb'), 'PLUS', 1)), iff(is(get('vb'), 'EQUAL', 2), next()), log(get('vb'))), times(3, change('vb', -2), trick()), log(get('vb')), times(2.7, change('vb', 1)), log(get('vb'))),
        start(set('va', 0), till(is(get('va'), 'GREATER_OR_EQUAL', 5), 'until', change('va', 1), iff(is(get('va'), 'EQUAL', 4), leave())), log(get('va')), till(is(get('va'), 'GREATER', 0), 'while', change('va', -1), trick()), log(get('va')), iff(is(1, 'EQUAL', 1)), log('빈 만약'), either(is(1, 'EQUAL', 2), [log('?')], []), log('빈 아니면')),
        start(ever(change('v6', 1), iff(is(get('v6'), 'GREATER', 12), leave()), wait(0)), log(get('v6')), wait(0.2), log('0.2초'), wait(get('v8')), log('2초')),
        start(ever(iff(not(is(B('get_project_timer_value', [null, null]), 'LESS', 1)), set('v1', '끝'), leave()), iff(is(own('y'), 'GREATER', 3), next()), B('move_y', [V(1), null]))),
        start(B('choose_project_timer_action', [null, 'START', null, null]), iff(get('v7'), log('밀대')), iff(V(0), log('0')), iff(V('a'), log('a')), set('vb', is(1, 'LESS', 2)), log(get('vb')), log(calc(is(1, 'LESS', 2), 'PLUS', 1))),
        start(B('change_to_some_shape', [V('p벽1')]), log(own('picture_index')), B('change_to_some_shape', [V(2)]), log(own('picture_index')), B('change_to_some_shape', [B('get_pictures', ['p20'])]), log(own('picture_index')), B('change_to_some_shape', [calc(1, 'PLUS', 2)]), log(own('picture_index'))),
        start(log(item('L2', 1)), log(item('L2', 3)), log(calc(item('L2', 5), 'MULTI', 2)), B('remove_value_from_list', [V(1), 'L3', null]), log(item('L3', 1)), log(B('length_of_list', [null, 'L3', null])), log(get('gone')), set('gone', 1), log(item('gone', 1)), call('gone'), log('지워진 것 뒤')),
        start(B('message_cast', ['m2', null]), B('message_cast_wait', ['m1', null]), log('신호 뒤'), times(3, B('create_clone', ['self', null])), wait(0.3), B('start_scene', ['s2', null])),
        [B('when_message_cast', [null, 'm1']), wait(0.1), log('신호 1')], [B('when_message_cast', [null, 'm2']), log('신호 2')], [B('when_some_key_pressed', [null, '37']), B('move_x', [V(-5), null]), log(own('x'))], [B('when_object_click', [null]), change('v8', 1), log(get('v8'))],
        [B('when_clone_start', [null]), change('v8', B('calc_rand', [null, V(1), null, V(5), null])), B('set_scale_size', [calc(50, 'PLUS', get('v8')), null]), B('add_value_to_list', [get('v8'), 'L3', null]), log(B('length_of_list', [null, 'L3', null])), ever(B('direction_relative', [get('v8'), null]), B('move_direction', [V(1), null]))],
        [log('이어지지 않은 것'), log('도 있음')], [B('comment', [])], start(),
    ];
    one[0][1].comment = { id: 'c1', x: 0, y: 0, type: 'comment', value: '처음에\n하는 일', params: [], statements: [] };
    const two = [scene(log('둘째 장면'), ever(B('rotate_relative', [get('v9'), null]))), scene(times(4, times(3, change('vb', '0.10'))), log(get('vb')), wait(0.5), B('start_neighbor_scene', ['prev', null])), [B('when_scene_start', [null])]];
    const first = scene(change('v6', 100), log('첫 장면'));
    return { name: '까다로운 것', speed: 30, scenes: [{ id: 's1', name: '장면 1' }, { id: 's2', name: '장면 1' }], variables, messages: [{ id: 'm1', name: '신호' }, { id: 'm2', name: '신호 ' }], functions, tables: [], interface: {},
        objects: [thing('o1', '상자', 's1', [...one, first], looks('2', '벽', '벽'), { x: 5.5 }, { rotateMethod: 'vertical' }), thing('o2', '상자', 's2', two, looks('a'), { scaleX: 0.5, scaleY: -0.5 }),
            { ...thing('o3', 'for', 's1', [start(B('text_write', [calc(1, 'DIVIDE', 3), null]), log(B('text_read', ['self', null])), B('text_append', [V(''), null]))], looks('a')), objectType: 'textBox', text: '글', entity: { x: 0, y: 90, regX: 0, regY: 0, scaleX: 1, scaleY: 1, rotation: 0, direction: 90, width: 90, height: 30, visible: true, font: 'bold italic 20px Nanum Pen Script', colour: '#ff0000', bgColor: 'transparent', textAlign: 1, lineBreak: false, underLine: true, strike: false, fontSize: 20, text: '글' } }] };
}

/** what a variable is besides its value in the work */
const kind = (v) => JSON.stringify([v.name, v.variableType, !!v.visible, ...(v.visible ? [v.x, v.y] : []), !!v.isCloud, !!v.isRealTime, ...(v.variableType === 'slide' ? [v.minValue, v.maxValue] : [])]);

/** where two works differ: ['objects.0.name', …] */
function places(a, b, at = '', out = []) {
    if (a === b) return out;
    if (typeof a === 'string' && typeof b === 'string' && /^\[/.test(a) && /^\[/.test(b)) return places(JSON.parse(a), JSON.parse(b), at, out);
    if (a && b && typeof a === 'object' && typeof b === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) places(a[k], b[k], at ? `${at}.${k}` : k, out); return out; }
    return out.push(at), out;
}
/** the work in dir, changed in one way after the other: what else becomes different? */
async function changes(dir, project, out) {
    const main = fs.readFileSync(path.join(dir, 'main.js'), 'utf8'), work = fs.readFileSync(path.join(dir, 'work.mjs'), 'utf8'), wrong = [];
    const tries = [
        ['숫자 하나', main.replace('waitSec(0.6)', 'waitSec(1)'), work, 1, /^objects\.0\.script\.\d+\.\d+\.params\.0\.params\.0$/],
        ['함수의 숫자', main.replace('moveX(3)', 'moveX(8)'), work, 1, /^functions\.2\.content\.0\.0\.statements\.0\.0\.params\.0\.params\.0$/],
        ['메모', main.replace('처음에', '맨 처음에'), work, 1, /comment\.value$/],
        ['새 함수와 변수와 스크립트', main + "\nlet 새값 = 0;\nfunction 새함수(a) { if (a > 3) { return 1; } return 0; }\non('start', 'for', function () { 새값 = 새함수(5); });\n", work, 3, /^(variables\.\d+|functions\.8|objects\.2\.script\.\d+)$/],
        ['작품 이름', main, work.replace("name: '까다로운 것'", "name: '고친 것'"), 1, /^name$/],
    ];
    for (const [what, code, about, n, where] of tries) {
        if (code === main && about === work) { wrong.push(`${what}: 고칠 곳을 찾지 못함`); continue; }
        fs.writeFileSync(path.join(dir, 'main.js'), code);
        fs.writeFileSync(path.join(dir, 'work.mjs'), about);
        const b = await buildWork(dir, { out }), at = places(project, await loadEnt(out));
        if (at.length !== n || !at.every((x) => where.test(x))) wrong.push(`${what}: ${at.length}곳이 바뀜 ${at.slice(0, 4).join(' ')}`);
        if (what === '새 함수와 변수와 스크립트') { const run = new Run(await loadEnt(out), { seed: 1, names: b.names }); run.frames(5); if (run.get('새값') !== 1 || run.object('for').y !== 90) wrong.push(`${what}: 돌지 않음 ${run.get('새값')}`); }
    }
    fs.writeFileSync(path.join(dir, 'main.js'), main);
    fs.writeFileSync(path.join(dir, 'work.mjs'), work);
    return wrong;
}

export async function checkImport() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'entry-ai-kit-import-')), wrong = [], odd = [], edits = [];
    let frames = 0;
    try {
        for (const id of ['hop', 'planet', 'stars']) {
            const b = await buildWork(path.join(ROOT, 'works', id), { out: path.join(dir, `${id}-1.ent`) });
            const { project, files } = await readEnt(new Uint8Array(fs.readFileSync(b.file)), (x) => new Uint8Array(zlib.gunzipSync(x)));
            const { d, built, differs } = await writeWork(project, files, path.join(dir, id), { out: path.join(dir, `${id}-2.ent`) });
            if (differs) wrong.push(`works/${id}: 파일이 다름 ${differs}`);
            const r = sameRun(project, await loadEnt(built.file), { ...pairsOf(d, built), patience: 700, plays: 3 });
            frames += r.frames;
            if (r.differs) wrong.push(`works/${id}: ${r.differs.frame}프레임째 ${r.differs.what}: ${r.differs.was} → ${r.differs.now}`);
            if (r.frames < 200) wrong.push(`works/${id}: ${r.frames}프레임밖에 돌지 않음 ${r.stopped ?? ''}`);
        }
        const project = awkward(), alone = new Run(project, { seed: 1, names: { LOG: 'LOG' } });
        alone.frames(120);
        const said = alone.list('LOG');
        if (said.length < 45 || alone.errors.length) odd.push(`시험 작품이 제대로 돌지 않음: ${said.length}개 적음, ${alone.errors[0] ?? ''}`);
        const { d, built, notes, differs } = await writeWork(project, new Map(), path.join(dir, 'odd'), { out: path.join(dir, 'odd.ent') });
        const r = sameRun(project, await loadEnt(built.file), { ...pairsOf(d, built), patience: 900, plays: 4 });
        if (r.differs) odd.push(`${r.differs.frame}프레임째 ${r.differs.what}: ${r.differs.was} → ${r.differs.now}`);
        const now = new Map(built.project.variables.map((v) => [built.names[v.id] ?? v.name, v]));
        for (const v of d.variables) if (now.has(v.code) && kind(now.get(v.code)) !== kind(v.raw)) odd.push(`변수 ${v.code}: ${kind(v.raw)} → ${kind(now.get(v.code))}`);
        if (differs) odd.push(`파일이 다름 ${differs}`);
        const again = firstDifference(project, await loadEnt(built.file));
        if (again) odd.push(`저장한 파일이 다름 ${again}`);
        if (!/^ *\/\/ 처음에\n *\/\/ 하는 일/m.test(d.source)) odd.push('메모가 옮겨지지 않음');
        if (!notes.some((n) => /이어지지 않아/.test(n)) || !/raw\('get_variable', 'gone'/.test(d.source)) odd.push(`알려야 할 것: ${notes.join(' | ')}`);
        edits.push(...await changes(path.join(dir, 'odd'), project, path.join(dir, 'odd-2.ent')));
        if (process.env.SHOW_IMPORT) console.log(d.source, notes, said.join(' | '));
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
    const say = (l) => l.map((x) => '\n     ' + x).join('');
    return [[`가져온 작품을 다시 만들면 원본과 똑같이 돎 (키트의 작품 3개, ${frames}프레임)`, say(wrong)], ['엔트리에서만 되는 것이 많은 작품도 그대로 옮김', say(odd)], ['가져온 작품에서 고친 곳만 바뀌고 나머지 블록은 원본 그대로임', say(edits)]];
}
