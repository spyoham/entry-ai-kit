// 열쇠 방: 판이 여럿인 게임의 본보기. 열쇠를 다 모으면 문이 열리고, 유령과 박쥐에 닿으면 하트가 줄고 처음 자리로.
import { theme, title, hud, ambient, sprite, pic, tilemap } from '../../tools/kit.mjs';
theme('castle');

// 판마다 지도 하나. #: 벽, P: 시작, K: 열쇠, D: 문, *: 보석, E: 좌우로 다니는 유령, V: 위아래로 다니는 박쥐
const map = tilemap([[
    '####################',
    '#P....#*......K....#',
    '#.....#............#',
    '#.....#....####....#',
    '#..........#.......#',
    '#.....#....#.......#',
    '#.....#....#....E..#',
    '#..K..#....#......D#',
    '#.....#*...#.......#',
    '####################',
], [
    '####################',
    '#P....#*...K...#..*#',
    '#.....#........#.K.#',
    '#..#..#..####..#...#',
    '#..#.........E.....#',
    '#..#..####..####...#',
    '#..#.....#.....#...#',
    '#V.#..K..#..E......#',
    '#..#*....#.....#..D#',
    '####################',
], [
    '####################',
    '#P..#...K..#*.....K#',
    '#...#......#.V##...#',
    '#...#..##..#..##...#',
    '#.........E........#',
    '#..###..#####..##..#',
    '#..#*........E.....#',
    '#..#..###..###..#..#',
    '#K.#....E......*#.D#',
    '####################',
]], { size: 24, scene: '게임', floor: '#5d5470', tiles: { '#': { kind: 'wall', color: '#a396b0' } } });
const list = (what, ...letters) => letters.flatMap((l) => map.find(l).map((p) => p[what]));

export default {
    name: '열쇠 방', scenes: ['제목', '게임'],
    uses: [map],
    // 판 n의 시작과 문은 n번째, 열쇠와 보석과 적은 모든 판의 것을 한 줄로 놓고 몇 판의 것인지를 함께 둠
    data: {
        START_X: list('x', 'P'), START_Y: list('y', 'P'), DOOR_X: list('x', 'D'), DOOR_Y: list('y', 'D'),
        KEY_X: list('x', 'K'), KEY_Y: list('y', 'K'), KEY_STAGE: list('stage', 'K'),
        GEM_X: list('x', '*'), GEM_Y: list('y', '*'), GEM_STAGE: list('stage', '*'),
        FOE_X: list('x', 'E', 'V'), FOE_Y: list('y', 'E', 'V'), FOE_STAGE: list('stage', 'E', 'V'), FOE_KIND: [...map.find('E').map(() => 'ghost'), ...map.find('V').map(() => 'bat')],
    },
    objects: [
        title('열쇠 방', { help: '방향키로 움직여 열쇠를 다 모으면 문이 열려요', heroes: [pic.animal('rabbit', { view: 'face', size: 74 }), [pic.thing('ghost', { size: 74 }), pic.thing('ghost', { size: 74, step: 2 })]], best: 'best', unit: '개', bestText: '가장 많이 모은 보석', music: 'spooky' }),
        hud([{ label: '판', value: 'STAGE' }, { hearts: 'lives', max: 3 }, { icon: pic.thing('gem'), value: 'gems' }, { icon: pic.thing('key'), label: '남은 열쇠', value: 'left' }], { y: 120 }),
        sprite('hero', { name: '토끼', scene: '게임', pictures: [pic.animal('rabbit', { view: 'face', size: 25 })] }),
        sprite('foe', { name: '적', scene: '게임', visible: false, pictures: ['ghost', 'bat'].map((k) => pic.thing(k, { size: 25 })) }),
        sprite('key', { name: '열쇠', scene: '게임', visible: false, pictures: [pic.thing('key', { size: 24 })] }),
        sprite('gem', { name: '보석', scene: '게임', visible: false, pictures: [pic.thing('gem', { size: 18 })] }),
        sprite('door', { name: '문', scene: '게임', pictures: [pic.thing('door', { size: 28, name: '닫힘' }), pic.thing('opendoor', { size: 28, name: '열림' })] }),
        ambient('embers'),
        map.objects,
        sprite('back', { name: '배경', scene: '게임', pictures: [pic.gradient(480, 270, ['#241d2b', '#3a3145'])] }),
    ],
};
