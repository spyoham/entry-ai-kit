// What the kit puts in by itself: buttons, a slider, effects, the dialogue box with faces, sounds, looking left and right.
import { sprite, pic, button, slider, row } from '../../kit.mjs';
export default {
    name: '부품', scenes: ['제목', '이야기'],
    people: { 민수: { hair: 'spiky', shirt: '#e63946' }, 마녀: { hair: 'long', hairColor: '#888888', hat: 'wizard', hatColor: '#5a189a', shirt: '#5a189a' } },
    objects: [
        button('go', { text: '시작하기', x: 0, y: -60 }),
        row([
            ...['쉬움', '보통', '어려움'].map((t, i) => button('lv' + (i + 1), { text: t, width: 64, height: 30, color: ['#2a9d8f', '#4f80ff', '#e63946'][i], chosen: `LEVEL == ${i + 1}` })),
            button('rec', { text: ['● 녹음', '■ 멈춤'], state: 'REC + 1', width: 90, height: 30, color: '#c1121f' }),
        ], { y: -110, gap: 8 }),
        row([slider('fast', { value: 'SPEED', min: 1, max: 9, label: '빠르기' })], { x: 120, y: 27 }),
        sprite('logo', { y: 75, pictures: [pic.text('별빛 모험', { size: 44, gradient: ['#fff3b0', '#ff9f1c'] })] }),
        sprite('walker', { x: -120, y: 10, pictures: [pic.person({ size: 80, side: true, pose: 'walk1' }), pic.person({ size: 80, side: true, pose: 'walk2' })] }),
        sprite('sky', { pictures: [pic.scene('hills', { time: 'sunset' })] }),
        sprite('back', { scene: '이야기', pictures: [pic.scene('room'), pic.scene('forest', { time: 'night' })] }),
    ],
};
