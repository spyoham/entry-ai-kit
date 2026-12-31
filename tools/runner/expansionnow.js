/**
 * expansion.js for the check of the kit: the same without promises, what a block asks for is there at once.
 * Made from it by a script, not written by hand.
 */
import { EXP } from './expdata.js';

const WEATHER_API = '/api/expansionBlock/weather/';
const FESTIVAL_API = '/api/expansionBlock/ko/festival';
const GUIDE_API = '/api/expansionBlock/emergencyActionGuidelines';
const ALERT_API = '/api/expansionBlock/disasterAlert';
const CONDUCT_API = '/api/expansionBlock/behaviorConduct';

const SKY = { 1: 'sunny', 2: 'partly_cloudy', 3: 'cloudy', 4: 'rainy', 5: 'snowy', 6: 'sleet', 7: 'rainy', 8: 'snowy', 9: 'cloudy', 10: 'rainy',
    11: 'cloudy', 12: 'rainy', 13: 'rainy', 14: 'snowy', 15: 'sleet', 16: 'cloudy', 17: 'rainy', 18: 'rainy', 19: 'snowy', 20: 'sleet',
    21: 'mostly_cloudy', 22: 'cloudy' };
const DUST = [['good', 0, 30], ['normal', 31, 80], ['bad', 81, 150], ['very_bad', 150, 9999]];
const DAYS = { yesterday: -1, today: 0, tomorrow: 1, After_2_days: 2, After_3_days: 3, After_4_days: 4, After_5_days: 5, After_6_days: 6 };
const pad2 = (n) => (n < 10 ? `0${n}` : n);
const ymd = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);


import { EXPANSION_BLOCKS } from './expansion.js';
const WEATHER = new Set(Object.keys(EXPANSION_BLOCKS).slice(0, 21));
/**
 * What is kept for as long as the page lives, as in Entry: the answers, which kinds of weather
 * request failed, and the day the weather blocks count from. One for each function that asks
 * (the player's is one function for the whole page).
 */
const pages = new WeakMap();

