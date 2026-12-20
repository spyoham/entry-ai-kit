// Starts a new work: works/<name>/ with a work.mjs, a main.js and a test.mjs to fill in.
//   node tools/new.mjs <name> ["보이는 이름"]
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import { checkCredit, ROOT } from './credit.mjs';

checkCredit();
const [id, shown] = process.argv.slice(2);
if (!id || !/^[a-z][a-z0-9-]*$/.test(id)) { console.error('쓰는 법: node tools/new.mjs <이름> ["보이는 이름"]   (폴더 이름은 영문 소문자, 숫자, - 로)'); process.exit(1); }
const dir = path.join(ROOT, 'works', id);
if (fs.existsSync(dir)) { console.error(`works/${id} 가 이미 있습니다`); process.exit(1); }
fs.mkdirSync(dir, { recursive: true });
const title = shown ?? id;
fs.writeFileSync(path.join(dir, 'work.mjs'), `// ${title}
import { sprite, textBox, pic, sound } from '../../tools/kit.mjs';

export default {
    name: ${JSON.stringify(title)},
    sources: ['main.js'],
    // 앞에 보이는 것부터 적습니다
    objects: [
        textBox('label', { text: '', x: 0, y: 115, fontSize: 16, color: '#ffffff' }),
        sprite('hero', { name: '주인공', pictures: [pic.circle(32, '#4f80ff')] }),
        sprite('back', { name: '배경', pictures: [pic.rect(480, 270, '#1d2433')] }),
    ],
};
`);
fs.writeFileSync(path.join(dir, 'main.js'), `// ${title}
// 문법은 docs/01-언어.md, 쓸 수 있는 함수는 docs/02-내장-함수.md

let score = 0;

on('start', 'hero', function () {
    for (;;) {                       // 한 바퀴 = 한 프레임
        if (key(37)) { moveX(-4); }
        if (key(39)) { moveX(4); }
    }
});

on('start', 'label', function () {
    write('← → 로 움직이기');
});
`);
fs.writeFileSync(path.join(dir, 'test.mjs'), `// node tools/check.mjs works/${id} 가 이대로 작품을 돌립니다. 쓸 수 있는 것은 docs/05-확인하기.md
export default function (t) {
    t.frames(10);
    const x0 = t.object('hero').x;
    t.press('right', 10);
    t.expect(t.object('hero').x === x0 + 40, '오른쪽 키로 움직이지 않음');
}
`);
console.log(`만들었습니다: works/${id}/ (work.mjs, main.js, test.mjs)\n다음: node tools/check.mjs works/${id}`);
