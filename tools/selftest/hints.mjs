// check.mjs names what is poor though nothing is wrong: tools/selftest/hints/ is full of it. Part of the Entry AI kit. Made by spyoham.
import path from 'node:path';
import { spawn } from 'node:child_process';
import { ROOT } from '../credit.mjs';

const WANT = [[/under: .*보이지 않음/, '가려진 글'], [/pale: .*읽기 어려움/, '배경에 묻힌 글'], [/오브젝트 back, lost: /, '배경 뒤의 오브젝트'], [/한 가지 색이라 밋밋함 \(mover\)/, '밋밋한 화면'],
    [/upper: 높이 \d+ 인 판 upper_plate 의 위쪽에만/, '판 위쪽에 몰린 글 (여러 줄 상자)'], [/high: 높이 \d+ 인 판 tall 의 위쪽에만/, '판 위쪽에 몰린 글'],
    [/banded: 글이 판 board 의 제목 띠에 걸침/, '판의 제목 띠에 걸친 글'], [/highest: 글이 그 판 highest_plate 보다 높음/, '판보다 높은 글'],
    [/line: 글 뒤에 ball /, '글 뒤에 걸친 것'], [/판 sign: giant /, '판을 가린 것'], [/score: asker 의 말풍선에 가려짐/, '말풍선에 가려진 글'], [/foot: ask 를 하는 동안/, '입력 칸에 가려진 글'],
    [/letter: asker 의 말풍선에 가려짐/, '말풍선에 가려진 복제본의 글'], [/wider: 글이 그 판 wider_plate 보다 넓음 \(글 \d+, 판 90/, '판보다 넓은 글'], [/단추가 무대 밖으로 잘림: cutoff \(x -2\d\d…-15\d, /, '무대 밖으로 잘린 단추']];
const ALWAYS = [[/오브젝트 brush: 이어진 굵은 선\(굵기 9\)이 \d+곳에서 끊겨/, '끊긴 굵은 선'], [/오브젝트 leaf: stretchH 로 늘였다가 .* 높이가 처음의 \d+ %/, '되풀이할수록 어긋나는 늘이기'],
    [/배경 'back' 이\(가\) .* 맨 뒤로 옮겨/, '모두를 가리는 배경'], [/끝의 nextFrame\(\) 은 빼고/, '두 프레임에 한 바퀴'], [/한 번도 돌지 않은 코드: on\('msg:마지막 판', 'good'\)/, '돌지 않는 코드'], [/소리가 하나도 없음/, '소리 없음'], [/판 'cover' 이\(가\) 'found' 을\(를\) 늘 가리게 되어/, '글을 가리는 판']];

const check = (...more) => new Promise((done) => {
    const p = spawn(process.execPath, [path.join(ROOT, 'tools/check.mjs'), path.join(ROOT, 'tools/selftest/hints'), ...more], { cwd: ROOT });
    let all = '';
    p.stdout.on('data', (d) => { all += d; });
    p.stderr.on('data', (d) => { all += d; });
    p.on('close', () => done(all));
});

export async function checkHints() {
    const text = await check('--again'), again = await check();
    const blind = text.includes('그림 없이 확인합니다');
    const missed = [...(blind ? [] : WANT), ...ALWAYS].filter(([r]) => !r.test(text)).map(([, what]) => what);
    const extra = /(good|fine|found|titled): |판 (plate|cover|named)\b/.test(text) ? ['잘 보이는 글을 탓함'] : [];
    return [[`"볼 것"이 흠을 모두 짚음${blind ? ' (브라우저가 없어 그림은 빼고)' : ''}`, missed.length || extra.length || !text.includes('결과: 통과') ? [...missed.map((m) => m + ' 을 놓침'), ...extra].join(', ') + '\n' + text : ''],
        ['바뀐 것이 없으면 다시 확인하지 않음', /방금 확인한 그대로/.test(again) && again.includes('결과: 통과') ? '' : again]];
}
