let done = 0, OUT = [], LOOK = [], total = 0, best = 0, speed = 3, later = 0, ends = 0, WEATHER = [];
let hero$hp = 5;
function shoot(way, far = 10, high = false) { if (high && !(far < 5)) { return way + far; } return far; }
function note(v) { OUT.push(v); }

on('start', 'hero', function () {
    note(log10(100)); note(factorial(5)); note(bool(isEnglish('abc'))); note(bool(isKorean('abc')));
    note(redOf('#ff8001')); note(greenOf('#ff8001')); note(blueOf('#ff8001')); note(boolText(3 > 2)); note(dateWeek());
    note(shoot(1, 20, true)); note(shoot(1, 20)); note(shoot(1, 3, 2 > 1)); note(block('calc_operation', 9, 'root'));
    note(tableGet('점수표', 2, '수학')); note(tableRows('점수표')); note(tableCols('점수표')); note(tableCell('점수표', 'A2')); note(tableLast('점수표', '과학'));
    note(tableFind('점수표', '이름', '지우', '수학')); note(tableCalc('점수표', '수학', 'avg')); note(tableRelation('점수표', '수학', '과학')); note(tableGet('도시', 3, '인구') + 1);
    tableSet('점수표', 2, '수학', 100); note(tableCell('점수표', 'B2'));
    tableAddRow('점수표'); note(tableRows('점수표')); tableSetCell('점수표', 'A5', '새봄'); note(tableLast('점수표', '이름')); tableRemoveRow('점수표', 5); note(tableRows('점수표'));
    tableInsertRow('점수표', 2); note(tableRows('점수표')); tableRemoveRow('점수표', 2); tableAddCol('점수표'); note(tableCols('점수표')); tableRemoveCol('점수표', 4);
    tableInsertCol('점수표', 1); note(tableCols('점수표')); tableRemoveCol('점수표', 1); note(tableGet('점수표', 2, '이름'));
    note(bool(device('desktop'))); note(bool(canTouch())); note(soundLength('coin') > 0 ? 1 : 0); note(blockCount('self') > 50 ? 1 : 0);
    setSizePercent(50); changeSizePercent(100); resetSize(); moveAngle(90, 10); note(x()); moveAngle(0, 5); note(y());
    layerDown(); layerUp(); soundSpeed(1.5); changeSoundSpeed(0.25); note(soundSpeedNow());
    glideBy(0.1, 0, 20); note(Math.round(y())); glideTo(0.1, 'other'); note(Math.round(x())); turnFor(0.1, 30); note(Math.round(rotation())); turnDirectionFor(0.1, 45); note(Math.round(direction())); thinkFor('흠', 0.1);
    for (let i = 0; i < 3; i++) { turn(10); nextFrame(); }
    note(Math.round(rotation()));
    soundFor('coin', 0.1); soundPart('coin', 0, 0.1); soundForWait('coin', 0.1); soundPartWait('coin', 0, 0.1); music('bgm_happy'); stopMusic(); stopMySounds(); stopOtherSounds();
    timerShow(); timerStart(); nextFrame(); timerStop(); timerHide(); showAnswer(); hideAnswer();
    total = total + hero$hp; best += 2; speed += 20; note(speed);
    broadcastWait('일'); note(later);
    done = 1;
    waitUntil(key('space'));
    broadcastWait('날씨'); broadcast('창');
});
on('msg:일', 'other', function () { waitSec(0.2); later = 7; });
on('msg:일', 'sign', function () { ends += 1; });
on('block:when_run_button_click', 'other', function () { ends += 10; });
on('start', 'sign', function () {
    write('나'); prepend('가'); append('다'); LOOK.push(textOf()); textBack('#ffeeaa'); textStyle('bold', 'on'); textStyle('underline', 'on'); textFont('나눔손글씨'); clearText(); LOOK.push(strlen(textOf())); write('끝');
});
on('start', 'pen', function () { penColorRandom(); penSize(4); penDown(); goto(30, 30); changePenAlpha(20); fillColor('#ff0000'); goto(60, 10); penUp(); });
on('msg:날씨', 'pen', function () {
    WEATHER.push(weatherNow('서울')); WEATHER.push(airNow('서울', '기온')); WEATHER.push(weatherOn('내일', '부산')); WEATHER.push(airOn('오늘', '제주', '최고기온')); WEATHER.push(weatherAt('서울', 9)); WEATHER.push(airAt('서울', 15, '습도'));
    WEATHER.push(windNow('서울')); WEATHER.push(festivalCount('서울', 10)); WEATHER.push(festival('서울', 10, 1, '제목')); WEATHER.push(alertCount('전체')); WEATHER.push(alertOf('전체', 1, '내용'));
    WEATHER.push(translate('안녕', 'ko', 'en')); WEATHER.push(languageOf('hello')); voice('여성', '빠른', '높은'); speak('안녕'); speakWait('안녕'); WEATHER.push(blockCount('all') > 100 ? 1 : 0);
    done = 2;
});
on('msg:창', 'other', function () { tableShow('도시'); chartShow('점수표', '수학 점수'); chartHide(); tableShowFor('도시', 0.1); stopOtherObjects(); done = 3; nextScene(); });
on('scene', 'next', function () { done = 4; });
