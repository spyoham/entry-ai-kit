// Rooms seen from inside, out of a map of letters: mazes, dungeons, shooting games. The drawing itself is done by the
// work while it runs (tools/parts/rooms.js). Part of the Entry AI kit. Made by spyoham.
import { sprite, pic } from './kit.mjs';
import { colour, mix as blend } from './colour.mjs';

const mix = (a, b, t) => '#' + blend(a, b, t).slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const bright = (c) => { const [r, g, b] = colour(c); return (r * 0.3 + g * 0.59 + b * 0.11) / 255; };

/**
 * rows: texts from the top to the bottom, one letter a square; the edge must be all walls. Several levels: [[...rows], [...rows]] and the variable STAGE, as with tilemap.
 * walls: { '#': colour, D: { color, side: the other two sides, foot: colour of the band at the bottom, footHigh: 0.12 (0: none) } }; every other letter is an open square, find(letter) tells where.
 * floor, ceiling, fog: colours; far: squares until all is fog; view: degrees seen; things: the pictures fpThing(...) shows (names!), most: how many at once.
 *   const map = rooms([...]);   uses: [map],   objects: [display, weapon, hero, ...map.objects]
 */
export function rooms(rows, { walls = { '#': '#b08968' }, floor = '#5b4a3a', ceiling = '#9ad0f5', fog = null, far = 12, view = 76, things = [], most = 20, scene = null, id = 'room', name = '방' } = {}) {
    const several = Array.isArray(rows[0]), maps = (several ? rows : [rows]).map((m) => m.map((r) => [...r]));
    const nr = Math.max(...maps.map((m) => m.length)), nc = Math.max(...maps.flat().map((r) => r.length)), kinds = Object.keys(walls);
    if (!kinds.length) throw new Error("rooms(rows, { walls: { '#': '#b08968' } }): 벽이 되는 글자가 있어야 합니다");
    // (levels of different sizes: filled up with wall)
    for (const m of maps) { while (m.length < nr) m.unshift([]); for (const r of m) while (r.length < nc) r.push(kinds[0]); }
    maps.forEach((m, k) => m.forEach((r, j) => r.forEach((c, i) => {
        if ((j === 0 || i === 0 || j === nr - 1 || i === nc - 1) && !(c in walls)) throw new Error(`rooms: ${several ? `${k + 1}판 ` : ''}가장자리가 뚫려 있습니다: ${j + 1}째 줄 ${i + 1}째 글자 '${c}'. 바깥은 모두 벽(${kinds.join(' ')})이어야 합니다`);
    })));
    const grid = maps.flatMap((m) => [...m].reverse().flatMap((r) => r.map((c) => kinds.indexOf(c) + 1)));
    if (grid.length > 5000) throw new Error(`rooms: ${nc} x ${nr}${several ? ` x ${maps.length}판` : ''} = ${grid.length}칸 (5000칸까지)`);
    const dim = fog ?? mix(mix(ceiling, floor, 0.5), '#000000', 0.55), ramp = (c) => Array.from({ length: 8 }, (_, i) => mix(c, dim, (i / 7) * 0.92));
    const looks = kinds.map((k) => { const w = typeof walls[k] === 'string' ? { color: walls[k] } : walls[k]; return { side: mix(w.color, '#000000', 0.2), foot: mix(w.color, '#000000', 0.42), footHigh: 0.12, ...w }; });
    // the backdrop: ceiling and floor, both lost in the fog at the height of the eye; higher than the stage, for looking up and down
    const back = pic.gradient(480, 540, [ceiling, mix(ceiling, dim, 0.25), dim, mix(floor, dim, 0.25), floor], { name: 'backdrop' });
    const objects = [];
    const when = scene === null ? 'start' : 'scene';
    let code = '';
    if (things.length) {
        objects.push(sprite(id + '_things', { name: `${name}에 있는 것`, pictures: things, scene, visible: false }));
        code += `on('${when}', '${id}_things', function () { for (let i = FP_MOST; i >= 1; i--) { cloneSelf(i); } });      // 나중에 만든 복제본이 앞에 보이므로 가까운 것을 나중에
// ${name}에 있는 것: 복제본 n이 n번째로 가까운 것을 보임
on('clone', '${id}_things', function (n) {
    let look = 0, dark = 99;
    for (;;) {
        if (n <= FP_TZ.length) {
            goto(FP_TX[n], FP_TY[n]);
            setSize(FP_TS[n]);
            // (어두움은 여섯 단계로, 바뀔 때만: 밝기 효과는 그림의 모든 점을 다시 칠함)
            let now = Math.round(Math.min(${Math.round(60 * (1 - bright(dim)))}, FP_TZ[n] / FP_FOG * ${Math.round(70 * (1 - bright(dim)))}) / 10) * 10;
            if (FP_TP[n] != look || now != dark) { look = FP_TP[n]; dark = now; costume(look); effect('brightness', 0 - dark); }
            show();
        } else { hide(); }
    }
});
`;
    }
    objects.push(sprite(id, { name: `${name}의 벽`, scene }), sprite(id + '_back', { name: `${name}의 천장과 바닥`, pictures: [back], scene }));
    code += `on('${when}', '${id}', function () { for (;;) { fpWalls(); } });
on('${when}', '${id}_back', function () { for (;;) { setY(clamp(FP_TILT, -135, 135)); } });
`;
    const spots = (letter, stage = 0) => maps.flatMap((m, k) => (stage && stage !== k + 1 ? [] : m.flatMap((r, j) => r.flatMap((c, i) => (c === letter ? [{ x: i + 0.5, y: nr - j - 0.5, c: i, r: nr - 1 - j, stage: k + 1 }] : [])))));
    return {
        objects, find: spots, width: nc, height: nr,
        /** a small picture of the map from above: the square (x, y) of it lies at (X + (x - width / 2) * size, Y + (y - height / 2) * size) */
        plan: ({ size = 5, stage = 1, wall = '#ffffffcc', open = '#00000066', name: n = 'plan' } = {}) => pic.paint(nc * size, nr * size, (x, y) => (maps[stage - 1][Math.min(nr - 1, Math.floor(y / size))][Math.min(nc - 1, Math.floor(x / size))] in walls ? wall : open), { name: n }),
        consts: { TILE_SIZE: 1, TILE_COLS: nc, TILE_ROWS: nr, STAGES: maps.length, ...(several ? {} : { STAGE: 1 }), FP_FOC: Math.round(240 / Math.tan((view * Math.PI) / 360)), FP_FOG: far, FP_MOST: most },
        data: { TILES: grid, TILE_SOLID: [0, ...kinds.map(() => 1)], FP_C: looks.flatMap((w) => [...ramp(w.color), ...ramp(w.side), ...ramp(w.foot)]), FP_FOOT: looks.map((w) => w.footHigh), FP_Z: Array(41).fill(99) },
        source: `${several ? 'let STAGE = 1;\n' : ''}${code}`,
    };
}
