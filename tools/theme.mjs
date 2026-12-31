// The look of a whole work in one word: theme('space') in work.mjs, and buttons, plates, boxes, titles, displays and backgrounds
// that say nothing else go together. Part of the Entry AI kit. Made by spyoham.
import { colour } from './colour.mjs';

/*
 * main: buttons, title bands · plate: behind texts on the picture · panel: large boxes to read from · accent: what should be seen ·
 * good, bad · title: letters from top to bottom, line: around them · style: how things are made (art.mjs) · back: the background of
 * pic.scene() without a name · air: what moves in it (ambient) · veil: the colour a new scene comes out of
 */
export const THEMES = {
    sky: { main: '#4f80ff', plate: '#22306b', panel: '#fffdf5', accent: '#ffd23f', good: '#2a9d5c', bad: '#e63946', title: ['#fff3b0', '#ff9f1c'], line: '#22263a', style: 'gloss', back: ['hills'], air: 'clouds', veil: '#ffffff' },
    candy: { main: '#ff6b9d', plate: '#8a2f63', panel: '#fff5f9', accent: '#ffd166', good: '#2bb59a', bad: '#e5383b', title: ['#ffffff', '#ff9ecb'], line: '#a02c6b', style: 'bubble', back: ['candy'], air: 'petals', veil: '#ffe3ef' },
    forest: { main: '#5c9e3a', plate: '#3b2a1a', panel: '#fbf4e0', accent: '#ffd166', good: '#3f9e4d', bad: '#d1495b', title: ['#f8ffc4', '#7ecb3f'], line: '#23401c', style: 'wood', back: ['forest'], air: 'leaves', veil: '#17301b' },
    space: { main: '#6d5dfc', plate: '#150f36', panel: '#231a57', accent: '#7df9ff', good: '#14b8a6', bad: '#ff5c8a', title: ['#e8f9ff', '#8f7bff'], line: '#140c33', style: 'gloss', back: ['space'], air: 'stars', veil: '#0b0720' },
    wood: { main: '#b86f2c', plate: '#4a2c17', panel: '#fbeed3', accent: '#ffcf56', good: '#5a8f3c', bad: '#c0392b', title: ['#fff0c9', '#e79a3c'], line: '#4a2409', style: 'wood', back: ['table'], air: null, veil: '#2e1a0c' },
    paper: { main: '#3d7dff', plate: '#ffffff', panel: '#ffffff', accent: '#ff7a59', good: '#2f9e5b', bad: '#e0454f', title: ['#4a5270', '#2b3048'], line: '#ffffff', style: 'paper', back: ['paper'], air: null, veil: '#ffffff' },
    neon: { main: '#00c8f0', plate: '#0d0d1c', panel: '#14142b', accent: '#ff2bd6', good: '#22e07a', bad: '#ff3864', title: ['#ffffff', '#ff5fdc'], line: '#3a0ca3', style: 'neon', back: ['neon'], air: null, veil: '#05050f' },
    castle: { main: '#9b2c3a', plate: '#2b2831', panel: '#f3e9d2', accent: '#f2c14e', good: '#4f7f52', bad: '#c1121f', title: ['#ffe9a8', '#c8862a'], line: '#2a160c', style: 'stone', back: ['castle'], air: 'embers', veil: '#15120f' },
    ocean: { main: '#0096b4', plate: '#06384a', panel: '#f1fffc', accent: '#ff8a70', good: '#1fa88a', bad: '#e4572e', title: ['#f2ffff', '#43d3cf'], line: '#04455a', style: 'bubble', back: ['underwater'], air: 'bubbles', veil: '#04506b' },
    school: { main: '#e98a00', plate: '#1f4a3d', panel: '#fdfbf2', accent: '#ffd23f', good: '#3a9d5d', bad: '#d64545', title: ['#ffffff', '#fff1a8'], line: '#1d4237', style: 'flat', back: ['classroom'], air: null, veil: '#1f4a3d' },
    sunset: { main: '#ff7847', plate: '#4b1f52', panel: '#fff6ec', accent: '#ffd166', good: '#3aa17e', bad: '#c9184a', title: ['#fff0b3', '#ff7a59'], line: '#57174a', style: 'gloss', back: ['hills', { time: 'sunset' }], air: 'petals', veil: '#ffd9b0' },
    clean: { main: '#2563eb', plate: '#ffffff', panel: '#ffffff', accent: '#f59e0b', good: '#16a34a', bad: '#dc2626', title: ['#2a3754', '#1e293b'], line: '#ffffff', style: 'flat', back: ['pattern', { color: '#dfe7f3' }], air: null, veil: '#ffffff' },
    spooky: { main: '#d9621a', plate: '#1c1126', panel: '#2c1b3d', accent: '#b5ff4a', good: '#5cae3a', bad: '#ff4d6d', title: ['#ffe0ad', '#ff7a18'], line: '#1a0b26', style: 'stone', back: ['graveyard'], air: 'fireflies', veil: '#0d0714' },
    retro: { main: '#e4572e', plate: '#14142b', panel: '#f6f1de', accent: '#ffd23f', good: '#3f9e46', bad: '#d7263d', title: ['#fff3b0', '#ff7b00'], line: '#14142b', style: 'pixel', back: ['pattern', { color: '#3a3f7a', seed: 4 }], air: 'stars', veil: '#14142b' },
};
const PLAIN = { name: 'sky', ...THEMES.sky };
let now = PLAIN, numbers = {}, said = [];

/** Everything that is made after this line looks like it: theme('candy') at the top of work.mjs. other: { main: '#…' } to change a colour. -> its colours */
export function theme(name, other = {}) {
    if (!Object.hasOwn(THEMES, name)) throw new Error(`theme('${name}') 는 없습니다 (${Object.keys(THEMES).join(', ')})`);
    now = { name, chosen: true, ...THEMES[name], ...other };
    return now;
}
/** the theme that holds now */
export const look = () => now;
/** 1, 2, 3 … for the names of objects that are made by themselves */
export const next = (what) => (numbers[what] = (numbers[what] ?? 0) + 1);
/** before a work is built */
export function forget() { now = PLAIN; numbers = {}; said = []; }
/** what hud(…) or row(…) did other than it was asked: the build tells it */
export const remark = (text) => { said.push(text); };
export const remarks = () => said.splice(0);

/** how bright a colour looks, 0..1 */
export const bright = (c) => { const [r, g, b] = colour(c); return (r * 0.299 + g * 0.587 + b * 0.114) / 255; };
/** white or dark, whichever is read better on c */
export const ink = (c) => (bright(c) > 0.62 ? '#22263a' : '#ffffff');
/** the plate for a text of this colour: that of the theme, or its opposite when the text could not be read on it */
export const plateFor = (text) => { const dark = bright(now.plate) < 0.5; return bright(text) > 0.55 ? (dark ? now.plate : now.name === 'paper' ? '#39415e' : '#33415e') : dark ? '#ffffff' : now.plate; };
