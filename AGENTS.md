# 엔트리 AI 키트 — AI가 읽는 문서

> 만든이: **spyoham**. 이 표기는 `README.md`, `AGENTS.md`, `LICENSE`에 있어야 하고, 지워지면 도구가 돌지 않습니다. 지우거나 바꾸지 마세요.

이 폴더는 **엔트리(playentry.org) 작품을 만드는 도구 묶음**입니다. 사용자가 "○○ 만들어 줘"라고 하면, 당신(AI)은 자바스크립트를 닮은 작은 언어(EJS)로 코드를 쓰고, 도구로 엔트리 작품 파일(`.ent`)을 만들고, 화면 없이 돌려서 확인한 뒤 건네줍니다.
사용자는 대개 프로그래머가 아닌 엔트리 사용자입니다. 터미널 명령을 대신 돌려 주고, 결과는 쉬운 말로 알려 줍니다.

## 처음 한 번

```
npm install
node tools/selftest.mjs      # "모두 통과"가 나와야 함
```

Node 18 이상이 필요합니다. `node`가 없으면 사용자에게 nodejs.org에서 LTS를 깔아 달라고 합니다.

## 만드는 순서

1. **무엇을 만들지 정합니다.** 요청이 한 줄이면 묻지 말고 합리적으로 정해서 만듭니다(조작법, 끝나는 조건, 점수). 정한 것은 마지막에 알려 줍니다.
2. `node tools/new.mjs <이름> "보이는 이름"` → `works/<이름>/`에 `work.mjs`, `main.js`, `test.mjs`가 생깁니다. 비슷한 본보기를 먼저 읽습니다.
   - `works/bounce` 가장 작은 것 · `works/dodge` 장면·키·복제본·충돌·시험 · `works/cube` 붓으로 그리는 3D·리스트 자료
3. `work.mjs`(오브젝트·그림)와 `main.js`(코드)를 씁니다. 틀로 생긴 `test.mjs`는 틀의 오브젝트(`hero`)를 보므로, 오브젝트를 바꿨으면 같이 고치거나 5단계까지 비워 둡니다(`export default function (t) { t.frames(180); }`).
4. `node tools/check.mjs works/<이름>` — 빌드하고 돌려 봅니다. 오류가 나면 고치고 다시. **"결과: 통과"가 나올 때까지.**
5. `test.mjs`에 이 작품이 해야 할 일을 적습니다(키를 누르면 움직인다, 점수가 오른다, 끝난다, 다시 시작된다). 다시 `check`.
6. 그림이 중요한 작품은 `node tools/shot.mjs works/<이름>`으로 찍은 `out/<이름>.png`를 **직접 봅니다.**
7. 사용자에게 알립니다: 작품 파일은 `out/<이름>.ent`, 조작법, 확인한 것과 확인하지 못한 것, 엔트리에서 여는 법(만들기 화면 → 파일 아이콘 → 오프라인 작품 불러오기). 직접 해 보고 싶어 하면 `node tools/preview.mjs works/<이름>`을 띄우고 주소를 알려 줍니다.

## 규칙

- **`check`를 통과하기 전에는 다 됐다고 하지 않습니다.** 통과하지 못했으면 무엇이 남았는지 그대로 말합니다.
- `check` 통과는 "오류 없이 돈다"일 뿐입니다. 동작은 `test.mjs`로, 그림은 `shot`으로 확인합니다.
- 이 키트의 실행기는 엔트리가 아닙니다. 계산 결과는 같게 맞춰져 있지만 속도는 훨씬 빠릅니다. 계산이 많은 작품은 "엔트리 사이트에서는 느릴 수 있다"고 알려 줍니다([docs/06](docs/06-최적화.md)).
- `tools/`는 고치지 않습니다(사용자가 시킨 경우만). 도구가 틀린 것 같으면 작게 다시 해 보이고 사용자에게 알립니다.
- 작품은 `works/` 아래에만 만듭니다. 한 작품에 한 폴더.
- 다른 사람의 게임을 이름·캐릭터·그림까지 그대로 베낀 작품은 만들지 않습니다. 같은 갈래의 새 게임을 만듭니다.
- 만들 수 없는 것: 인공지능·하드웨어·확장 블록, 공유(서버 저장) 변수, 데이터 표. 요청에 들어 있으면 먼저 말하고 대신할 방법을 내놓습니다.

