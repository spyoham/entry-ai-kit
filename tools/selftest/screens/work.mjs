// The ready screens: a theme, title, display of the game, what floats in the air, the veil between scenes, banner, stars of the
// end, small movements, drawings with a name, things that fly, squares of a map, a scene that opens itself again, a bar that is
// there only for a while, a press through what an effect holds over an object.
import { theme, title, hud, ambient, sprite, button, pic, tilemap } from '../../kit.mjs';
theme('ocean');
const floor = tilemap(['#'.repeat(20), 'S..^^^.~~~.H.&&&.%%S'], { size: 24, scene: '도움말', id: 'sea_floor', tiles: { '#': 'sand', S: 'stone', '^': 'spikes', '~': 'water', H: 'ladder', '&': { kind: 'brick', color: '#5a7f4a' }, '%': { color: '#445566', top: '#99aabb', solid: false } } });
export default {
    name: '화면', scenes: ['제목', '게임', '도움말'],
    uses: [floor],
    objects: [
        title('바닷속\n보물찾기', { help: '← → 헤엄치기\n상자를 열어요', heroes: [[pic.animal('duck', { pose: 'walk1' }), pic.animal('duck', { pose: 'walk2' })], pic.thing('octopus')], best: 'best', unit: '점', buttons: [button('how', { text: '도움말' }), button('hard', { text: ['쉬움', '어려움'], state: 'HARD + 1', width: 90 })] }),
        hud([{ icon: pic.thing('gem'), value: 'score' }, { hearts: 'lives', max: 3 }, { bar: 'air', max: 60, label: '숨', width: 80 }, { label: '남은 시간', value: 'left', unit: '초', low: 3 }]),
        hud(['score', { label: '판', value: '`${level}판`' }], { down: true, x: 190, y: 70 }),
        hud([{ bar: 'boss', max: 10, label: '문어', when: 'boss > 0' }, { hearts: 'lives', max: 3, when: 'boss > 5' }, { value: 'boss', label: '힘', when: 'boss > 5' }], { y: 0 }),
        sprite('diver', { scene: '게임', x: -150, y: -60, pictures: [pic.animal('penguin'), pic.animal('penguin', { pose: 'jump' })] }),
        sprite('chest', { scene: '게임', x: 60, y: -70, pictures: ['chest', 'openchest'].map((k) => pic.thing(k, { size: 60, name: k === 'chest' ? '닫힌 상자' : 'openchest' })) }),
        sprite('drop', { scene: '게임', visible: false, pictures: [pic.thing('gem', { size: 24 })] }),
        ambient(),
        sprite('sea', { scene: '게임', pictures: [pic.scene()] }),
        button('home', { scene: '도움말', text: '제목으로', y: -100 }),
        floor.objects,
        sprite('page', { scene: '도움말', pictures: [pic.scene('paper')] }),
    ],
};
