// 돌 피하기: 장면 둘(제목, 게임), 키보드, 복제본, 복제본마다 따로 가지는 변수, 좌표로 하는 충돌.
import { sprite, textBox, pic } from '../../tools/kit.mjs';

const rock = pic.polygon(36, 36, [[6, 12], [18, 2], [31, 9], [34, 24], [22, 34], [8, 30], [2, 20]], '#8d99ae', { name: '돌' });
const player = pic.rows([
    '..hhhh..',
    '.hffffh.',
    '.feffef.',
    '.ffffff.',
    '..bbbb..',
    '.bbbbbb.',
    '.b.bb.b.',
    '..l..l..',
], { h: '#3d2b1f', f: '#ffd6a5', e: '#222222', b: '#2a9d8f', l: '#264653' }, { name: '사람', scale: 4 });

export default {
    name: '돌 피하기',
    sources: ['main.js'],
    scenes: ['제목', '게임'],
    // 앞에 보이는 것부터
    objects: [
        textBox('title', { scene: '제목', text: '돌 피하기', y: 50, fontSize: 40, color: '#ffffff', bold: true }),
        textBox('startBtn', { scene: '제목', text: ' 시작 (스페이스) ', y: -40, fontSize: 20, color: '#ffffff', bgColor: '#2a9d8f' }),
        textBox('bestText', { scene: '제목', text: '', y: -95, fontSize: 14, color: '#cfd8e3' }),
        sprite('back1', { scene: '제목', pictures: [pic.rect(480, 270, '#1d2433')] }),

        textBox('over', { scene: '게임', text: '', y: 20, fontSize: 24, color: '#ffffff', bgColor: '#c1121f', visible: false }),
        textBox('hud', { scene: '게임', text: '', x: 0, y: 118, fontSize: 14, color: '#ffffff' }),
        sprite('player', { scene: '게임', name: '사람', pictures: [player], y: -105 }),
        sprite('rock', { scene: '게임', name: '돌', pictures: [rock], y: 200 }),
        sprite('back2', { scene: '게임', pictures: [pic.rect(480, 270, '#1d2433')] }),
    ],
};
