// A work full of faults that no error tells: tools/selftest/hints.mjs looks whether check.mjs names them all.
import { sprite, textBox, button, pic } from '../../kit.mjs';
export default {
    name: '흠 있는 작품', scenes: ['장면 1', '둘째', '셋째'],
    objects: [
        // a background in front of everything, that no code touches: the build puts it behind
        sprite('back', { pictures: [pic.rect(480, 270, '#3a2040')] }),
        textBox('pale', { text: '배경에 묻힌 글', y: 112, fontSize: 18, color: '#262a42' }),
        sprite('lid', { y: 0, pictures: [pic.rect(200, 40, '#ffb703')] }),
        textBox('under', { text: '가려진 글', y: 0, fontSize: 18, color: '#ffffff' }),
        textBox('good', { text: '잘 보이는 글', y: -90, fontSize: 18, color: '#ffffff' }),
        // two plates with one text far up on each: a box of several lines with only one, and a text that is not in the middle
        textBox('upper', { text: '한 줄뿐인 글', x: -140, y: 78, fontSize: 15, color: '#ffffff', lineBreak: true, width: 150, height: 80 }),
        sprite('upper_plate', { x: -140, y: 78, pictures: [pic.panel(170, 100, { color: '#1b1b3a' })] }),
        textBox('high', { text: '위쪽의 글', x: 150, y: 103, fontSize: 15, color: '#ffffff' }),
        sprite('tall', { x: 150, y: 78, pictures: [pic.panel(130, 90, { color: '#1b1b3a' })] }),
        textBox('titled', { text: '제목 아래의 글', x: 150, y: -70, fontSize: 15, color: '#ffffff' }),
        sprite('named', { x: 150, y: -60, pictures: [pic.panel(130, 90, { color: '#1b1b3a', title: '제목' })] }),
        // a text that runs into the title of its plate, one that is higher than its plate
        textBox('banded', { text: '띠에 걸친 글', x: -172, y: 1, fontSize: 14, color: '#ffffff' }),
        sprite('board', { x: -172, y: -14, pictures: [pic.panel(106, 80, { color: '#1b1b3a', title: '기록' })] }),
        textBox('highest', { text: '오류', x: 20, y: 60, fontSize: 30, bold: true, color: '#ffffff', plate: { width: 100, height: 30, color: '#1b1b3a' } }),
        // a pen that begins its thick line anew in every frame, a leaf that is squashed and pulled by the same number again and again
        sprite('brush', { x: -220, y: -70 }),
        sprite('leaf', { x: -190, y: -115, pictures: [pic.circle(24, '#80ed99')] }),
        // drawn 12 large and shown twice as large
        sprite('swollen', { x: 226, y: 8, pictures: [pic.svg(12, 12, '<rect width="12" height="12" fill="#f4a261"/>')] }),
        // (one that code moves stays where it is: 'lost' is hidden behind it)
        sprite('mover', { pictures: [pic.rect(480, 270, '#20243a')] }),
        sprite('lost', { pictures: [pic.circle(40, '#e63946')] }),
        // the second scene: a button over the last letter of a text, and over the edge of another; a ball behind half of a text, someone in front of a plate, a question over what is to be read
        button('lidded', { scene: '둘째', text: '하', x: -160, y: 118, width: 40, height: 24, sound: false }),
        button('beside', { scene: '둘째', text: '둘', x: -132, y: 118, width: 40, height: 24, sound: false }),
        textBox('covered', { scene: '둘째', text: '끝 글자가 가려진 글', x: -232, y: 118, fontSize: 12, align: 'left', color: '#ffffff' }),
        textBox('score', { scene: '둘째', text: '점수와 남은 시간', x: 30, y: 105, fontSize: 16, color: '#ffffff' }),
        textBox('line', { scene: '둘째', text: '공이 뒤에 걸친 글', x: 90, y: 60, fontSize: 18, color: '#ffffff' }),
        textBox('foot', { scene: '둘째', text: '아래쪽 설명', y: -92, fontSize: 16, color: '#ffffff' }),
        textBox('fine', { scene: '둘째', text: '판 위의 글', x: 120, y: 10, fontSize: 16, color: '#ffffff' }),
        // a plate that would hide its text for good (the build puts it behind), one too short for what is written later, a button over the edge,
        // letters that fall (a clone) under the bubble
        sprite('cover', { scene: '둘째', x: 150, y: -60, pictures: [pic.panel(130, 26, { color: '#1b1b3a' })] }),
        textBox('found', { scene: '둘째', text: '판이 앞에 온 글', x: 150, y: -59, fontSize: 14, color: '#ffffff' }),
        textBox('wider', { scene: '둘째', text: '좁은 글', x: 110, y: -125, fontSize: 14, color: '#ffffff', plate: 90 }),
        textBox('beyond', { scene: '둘째', text: '오른쪽으로 나간 글', x: 205, y: 84, fontSize: 14, color: '#ffffff' }),
        textBox('edge', { scene: '둘째', text: '아래', x: 0, y: -125, fontSize: 14, color: '#ffffff', plate: { width: 60, height: 34, color: '#1b1b3a' } }),
        button('cutoff', { scene: '둘째', text: '잘린 단추', x: -205, y: -122, width: 110, height: 24, sound: false }),
        textBox('letter', { scene: '둘째', text: '떨어지는 글', fontSize: 14, color: '#ffffff', visible: false }),
        // small texts one below the other as on a scale, two that lie on each other; two things to drag that hide each other, and one that hardly touches them
        textBox('near1', { scene: '둘째', text: '120', x: 215, y: 120, fontSize: 11, color: '#ffffff' }),
        textBox('near2', { scene: '둘째', text: '60', x: 215, y: 104, fontSize: 11, color: '#ffffff' }),
        textBox('twice1', { scene: '둘째', text: '겹친', x: 215, y: -20, fontSize: 12, color: '#ffffff' }),
        textBox('twice2', { scene: '둘째', text: '글자', x: 215, y: -14, fontSize: 12, color: '#ffffff' }),
        sprite('cup', { scene: '둘째', x: -7, y: -45, pictures: [pic.circle(44, '#e9c46a')] }),
        sprite('hat', { scene: '둘째', x: 18, y: -45, pictures: [pic.circle(44, '#f4a261')] }),
        sprite('cap', { scene: '둘째', x: 51, y: -45, pictures: [pic.circle(44, '#8ecae6')] }),
        sprite('asker', { scene: '둘째', x: -60, y: 45, pictures: [pic.circle(30, '#ffd166')] }),
        sprite('ball', { scene: '둘째', x: 60, y: 60, pictures: [pic.circle(50, '#e63946')] }),
        sprite('giant', { scene: '둘째', x: -150, y: -10, pictures: [pic.circle(90, '#2a9d8f')] }),
        sprite('sign', { scene: '둘째', x: -110, y: -30, pictures: [pic.panel(160, 40, { color: '#1b1b3a' })] }),
        sprite('plate', { scene: '둘째', x: 120, y: 10, pictures: [pic.panel(140, 34, { color: '#1b1b3a' })] }),
        sprite('back2', { scene: '둘째', pictures: [pic.scene('pattern', { color: '#22577a' })] }),
        // the third: a text across the lower border of a panel that is drawn in the background, one over its right border; and what is meant so: on lined
        // paper, over the floor that goes through the whole picture, on a button with a shine, a border between two lines of a text
        textBox('ruled', { scene: '셋째', text: '테두리에 걸친 글', x: 110, y: -84, fontSize: 13, color: '#203040' }),
        textBox('poking', { scene: '셋째', text: '오른쪽으로 삐져나간 글', x: 150, y: 60, fontSize: 13, color: '#203040' }),
        textBox('lined', { scene: '셋째', text: '줄 친 종이의 글', x: -140, y: 6, fontSize: 15, color: '#203040' }),
        textBox('floor', { scene: '셋째', text: '바닥 위에 쓴 글', x: -120, y: -115, fontSize: 15, color: '#203040' }),
        textBox('shiny', { scene: '셋째', text: '빛나는 단추', x: -140, y: 100, fontSize: 15, color: '#ffffff' }),
        textBox('between', { scene: '셋째', text: '줄 사이\n줄 아래', x: 100, y: 20, fontSize: 13, color: '#203040', lineBreak: true, width: 80, height: 34 }),
        sprite('wall', { scene: '셋째', pictures: [pic.svg(480, 270, `<rect width="480" height="270" fill="#dfe8f2"/><rect y="250" width="480" height="20" fill="#8d6e4f"/>
<rect x="280" y="20" width="140" height="200" rx="8" fill="#fff" stroke="#8090a0" stroke-width="2"/><path d="M290 122.5 H410" stroke="#8090a0" stroke-width="1.6"/>
<rect x="20" y="70" width="160" height="150" fill="#fffdf5"/>${[90, 110, 130, 150, 170, 190, 210].map((y) => `<path d="M20 ${y} H180" stroke="#7fa8d8" stroke-width="1.5"/>`).join('')}
<rect x="40" y="18" width="120" height="34" rx="8" fill="#3a6fd8"/><rect x="42" y="20" width="116" height="15" rx="7" fill="#fff" opacity=".4"/>`)] }),
    ],
};
