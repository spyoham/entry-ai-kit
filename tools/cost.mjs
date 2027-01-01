// How long a frame takes in the real Entry, guessed from here. Entry interprets its blocks one by one, so the
// time is about the sum over the blocks that ran; what one block costs was measured in Entry itself.
// A copy of the project gets counters, one for every function and script: every row of blocks adds what it
// costs when it is entered. What stands inside an "if" has a counter of its own: it tells whether it was ever entered.
// Part of the Entry AI kit. Made by spyoham.

import { KEYS } from './builtins.mjs';

export const COUNTER = '__비용';
// what a frame takes by itself in the editor of playentry.org, in ms. This, the blocks and the painted dots together were compared with the
// measured time of 35 whole works (tools/entry.mjs, on a fast desktop computer): 25 within a factor of 1.25, 32 within 1.5
export const FRAME = 0.8;
// a colour or a brightness: Entry paints every dot of the picture anew, whenever an effect or the picture changes (ms a dot)
export const DOT = 7.6e-6;
/** What ms a frame mean for those who play. fps: the speed of the work. slow: what to do when it is too much. here: where it takes so long */
export function verdict(ms, fps, { slow = 'AGENTS.md 의 "Speed" 대로 줄입니다', here = '빠른 컴퓨터' } = {}) {
    const at = (v) => Math.max(1, Math.min(fps, Math.round(1000 / v)));
    return at(ms) < fps * 0.95 ? `초당 ${at(ms)}프레임쯤으로 느립니다. ${slow}` : at(ms * 2) < fps * 0.95 ? `${here}에서는 괜찮음. 두 배쯤 느린 컴퓨터(노트북, 태블릿)에서는 초당 ${at(ms * 2)}프레임쯤` : '괜찮음';
}

// microseconds in Entry, in Chrome on a desktop computer (measured; the rest is DEFAULT)
const VALUE = {
    number: 0.12, text: 0.12, True: 0.12, False: 0.12, color: 0.12, angle: 0.12, get_variable: 0.9, get_func_variable: 0.55, value_of_index_from_list: 0.7, length_of_list: 0.6, is_included_in_list: 12,
    calc_basic: { PLUS: 1.0, MINUS: 1.1, MULTI: 1.3, DIVIDE: 2.2 }, calc_operation: 0.55, quotient_and_mod: 0.6, calc_rand: 1.1, boolean_basic_operator: 0.75, boolean_and_or: 0.6, boolean_not: 0.5,
    combine_something: 0.7, char_at: 0.9, length_of_string: 0.6, reach_something: 6, coordinate_object: 0.8, coordinate_mouse: 0.6, is_press_some_key: 0.5, is_clicked: 0.4, distance_something: 1,
};
const STATEMENT = {
    set_func_variable: 0.9, set_variable: 5, change_variable: 7, change_value_list_index: 1.4, add_value_to_list: 1.2, remove_value_from_list: 1.2, insert_value_to_list: 1.4, _if: 1.2, if_else: 1.3, repeat_basic: 1.5, repeat_while_true: 1.5, repeat_inf: 1,
    stop_repeat: 0.8, continue_repeat: 0.8, wait_until_true: 0.8, locate_xy: 2.8, locate_x: 2.5, locate_y: 2.5, move_x: 3, move_y: 3, rotate_absolute: 4.5, rotate_relative: 4.5, direction_absolute: 4.5, change_scale_size: 3.3, set_scale_size: 3.3,
    change_to_some_shape: 1.8, change_effect_amount: 4, add_effect_amount: 8, text_write: 4, dialog: 15, create_clone: 25, message_cast: 2.2, set_fill_color: 6, set_color: 6, start_fill: 4, stop_fill: 3, start_drawing: 4, stop_drawing: 2, brush_erase_all: 10, brush_stamp: 20,
};
const CALL = 9;
const DEFAULT_VALUE = 0.7;
const DEFAULT_STATEMENT = 2;

const parsed = (x) => (typeof x === 'string' ? JSON.parse(x) : x);

/**
 * -> { project: a copy that counts, in tenths of a microsecond, into variables COUNTER + n; names: whose they are;
 *      forks: the insides of ifs, counted into COUNTER + 'f' + n: { at: the if, block: the first one in it, owner: which name, up: the fork around it or -1 } }
 */
