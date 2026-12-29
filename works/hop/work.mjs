// 별 모으기: 지도(tilemap)를 뛰어다니는 플랫포머. 칸과의 충돌, 따라오는 화면, 효과음, 여러 별(복제본).
import { sprite, textBox, pic, sfx, tilemap } from '../../tools/kit.mjs';

// 한 글자가 한 칸. #: 땅, =: 발판, ^: 가시, *: 별, P: 시작, F: 깃발
const map = tilemap([
    '........................................',
    '........................................',
    '...............*........................',
    '..............===..........*............',
    '........*...................==......*...',
    '.......===......................*..===..',
    '..................*....===.....==.......',
    '....*........#...###.................F..',
    '..P..........##..####.....^^..#.....###.',
    '######..#########################..#####',
    '######..#########################..#####',
], {
    size: 24,
    tiles: {
        '#': { color: '#8a5a3b', top: '#5fb04a' },
        '=': { color: '#c9a26b', top: '#e8c990' },
        '^': { solid: false, art: (x, y) => (Math.abs(x % 12 - 6) < (y - 6) / 3 ? '#8b97a8' : null) },
    },
});
const stars = map.find('*');
const [start] = map.find('P');
const [goal] = map.find('F');

// side: 1 오른쪽을 봄, -1 왼쪽을 봄 (그림을 뒤집음)
const hero = (name, side) => pic.svg(26, 28, `<g transform="translate(13 0) scale(${side} 1)">
    <g stroke="#7a3b12" stroke-width="1.8" stroke-linejoin="round"><rect x="-8" y="20" width="7" height="6.5" rx="2.5" fill="#7a3b12"/><rect x="2" y="20" width="7" height="6.5" rx="2.5" fill="#7a3b12"/><rect x="-10.5" y="2" width="21" height="21" rx="9" fill="#ff8c42"/></g>
    <rect x="-10.5" y="2" width="21" height="21" rx="9" fill="url(#ball)"/><ellipse cx="3" cy="16.5" rx="6" ry="4.5" fill="#ffd9b8"/>
    <circle cx="1" cy="10" r="2.6" fill="#1d2433"/><circle cx="7.4" cy="10" r="2.4" fill="#1d2433"/><circle cx="1.8" cy="9.1" r=".9" fill="#fff"/><circle cx="8.1" cy="9.1" r=".8" fill="#fff"/></g>`, { name });
const star = pic.svg(24, 24, '<path d="M12 1.6 l3.2 6.6 7.2 .9 -5.3 5 1.4 7.1 -6.5 -3.6 -6.5 3.6 1.4 -7.1 -5.3 -5 7.2 -.9 z" fill="#ffd23f" stroke="#b8860b" stroke-width="1.6" stroke-linejoin="round"/>');
const flag = pic.svg(28, 42, '<rect x="2" y="1" width="4" height="40" rx="2" fill="#5b6472"/><path d="M6 3 q8 -3 11 1 t9 1 v13 q-6 2 -9 -1 t-11 1 z" fill="#e63946" stroke="#8d1c28" stroke-width="1.6" stroke-linejoin="round"/>');

export default {
    name: '별 모으기',
    sources: ['main.js'],
    uses: [map],
    consts: { START_X: start.x, START_Y: start.y, GOAL_X: goal.x, GOAL_Y: goal.y, STARS: stars.length },
    data: { STAR_X: stars.map((s) => s.x), STAR_Y: stars.map((s) => s.y) },
    objects: [
        textBox('over', { text: '', y: 20, fontSize: 24, color: '#ffffff', bold: true, visible: false }),
        sprite('board', { name: '끝 판', y: 20, pictures: [pic.panel(400, 70, { color: '#264653' })], visible: false }),
        textBox('hud', { text: '', y: 119, fontSize: 15, color: '#ffffff', bold: true }),
        sprite('plate', { name: '점수판', y: 117, pictures: [pic.panel(110, 30, { color: '#264653' })] }),
        sprite('player', { name: '주인공', pictures: [hero('오른쪽', 1), hero('왼쪽', -1)], sounds: [sfx('jump'), sfx('coin'), sfx('hurt'), sfx('win')] }),
        sprite('star', { name: '별', pictures: [star], visible: false }),
        sprite('flag', { name: '깃발', pictures: [flag] }),
        ...map.objects,
        sprite('back', { name: '하늘', pictures: [pic.scene('sky')] }),
    ],
};