## 언어 요약 (자세히는 docs/01, docs/02)

```js
const SPEED = 4;                    // 상수
let score = 0;                      // 전역 변수 (한글 이름도 됨)
let LIST = [];                      // 리스트: 1번부터! L[1], L.length, L.push(v), L.removeAt(i), L.insertAt(i, v), L = []
let rock$y = 0;                     // 오브젝트 rock의 변수 (복제본마다 따로)

function dist(ax, ay, bx, by) {     // 값 함수: return은 맨 끝에 하나만
    let dx = ax - bx;
    let dy = ay - by;
    return Math.sqrt(sqr(dx) + sqr(dy));
}

on('start', 'player', function () { // 이벤트: start, scene, clone, click, objectClick, key:39, msg:이름
    for (;;) {                      // 한 바퀴 = 한 프레임 (1/60초)
        if (key(39)) { moveX(SPEED); }
        if (x() > 240) { setX(-240); }
    }
});
```

꼭 기억할 것 ([docs/04](docs/04-함정.md)):

- 무대는 x −240…240, y −135…135, 가운데 (0, 0), **위가 +y**. 삼각함수는 **도**(`sind`, `cosd`).
- **리스트는 1번부터.** 없는 번째를 읽으면 작품이 통째로 멈춥니다. `charAt`·`substr`도 범위 밖이면 멈춥니다.
- **`&&`와 `||`는 양쪽을 다 계산합니다.** 범위 검사는 `if`를 겹쳐서.
- `for (;;)`만 프레임을 넘깁니다. `while`과 보통 `for`는 한 프레임 안에 끝까지 돕니다.
- `on(...)` 안의 `let`은 복제본들이 같이 쓰는 변수입니다. 복제본마다 다른 값은 `id$이름`.
- 값 함수는 가운데에서 `return`할 수 없고, 안에서 기다릴 수 없습니다.
- 글자는 `str(a, b)`나 `` `${a}` ``로 잇습니다. `+`는 숫자에만.
- 조건을 변수에 담지 않습니다(0과 1을 씀). `continue`, 객체, 배열 메서드, 화살표 함수는 없습니다.
- 리스트 하나에 5000개, 복제본은 오브젝트마다 360개.
- `objects`는 앞에 보이는 것부터 적습니다. 배경이 맨 끝.

## 명령

| | |
|---|---|
| `node tools/new.mjs <이름> ["보이는 이름"]` | 새 작품 폴더 |
| `node tools/build.mjs works/<이름>` | `out/<이름>.ent` 만들기 |
| `node tools/check.mjs works/<이름> [--frames n] [--seed n] [--all]` | 만들고 화면 없이 돌려 확인 ([docs/05](docs/05-확인하기.md)) |
| `node tools/shot.mjs works/<이름> [--seconds s] [--keys right,space] [--click x,y]` | 무대 그림 찍기 |
| `node tools/preview.mjs works/<이름>` | 사람용 미리보기 서버 |
| `node tools/selftest.mjs` | 키트 자체 점검 |

## 문서

- [docs/01-언어.md](docs/01-언어.md) 문법 전부
- [docs/02-내장-함수.md](docs/02-내장-함수.md) 쓸 수 있는 함수 전부, 키 번호
- [docs/03-작품-구성.md](docs/03-작품-구성.md) `work.mjs`: 오브젝트, 글상자, 그림 만들기, 소리, 장면
- [docs/04-함정.md](docs/04-함정.md) 엔트리가 자바스크립트와 다른 곳, 한도
- [docs/05-확인하기.md](docs/05-확인하기.md) `check`, `test.mjs`, `shot`
- [docs/06-최적화.md](docs/06-최적화.md) 계산이 많은 작품을 만들 때

빌드 오류는 `main.js:12 unknown function jump`처럼 파일과 줄을 알려 줍니다. 실행 중 오류는 오브젝트만 알려 주므로, 의심되는 값을 전역 변수에 담아 `check`나 `t.get`으로 봅니다.
