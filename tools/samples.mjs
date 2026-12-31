// Made-up answers of Entry's server (weather, festivals, disaster messages, translations) for the check and the preview: always
// the same for the same day and place, with the words the server uses. A test says with t.server({ … }) what comes instead:
//   t.server({ 날씨: '비', 기온: 3, 미세먼지: 120, 서울: { 날씨: '눈' } })   everywhere, and other than that in Seoul
//   t.server({ 행사: [{ 제목: '빛 축제', 시작일: '20260110' }], 재난문자: [{ 내용: '한파주의보', 단계: '안전안내' }], 번역: { 안녕: 'Hello' } })
//   t.server({ 닉네임: '민수', 아이디: 'minsu01', 기기: 'mobile', 끊김: true })   끊김: the server does not answer
// Part of the Entry AI kit. Made by spyoham.
import { WORDS } from './words.mjs';

const SKY = { 맑음: 1, 구름조금: 2, 구름많음: 21, 흐림: 3, 비: 4, 눈: 5, 눈비: 6, 소나기: 7, 소낙눈: 8 }, USUAL = ['맑음', '맑음', '구름조금', '구름많음', '흐림', '비'];
const WINDS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], TEMPS = [-3, 0, 6, 12, 18, 22, 25, 26, 21, 15, 7, 0];
const FEASTS = [['겨울 빛 축제', 1], ['딸기 잔치', 3], ['봄꽃 축제', 4], ['바다 음악회', 7], ['별 보는 밤', 8], ['단풍 걷기', 10], ['책 잔치', 10], ['눈사람 마을', 12]];
const TOLD = [{ 내용: '강한 바람이 부니 간판과 창문을 살펴 주세요.', 단계: '안전안내', 종류: '강풍' }, { 내용: '비가 많이 오니 물가에 가지 마세요.', 단계: '긴급재난', 종류: '호우' }];
const NAMES = Object.fromEntries(Object.entries(WORDS.place).map(([ko, en]) => [en, ko]));

/** a number from 0 to 1 that belongs to a text */
const lot = (text) => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619); h ^= h >>> 13; return ((Math.imul(h, 1540483477) >>> 0) % 10007) / 10007; };
const two = (n) => String(n).padStart(2, '0');
const stamp = (d) => `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}`;

