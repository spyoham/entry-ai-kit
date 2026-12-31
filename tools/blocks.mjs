// Which block of Entry each function of EJS is. The compiler makes the blocks from this table, tools/import.mjs reads
// it the other way round.
//   name: 'type place place …'   a place:  -  nothing · =word  always this · 0 1 2  the value of that argument · 0c  as a condition
//                                0:self  the argument is written in the code: an object (self, mouse …), a name, one of WORDS
// Blocks without a name here: block('type', …) with the places of blocks.json (made from Entry's own table of blocks).
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
export { WORDS, SPOTS } from './words.mjs';

const TABLE = {
    // values
    mod: 'quotient_and_mod - 0 - 1 - =MOD', idiv: 'quotient_and_mod - 0 - 1 - =QUOTIENT',
    sqr: 'calc_operation - 0 - =square', frac: 'calc_operation - 0 - =unnatural', log10: 'calc_operation - 0 - =log', factorial: 'calc_operation - 0 - =factorial',
    sind: 'calc_operation - 0 - =sin', cosd: 'calc_operation - 0 - =cos', tand: 'calc_operation - 0 - =tan',
    asind: 'calc_operation - 0 - =asin_radian', acosd: 'calc_operation - 0 - =acos_radian', atand: 'calc_operation - 0 - =atan_radian',
    rand: 'calc_rand - 0 - 1 -', strlen: 'length_of_string - 0 -', charAt: 'char_at - 0 - 1 -', substr: 'substring - 0 - 1 - 2 -', indexOf: 'index_of_string - 0 - 1 -',
    replace: 'replace_string - 0 - 1 - 2 -', countOf: 'count_match_string 0 - 1 -', upper: 'change_string_case - 0 - =toUpperCase -', lower: 'change_string_case - 0 - =toLowerCase -',
    reverse: 'reverse_of_string - 0 -', isNumber: 'is_type 0 - =number -', isEnglish: 'is_type 0 - =en -', isKorean: 'is_type 0 - =ko -',
    rgb: 'change_rgb_to_hex 0 1 2', redOf: 'change_hex_to_rgb 0 =r', greenOf: 'change_hex_to_rgb 0 =g', blueOf: 'change_hex_to_rgb 0 =b', boolText: 'get_boolean_value 0c',
    // input, time, the machine
    key: 'is_press_some_key 0:key -', mouseX: 'coordinate_mouse - =x -', mouseY: 'coordinate_mouse - =y -', mouseDown: 'is_clicked -', objectClicked: 'is_object_clicked -',
    ask: 'ask_and_wait 0 -', answer: 'get_canvas_input_value -', hideAnswer: 'set_visible_answer =HIDE -', showAnswer: 'set_visible_answer =SHOW -',
    timer: 'get_project_timer_value - =0', timerStart: 'choose_project_timer_action - =START - -', timerStop: 'choose_project_timer_action - =STOP - -', timerReset: 'choose_project_timer_action - =RESET - -',
    timerHide: 'set_visible_project_timer - =HIDE - -', timerShow: 'set_visible_project_timer - =SHOW - -',
    dateYear: 'get_date - =YEAR -', dateMonth: 'get_date - =MONTH -', dateDay: 'get_date - =DAY -', dateWeek: 'get_date - =DAY_OF_WEEK -', dateHour: 'get_date - =HOUR -', dateMin: 'get_date - =MINUTE -', dateSec: 'get_date - =SECOND -',
    nickname: 'get_nickname', userId: 'get_user_name', device: 'is_current_device_type 0:device', canTouch: 'is_touch_supported', boostMode: 'is_boost_mode -', blockCount: 'get_block_count 0:count',
    // reading objects
    x: 'coordinate_object - 0:self - =x', y: 'coordinate_object - 0:self - =y', rotation: 'coordinate_object - 0:self - =rotation', direction: 'coordinate_object - 0:self - =direction',
    size: 'coordinate_object - 0:self - =size', costumeIndex: 'coordinate_object - 0:self - =picture_index', costumeName: 'coordinate_object - 0:self - =picture_name',
    touching: 'reach_something - 0:touch -', distanceTo: 'distance_something - 0:mouse -', textOf: 'text_read 0:self',
    volumeNow: 'get_sound_volume -', soundSpeedNow: 'get_sound_speed', soundLength: 'get_sound_duration - 0:sound -',
    // moving
    goto: 'locate_xy 0 1 -', setX: 'locate_x 0 -', setY: 'locate_y 0 -', moveX: 'move_x 0 -', moveY: 'move_y 0 -', move: 'move_direction 0 -', moveAngle: 'move_to_angle 0 1 -', gotoObject: 'locate 0:mouse -',
    glide: 'locate_xy_time 0 1 2 -', glideBy: 'move_xy_time 0 1 2 -', glideTo: 'locate_object_time 0 1:mouse -',
    setRotation: 'rotate_absolute 0 -', turn: 'rotate_relative 0 -', turnFor: 'rotate_by_time 0 1 -', setDirection: 'direction_absolute 0 -', turnDirection: 'direction_relative 0 -', turnDirectionFor: 'direction_relative_duration 0 1 -',
    lookAt: 'see_angle_object 0:mouse -', bounce: 'bounce_wall -',
    // looks
    show: 'show -', hide: 'hide -', costume: 'change_to_some_shape 0 -', nextCostume: 'change_to_next_shape =next -', prevCostume: 'change_to_next_shape =prev -',
    setSize: 'set_scale_size 0 -', changeSize: 'change_scale_size 0 -', setSizePercent: 'set_scale_percent 0 -', changeSizePercent: 'change_scale_percent 0 -', resetSize: 'reset_scale_size -',
    stretchW: 'stretch_scale_size =WIDTH 0 -', stretchH: 'stretch_scale_size =HEIGHT 0 -', flipX: 'flip_x -', flipY: 'flip_y -',
    effect: 'change_effect_amount 0:effect 1 -', addEffect: 'add_effect_amount 0:effect 1 -', clearEffects: 'erase_all_effects -',
    toFront: 'change_object_index =FRONT -', toBack: 'change_object_index =BACK -', layerUp: 'change_object_index =FORWARD -', layerDown: 'change_object_index =BACKWARD -',
    say: 'dialog 0 =speak -', think: 'dialog 0 =think -', sayFor: 'dialog_time 0 1 =speak -', thinkFor: 'dialog_time 0 1 =think -', sayOff: 'remove_dialog -',
    // text box
    write: 'text_write 0 -', append: 'text_append 0 -', prepend: 'text_prepend 0 -', clearText: 'text_flush -', textColor: 'text_change_font_color 0:colour -', textColorHex: 'text_change_font_color 0 -',
    textBack: 'text_change_bg_color 0:colour -', textStyle: 'text_change_effect 0:style 1:onoff -', textFont: 'text_change_font 0:font -',
    // pen
    penDown: 'start_drawing -', penUp: 'stop_drawing -', penColor: 'set_color 0:colour -', penColorHex: 'set_color 0 -', penColorRandom: 'set_random_color -', penSize: 'set_thickness 0 -', changePenSize: 'change_thickness 0 -',
    penAlpha: 'set_brush_tranparency 0 -', changePenAlpha: 'change_brush_transparency 0 -', fillColor: 'set_fill_color 0:colour -', fillColorHex: 'set_fill_color 0 -', fillStart: 'start_fill -', fillStop: 'stop_fill -',
    stamp: 'brush_stamp -', eraseAll: 'brush_erase_all -',
    // sound
    sound: 'sound_something_with_block 0 -', soundWait: 'sound_something_wait_with_block 0 -', soundFor: 'sound_something_second_with_block 0 1 -', soundForWait: 'sound_something_second_wait_with_block 0 1 -',
    soundPart: 'sound_from_to 0 1 2 -', soundPartWait: 'sound_from_to_and_wait 0 1 2 -', music: 'play_bgm 0 -', stopMusic: 'stop_bgm -',
    stopSounds: 'sound_silent_all =all -', stopMySounds: 'sound_silent_all =thisOnly -', stopOtherSounds: 'sound_silent_all =other_objects -',
    volume: 'sound_volume_set 0 -', changeVolume: 'sound_volume_change 0 -', soundSpeed: 'sound_speed_set 0 -', changeSoundSpeed: 'sound_speed_change 0 -',
    // flow
    broadcast: 'message_cast 0:message -', broadcastWait: 'message_cast_wait 0:message -', cloneSelf: 'create_clone =self -', cloneOf: 'create_clone 0:object -', deleteClone: 'delete_clone -', deleteAllClones: 'remove_all_clones -',
    scene: 'start_scene 0:scene -', nextScene: 'start_neighbor_scene =next -', prevScene: 'start_neighbor_scene =prev -',
    stopThread: 'stop_object =thisThread -', stopOthers: 'stop_object =otherThread -', stopMe: 'stop_object =thisOnly -', stopObject: 'stop_object =thisObject -', stopOtherObjects: 'stop_object =other_objects -', stopAll: 'stop_object =all -',
    restart: 'restart_project -', varShow: 'show_variable 0:var -', varHide: 'hide_variable 0:var -', listShow: 'show_list 0:list -', listHide: 'hide_list 0:list -',
    // tables
    tableGet: 'get_value_from_table 0:table 1 2:column', tableSet: 'set_value_from_table 0:table 1 2:column 3 -', tableLast: 'get_value_from_last_row 0:table 1:column', tableRows: 'get_table_count 0:table =ROW', tableCols: 'get_table_count 0:table =COL',
    tableCell: 'get_value_from_cell 0:table 1', tableSetCell: 'set_value_from_cell 0:table 1 2 -', tableFind: 'get_value_v_lookup 0:table 1:column 2 3:column',
    tableCalc: 'calc_values_from_table 0:table 1:column 2:calc', tableRelation: 'get_coefficient 0:table 1:column 2:column',
    tableAddRow: 'append_row_to_table 0:table =ROW -', tableAddCol: 'append_row_to_table 0:table =COL -', tableInsertRow: 'insert_row_to_table 0:table 1 =ROW -', tableInsertCol: 'insert_row_to_table 0:table 1 =COL -',
    tableRemoveRow: 'delete_row_from_table 0:table 1 =ROW -', tableRemoveCol: 'delete_row_from_table 0:table 1 =COL -', tableKeep: 'save_current_table 0:table -',
    tableShow: 'open_table 0:table -', tableShowFor: 'open_table_wait 0:table 1 -', chartShow: 'open_table_chart 0:table 1:chart -', chartHide: 'close_table_chart -',
    // speech and languages
    speak: 'read_text 0 -', speakWait: 'read_text_wait_with_block 0 -', voice: 'set_tts_property 0:voice 1:pace 2:pitch -', translate: 'get_translated_string 1:lang 0 2:lang', languageOf: 'check_language 0',
    // weather, festivals, disaster messages
    weatherNow: 'get_cur_weather 0:area', windNow: 'get_cur_wind 0:area', airNow: 'get_cur_weather_data 0:area 1:now', weatherOn: 'get_day_weather 0:day 1:area', airOn: 'get_day_weather_data 0:day 1:area 2:daily',
    weatherAt: 'get_time_weather 0:area 1:hour', airAt: 'get_time_weather_data 0:area 1:hour 2:hourly',
    festivalCount: 'count_festival 0:place 1:month', festival: 'get_festival_info 0:place 1:month 2 3:festival', alertCount: 'count_disaster_alert 0:alert', alertOf: 'get_disaster_alert 0:alert 1 2:about',
};

const place = (p) => (p === '-' ? {} : p[0] === '=' ? { fixed: p === '=0' ? 0 : p.slice(1) } : { arg: Number(p[0]), kind: p.slice(1).replace(':', '') || 'value' });
/** name -> { type, places: [{} | { fixed } | { arg, kind }] } */
export const BLOCKS = Object.fromEntries(Object.entries(TABLE).map(([name, t]) => { const [type, ...places] = t.split(' '); return [name, { type, places: places.map(place) }]; }));
/** type -> the functions that make it: [{ name, places }] */
export const NAMES = new Map();
for (const [name, b] of Object.entries(BLOCKS)) { if (!NAMES.has(b.type)) NAMES.set(b.type, []); NAMES.get(b.type).push({ name, places: b.places }); }
/** type -> { kind, places, group, text, choices, waits } of every block of Entry */
export const SHAPES = Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(new URL('blocks.json', import.meta.url), 'utf8'))).map(([type, [kind, places, group, text, choices = []]]) => [type, { kind: kind.toLowerCase(), waits: kind !== kind.toLowerCase(), places, group, text, choices }]));
