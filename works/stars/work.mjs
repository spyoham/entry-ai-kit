import { theme, title, hud, ambient, sprite, pic } from '../../tools/kit.mjs';
theme('sunset');
// a drawing of one's own. Wing up / down: 2 pictures
const bird = (up) => pic.svg(56, 48, `<g stroke="#7a2e0e" stroke-width="2.4" stroke-linejoin="round">
    <path d="M45 21 l9 4 -9 4 z" fill="#ffb703"/><ellipse cx="26" cy="25" rx="21" ry="17" fill="#f4743b"/></g>
    <ellipse cx="26" cy="25" rx="21" ry="17" fill="url(#ball)"/><circle cx="37" cy="19" r="5" fill="#222"/><circle cx="38.6" cy="17" r="1.8" fill="#fff"/>
    <path d="M7 24 q12 ${up ? -30 : 30} 25 0 z" fill="#ffd166" stroke="#7a2e0e" stroke-width="2.4" stroke-linejoin="round"/>`);

export default {
    name: '별 줍는 새', scenes: ['제목', '게임'],
    objects: [  // FRONT FIRST, the background last
        title('별 줍는 새', { help: '← → 날기 · 잇따라 주우면 점수가 커져요 · 돌과 박쥐는 피해요', heroes: [[bird(true), bird(false)]], best: 'best', unit: '점', music: 'cute' }),
        hud([{ icon: pic.thing('star'), value: 'score' }, { hearts: 'lives', max: 3 }, { label: '남은 시간', value: 'Math.ceil(left)', unit: '초' }]),
        sprite('hero', { scene: '게임', y: -70, pictures: [bird(true), bird(false)] }),
        sprite('thing', { scene: '게임', visible: false, pictures: ['star', 'gem', 'magnet', 'rock', 'bat'].map((k) => pic.thing(k, { size: 36 })) }),
        ambient('petals'),
        sprite('sky', { scene: '게임', pictures: [pic.scene()] }),
    ],
};
