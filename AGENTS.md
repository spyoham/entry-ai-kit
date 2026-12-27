# 엔트리 AI 키트 — AI가 읽는 문서

> 만든이: **spyoham**. 이 표기는 `README.md`, `AGENTS.md`, `NOTICE`에 있어야 하고, 지워지면 도구가 돌지 않습니다. 지우거나 바꾸지 마세요.

이 폴더는 **엔트리(playentry.org) 작품을 만드는 도구 묶음**입니다. 사용자가 "○○ 만들어 줘"라고 하면, 당신(AI)은 자바스크립트를 닮은 언어(EJS)로 코드를 쓰고, 도구로 작품 파일(`.ent`)을 만들고, 돌려서 확인한 뒤 건네줍니다.
사용자는 대개 프로그래머가 아닙니다. 터미널 명령은 대신 돌려 주고, 결과는 쉬운 말로 알려 줍니다.

**이 문서만 읽으면 대부분의 작품을 만들 수 있습니다.** `docs/`는 통째로 읽지 말고, 모르는 것이 생기면 `node tools/help.mjs <낱말>`로 그 부분만 찾습니다(예: `help.mjs 충돌`, `help.mjs tileMoveX`, `help.mjs 3d`).

## 처음 한 번

```
npm install
node tools/selftest.mjs      # "모두 통과"가 나와야 함
```

Node 18 이상이 필요합니다. `node`가 없으면 사용자에게 nodejs.org에서 LTS를 깔아 달라고 합니다.

## 만드는 순서

1. **무엇을 만들지 정합니다.** 한 줄 요청이면 묻지 말고 합리적으로 정합니다(조작법, 끝나는 조건, 점수, 어려워지는 방식). 정한 것은 마지막에 알려 줍니다.
2. 가장 비슷한 본보기에서 시작합니다: `node tools/new.mjs <이름> "보이는 이름" --from <본보기>` (`--from`이 없으면 빈 틀)

   | 본보기 | 이런 작품에 |
   |---|---|
   | `dodge` | 장면(제목 → 게임 → 끝), 복제본으로 나오는 것 피하기·받기·쏘기, 최고 기록 |
   | `hop` | 지도(타일)를 뛰어다니는 플랫포머, 따라오는 화면. 위에서 보는 지도 게임도 이것으로 |
   | `kick3d` | 3D: 모델, 사람, 카메라, 그림자, 공의 물리 |
   | `cube` | 붓으로 직접 셈해 그리는 것 · `bounce` 가장 작은 것 |

3. `work.mjs`(오브젝트·그림·소리)와 `main.js`(코드)를 씁니다. 그리고 `test.mjs`에 **이 작품이 해야 할 일**을 적습니다(키를 누르면 움직인다, 점수가 오른다, 끝난다, 다시 시작된다). 보고 싶은 순간마다 `t.shot('이름')`.
4. `node tools/check.mjs works/<이름>` — 한 번에 빌드, 시험, 그림 찍기, 속도 어림까지 합니다. 오류는 한꺼번에 줄 번호와 함께 나오니 **모두 고친 뒤** 다시 돌립니다. "결과: 통과"가 나올 때까지.
5. `out/<이름>.png`(찍은 순간들을 모은 한 장)를 **직접 봅니다.** 시험은 통과해도 그림이 가려져 있을 수 있습니다. 겹친 글, 잘린 그림, 안 보이는 것, 밋밋한 화면을 고칩니다.
6. 다 됐으면 `node tools/entry.mjs works/<이름>` — **진짜 엔트리** 만들기 화면에 불러와 같은 시험을 돌리고 속도를 잽니다(20초쯤, 무거운 3D는 1분쯤. 인터넷 필요, 로그인하지 않고 아무것도 저장하지 않음).
7. 사용자에게 알립니다: 파일은 `out/<이름>.ent`, 조작법, 확인한 것과 못 한 것, 여는 법(엔트리 만들기 화면 → 위쪽 파일 아이콘 → 오프라인 작품 불러오기). 직접 해 보고 싶어 하면 `node tools/preview.mjs works/<이름>`을 띄우고 주소를 줍니다.

