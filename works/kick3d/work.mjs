// 3D 공 차기: 모델(model), 카메라, 그림자, 걷는 사람(actor), 공의 물리, 막는 골키퍼.
import { sprite, textBox, pic, sfx, model } from '../../tools/kit.mjs';

const post = '#f4f6fb';
const goal = model.join(
    model.cylinder(0.07, 2.4, post, { sides: 6 }).at(-3.6, 0, 0), model.cylinder(0.07, 2.4, post, { sides: 6 }).at(3.6, 0, 0),
    model.box(7.34, 0.14, 0.14, post).at(0, 2.36, 0),
    ...[-3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6].map((x) => model.box(0.03, 2.3, 0.03, '#b9c6d6').at(x, 0, 1.6)),
    ...[0.7, 1.5, 2.3].map((y) => model.box(7.2, 0.03, 0.03, '#b9c6d6').at(0, y, 1.6)));
// 관중석: 색이 다른 상자들
const crowd = model.join(...Array.from({ length: 16 }, (_, i) => model.box(2.2, 1.6 + (i % 3) * 0.3, 1.5, ['#457b9d', '#e76f51', '#2a9d8f', '#e9c46a'][(i * 7) % 4]).at((i - 7.5) * 2.4, 0, 0)));

export default {
    name: '3D 공 차기',
    sources: ['main.js'],
    speed: 30,                      // 3D는 계산이 많아서 1초에 30프레임으로
    models: {
        goal, crowd,
        tree: model.tree(),
        ...model.actor('kicker', { shirt: '#e63946', pants: '#ffffff', detail: true }),
        ...model.actor('keeper', { shirt: '#ffb703', pants: '#1d3557', hair: '#1b1b1f' }),
    },
    objects: [
        textBox('message', { text: '', y: 60, fontSize: 30, color: '#ffffff', bold: true }),
        textBox('hud', { text: '', y: 119, fontSize: 14, color: '#ffffff', bold: true }),
        textBox('help', { text: '마우스로 겨누고, 누르고 있다가 놓으면 참', y: -122, fontSize: 12, color: '#ffffff' }),
        sprite('gauge', { name: '힘과 조준' }),
        sprite('pen', { name: '사람과 공', sounds: [sfx('kick'), sfx('hit'), sfx('win'), sfx('lose')] }),
        sprite('field', { name: '운동장' }),
    ],
};
