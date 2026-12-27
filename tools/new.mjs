// Starts a new work: works/<name>/ with a work.mjs, a main.js and a test.mjs to fill in.
//   node tools/new.mjs <name> ["보이는 이름"] [--from <a work under works/>]
// --from: starts from a copy of a work that is already there (hop: platformer, kick3d: 3D, dodge: scenes ...) and prints it.
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import { checkCredit, ROOT } from './credit.mjs';

checkCredit();
const args = process.argv.slice(2);
const at = args.indexOf('--from');
const from = at >= 0 ? args.splice(at, 2)[1] : null;
const [id, shown] = args;
if (!id || !/^[a-z][a-z0-9-]*$/.test(id)) { console.error('쓰는 법: node tools/new.mjs <이름> ["보이는 이름"] [--from <works/ 안의 작품>]   (폴더 이름은 영문 소문자, 숫자, - 로)'); process.exit(1); }
const dir = path.join(ROOT, 'works', id);
if (fs.existsSync(dir)) { console.error(`works/${id} 가 이미 있습니다`); process.exit(1); }
const title = shown ?? id;
if (from !== null) {
    const source = path.join(ROOT, 'works', path.basename(from ?? ''));
    if (!from || !fs.existsSync(path.join(source, 'work.mjs'))) { console.error(`works/${from ?? ''} 가 없습니다. 있는 것: ${fs.readdirSync(path.join(ROOT, 'works')).join(', ')}`); process.exit(1); }
    fs.cpSync(source, dir, { recursive: true });
    const file = path.join(dir, 'work.mjs');
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/^    name: .*$/m, () => `    name: ${JSON.stringify(title)},`));
    console.log(`만들었습니다: works/${id}/ (works/${path.basename(from)} 의 사본, 아래가 그 내용)\n다음: node tools/edit.mjs works/${id} 로 고칩니다`);
    for (const f of fs.readdirSync(dir).filter((f) => /\.(m?js)$/.test(f)).sort()) console.log(`\n──── ${f}\n${fs.readFileSync(path.join(dir, f), 'utf8').trimEnd()}`);
    process.exit(0);
}
fs.mkdirSync(dir, { recursive: true });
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

let score = 0;

on('start', 'hero', function () {
    for (;;) {                       // 한 바퀴 = 한 프레임
        if (key('left')) { moveX(-4); }
        if (key('right')) { moveX(4); }
    }
});

on('start', 'label', function () {
    write('← → 로 움직이기');
});
`);
fs.writeFileSync(path.join(dir, 'test.mjs'), `// node tools/check.mjs works/${id} 가 이대로 작품을 돌립니다. 쓸 수 있는 것: AGENTS.md 의 test.mjs
export default function (t) {
    t.frames(10);
    const x0 = t.object('hero').x;
    t.press('right', 10);
    t.expect(t.object('hero').x === x0 + 40, '오른쪽 키로 움직이지 않음');
    t.shot('오른쪽으로 감');
}
`);
console.log(`만들었습니다: works/${id}/ (work.mjs, main.js, test.mjs: 오브젝트 label, hero, back 이 있는 작은 틀)\n다음: node tools/edit.mjs works/${id} 로 세 파일을 씁니다`);
