import { sprite, textBox, button, pic } from '../../tools/kit.mjs';
// round shapes, one outline (a dark shade of the fill), light over it (#ball), a glint in the eye. Wing up / down: 2 pictures
const bird = (up) => pic.svg(56, 48, `<g stroke="#7a2e0e" stroke-width="2.4" stroke-linejoin="round">
    <path d="M45 21 l9 4 -9 4 z" fill="#ffb703"/><ellipse cx="26" cy="25" rx="21" ry="17" fill="#f4743b"/></g>
    <ellipse cx="26" cy="25" rx="21" ry="17" fill="url(#ball)"/><circle cx="37" cy="19" r="5" fill="#222"/><circle cx="38.6" cy="17" r="1.8" fill="#fff"/>
    <path d="M7 24 q12 ${up ? -30 : 30} 25 0 z" fill="#ffd166" stroke="#7a2e0e" stroke-width="2.4" stroke-linejoin="round"/>`);
const star = pic.svg(30, 30, '<path d="M15 2 l4 8 9 1 -7 6 2 9 -8 -5 -8 5 2 -9 -7 -6 9 -1 z" fill="#ffd23f" stroke="#b8860b" stroke-width="2" stroke-linejoin="round"/>', { name: 'star' });
const stone = pic.svg(34, 32, '<path d="M8 5 L24 3 L32 14 L27 28 L9 29 L2 17 z" fill="#8d99ae" stroke="#3d4663" stroke-width="2.4" stroke-linejoin="round"/><path d="M10 9 L21 7 L16 14 z" fill="#fff" opacity=".45"/>', { name: 'stone' });

export default {
    name: '별 줍는 새', scenes: ['제목', '게임'],
    objects: [                                      // FRONT FIRST, the background last
        sprite('logo', { scene: '제목', y: 55, pictures: [pic.text('별 줍는 새', { size: 46, gradient: ['#fff3b0', '#ff9f1c'] })] }),
        button('go', { scene: '제목', text: '시작 (스페이스)', y: -30, width: 170 }),
        textBox('help', { scene: '제목', text: '← → 날기 · 별은 줍고 돌은 피하기', y: -110, fontSize: 15, bold: true, color: '#ffffff' }),
        sprite('sky1', { scene: '제목', pictures: [pic.scene('hills', { time: 'night' })] }),
        textBox('hud', { scene: '게임', text: ' ', y: 117, fontSize: 15, bold: true, color: '#ffffff', plate: 230 }),   // (on a plate, 230 wide)
        sprite('hero', { scene: '게임', y: -70, pictures: [bird(true), bird(false)] }),
        sprite('thing', { scene: '게임', visible: false, pictures: [star, stone] }),
        sprite('sky2', { scene: '게임', pictures: [pic.scene('hills', { time: 'night' })] }),
    ],
};
