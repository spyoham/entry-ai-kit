// Loops round on(...), names put together there, and the first scene, which begins when the work starts. Part of the Entry AI kit's self-test. Made by spyoham.
import { sprite, textBox, button, graph, pic } from '../../kit.mjs';
export default {
    name: '바깥 반복', scenes: ['처음', '둘째'], consts: { PADS: 4 }, data: { TONES: [3, 5, 8] },
    objects: [
        textBox('typed', { scene: '처음', text: ' ', y: 100, fontSize: 18, color: '#ffffff' }),
        ...Array.from({ length: 4 }, (_, i) => button(`pad${i + 1}`, { scene: '처음', text: String(i + 1), x: -150 + i * 100, y: 20, width: 70 })),
        ...['left', 'right'].map((id, i) => button(id, { scene: '처음', text: id, x: i ? 80 : -80, y: -60, width: 90 })),
        sprite('sky', { scene: '처음', pictures: [pic.scene('hills')] }),
        sprite('sky2', { scene: '둘째', pictures: [pic.scene('pattern', { color: '#22577a' })] }),        // (in front of the button: the build puts it behind)
        button('back', { scene: '둘째', text: '돌아가기' }),
        button('anew', { scene: '처음', text: '처음부터', y: -110 }),
        sprite('leaf', { scene: '처음', visible: false, pictures: [pic.rect(60, 40, '#e63946')] }),
        graph('chart', { scene: '둘째', title: '바퀴', lines: [{ value: 'rounds', name: '모두' }, { value: 'mod(rounds, 40)', name: '나머지', color: '#4f80ff' }], x: 135, y: -75, width: 190, height: 110, max: 50, every: 0.25, keep: 8 }),
        graph('tries', { scene: '둘째', lines: [{ value: 'taps * 2', name: '두 배' }], x: -135, y: -75, width: 190, height: 110, max: 40, per: 'taps', keep: 8, xName: '누른 횟수' }),
        textBox('wall', { scene: '둘째', text: ' ', y: 80, fontSize: 24, color: '#ffffff' }),
        sprite('own', { scene: '처음', visible: false }),
    ],
};
