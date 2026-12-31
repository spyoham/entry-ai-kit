// Every block that is not everyday's: tables, the server's weather, reading aloud, windows … Runs in real Entry too:
//   node tools/entry.mjs tools/selftest/more
import { sprite, textBox, pic, sfx } from '../../kit.mjs';
export default {
    name: '나머지 블록', scenes: ['하나', '둘'],
    tables: { 점수표: { columns: ['이름', '수학', '과학'], rows: [['민수', 90, 80], ['지우', 70, 60], ['하나', 80, 70]], charts: [{ type: 'bar', title: '수학 점수', x: '이름', values: ['수학'] }] }, 도시: 'cities.csv' },
    names: { total: '모든 점수', hero$hp: '남은 힘', shoot: '%1 쪽으로 %2 만큼 쏘기' },
    shared: ['best'], range: { speed: [0, 10] }, show: { total: { x: -230, y: 120 }, timer: { x: 100, y: 120 } },
    objects: [
        textBox('sign', { text: '글', x: 0, y: 60 }),
        sprite('hero', { pictures: [pic.circle(40, '#e63946'), pic.circle(40, '#457b9d')], sounds: [sfx('coin'), sfx('bgm_happy')], x: -100 }),
        sprite('pen', {}), sprite('other', { pictures: [pic.rect(30, 30, '#2a9d8f')], x: 100 }), sprite('next', { scene: '둘', pictures: [pic.rect(30, 30, '#ffd166')] }),
    ],
};
