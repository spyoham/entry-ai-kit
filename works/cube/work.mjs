// 도는 정육면체: 붓과 채우기로 그리는 3D. 리스트에 넣어 둔 자료(data), 함수, 마우스.
import { sprite, textBox, pic } from '../../tools/kit.mjs';

// 꼭짓점 8개와 면 6개를 여기(Node)에서 만들어 리스트에 넣어 줍니다. 작품은 그 리스트를 읽기만 합니다.
const S = 60;
const VX = [], VY = [], VZ = [];
for (let i = 0; i < 8; i++) { VX.push(i & 1 ? S : -S); VY.push(i & 2 ? S : -S); VZ.push(i & 4 ? S : -S); }
const at = (x, y, z) => 1 + (x > 0 ? 1 : 0) + (y > 0 ? 2 : 0) + (z > 0 ? 4 : 0);      // 리스트는 1번부터
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const FA = [], FB = [], FC = [], FD = [], FCOL = [];
const faces = [[[0, 0, -1], '#ef476f'], [[0, 0, 1], '#ffd166'], [[-1, 0, 0], '#06d6a0'], [[1, 0, 0], '#118ab2'], [[0, -1, 0], '#8338ec'], [[0, 1, 0], '#fb8500']];
for (const [n, col] of faces) {
    // 면 위의 두 방향 u, v (v × u = n): 밖에서 보면 시계 반대 방향으로 도는 네 꼭짓점
    const u = n[0] ? [0, 1, 0] : [1, 0, 0];
    let v = cross(u, n);
    const p = (a, b) => at(n[0] + a * u[0] + b * v[0], n[1] + a * u[1] + b * v[1], n[2] + a * u[2] + b * v[2]);
    FA.push(p(-1, -1)); FB.push(p(1, -1)); FC.push(p(1, 1)); FD.push(p(-1, 1)); FCOL.push(col);
}

export default {
    name: '도는 정육면체',
    sources: ['main.js'],
    data: { VX, VY, VZ, FA, FB, FC, FD, FCOL },
    objects: [
        textBox('info', { text: '끌어서 돌리기', x: 0, y: -120, fontSize: 12, color: '#d5dcec' }),
        sprite('pen', { name: '붓' }),                      // 그림 없이 붓으로만 그리는 오브젝트
        sprite('back', { name: '배경', pictures: [pic.scene('pattern', { color: '#1c2333' })] }),
    ],
};
