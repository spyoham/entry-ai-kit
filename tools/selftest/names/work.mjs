// Names that are worked out while the work runs, where Entry's blocks want them chosen: keys, objects, scenes, messages, sounds.
import { sprite, textBox, pic } from '../../kit.mjs';
export default {
    name: '이름', scenes: ['첫째', '둘째'],
    data: { NOTE: ['C4', 'D4', 'E4'], KEYS: ['z', 'x', 'left'], WHO: ['주인공', 'enemy1', 'enemy2'], HUE: ['#ff0000', '#00ff00'] },
    objects: [
        sprite('주인공', { x: -100, y: 5, pictures: [pic.circle(20, '#f00')] }),
        sprite('enemy1', { x: 50, y: 7, pictures: [pic.circle(20, '#0f0')] }),
        sprite('enemy2', { x: 90, y: 9, pictures: [pic.circle(20, '#00f')] }),
        sprite('shot', { visible: false, pictures: [pic.circle(6, '#ff0')] }),
        sprite('bomb', { visible: false, pictures: [pic.circle(9, '#fff')] }),
        textBox('label', { text: '색', color: '#ffffff' }),
        textBox('say1', { text: '-', y: 60, color: '#ffffff' }), textBox('say2', { text: '-', y: 80, color: '#ffffff' }),
        textBox('card', { text: '누르는 글', x: 150, y: -80, color: '#000000' }), sprite('paper', { x: 150, y: -80, pictures: [pic.rect(90, 40, '#fff')] }),
        sprite('back2', { scene: '둘째', pictures: [pic.rect(480, 270, '#223')] }),
    ],
};
