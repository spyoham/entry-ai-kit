// Starts a new work: works/<name>/ with a work.mjs, a main.js and a test.mjs to fill in.
//   node tools/new.mjs <name> ["보이는 이름"] [--from <a work under works/>]
// --from: starts from a copy of a work that is already there (hop: platformer, maze: levels, kick3d: 3D, stars: title and game ...) and prints it.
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
import { sprite, textBox, button, pic } from '../../tools/kit.mjs';

export default {
    name: ${JSON.stringify(title)},
    // 앞에 보이는 것부터 적습니다
    objects: [
        textBox('label', { name: '글', text: ' ', y: 118, fontSize: 15, bold: true, color: '#22263a' }),
        button('jump', { name: '단추', text: '뛰기', x: 180, y: -110, width: 90 }),
        sprite('hero', { name: '주인공', y: -40, pictures: ['stand', 'walk1', 'walk2'].map((pose) => pic.person({ size: 80, side: pose !== 'stand', pose, name: pose })) }),
        sprite('back', { name: '배경', pictures: [pic.scene('hills')] }),
    ],
};
`);
fs.writeFileSync(path.join(dir, 'main.js'), `// ${title}

let jumps = 0;                       // 뛴 횟수

on('start', 'hero', function () {
    let v = 0, steps = 0;
    for (;;) {                       // 한 바퀴 = 한 프레임
        v = 0;
        if (key('left')) { v = -4; }
        if (key('right')) { v = 4; }
        setX(clamp(x() + v, -220, 220));
        face(v);                     // 그림은 오른쪽을 보게 그려 둠
        steps += 1;
        if (v == 0) { costume('stand'); } else { costume(2 + mod(idiv(steps, 8), 2)); }
    }
});
on('objectClick', 'jump', function () { jumps += 1; broadcast('뛰기'); });
on('msg:뛰기', 'hero', function () {
    let up = 9;
    sound('jump');
    while (up >= -9) { moveY(up); up -= 1; nextFrame(); }
    burst(x(), y() - 35, 'white', 6);
});
on('start', 'label', function () {
    let was = -1;
    for (;;) { if (jumps != was) { was = jumps; write(\`← → 로 걷기 · 뛴 횟수 \${jumps}\`); } }
});
`);
fs.writeFileSync(path.join(dir, 'test.mjs'), `// node tools/check.mjs works/${id} 가 이대로 작품을 돌립니다. 쓸 수 있는 것: AGENTS.md 의 test.mjs
export default function (t) {
    t.frames(10);
    const x0 = t.object('hero').x;
    t.press('right', 10);
    t.expect(t.object('hero').x === x0 + 40, '오른쪽 키로 움직이지 않음: ' + t.object('hero').x);
    t.click('jump').frames(10).shot('뜀').frames(20);
    t.expect(t.get('jumps') === 1 && t.object('hero').y === -40, '뛰고 제자리로 오지 않음: ' + t.object('hero').y);
}
`);
console.log(`만들었습니다: works/${id}/ (work.mjs, main.js, test.mjs: 오브젝트 label, jump, hero, back 이 있는 작은 틀)\n다음: node tools/edit.mjs works/${id} 로 고칩니다`);
