// The words that places of blocks take: what is written in the code -> what the block holds (blocks.mjs says which place takes which).
// Part of the Entry AI kit. Made by spyoham.
const same = (text) => Object.fromEntries(text.split(' ').map((w) => [w, w]));
const AREAS = { 서울: 'Seoul', 부산: 'Busan', 대구: 'Daegu', 인천: 'Incheon', 광주: 'Gwangju', 대전: 'Daejeon', 울산: 'Ulsan', 세종: 'Sejong', 경기: 'Gyeonggi-do', 강원: 'Gangwon', 충북: 'Chungcheongbuk-do', 충남: 'Chungcheongnam-do', 전북: 'Jeollabuk-do', 전남: 'Jeollanam-do', 경북: 'Gyeongsangbuk-do', 경남: 'Gyeongsangnam-do', 제주: 'Jeju' };
/** the words a place takes -> what the block holds */
export const WORDS = {
    effect: same('color brightness transparency'), device: same('desktop tablet mobile'), onoff: same('on off'),
    style: { bold: 'fontBold', italic: 'fontItalic', underline: 'underLine', strike: 'strike' },
    font: { 나눔고딕: 'Nanum Gothic', 나눔명조: 'Nanum Myeongjo', 나눔바른펜: 'Nanum Barun Pen', 나눔손글씨: 'Nanum Pen Script', 나눔스퀘어라운드: 'NanumSquareRound', '마루 부리': 'MaruBuri', 본고딕: 'NotoSans', 'D2 Coding': 'D2 Coding', 잘난체: 'yg-jalnan', 디자인하우스체: 'designhouseOTFLight00', 둥근모꼴체: 'DungGeunMo', 어비마이센체: 'UhBeemysen',
        '산돌 코믹스탠실': 'SDComicStencil', '산돌 초록우산 어린이': 'SDChildfundkorea', '산돌 씨네마극장': 'SDCinemaTheater', '산돌 맵씨': 'SDMapssi', '산돌 별이샤방샤방': 'SDShabang', '산돌 목각': 'SDWoodcarving', '산돌 용비어천가': 'SDYongbi', 바탕체: 'KoPub Batang', 한라산체: 'Jeju Hallasan' },
    calc: { sum: 'SUM', max: 'MAX', min: 'MIN', avg: 'AVG', stdev: 'STDEV', median: 'MEDIAN' },
    voice: { 여성: 'kyuri', 남성: 'jinho', 친절한: 'hana', 감미로운: 'dinna', 울리는: 'brown', 장난스러운: 'minions', 앙증맞은: 'sally', 마녀: 'nsabina', 악마: 'nmammon', 야옹이: 'nmeow', 멍멍이: 'nwoof' },
    pace: { 보통: '0', '매우 느린': '5', 느린: '3', 빠른: '-3', '매우 빠른': '-5' }, pitch: { 보통: '0', '매우 낮은': '5', 낮은: '3', 높은: '-3', '매우 높은': '-5' },
    lang: same('ko en ja zh-CN zh-TW es fr de ru pt th vi id hi'),
    place: AREAS, day: { 오늘: 'today', 어제: 'yesterday', 내일: 'tomorrow', 모레: 'After_2_days', '3일 뒤': 'After_3_days', '4일 뒤': 'After_4_days', '5일 뒤': 'After_5_days', '6일 뒤': 'After_6_days' },
    hour: Object.fromEntries([0, 3, 6, 9, 12, 15, 18, 21].map((h) => [h, String(h).padStart(2, '0')])),
    month: Object.fromEntries(['January', 'Febuary ', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map((m, i) => [i + 1, m])),
    now: { 기온: 'temperature', 미세먼지: 'concentration_of_fine_dust' },
    daily: { 최저기온: 'the_lowest_temperature', 최고기온: 'the_highest_temperature', 습도: 'humidity', 강수량: 'precipitation', 강수확률: 'precipitation_probability', 풍속: 'wind_speed' },
    hourly: { 기온: 'temperature', 강수량: 'precipitation', 강수확률: 'precipitation_probability', 풍속: 'wind_speed', 습도: 'humidity' },
    festival: { 제목: 'title', 지역: 'area', 시작일: 'start_date', 종료일: 'end_date', 주소: 'address', 개요: 'overview', 홈페이지: 'homepage' },
    alert: { 전체: 'all', 안전안내: 'info', 위급재난: 'exigency', 긴급재난: 'urgency' }, about: { 내용: 'MSG_CN', 지역: 'RCPTN_RGN_NM', 단계: 'EMRG_STEP_NM', 종류: 'DST_SE_NM', 시각: 'REG_YMD' },
};
/** the names an object's place takes besides the objects */
const WALLS = ['wall', 'wall_up', 'wall_down', 'wall_left', 'wall_right'];
export const SPOTS = { self: ['self'], mouse: ['mouse'], touch: ['mouse', ...WALLS], object: [], count: ['all', 'self'], spot: ['self', 'mouse', ...WALLS] };
