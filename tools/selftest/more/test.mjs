export default function (t) {
    t.server({ 날씨: '맑음', 기온: 21, 부산: { 날씨: '비' }, 제주: { 최고기온: 27 }, 습도: 40, 풍향: 'NW', 행사: [{ 제목: '빛 축제' }], 재난문자: [{ 내용: '한파주의보' }], 번역: { 안녕: 'Hello' } });
    for (let i = 0; i < 400 && t.get('done') < 1; i++) t.frames(1);
    const want = [2, 120, 1, 0, 255, 128, 1, 'TRUE', 4, 21, 20, 3, 3, 90, 4, 3, '민수', 70, 70, 80, '1.00', 331, 100, 5, '새봄', 4, 5, 4, 4, '민수', 1, 0, 1, 1, -90, 5, 1.75, 25, 100, 30, 135, 60, 10, 7];
    const got = t.list('OUT');
    t.expect(JSON.stringify(got) === JSON.stringify(want), `값이 다름: ${JSON.stringify(got)}\n        있어야 할 것: ${JSON.stringify(want)}`);
    t.expect(t.get('total') === 5 && t.get('best') === 2 && t.object('hero').vars.hp === 5, `이름을 바꿔 보이는 변수 ${t.get('total')} ${t.get('best')} ${JSON.stringify(t.object('hero').vars)}`);
    t.expect(JSON.stringify(t.list('LOOK')) === '["가나다",0]' && t.object('sign').text === '끝', '글상자 ' + JSON.stringify(t.list('LOOK')));
    t.expect(t.get('ends') === 11, '날것의 시작 블록이 받지 않음: ' + t.get('ends')).shot('값');
    t.keyDown('space');
    for (let i = 0; i < 400 && t.get('done') < 2; i++) t.frames(1);
    const sky = ['맑음', 21, '비', 27, '맑음', 40, 'NW', 1, '빛 축제', 1, '한파주의보', 'Hello', '영어', 1];
    t.expect(JSON.stringify(t.list('WEATHER')) === JSON.stringify(sky), `서버의 답이 다름: ${JSON.stringify(t.list('WEATHER'))}\n        있어야 할 것: ${JSON.stringify(sky)}`);
    for (let i = 0; i < 100 && t.get('done') < 4; i++) t.frames(1);
    t.expect(t.get('done') === 4, '테이블과 차트 창 뒤의 장면으로 가지 못함: ' + t.get('done')).shot('다음 장면');
}
