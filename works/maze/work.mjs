// 열쇠 방: 판이 여럿인 게임의 본보기. 제목 → 판 1, 2, 3 → 끝. 열쇠를 다 모으면 문이 열리고, 파수꾼에 닿으면 그 판을 다시.
import { sprite, textBox, pic, sfx, tilemap } from '../../tools/kit.mjs';

// 판마다 지도 하나. #: 벽, P: 시작, K: 열쇠, D: 문, E: 좌우로 다니는 파수꾼
const map = tilemap([[
    '####################',
    '#P....#.......K....#',
    '#.....#............#',
    '#.....#....####....#',
    '#..........#.......#',
    '#.....#....#.......#',
    '#.....#....#....E..#',
    '#..K..#....#......D#',
    '#.....#....#.......#',
    '####################',
], [
    '####################',
    '#P....#....K...#...#',
    '#.....#........#.K.#',
    '#..#..#..####..#...#',
    '#..#.........E.....#',
    '#..#..####..####...#',
    '#..#.....#.....#...#',
    '#..#..K..#..E......#',
    '#..#.....#.....#..D#',
    '####################',
], [
    '####################',
    '#P..#...K..#......K#',
    '#...#......#..##...#',
    '#...#..##..#..##...#',
    '#.........E........#',
    '#..###..#####..##..#',
    '#..#.........E.....#',
    '#..#..###..###..#..#',
    '#K.#....E.......#.D#',
    '####################',
]], { size: 24, scene: '게임', tiles: { '#': { color: '#4b5a85', top: '#7d92cf' } } });
const list = (letter, what) => map.find(letter).map((p) => p[what]);

const hero = pic.layers(20, 20, [[pic.circle(20, '#ffb703'), 0, 0], [pic.circle(4, '#1d2433'), 5, 6], [pic.circle(4, '#1d2433'), 11, 6]], { name: '주인공' });
const key = pic.layers(20, 20, [[pic.ring(11, '#ffe66d', { width: 3 }), 0, 4], [pic.rect(10, 3, '#ffe66d'), 10, 8], [pic.rect(3, 4, '#ffe66d'), 16, 10]], { name: '열쇠' });
const door = (color, name) => pic.layers(22, 24, [[pic.rect(22, 24, color, { radius: 4 }), 0, 0], [pic.circle(4, '#ffe66d'), 15, 11]], { name });

export default {
    name: '열쇠 방',
    scenes: ['제목', '게임', '끝'],
    uses: [map],
    // 판 n의 시작과 문은 n번째, 열쇠와 파수꾼은 모든 판의 것을 한 줄로 놓고 몇 판의 것인지를 함께 둠
    data: {
        START_X: list('P', 'x'), START_Y: list('P', 'y'), DOOR_X: list('D', 'x'), DOOR_Y: list('D', 'y'),
        KEY_X: list('K', 'x'), KEY_Y: list('K', 'y'), KEY_STAGE: list('K', 'stage'), KEY_TAKEN: list('K', 'x').map(() => 0),
        GUARD_X: list('E', 'x'), GUARD_Y: list('E', 'y'), GUARD_STAGE: list('E', 'stage'),
    },
    objects: [
        textBox('title', { text: '열쇠 방', y: 40, fontSize: 40, color: '#ffe66d', bold: true, scene: '제목' }),
        textBox('how', { text: '방향키로 움직여 열쇠를 다 모으면 문이 열려요\n스페이스나 클릭으로 시작', y: -40, width: 420, height: 60, lineBreak: true, fontSize: 15, color: '#ffffff', scene: '제목' }),
        sprite('back1', { name: '제목 배경', pictures: [pic.gradient(480, 270, ['#1f2a52', '#0d1126'])], scene: '제목' }),
        textBox('hud', { text: '', y: 120, fontSize: 14, color: '#ffffff', bold: true, scene: '게임' }),
        sprite('player', { name: '주인공', pictures: [hero], sounds: [sfx('coin'), sfx('hurt'), sfx('powerup')], scene: '게임' }),
        sprite('guard', { name: '파수꾼', pictures: [pic.layers(20, 20, [[pic.rect(20, 20, '#e63946', { radius: 6 }), 0, 0], [pic.rect(12, 4, '#ffffff', { radius: 2 }), 4, 6]])], visible: false, scene: '게임' }),
        sprite('key', { name: '열쇠', pictures: [key], visible: false, scene: '게임' }),
        sprite('door', { name: '문', pictures: [door('#7a4b2a', '닫힘'), door('#4caf50', '열림')], scene: '게임' }),
        ...map.objects,
        sprite('back2', { name: '방 배경', pictures: [pic.gradient(480, 270, ['#1b2140', '#262f5c'])], scene: '게임' }),
        textBox('end', { text: '', y: 0, width: 420, height: 90, lineBreak: true, fontSize: 22, color: '#ffffff', bold: true, scene: '끝' }),
        sprite('back3', { name: '끝 배경', pictures: [pic.gradient(480, 270, ['#1f5136', '#0d1126'])], sounds: [sfx('win')], scene: '끝' }),
    ],
};
