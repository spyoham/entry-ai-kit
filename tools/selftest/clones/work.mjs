// Values given to clones: who gets what, when several objects make them in the same frame.
import { sprite, textBox } from '../../kit.mjs';
export default { name: '복제본에 값 넘기기', sources: ['main.js'], scenes: ['하나', '둘'], objects: [sprite('gun', { scene: '하나' }), sprite('ship', { scene: '하나' }), sprite('shot', { scene: '하나' }), sprite('spark', { scene: '하나' }), sprite('two', { scene: '둘' }),
    textBox('wide', { scene: '하나', text: '무대보다 훨씬 긴 글은 양쪽이 잘려서 읽을 수 없으니 알려 주어야 합니다. 두 줄로 나누면 됩니다.', y: 40 }), textBox('under', { scene: '하나', text: '겹친 글', y: 42 })] };
