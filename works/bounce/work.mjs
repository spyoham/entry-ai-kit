// 공 튀기기: 가장 작은 본보기. 공이 벽에 튀고, 튄 횟수를 글상자에 적습니다.
import { sprite, textBox, pic } from '../../tools/kit.mjs';

export default {
    name: '공 튀기기',
    sources: ['main.js'],
    // 앞에 보이는 것부터 적습니다
    objects: [
        textBox('label', { text: '튄 횟수: 0', x: 0, y: 115, fontSize: 16, color: '#ffffff' }),
        sprite('ball', { name: '공', pictures: [pic.circle(28, '#ff6b4a', { border: '#7a2414' })] }),
        sprite('back', { name: '배경', pictures: [pic.rect(480, 270, '#1d2433')] }),
    ],
};