export function makeExpansionNow(vm) {
    const W = EXP.weather;
    const F = EXP.festival;
    const words = EXP.words;
    const ask = vm.host.fetchJson;
    let page = ask && pages.get(ask);
    if (!page) {
        page = { kept: new Map(), weather: null };
        if (ask) pages.set(ask, page);
    }

    /** Entry's callApi: { data } of the answer, the same promise for the same key. */
    function call(key, path, query) {
        const held = page.kept.get(key);
        if (held) return held;
        try {
            if (!ask) throw new Error('no network');
            const answer = { data: ask(path, query) };
            page.kept.set(key, answer);
            return answer;
        } catch (err) {
            page.kept = new Map();
            throw err;
        }
    }

    /* ------------------------------------------------------------------ weather --- */

    /**
     * Entry does this when a work with weather blocks is loaded, once a page: the day the dates
     * are counted from stays that day, and Seoul's weather is asked for (which also tells the
     * checks whether the server answers at all).
     * @param types the expansion blocks the work has
     */
    function start(types) {
        if (page.weather || !types.some((t) => WEATHER.has(t))) return;
        const date = vm.today();
        page.weather = { date, today: ymd(date), failed: {} };
        byPlace('week', 'Seoul', 'today');
        byPlace('hour', 'Seoul', '00');
        byPlace('now', 'Seoul');
    }
    // a weather block in a work that was loaded without any (it cannot be, but nothing breaks if it is)
    const weather = new Proxy({}, { get: (_, key) => (page.weather ??= { date: vm.today(), today: ymd(vm.today()), failed: {} })[key] });
    function dayKey(name) {
        const d = new Date(weather.date);
        const off = DAYS[name];
        if (off) d.setDate(d.getDate() + off);
        return ymd(d);
    }
    function pick(records, type, date) {
        try {
            let key = dayKey(date);
            if (type === 'now') key = Object.keys(records)[0];
            else if (type === 'hour') key = date;
            return records[key] || W.none;
        } catch { return W.none; }
    }
    function codeOf(place) {
        if (typeof place === 'string') return W.areas[place].code;
        return place.sub === 'all' ? W.areas[place.parent].code : W.areas[place.parent].sub[place.sub];
    }
    function byCode(type, code, date) {
        const path = WEATHER_API + type;
        try {
            const answer = call(path, path);
            weather.failed[type] = false;
            return pick(answer.data[code], type, date);
        } catch (err) {
            weather.failed[type] = true;
            return W.none;
        }
    }
    const byPlace = (type, place, date) => byCode(type, codeOf(place), date);
    const skyIs = (code, sky) => (weather.failed.week ? true : (SKY[code] ?? 'sunny') === sky);
    function dustIs(pm10, level) {
        if (weather.failed.now) return true;
        for (const [name, lo, hi] of DUST) if (lo <= pm10 && pm10 <= hi) return name === level;
        return level === 'very_bad';
    }
    /** The three-hour slot of today the hourly blocks read: 00 has no record, so it is 03. */
    function slot(time) {
        const t = time == '00' ? '03' : time; // eslint-disable-line eqeqeq
        return weather.today + pad2(t - (t % 3));
    }

    /* ----------------------------------------------------------------- festivals --- */

    const textOf = (html) => {
        if (typeof DOMParser === 'undefined') return String(html).replace(/<[^>]*>/g, '');
        return new DOMParser().parseFromString(html, 'text/html').body.textContent || '';
    };
    function festivalCount(query) {
        try {
            const answer = call(`festival.api-${JSON.stringify(query)}`, FESTIVAL_API, query);
            return answer && has(answer, 'data') ? answer.data?.response?.body?.totalCount : 0;
        } catch { return 0; }
    }
    function festivalAt(number, query) {
        const at = number % 10 || 10;
        query.page = Math.floor((number - 1) / 10 + 1);
        try {
            const answer = call(`festival.api-${JSON.stringify(query)}`, FESTIVAL_API, query);
            const items = answer?.data?.response?.body?.items?.item;
            return items.constructor === Array ? items[at - 1] : items;
        } catch { return {}; }
    }
    function festivalDetail(id, field) {
        try {
            const answer = call(`festival.api.detail_${id}`, `${FESTIVAL_API}/${id}`);
            let item = answer.data.response.body.items.item;
            if (Array.isArray(item)) item = item[0];
            return item && item[field] ? textOf(item[field]) : words.noData;
        } catch { return words.noData; }
    }

    /* ------------------------------------------- guidelines, alerts, conduct --- */

    /** `filter`: the field of an item that holds its third category. `index`: which one, or none for how many. */
    function listed(key, path, items, filter, third, fallback, index) {
        try {
            const answer = call(key, path);
            if (!answer) return fallback;
            const found = items(answer.data).filter((i) => has(i, 'actRmks') && i[filter] == third); // eslint-disable-line eqeqeq
            return index ? found[index - 1].actRmks : found.length;
        } catch { return fallback; }
    }
    const guideline = (first, second, third, fallback, index) => listed(`emergencyActionGuidelines-${first}-${second}`,
        `${GUIDE_API}/${first}/${second}`, (data) => data.body, 'safety_cate3', third, fallback, index);
    const conduct = (first, second, third, fallback, index) => listed(`behaviorConduct-${first}/${second}`,
        `${CONDUCT_API}/${first}/${second}`, (data) => data.response.body.items.item, 'safetyCate3', third, fallback, index);
    const ALERT_STEP = { info: words.alertInfo, exigency: words.alertExigency, urgency: words.alertUrgency };
    function alert(category, what, fallback, index, field) {
        const now = vm.today();
        try {
            const answer = call(`disasterAlert-${now.getDay()}-${now.getHours()}`, ALERT_API);
            if (!answer) return fallback;
            let items = answer.data?.body || [];
            const step = ALERT_STEP[category];
            if (step) items = items.filter((item) => item.EMRG_STEP_NM === step);
            if (what === 'count') return items.length || fallback || 0;
            if (what === 'exist') return items.length > 0;
            const value = items[index - 1]?.[field];
            if (!value) return fallback;
            return field === 'REG_YMD' ? new Date(value).toLocaleString() : value;
        } catch { return fallback; }
    }

    const run = {
        check_city_weather: (date, parent, sub, sky) => skyIs((byPlace('week', { parent, sub }, date)).sky_code, sky),
        check_city_finedust: (parent, sub, level) => dustIs((byPlace('now', { parent, sub }, null)).pm10, level),
        get_city_weather_data: (date, parent, sub, what) => (byPlace('week', { parent, sub }, date))[W.byDay[what]],
        get_current_city_weather_data: (parent, sub, what) => (byPlace('now', { parent, sub }, null))[W.byDay[what]],
        get_today_city_temperature: (parent, sub, time) => (byPlace('hour', { parent, sub }, slot(time))).temp,
        check_weather: (date, place, sky) => skyIs((byPlace('week', place, date)).sky_code, sky),
        check_finedust: (place, level) => dustIs((byPlace('now', place, null)).pm10, level),
        get_weather_data: (date, place, what) => (byPlace('week', place, date))[W.byDay[what]],
        get_current_weather_data: (place, what) => (byPlace('now', place, null))[W.byDay[what]],
        get_today_temperature: (place, time) => (byPlace('hour', place, slot(time))).temp,
        get_cur_weather: (code) => (byCode('now', code, null)).sky,
        get_cur_wind: (code) => (byCode('now', code, null)).winddir,
        get_cur_weather_data: (code, what) => (byCode('now', code, null))[W.byDay[what]],
        check_cur_weather: (code, sky) => skyIs((byCode('now', code, null)).sky_code, sky),
        check_cur_finddust: (code, level) => dustIs((byCode('now', code, null)).pm10, level),
        get_day_weather: (date, code) => (byCode('week', code, date)).sky,
        get_day_weather_data: (date, code, what) => (byCode('week', code, date))[W.byDay[what]],
        check_day_weather: (date, code, sky) => skyIs((byCode('week', code, date)).sky_code, sky),
        get_time_weather: (code, time) => (byCode('hour', code, slot(time))).sky,
        get_time_weather_data: (code, time, what) => (byCode('hour', code, slot(time)))[W.byHour[what]],
        check_time_weather: (code, time, sky) => skyIs((byCode('hour', code, slot(time))).sky_code, sky),

        count_festival: (place, month) => festivalCount({ area: F.areas[place].code, month: F.months[month], list: 'N' }),
        get_festival_info: (place, month, number, what) => {
            const area = F.areas[place];
            const field = F.fields[what];
            // Entry stops the work with this, in the frame of the block (no promise comes back)
            if (number < 1) throw new Error('getFestivals(...).then is not a function');
            return ((festival) => {
                if (what === 'area') return area.sub[festival[field] - 1] || words.noData;
                if (what === 'homepage' || what === 'overview') return festivalDetail(festival.contentid, field);
                return festival[field] || words.noData;
            })(festivalAt(number, { area: area.code, month: F.months[month] }));
        },

        count_disaster_guideline: (second, third) => guideline('01', second, third, 0, null),
        get_disaster_guideline: (second, third, number) => guideline('01', second, third, words.noData, number),
        count_social_disaster_guideline: (second, third) => guideline('02', second, third, 0, null),
        get_social_disaster_guideline: (second, third, number) => guideline('02', second, third, words.noData, number),
        count_safety_accident_guideline: (second, third) => guideline('03', second, third, 0, null),
        get_safety_accident_guideline: (second, third, number) => guideline('03', second, third, words.noData, number),

        count_disaster_alert: (category) => alert(category, 'count', 0),
        get_disaster_alert: (category, number, field) => alert(category, 'get', undefined, number, field),
        check_disaster_alert: (category) => alert(category, 'exist', undefined),

        count_disaster_behavior: (second, third) => conduct(EXP.conduct.disaster, second, third, 0, null),
        get_disaster_behavior: (second, third, number) => conduct(EXP.conduct.disaster, second, third, words.deprecated, number),
        count_lifeSafety_behavior: (second, third) => conduct(EXP.conduct.lifeSafety, second, third, 0, null),
        get_lifeSafety_behavior: (second, third, number) => conduct(EXP.conduct.lifeSafety, second, third, words.deprecated, number),

        get_korea_area_code: (parent, sub) => codeOf({ parent, sub }),
    };
    return { run, start };
}
