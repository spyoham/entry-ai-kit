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

const eye = pic.circle(5, '#1d2433');
const hero = (name, look) => pic.layers(22, 26, [
    [pic.rect(18, 20, '#ff8c42', { radius: 7 }), 2, 1], [pic.rect(18, 7, '#ffb37a', { radius: 3 }), 2, 13],
    [eye, 7 + look, 7], [eye, 13 + look, 7], [pic.rect(6, 5, '#7a3b12', { radius: 2 }), 3, 21], [pic.rect(6, 5, '#7a3b12', { radius: 2 }), 13, 21],
], { name });

export default {
    name: '별 모으기',
    sources: ['main.js'],
    uses: [map],
    consts: { START_X: start.x, START_Y: start.y, GOAL_X: goal.x, GOAL_Y: goal.y, STARS: stars.length },
    data: { STAR_X: stars.map((s) => s.x), STAR_Y: stars.map((s) => s.y) },
    objects: [
        textBox('over', { text: '', y: 20, fontSize: 26, color: '#ffffff', bgColor: '#264653', bold: true, visible: false }),
        textBox('hud', { text: '', y: 118, fontSize: 15, color: '#1d2433', bold: true }),
        sprite('player', { name: '주인공', pictures: [hero('오른쪽', 2), hero('왼쪽', -3)], sounds: [sfx('jump'), sfx('coin'), sfx('hurt'), sfx('win')] }),
        sprite('star', { name: '별', pictures: [pic.star(20, '#ffd23f')], visible: false }),
        sprite('flag', { name: '깃발', pictures: [pic.layers(24, 40, [[pic.rect(3, 40, '#5b6472'), 2, 0], [pic.polygon(20, 16, [[0, 0], [20, 8], [0, 16]], '#e63946'), 4, 2]])] }),
        ...map.objects,
        sprite('back', { name: '하늘', pictures: [pic.gradient(480, 270, ['#8fd3ff', '#e9f8ff'])] }),
    ],
};
