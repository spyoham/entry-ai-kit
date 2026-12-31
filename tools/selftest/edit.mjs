// tools/edit.mjs: what it reads and what it does to a file. Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readChanges, applyChanges } from '../edit.mjs';

const change = (file, old, now) => `<<<<<<< ${file}\n${old}${old ? '\n' : ''}=======\n${now}${now ? '\n' : ''}>>>>>>>\n`;
export function checkEdit() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'entry-ai-kit-edit-'));
    const before = 'let a = 1;   // 하나\non(\'start\', \'o\', function () {\n    for (;;) {\n        a += 1;\n    }\n});\na;\na;\n';
    fs.writeFileSync(path.join(dir, 'main.js'), before);
    fs.writeFileSync(path.join(dir, 'crlf.js'), 'let b = 1;\r\nlet c = 2;\r\n');
    const run = (text) => { const { changes, wrong } = readChanges(text); if (wrong.length) return { wrong, get: () => null }; const r = applyChanges(dir, changes); return { wrong: r.wrong, get: (f) => r.files.get(path.join(dir, f)) }; };
    const bad = [];
    const is = (what, got, want) => { if (got !== want) bad.push(`${what}: ${JSON.stringify(got)}`); };
    const tells = (what, text, want) => { const { wrong } = run(text); if (wrong.length !== 1 || !want.test(wrong[0])) bad.push(`${what}: ${JSON.stringify(wrong)}`); };
    is('두 곳을 한 번에', run(change('main.js', 'let a = 1;   // 하나', 'let a = 5;') + change('', '        a += 1;', '        a += 2;\n        a += 3;')).get('main.js'), before.replace('let a = 1;   // 하나', 'let a = 5;').replace('a += 1;', 'a += 2;\n        a += 3;'));
    is('앞의 바꿈 위에 다음 바꿈', run(change('main.js', '        a += 1;', '        a += 2;') + change('main.js', '        a += 2;', '        a += 9;')).get('main.js'), before.replace('a += 1', 'a += 9'));
    is('들여쓰기가 달라도', run(change('main.js', 'for (;;) {\n    a += 1;\n}', 'for (;;) {\n    a += 4;\n}')).get('main.js'), before.replace('a += 1', 'a += 4'));
    is('지우기', run(change('main.js', '        a += 1;', '')).get('main.js'), before.replace('        a += 1;\n', ''));
    is('새 파일', run(change('new.js', '', 'let z = 1;')).get('new.js'), 'let z = 1;\n');
    is('줄 끝 모양을 지킴', run(change('crlf.js', 'let c = 2;', 'let c = 3;')).get('crlf.js'), 'let b = 1;\r\nlet c = 3;\r\n');
    const long = Array.from({ length: 30 }, (_, i) => `let v${i} = ${i};`).join('\n');
    fs.writeFileSync(path.join(dir, 'long.js'), long + '\n');
    tells('긴 파일이 몇 줄만 남게 됨', change('long.js', '', 'let v1 = 5;'), /30줄인데 1줄만.*--whole/);
    is('다시 쓴 긴 파일', run(change('long.js', '', long.replaceAll('let v', 'let w'))).get('long.js'), long.replaceAll('let v', 'let w') + '\n');
    is('줄의 일부분', run(change('main.js', 'a += 1;', 'a += 7; b(a);') + change('main.js', "('start', 'o',", "('start', 'p',")).get('main.js'), before.replace('a += 1;', 'a += 7; b(a);').replace("'o'", "'p'"));
    is('줄의 일부분, 뒤에 붙인 설명', run(change('main.js', "on('start',", "on('scene',   // 바꿈")).get('main.js'), before.replace("on('start',", "on('scene',   // 바꿈\n"));
    is('빈칸 수가 달라도', run(change('main.js', 'let a = 1; // 하나', 'let a = 2; // 둘')).get('main.js'), before.replace('let a = 1;   // 하나', 'let a = 2; // 둘'));
    is('줄 가운데에서 다음 줄까지', run(change('main.js', 'function () {\n  for (;;) {', 'function () {\n    while (a < 9) {')).get('main.js'), before.replace('for (;;)', 'while (a < 9)'));
    tells('수의 일부분은 아님', change('crlf.js', 'b = 1; let c', 'b = 3; let c').replace('1;', '1; let x;'), /이런 줄이 없습니다|비슷한 곳/);
    tells('일부분이 여러 군데', change('long.js', '= 1', '= 5'), /이런 줄이 없습니다|비슷한 곳|같은 곳이/);
    tells('여러 군데', change('main.js', 'a;', 'b;'), /2군데.*7, 8/);
    tells('비슷한 곳', change('main.js', 'let a = 2;', 'let a = 3;'), /비슷한 곳[\s\S]*let a = 1;/);
    tells('없는 파일', change('no.js', 'x', 'y'), /없는 파일/);
    tells('폴더 밖', change('../out.js', '', 'y'), /폴더 밖/);
    is('가운데의 >>>>>>> 를 빠뜨려도', run('<<<<<<< main.js\nlet a = 1;   // 하나\n=======\nlet a = 5;\n<<<<<<< main.js\n        a += 1;\n=======\n        a += 2;\n>>>>>>>\n').get('main.js'), before.replace('let a = 1;   // 하나', 'let a = 5;').replace('a += 1;', 'a += 2;'));
    tells('끝나지 않음', '<<<<<<< main.js\nlet a = 1;\n=======\nlet a = 2;\n', /끝나지 않았/);
    is('파일은 아직 그대로', fs.readFileSync(path.join(dir, 'main.js'), 'utf8'), before);
    fs.rmSync(dir, { recursive: true, force: true });
    return [['edit: 바뀐 줄만 고치고, 틀리면 이유를 알림', bad.join('\n     ')]];
}
