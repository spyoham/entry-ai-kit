// 열쇠 방: 판이 여럿인 게임의 본보기. 제목 → 판 1, 2, 3 → 끝. 열쇠를 다 모으면 문이 열리고, 파수꾼에 닿으면 그 판을 다시.
import { sprite, textBox, button, pic, sfx, tilemap } from '../../tools/kit.mjs';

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

const hero = pic.svg(22, 22, `<circle cx="11" cy="11" r="9.6" fill="#ffb703" stroke="#8a5a00" stroke-width="1.8"/><circle cx="11" cy="11" r="9.6" fill="url(#ball)"/>
    <circle cx="7.6" cy="9" r="2.1" fill="#1d2433"/><circle cx="14.4" cy="9" r="2.1" fill="#1d2433"/><circle cx="8.3" cy="8.3" r=".7" fill="#fff"/><circle cx="15.1" cy="8.3" r=".7" fill="#fff"/><path d="M7 13.4 q4 3.6 8 0" fill="none" stroke="#1d2433" stroke-width="1.5" stroke-linecap="round"/>`, { name: '주인공' });
const guard = pic.svg(22, 22, `<rect x="1.4" y="1.4" width="19.2" height="19.2" rx="6" fill="#e63946" stroke="#7d1420" stroke-width="1.8"/><rect x="1.4" y="1.4" width="19.2" height="19.2" rx="6" fill="url(#top)"/>
    <path d="M4.5 7 l5 2.4 M17.5 7 l-5 2.4" stroke="#fff" stroke-width="2" stroke-linecap="round"/><circle cx="8" cy="11.4" r="1.7" fill="#fff"/><circle cx="14" cy="11.4" r="1.7" fill="#fff"/><path d="M7 16.4 q4 -2.6 8 0" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>`, { name: '파수꾼' });
const key = pic.svg(24, 16, '<g fill="none" stroke="#6b5200" stroke-width="5.4" stroke-linecap="round"><circle cx="6.6" cy="8" r="3.9"/><path d="M11 8 H21 M17.4 8 v3.4 M21 8 v3"/></g><g fill="none" stroke="#ffe66d" stroke-width="2.8" stroke-linecap="round"><circle cx="6.6" cy="8" r="3.9"/><path d="M11 8 H21 M17.4 8 v3.4 M21 8 v3"/></g>', { name: '열쇠' });
const door = (color, name) => pic.svg(24, 26, `<path d="M2 25 V10 a10 9 0 0 1 20 0 V25 z" fill="${color}" stroke="#2b1a0d" stroke-width="2" stroke-linejoin="round"/><path d="M2 25 V10 a10 9 0 0 1 20 0 V25 z" fill="url(#top)"/><circle cx="17" cy="15" r="2" fill="#ffe66d"/>`, { name });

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
        sprite('title', { name: '제목 글', y: 60, pictures: [pic.text('열쇠 방', { size: 50, gradient: ['#fff3b0', '#ffb703'] })], scene: '제목' }),
        button('go', { text: '시작 (스페이스)', y: -30, width: 170, scene: '제목' }),
        textBox('how', { text: '방향키로 움직여 열쇠를 다 모으면 문이 열려요', y: -105, fontSize: 15, bold: true, color: '#ffffff', scene: '제목' }),
        sprite('back1', { name: '제목 배경', pictures: [pic.scene('cave')], scene: '제목' }),
        textBox('hud', { text: '', y: 120, fontSize: 14, color: '#ffffff', bold: true, scene: '게임' }),
        sprite('player', { name: '주인공', pictures: [hero], sounds: [sfx('coin'), sfx('hurt'), sfx('powerup')], scene: '게임' }),
        sprite('guard', { name: '파수꾼', pictures: [guard], visible: false, scene: '게임' }),
        sprite('key', { name: '열쇠', pictures: [key], visible: false, scene: '게임' }),
        sprite('door', { name: '문', pictures: [door('#7a4b2a', '닫힘'), door('#4caf50', '열림')], scene: '게임' }),
        ...map.objects,
        sprite('back2', { name: '방 배경', pictures: [pic.gradient(480, 270, ['#1b2140', '#262f5c'])], scene: '게임' }),
        textBox('end', { text: '', y: -4, width: 300, height: 90, lineBreak: true, fontSize: 21, color: '#1d2433', bold: true, scene: '끝' }),
        sprite('plate', { name: '끝 판', pictures: [pic.panel(330, 150)], scene: '끝' }),
        sprite('back3', { name: '끝 배경', pictures: [pic.scene('hills')], sounds: [sfx('win')], scene: '끝' }),
    ],
};
