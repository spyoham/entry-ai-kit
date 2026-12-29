// Questions ("ask and wait") and random numbers: the same here and in the real Entry.
import { sprite, textBox, pic } from '../../kit.mjs';
export default {
    name: '묻기', scenes: ['첫째', '둘째'],
    objects: [
        textBox('q', { text: ' ', y: 20, fontSize: 24, bold: true, color: '#ffffff' }),
        sprite('hiddenOne', { scene: '둘째', visible: false, x: 60, y: -20, pictures: [pic.circle(30, '#f00')] }),
        sprite('back', { pictures: [pic.scene('pattern', { color: '#22577a' })] }),
        sprite('back2', { scene: '둘째', pictures: [pic.scene('pattern', { color: '#7a2257' })] }),
    ],
};
