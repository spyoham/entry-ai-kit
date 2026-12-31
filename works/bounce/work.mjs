// 공 튀기기: 가장 작은 본보기. 공이 벽에 튀고, 튄 횟수가 점수판에 나옵니다.
import { theme, hud, sprite, pic } from '../../tools/kit.mjs';
theme('school');

export default {
    name: '공 튀기기',
    // 앞에 보이는 것부터 적습니다
    objects: [
        hud([{ icon: pic.thing('ball'), label: '튄 횟수', value: 'bounces', unit: '번' }]),
        sprite('ball', { name: '공', pictures: [pic.thing('ball', { size: 56 })] }),
        sprite('back', { name: '배경', pictures: [pic.scene()] }),
    ],
};
