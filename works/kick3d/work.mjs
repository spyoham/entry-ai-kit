// 3D 공 차기: 모델(model), 카메라, 그림자, 걷는 사람(actor), 공의 물리, 막는 골키퍼. 셋째 공부터 바람이 붐.
import { theme, title, hud, sprite, textBox, pic, model } from '../../tools/kit.mjs';
theme('sky');

const post = '#f4f6fb';
const goal = model.join(
    model.cylinder(0.07, 2.4, post, { sides: 6 }).at(-3.6, 0, 0), model.cylinder(0.07, 2.4, post, { sides: 6 }).at(3.6, 0, 0),
    model.box(7.34, 0.14, 0.14, post).at(0, 2.36, 0),
    ...Array.from({ length: 13 }, (_, i) => model.box(0.03, 2.3, 0.03, '#cfdbe8').at(i * 0.6 - 3.6, 0, 1.6)),
    ...[0.4, 0.8, 1.2, 1.6, 2, 2.3].map((y) => model.box(7.2, 0.03, 0.03, '#cfdbe8').at(0, y, 1.6)));
// 관중석: 네 줄로 높아지는 계단에 색이 다른 사람들 (멈춰 있는 것은 한 번만 그리므로 많아도 됨)
const COLOURS = ['#ff6b6b', '#ffd23f', '#4cc9f0', '#80ed99', '#f4f6fb', '#c77dff'];
const stand = model.join(...[0, 1, 2, 3].map((r) => model.box(44, 0.8, 1.2, r % 2 ? '#4a5b8c' : '#56699f').at(0, r * 0.8, r * 1.2)));
const fans = model.join(...[0, 1, 2, 3].flatMap((r) => Array.from({ length: 30 }, (_, i) => model.box(0.62, 0.85, 0.3, COLOURS[(i * 7 + r * 5) % 6]).at((i - 14.5) * 1.45 + (r % 2) * 0.6, r * 0.8 + 0.8, r * 1.2))));

export default {
    name: '3D 공 차기', scenes: ['제목', '게임'],
    speed: 30,                      // 3D는 계산이 많아서 1초에 30프레임으로
    models: {
        goal, stand, fans,
        tree: model.tree(),
        ...model.actor('kicker', { shirt: '#e63946', pants: '#ffffff' }),
        ...model.actor('keeper', { shirt: '#ffb703', pants: '#1d3557', hair: '#1b1b1f' }),
    },
    objects: [
        title('승부차기', { help: '마우스로 겨누고 · 누르고 있다가 놓으면 차요', heroes: [pic.thing('ball', { size: 76 }), pic.thing('trophy', { size: 76 })], best: 'best', unit: '골', music: 'cute' }),
        hud([{ icon: pic.thing('ball'), value: 'goals', unit: '골' }, { label: '공', value: 'shots', unit: ' / 5' }, { label: '바람', value: "wind == 0 ? '없음' : str(wind > 0 ? '→ ' : '← ', Math.abs(wind))", digits: 4 }]),
        textBox('help', { text: '마우스로 겨누고, 누르고 있다가 놓아요', scene: '게임', y: -120, fontSize: 13, color: '#ffffff', plate: true }),
        sprite('gauge', { name: '힘과 조준', scene: '게임' }),
        sprite('man', { name: '차는 사람', scene: '게임' }),
        sprite('ball', { name: '공', scene: '게임' }),
        sprite('keeper', { name: '골키퍼', scene: '게임' }),
        sprite('field', { name: '운동장', scene: '게임' }),
    ],
};
