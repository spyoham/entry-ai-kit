// Whole lists (sort, shuffle, copy ...), loops over items written out, texts that start empty, names of pictures.
import { sprite, pic } from '../../kit.mjs';
export default { name: '리스트', sources: ['main.js'], objects: [sprite('o', { x: 12, pictures: [pic.rect(9, 9, '#f00'), pic.rect(9, 9, '#0f0'), pic.rect(9, 9, '#00f', { name: 'blue' }), pic.rect(9, 9, '#fff')] }), sprite('doll', { x: -30 })] };
