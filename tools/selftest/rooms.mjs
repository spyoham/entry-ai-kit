// The rooms seen from inside, the camera and the letters, against what plain JavaScript works out. Part of the Entry AI kit. Made by spyoham.
import { rooms, letters, tilemap } from '../kit.mjs';
import { start } from './parts.mjs';

export function checkRooms() {
    const out = [];
    // ---- walls: at every 5th column of the stage the wall the work fills is the one a ray meets there
    const rows = ['##############', '#.....#......#', '#.###.#.D###.#', '#.#...#..#...#', '#.#.#.##.#.#.#', '#...#......#.#', '###...##.#...#', '#...#..#.....#', '##############'];
    const map = rooms(rows, { walls: { '#': '#aa5500', D: '#5555ff' } }), N = 60, foc = map.consts.FP_FOC;
    const nr = rows.length, tile = (c, r) => '#D'.indexOf(rows[nr - 1 - r][c]) + 1;
    let seed = 5;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, spots = [];
    while (spots.length < N) { const x = 1 + rnd() * 12, y = 1 + rnd() * 7; if (!tile(Math.floor(x), Math.floor(y)) && [0.1, 0.9].every((v) => x % 1 > 0.1 === v > 0 && x % 1 < 0.9 && y % 1 > 0.1 && y % 1 < 0.9)) spots.push([x, y, Math.floor(rnd() * 720 - 360) + 0.37]); }
    const run = start(`let WALLS = []; let n = 0;
function fpWall(x1, x2, side, d, kind) { WALLS.push(n, x1, x2, side, d, kind); }
on('start', 'o', function () { for (n = 1; n <= PX.length; n++) { fpLook(PX[n], PY[n], PA[n]); fpWalls(); } });
`, { data: { ...map.data, PX: spots.map((s) => s[0]), PY: spots.map((s) => s[1]), PA: spots.map((s) => s[2]) }, consts: map.consts });
    run.frames(3);
    const L = run.list('WALLS').map(Number), walls = [];
    for (let i = 0; i < L.length; i += 6) walls.push({ n: L[i], x1: L[i + 1], x2: L[i + 2], side: L[i + 3], d: L[i + 4], kind: L[i + 5] });
    const ray = ([px, py, a], sx) => {
        const u = sx / foc, c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180), dx = c + s * u, dy = s - c * u;
        let x = Math.floor(px), y = Math.floor(py), tx = (dx > 0 ? x + 1 - px : px - x) / Math.abs(dx), ty = (dy > 0 ? y + 1 - py : py - y) / Math.abs(dy), side = 0, z = 0;
        for (;;) { if (tx < ty) { x += Math.sign(dx); z = tx; tx += 1 / Math.abs(dx); side = 1; } else { y += Math.sign(dy); z = ty; ty += 1 / Math.abs(dy); side = 2; } if (tile(x, y)) return { side, d: z * (side === 1 ? dx : dy), kind: tile(x, y), z }; }
    };
    let bad = 0, all = 0, first = null;
    spots.forEach((s, i) => {
        const mine = walls.filter((w) => w.n === i + 1);
        if (Math.abs(mine[0].x1 + 240) > 0.01 || Math.abs(mine.at(-1).x2 - 240) > 0.01 || mine.some((w, k) => k && Math.abs(w.x1 - mine[k - 1].x2) > 0.01)) first ??= `${s.map((v) => v.toFixed(2))}: 벽 사이가 벌어짐`;
        for (let x = -238; x < 240; x += 5) {
            const w = mine.find((v) => v.x1 <= x && v.x2 >= x), r = ray(s, x);
            all++;
            if (!w || w.side !== r.side || w.kind !== r.kind || Math.abs(w.d - r.d) > 0.01) { bad++; first ??= `${s.map((v) => v.toFixed(2))} 화면 x ${x}: ${JSON.stringify(w)}, 자바스크립트 ${JSON.stringify(r)}`; }
        }
    });
    // (a strip narrower than 12 between two rays may be missed)
    out.push([`부품 rooms: ${N}곳에서 본 벽 ${all}자리 가운데 ${(100 - (bad / all) * 100).toFixed(1)}%가 광선으로 셈한 것과 같음`, run.errors[0] ?? (bad / all > 0.01 ? first : null)]);

    // ---- the way through a map: as many steps as a search in JavaScript finds, and following it one gets there
    const maze = ['#.########', '..#....#..', '#...##.#.#', '#.###..#.#', '#...#.##..', '###.#....#', '#...###.##', '#.#.......'], H = maze.length, W = maze[0].length, free = (c, r) => c >= 0 && r >= 0 && c < W && r < H && maze[H - 1 - r][c] === '.';
    const steps = (gc, gr) => { const m = new Map([[gr * W + gc, 0]]), q = [[gc, gr]]; for (const [c, r] of q) for (const [a, b] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]]) if (free(a, b) && !m.has(b * W + a)) { m.set(b * W + a, m.get(r * W + c) + 1); q.push([a, b]); } return m; };
    const goals = [[1, 7], [8, 6], [5, 2], [9, 0]], way = start(`let GOT = []; let END = [];
on('start', 'o', function () {
for (let g = 1; g <= 4; g++) { tileSeek(GC[g] * 20 + 7, GR[g] * 20 + 9); for (let r = 0; r < TILE_ROWS; r++) { for (let c = 0; c < TILE_COLS; c++) { if (tileSolid(c * 20 + 5, r * 20 + 5) == 0) { GOT.push(tileNext(c * 20 + 5, r * 20 + 5)); } } }
let hx = 30; let hy = 10; hx = 50; hy = 30; for (let i = 0; i < 80; i++) { if (tileNext(hx, hy) > 0) { hx = TILE_GOX; hy = TILE_GOY; } } END.push(idiv(hx, 20) == GC[g] && idiv(hy, 20) == GR[g] ? 1 : 0); }
});
`, { data: { ...tilemap(maze, { size: 20 }).data, GC: goals.map((g) => g[0]), GR: goals.map((g) => g[1]) }, consts: { TILE_SIZE: 20, TILE_COLS: W, TILE_ROWS: H, STAGE: 1 } });
    way.frames(3);
    const want = goals.flatMap(([c, r]) => { const m = steps(c, r); return Array.from({ length: W * H }, (_, k) => k).filter((k) => free(k % W, Math.floor(k / W))).map((k) => m.get(k) ?? -1); }), mine = way.list('GOT').map(Number), differ = want.findIndex((v, i) => v !== mine[i]);
    out.push([`부품 tile: 길 찾기 ${want.length}칸이 자바스크립트와 같고 따라가면 닿음`, way.errors[0] ?? (differ >= 0 || mine.length !== want.length ? `${differ}번째: ${mine[differ]}, ${want[differ]}이어야 함` : way.list('END').map(Number).join() !== '1,1,1,1' ? `닿음 ${way.list('END')}` : null)]);

    // ---- things: sorted by distance, hidden behind walls, hit in the middle of the stage
    const see = start(`let HIT = [];
on('start', 'o', function () {
fpLook(3.5, 3.5, 0); fpWalls();
fpLook(3.5, 3.5, 0);
fpThing(5.4, 3.5, 'far', 0.5); fpThing(4.4, 3.5, 'near', 0.5); fpThing(4.9, 3.6, 'middle', 0.5); fpThing(2.5, 3.5, 'behind', 0.5); fpThing(8.5, 3.5, 'hidden', 0.5);
HIT.push(fpHit(4.4, 3.5, 0.3), fpHit(4.4, 4.2, 0.3), fpHit(8.5, 3.5, 0.3), fpSee(3.5, 3.5, 5.5, 3.5), fpSee(3.5, 3.5, 8.5, 3.5));
});
`, { data: { ...rooms(['##########', '#........#', '#........#', '#.....#..#', '#.....#..#', '#.....#..#', '##########']).data }, consts: { ...map.consts, TILE_COLS: 10, TILE_ROWS: 7 } });
    see.frames(3);
    const got = [see.list('FP_TP').join(), see.list('HIT').map((v) => Math.round(Number(v) * 10) / 10).join()];
    out.push(['부품 rooms: 물건은 가까운 차례로, 벽 뒤는 보이지도 맞지도 않음', see.errors[0] ?? (got[0] !== 'near,middle,far' || got[1] !== '0.9,0,0,1,0' ? got.join(' | ') : null)]);

    // ---- the camera: a point of the world put on the stage and looked up again; its limits; the endless background covers the stage
    const cam = start(`let OUT = []; let COVER = [];
on('start', 'o', function () {
for (let i = 0; i < 40; i++) { CAM_ZOOM = randf(0.5, 3); CAM_TURN = randf(-180, 180); camera(randf(-500, 500), randf(-500, 500), 1); let wx = randf(-600, 600); let wy = randf(-600, 600); camPut(wx, wy, 10); camSpot(x(), y()); OUT.push(CAM_WX - wx, CAM_WY - wy, Math.floor(Math.abs(size() - 10 * CAM_ZOOM) * 15) + Math.abs(mod(rotation() - CAM_TURN, 360))); }
CAM_ZOOM = 2; CAM_TURN = 0; camera(-900, 900, 1); camLimit(0, 0, 1000, 400); OUT.push(CAM_X - 120, CAM_Y - 332.5, 0);
camShake(10); camera(120, 300, 1); let moved = Math.abs(CAM_X - 120); for (let i = 0; i < 60; i++) { camera(120, 300, 1); } OUT.push(CAM_X - 120, CAM_Y - 300, moved > 5.01 ? 1 : 0);
for (let i = 0; i < 60; i++) { CAM_X = i * 37 - 900; camLoop(0, 480, 5, 0.5); let a = x(); camLoop(1, 480, 5, 0.5); let b = x(); COVER.push(Math.min(a, b) - 240 <= -240 && Math.max(a, b) + 240 >= 240 && Math.abs(Math.abs(a - b) - 480) < 0.001 ? 1 : 0); }
});
`);
    cam.frames(3);
    const off = Math.max(...cam.list('OUT').map((v) => Math.abs(Number(v))));
    out.push(['부품 camera: 놓은 자리와 되찾은 자리가 같고, 끝을 넘지 않고, 배경이 끊기지 않음', cam.errors[0] ?? (off > 1e-6 ? `어긋남 ${off}: ${cam.list('OUT').findIndex((v) => Math.abs(Number(v)) > 1e-6)}번째` : cam.list('COVER').some((v) => Number(v) !== 1) ? `배경이 끊김: ${cam.list('COVER').join('')}` : null)]);

    // ---- the letters: every one a picture of its own, nothing over the edge, the lines follow each other
    const l = letters('t', [[1, '가나 가'], [2, 'WWWWWWWWWWWWWWWWWWWWWWWWW', { size: 60 }], [3, '끝', { y: 50, until: 5 }]], { size: 40 }), of = (k) => JSON.parse(new RegExp(`t_${k} = (\\[[^\\]]*\\])`).exec(l.source)[1]);
    const said = [l.pictures.length === 4 ? null : `그림 ${l.pictures.length}장`, of('X').some((x) => Math.abs(x) > 232) ? '무대 밖의 글자' : null, of('IN').length === 29 && of('IN').every((v, i, a) => !i || v >= a[i - 1]) ? null : '차례', of('OUT')[0] > 1.5 && of('OUT')[0] < 2 && of('OUT').filter((v) => v === 5).length === 1 && of('OUT').filter((v) => v === 0).length === 25 ? null : `나가는 때 ${of('OUT')}`].filter(Boolean);
    let threw = '';
    try { letters('t', '글', { enter: 'jump' }); } catch (e) { threw = e.message; }
    if (!/enter: 'jump'/.test(threw)) said.push('모르는 움직임을 알리지 않음');
    out.push(['낱글자: 그림과 자리와 때', said.join(', ')]);
    return out;
}