export function withCounter(project) {
    const names = [], forks = [];
    let id = null, within = -1;
    const count = (name) => { let i = names.indexOf(name); if (i < 0) i = names.push(name) - 1; id = 'cost' + i; };
    const p = { ...project };
    const messages = new Map((project.messages ?? []).map((m) => [m.id, m.name]));
    const eventOf = (b) => (b?.type === 'when_message_cast' ? `'msg:${messages.get(b.params[1]) ?? ''}'` : b?.type === 'when_some_key_pressed' ? `'key:${NAMES.get(Number(b.params[1])) ?? b.params[1]}'` : EVENTS[b?.type] ?? '…');
    const value = (b) => {
        if (!b || typeof b !== 'object') return 0;
        const own = /^func_/.test(b.type) ? CALL : /^(string|boolean)Param_/.test(b.type) ? 0.45 : VALUE[b.type];
        return (typeof own === 'object' ? own[b.params[1]] : own ?? DEFAULT_VALUE) + (b.params ?? []).reduce((s, x) => s + value(x), 0);
    };
    const inner = (list, more, fork) => {
        if (!list.length) return list;
        if (!fork) return row(list, more);
        const up = within;
        within = forks.push({ at: fork, block: list[0].id, owner: Number(id.slice(4)), up }) - 1;
        const out = row(list, more, 'fork' + within);
        within = up;
        return out;
    };
    /** more: what a round of the loop costs besides its body. into: the counter, when it is not that of the whole script */
    function row(list, more = 0, into = id) {
        let cost = more;
        const out = list.map((b) => {
            const params = (b.params ?? []).reduce((s, x) => s + value(x), 0);
            const loop = /^repeat_/.test(b.type), fork = b.type === '_if' || b.type === 'if_else' ? b.id : null;
            cost += (/^func_/.test(b.type) ? CALL : STATEMENT[b.type] ?? DEFAULT_STATEMENT) + params;
            return b.statements?.length ? { ...b, statements: b.statements.map((s) => inner(s, loop ? 1.2 + params : 0, fork)) } : b;
        });
        return [{ id: 'c', x: 0, y: 0, type: 'change_variable', params: [into, { id: 'n', x: 0, y: 0, type: 'number', params: [String(Math.round(cost * 10))], statements: [] }, null], statements: [] }, ...out];
    }
    const thread = (t) => (t.length > 1 && /^when_|^mouse_|_start$/.test(t[0].type) ? [t[0], ...row(t.slice(1))] : t);
    p.objects = project.objects.map((o) => ({ ...o, script: JSON.stringify(parsed(o.script).map((t) => { count(`on(${eventOf(t[0])}, '${o.id}')`); return thread(t); })) }));
    p.functions = project.functions.map((f) => (count(nameOf(f)), { ...f, content: JSON.stringify(parsed(f.content).map((t) => t.map((b) => (/^function_create/.test(b.type) && b.statements?.[0]?.length ? { ...b, statements: [row(b.statements[0]), ...b.statements.slice(1)] } : b)))) }));
    const counter = (name, id) => ({ name, id, value: '0', variableType: 'variable', visible: false, isCloud: false, isRealTime: false, object: null, x: 0, y: 0 });
    p.variables = [...project.variables, ...names.map((_, i) => counter(COUNTER + i, 'cost' + i)), ...forks.map((_, i) => counter(COUNTER + 'f' + i, 'fork' + i))];
    return { project: p, names, forks };
}
const NAMES = new Map(Object.entries(KEYS).map(([k, v]) => [v, k]));
const EVENTS = { when_run_button_click: "'start'", when_scene_start: "'scene'", when_clone_start: "'clone'", mouse_clicked: "'click'", mouse_click_cancled: "'clickEnd'", when_object_click: "'objectClick'", when_object_click_canceled: "'objectClickEnd'" };
/** the first word of the label of a function */
function nameOf(f) {
    const label = parsed(f.content).flat().find((b) => /^function_create/.test(b.type))?.params[0];
    return String(label?.params?.[0] ?? f.id);
}
