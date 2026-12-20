// The kit's own check of the language: every kind of statement and most builtins once.
// The values are compared with what real Entry gives (see ../expected.json).
import { sprite, textBox, pic } from '../../kit.mjs';

export default {
    name: 'selftest',
    sources: ['main.js'],
    consts: { GIVEN: 7 },
    data: { DATA: [3, 1, 4, 1, 5] },
    objects: [
        textBox('box', { text: 'abc', x: 10, y: 20 }),
        sprite('a', { pictures: [pic.rect(20, 10, '#ff0000', { name: 'one' }), pic.rect(40, 40, '#00ff00', { name: 'two' })], x: 30, y: -40 }),
        sprite('b', { pictures: [pic.circle(30, '#0000ff')], x: 33, y: -40 }),
        sprite('far', { pictures: [pic.circle(10, '#0000ff')], x: -200, y: 100 }),
    ],
};
