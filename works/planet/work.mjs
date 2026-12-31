// 행성: 끌어서 돌려 보는 둥근 3D 물체. 모델을 여러 방향에서 미리 그려 두고(views) 알맞은 그림을 고릅니다.
import { theme, sprite, textBox, pic, model, views, noise3, mix, sfx } from '../../tools/kit.mjs';
theme('space');

// 땅의 높이: 큰 무늬에 작은 무늬를 더함. 바다는 0.5 아래
const land = (x, y, z) => noise3(x, y, z, 0.62) * 0.65 + noise3(x + 9, y, z, 0.24) * 0.25 + noise3(x, y + 5, z, 0.09) * 0.1;
const ground = (x, y, z) => {
    const h = land(x, y, z), cold = Math.abs(y) + (h - 0.5) * 0.5;
    if (cold > 0.86) return '#f4f8ff';
    if (h < 0.5) return mix('#123a7a', '#2f86c9', Math.max(0, h - 0.3) * 5);
    return h > 0.64 ? mix('#8a6a45', '#d9cfc0', (h - 0.64) * 6) : mix('#3f9a4b', '#c9b46a', Math.abs(y) < 0.3 ? (h - 0.5) * 6 : 0.1);
};
const planet = model.join(
    model.sphere(1, '#2f86c9').skin(ground).rough(0.12, 0.06).shine(0.35),
    model.lathe([[1.32, 0], [1.72, 0.015], [1.72, 0.03], [1.32, 0.045]], '#d9b98a', { sides: 24, cap: false }).skin((x, y, z) => mix('#8f7350', '#f0dcb4', noise3(Math.hypot(x, z), 0, 0, 0.05))).turn(0, 12, 14),
);

export default {
    name: '행성 돌려 보기',
    objects: [
        textBox('hint', { text: '끌어서 돌리기', y: -118, fontSize: 14, color: '#cfd8ff' }),
        sprite('planet', { name: '행성', pictures: views(planet, { size: 230, turns: 36, tilts: 5, low: -50, high: 50 }), sounds: [sfx('whoosh')] }),
        sprite('back', { name: '우주', pictures: [pic.paint(480, 270, (x, y) => { const n = noise3(x, y, 1, 2.2); return n > 0.93 ? mix('#0b1030', '#ffffff', (n - 0.93) * 14) : mix('#0b1030', '#251a4a', noise3(x, y, 7, 130)); })] }),
    ],
};
