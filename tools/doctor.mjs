// Something does not work: looks at what the kit needs on this computer and says what to do, in plain words.
//   node tools/doctor.mjs
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { checkCredit, ROOT } from './credit.mjs';
import { acorn, driver, fetchPackages } from './need.mjs';
import { openBrowser, letGo } from './browser.mjs';

checkCredit();
let bad = 0;
const tell = (ok, what, then = '') => { if (!ok) bad++; console.log(`${ok ? '좋음' : '문제'}  ${what}${!ok && then ? `\n      → ${then}` : ''}`); };
const ask = async (address, o = {}) => { try { return await fetch(address, { signal: AbortSignal.timeout(8000), ...o }); } catch { return null; } };
const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

const [major] = process.versions.node.split('.').map(Number);
tell(major >= 18, `Node.js ${process.versions.node}`, 'https://nodejs.org 에서 LTS 를 받아 다시 설치합니다 (18 이상)');
tell(!!acorn?.parse, '꾸러미 (acorn)');
if (!await driver()) fetchPackages();
tell(!!await driver(), '꾸러미 (playwright-core): 그림, 진짜 엔트리에서 확인하기', '이 폴더에서 npm install 을 다시 합니다');
const { browser, why } = await openBrowser();
tell(!!browser, browser ? `브라우저 ${browser.version()}` : '브라우저', why);
let written = true;
try { const f = path.join(ROOT, 'out', '.doctor'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, ''); fs.rmSync(f); } catch { written = false; }
tell(written, '이 폴더에 쓰기', '바탕 화면이나 문서 폴더처럼 쓸 수 있는 곳으로 폴더를 옮깁니다');
const site = await ask('https://playentry.org/', { method: 'HEAD' });
tell(!!site && site.status < 500, '엔트리 사이트에 닿음', '인터넷이 끊겼거나 막힌 곳입니다. entry.mjs 와 upload.mjs 만 안 되고 나머지는 됩니다');
const newest = await ask('https://raw.githubusercontent.com/spyoham/entry-ai-kit/main/package.json').then((r) => (r?.ok ? r.json() : null)).catch(() => null);
const order = (v) => v.split('.').reduce((n, x) => n * 1000 + Number(x), 0);
if (newest?.version && order(newest.version) > order(version)) console.log(`알림  새 판 ${newest.version} 이 있습니다 (지금 ${version}). git 으로 받았으면 git pull, 압축 파일로 받았으면 새로 받아 works 폴더를 옮깁니다`);
await letGo();
const test = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'selftest.mjs')], { encoding: 'utf8' });
tell(test.status === 0, '자체 시험', (test.stdout.match(/^FAIL.*$/gm) ?? [test.stderr]).slice(0, 3).join('\n        ').slice(0, 900));
console.log(bad ? `\n문제 ${bad}가지` : `\n모두 좋습니다 (엔트리 AI 키트 ${version})`);
process.exit(bad ? 1 : 0);