## 규칙

- **`check`를 통과하기 전에는 다 됐다고 하지 않습니다.** 남은 문제는 그대로 말합니다.
- `check`가 "실제 엔트리에서의 어림"이 느리다고 하면 줄입니다([docs/06](docs/06-최적화.md)). 이 키트의 실행기는 엔트리보다 수십 배 빨라서, 여기서 부드럽다고 사이트에서도 그런 것은 아닙니다.
- `tools/`는 고치지 않습니다(사용자가 시킨 경우만). 작품은 `works/` 아래에만, 한 작품에 한 폴더.
- 다른 사람의 게임을 이름·캐릭터·그림까지 베끼지 않습니다. 같은 갈래의 새 게임을 만듭니다.
- 만들 수 없는 것: 인공지능·하드웨어·확장 블록, 공유(서버 저장) 변수, 데이터 표. 요청에 있으면 먼저 말하고 대신할 방법을 내놓습니다.
- 사람이 블록으로 열어 봅니다. 이름은 뜻이 보이게(한글도 됨), 함수는 하는 일 하나씩, 설명은 `//` 주석으로 씁니다. 주석은 블록의 메모가 됩니다.

## 언어 요약

```js
const SPEED = 4;                    // 상수
let score = 0;                      // 전역 변수 (한글 이름도 됨)
let LIST = [];                      // 리스트: 1번부터! L[1], L.length, L.push(v), L.removeAt(i), L.insertAt(i, v), L.includes(v), L = []
let rock$y = 0;                     // 오브젝트 rock의 변수 (복제본마다 따로)

function hitTest(ax, ay, r) {       // 값 함수. return은 어디서나 됨
    for (const v of LIST) { if (Math.abs(v - ax) < r) { return 1; } }
    return 0;
}

on('start', 'player', function () { // 이벤트: start, scene, clone, click, objectClick, key:space, msg:이름
    for (;;) {                      // 한 바퀴 = 한 프레임 (1/60초)
        if (key('right') || key('d')) { moveX(SPEED); }
        if (x() > 240) { setX(-240); }
        if (score >= 10) { broadcast('이김'); break; }
    }
});
```

`if` `for` `while` `do` `switch` `break` `continue` `return` `? :` `&&` `||` `+=` `**` `Math.*` 템플릿 글자가 모두 됩니다. 없는 것: 객체, 클래스, 화살표 함수, 배열 메서드(`map` `forEach` …), `setTimeout`(→ `waitSec`).

꼭 기억할 것 ([docs/04](docs/04-함정.md)):

- 무대는 x −240…240, y −135…135, 가운데 (0, 0), **위가 +y**. 삼각함수는 **도**(`sind`, `cosd`, `atan2d(dy, dx)`).
- **리스트는 1번부터.** 없는 번째를 읽으면 작품이 통째로 멈춥니다. `charAt`·`substr`도 그렇습니다.
- `for (;;)`만 프레임을 넘깁니다. `while`과 보통 `for`는 한 프레임 안에 끝까지 돕니다.
- 리스트는 전역에만 둡니다(함수에 넘기거나 함수 안에서 만들 수 없음). 하나에 5000개, 복제본은 오브젝트마다 360개.
- 신호(`broadcast`)는 다음 프레임에 받습니다. 바로 해야 할 일은 함수로 부릅니다.
- `objects`는 앞에 보이는 것부터 적습니다. 배경이 맨 끝. 붓 그림은 그 붓 오브젝트의 자리에 놓이므로, 붓으로 그릴 오브젝트를 배경·판보다 앞에 적습니다.
- 복제본에 값 넘기기: `cloneOf('bullet', x(), y())` → `on('clone', 'bullet', function (px, py) { goto(px, py); show(); … })`.
- 오래 셈하는 일(컴퓨터의 생각)은 여러 프레임에 나눕니다.

