// 별 모으기: 지도(tilemap)를 뛰어다니는 플랫포머. 판이 둘, 밟는 적, 가시와 물, 따라오는 화면, 별(복제본).
import { theme, title, hud, ambient, sprite, pic, tilemap } from '../../tools/kit.mjs';
theme('sky');

// 한 글자가 한 칸. #: 땅, =: 발판, ^: 가시, ~: 물, *: 별, E: 적, P: 시작, F: 깃발. 판마다 지도 하나 (너비가 달라도 됨)
const map = tilemap([[
    '............................................',
    '............................................',
    '..................*.........................',
    '.................===..........*.............',
    '.........*...................===.......*....',
    '........===...........*...............===...',
    '.....................===......*.............',
    '....*........##..............###..........F.',
    '..P......E...####......E....#####...E....###',
    '######..##########~~~#######################',
    '######..##########~~~#######################',
], [
    '................................................',
    '................................................',
    '.......................*................*.......',
    '......................===..............===......',
    '..........*.....................................',
    '.........===.....==...........*.....===.........',
    '.....*.......................===................',
    '....###.......*..........===..........*.......F.',
    '..P.###...E..###...E..^..........E.^^.....E..###',
    '#########..########..#####~~~~##################',
    '#########..########..#####~~~~##################',
]], { size: 24, scene: '게임', tiles: { '#': 'grass', '=': 'wood', '^': 'spikes', '~': 'water' } });
const list = (letter, what) => map.find(letter).map((p) => p[what]);
const fox = (pose, name) => pic.animal('fox', { size: 32, pose, name });

export default {
    name: '별 모으기', scenes: ['제목', '게임'],
    uses: [map],
    // 시작과 깃발은 n번째가 n판의 것, 별과 적은 모든 판의 것을 한 줄로 놓고 몇 판의 것인지를 함께 둠
    data: {
        START_X: list('P', 'x'), START_Y: list('P', 'y'), FLAG_X: list('F', 'x'), FLAG_Y: list('F', 'y'),
        STAR_X: list('*', 'x'), STAR_Y: list('*', 'y'), STAR_STAGE: list('*', 'stage'),
        FOE_X: list('E', 'x'), FOE_Y: list('E', 'y'), FOE_STAGE: list('E', 'stage'),
    },
    objects: [
        title('별 모으기', { help: '← → 걷기 · 스페이스 뛰기 · 슬라임은 위에서 밟아요', heroes: [[pic.animal('fox', { pose: 'walk1' }), pic.animal('fox', { pose: 'walk2' })]], best: 'best', unit: '개', bestText: '가장 많이 모은 별', music: 'cute' }),
        hud([{ icon: pic.thing('star'), value: 'got' }, { hearts: 'lives', max: 3 }, { label: '판', value: 'STAGE' }]),
        sprite('hero', { name: '여우', scene: '게임', pictures: [fox('stand', '섬'), fox('walk1', '걷기1'), fox('walk2', '걷기2'), fox('jump', '뜀')] }),
        sprite('foe', { name: '슬라임', scene: '게임', visible: false, pictures: [pic.thing('slime', { size: 26 }), pic.thing('slime', { size: 26, step: 2 })] }),
        sprite('star', { name: '별', scene: '게임', visible: false, pictures: [pic.thing('star', { size: 24 })] }),
        sprite('flag', { name: '깃발', scene: '게임', pictures: [pic.thing('flag', { size: 40 })] }),
        map.objects,
        ambient('clouds'),
        sprite('back', { name: '배경', scene: '게임', pictures: [pic.scene('hills')] }),
    ],
};