export class Samples {
    /** areas: the areas of tools/runner/expdata.js; today: () => Date */
    constructor(areas, today) {
        this.today = today;
        this.told = {};
        this.place = new Map(Object.entries(areas).flatMap(([en, a]) => [a.code, ...Object.values(a.sub)].map((code) => [String(code), NAMES[en]])));
    }
    set(o) { for (const [k, v] of Object.entries(o)) this.told[k] = NAMES[WORDS.place[k]] && typeof v === 'object' ? { ...this.told[k], ...v } : v; }
    /** what was told for a place, else for everywhere, else what is made up */
    _of(code, what, made) { return this.told[this.place.get(code)]?.[what] ?? this.told[what] ?? made; }
    _weather(kind, code) {
        const day = (off) => { const d = new Date(this.today()); d.setDate(d.getDate() + off); return d; };
        const record = (d, hour) => {
            const key = code + stamp(d), base = TEMPS[d.getMonth()] + Math.round((lot(key) - 0.5) * 8), cold = base < 1;
            const usual = USUAL[Math.floor(lot(key + 'sky') * USUAL.length)], sky = String(this._of(code, '날씨', usual === '비' && cold ? '눈' : usual)), wet = /비|눈/.test(sky);
            const temp = Number(this._of(code, '기온', base + (hour === null ? 0 : Math.round(4 * Math.sin(((hour - 9) / 12) * Math.PI)))));
            return { sky, sky_code: String(SKY[sky] ?? 3), temp, max_temp: Number(this._of(code, '최고기온', base + 4)), min_temp: Number(this._of(code, '최저기온', base - 5)), winddir: this._of(code, '풍향', WINDS[Math.floor(lot(key + 'wind') * 8)]),
                windspd: Number(this._of(code, '풍속', Math.round(lot(key + 'speed') * 60) / 10)), rain: Number(this._of(code, '강수량', wet ? 5 : 0)), rainAmt: Number(this._of(code, '강수량', wet ? 5 : 0)), rain_p: Number(this._of(code, '강수확률', wet ? 80 : 10)),
                humidity: Number(this._of(code, '습도', wet ? 85 : 50)), pm10: String(this._of(code, '미세먼지', 20 + Math.round(lot(key + 'dust') * 80))) };
        };
        if (kind === 'now') return { [stamp(this.today()) + two(this.today().getHours())]: record(this.today(), this.today().getHours()) };
        if (kind === 'hour') return Object.fromEntries([3, 6, 9, 12, 15, 18, 21].map((h) => [stamp(this.today()) + two(h), record(this.today(), h)]));
        return Object.fromEntries([-1, 0, 1, 2, 3, 4, 5, 6].map((off) => [stamp(day(off)), record(day(off), null)]));
    }
    _festivals({ month, page = 1, area = '' } = {}) {
        const list = this.told.행사 ?? FEASTS.filter(([, m]) => m === Number(month)).map(([name], i) => ({ 제목: name, 시작일: `2026${two(month)}${two(5 + i * 7)}`, 종료일: `2026${two(month)}${two(9 + i * 7)}`, 주소: '시민 공원', 개요: `${name}에 놀러 오세요.`, 홈페이지: 'https://example.com' }));
        const item = list.map((f, i) => ({ contentid: `${area}-${month}-${i}`, title: f.제목, eventstartdate: f.시작일, eventenddate: f.종료일, addr1: f.주소, sigungucode: 1 })).slice((page - 1) * 10, page * 10);
        return { items: { item }, totalCount: list.length, all: list };
    }
    /** host.fetchJson of the runner: what the server would answer. What it holds is worked out when it is looked at, so that t.server works at any time */
    fetch(path, query) {
        if (this.told.끊김) throw new Error('no answer');
        const [, kind, rest = ''] = path.match(/^\/api\/expansionBlock\/(\w+(?:\/festival)?)\/?(.*)$/) ?? [], my = this;
        if (kind === 'weather') return new Proxy({}, { get: (_, code) => (typeof code === 'string' ? this._weather(rest, code) : undefined) });
        if (kind === 'ko/festival' && rest) { const [area, month, i] = rest.split('-'); return { get response() { const f = my._festivals({ area, month }).all[i] ?? {}; return { body: { items: { item: { homepage: f.홈페이지, overview: f.개요 } } } }; } }; }
        if (kind === 'ko/festival') return { get response() { return { body: my._festivals(query) }; } };
        if (kind === 'disasterAlert') return { get body() { return (my.told.재난문자 ?? TOLD).map((m) => ({ MSG_CN: m.내용, RCPTN_RGN_NM: m.지역 ?? '서울특별시', EMRG_STEP_NM: m.단계 ?? '안전안내', DST_SE_NM: m.종류 ?? '기타', REG_YMD: m.시각 ?? '2026-01-01T08:30:00' })); } };
        if (kind === 'emergencyActionGuidelines') { const second = rest.split('/')[1]; return { body: Array.from({ length: 9 }, (_, k) => [1, 2, 3].map((n) => ({ safety_cate3: `${second}${two(k + 1).padStart(3, '0')}`, actRmks: `행동 요령 ${n}` }))).flat() }; }
        if (kind === 'papago') return rest.startsWith('dect') ? { langCode: this._code(query.query) } : { translatedText: this.translate(query.source, query.text, query.target) };
        throw new Error('no answer');
    }
    translate(from, text, to) { return this.told.끊김 ? undefined : this.told.번역?.[text] ?? (from === to ? text : `[${to}] ${text}`); }
    _code(text) { return /[가-힣]/.test(text) ? 'ko' : /[ぁ-んァ-ン]/.test(text) ? 'ja' : /[一-龥]/.test(text) ? 'zh-CN' : 'en'; }
    /** what Entry's block says a text is written in */
    language(text) { return this.told.끊김 || !text ? '알 수 없는 문장' : { ko: '한국어', ja: '일본어', 'zh-CN': '중국어 간체', en: '영어' }[this._code(text)]; }
    /** how many seconds a text read aloud takes, about */
    static spoken(text) { return 0.4 + 0.15 * [...String(text)].length; }
}