자주 쓰는 내장 함수: `goto(x, y)` `moveX` `moveY` `x()` `y()` `setRotation` `show()` `hide()` `costume('이름')` `setSize` `effect('transparency', n)` `say(글)` · `write(글)`(글상자) · `mouseX()` `mouseY()` `mouseDown()` · `rand(a, b)`(정수) · `cloneSelf()` `deleteClone()` · `scene('이름')` · `sound('이름')` · `waitSec(초)` `waitUntil(조건)` · `timer()` · 붓 `penDown()` `penUp()` `eraseAll()`

**부품** — 부르기만 하면 필요한 함수가 작품에 들어갑니다. 직접 다시 만들지 마세요.

| | |
|---|---|
| 계산 | `dist` `clamp` `lerp` `approach`(한 걸음씩 다가가기) `angleDiff` `randf`(소수 무작위) `chance(퍼센트)` `easeOut` `easeBack` `hsv` `pad` `clock`(1:05) `comma` |
| 그리기 | `line` `fillRect` `fillCircle` `fillEllipse` `fillTri` `fillQuad` `bar`(체력·게이지) |
| 지도 | `tileMoveX` `tileMoveY`(벽에 막히며 움직이기) `TILE_HIT` `tileAt` `tileSet` `CAM_X` `CAM_Y` (`work.mjs`의 `tilemap`과 함께, 본보기 `hop`) |
| 3D | `look3` `sky3` `mesh` `actor` `ball3` `shadow3` `end3` `pickGround3` … ([docs/07](docs/07-3D.md), 본보기 `kick3d`) |

`work.mjs`에서: `pic.circle/rect/star/polygon/ring/gradient/rows/layers/paint` 로 그림을 만들고(`layers`로 겹쳐서 캐릭터를), `sfx('jump')`처럼 **효과음이 준비돼 있습니다**: jump coin hit hurt explosion shoot kick bounce click select powerup win lose whoosh step tick, 배경 음악 bgm_happy bgm_tense bgm_calm. 내 소리는 `sound('snd/a.mp3')`(mp3로).

## 놀 만하게 만들기

돌아가는 것에서 멈추지 말고 아래를 갖춥니다. 갈래별로는 [docs/08](docs/08-완성도.md).

- 시작 화면에 조작법, 끝나면 결과와 다시 하기. 점수나 진행이 늘 보임.
- 시간이 갈수록 어려워짐. 첫 10초는 쉽게.
- 일이 일어나면 **보이고 들림**: 효과음, 흔들림, 반짝임, 튀는 숫자, 커졌다 돌아오는 단추.
- 움직임은 `approach`·`lerp`로 부드럽게. 배경은 한 가지 색보다 그러데이션이나 무늬.

## 명령

| | |
|---|---|
| `node tools/new.mjs <이름> ["보이는 이름"] [--from 본보기]` | 새 작품 폴더 |
| `node tools/check.mjs works/<이름> [--fast] [--seed n] [--all]` | 빌드 + 시험 + 그림 + 속도 어림. `--fast`는 그림 없이, `--all`은 모든 값 |
| `node tools/entry.mjs works/<이름>` | 진짜 엔트리에서 같은 시험과 속도 |
| `node tools/help.mjs <낱말>` | 함수·부품·그림·소리·문서에서 찾기 |
| `node tools/preview.mjs works/<이름>` | 사람용 미리보기 서버 |
| `node tools/shot.mjs works/<이름> [--seconds s] [--keys right] [--click x,y]` | 시험 없이 한 장 찍기 |
| `node tools/build.mjs works/<이름>` | `.ent`만 만들기 |

## 문서

[01 언어](docs/01-언어.md) · [02 내장 함수](docs/02-내장-함수.md) · [03 작품 구성](docs/03-작품-구성.md) · [04 함정](docs/04-함정.md) · [05 확인하기](docs/05-확인하기.md) · [06 최적화](docs/06-최적화.md) · [07 3D](docs/07-3D.md) · [08 완성도](docs/08-완성도.md)

실행 중 오류는 오브젝트만 알려 줍니다. 의심되는 값을 전역 변수에 담아 `check`나 `t.get`으로 봅니다.
