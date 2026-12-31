// Saves a work on playentry.org, in the account of the person at the computer. A window of Chrome or Edge opens (with a
// profile of its own); the person signs in there themselves: neither this tool nor the AI sees or asks for the password.
// Then the site's own editor opens the file and saves it. The work is private (비공개) until its maker opens it to others on the site.
//   node tools/upload.mjs works/<name>              the second time the same work is renewed
//   node tools/upload.mjs works/<name> --new        saves it as another work
//   node tools/upload.mjs works/<name> --rehearse   everything but the saving, without signing in: nothing is sent to the site
//   node tools/upload.mjs --logout                  forgets who was signed in
// Only when the person has asked for it. Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';
import zlib from 'node:zlib';
import { buildWork, report } from './build.mjs';
import { checkCredit, ROOT } from './credit.mjs';
import { driver } from './need.mjs';
import { readEnt, findAsset } from './runner/ent.js';
import { sizesOf, SAVE_MOST, mb } from './size.mjs';

const SITE = 'https://playentry.org', HERE = `${SITE}/__kit/`;
/** where the window's profile (and so who is signed in) is kept: not in the kit's folder, which people copy and share */
const profile = path.join(process.platform === 'win32' ? process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData', 'Local') : process.platform === 'darwin' ? path.join(os.homedir(), 'Library', 'Application Support') : process.env.XDG_DATA_HOME ?? path.join(os.homedir(), '.local', 'share'), 'entry-ai-kit', 'browser');

checkCredit();
const args = process.argv.slice(2), rehearse = args.includes('--rehearse'), target = args.find((a) => !a.startsWith('--'));
const stop = (m, code = 1) => { console.error(m); process.exit(code); };
if (args.includes('--logout')) {
    if (fs.existsSync(profile)) fs.rmSync(profile, { recursive: true, force: true });
    console.log('로그인한 기록을 지웠습니다'); process.exit(0);
}
if (!target) stop('쓰는 법: node tools/upload.mjs works/<이름> [--new] [--rehearse]  (--logout: 로그인한 기록 지우기)');
let built;
try { built = await buildWork(target); } catch (e) { report(e); }
const home = path.join(ROOT, '.history', built.id), read = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(home, f), 'utf8')); } catch { return d; } };
const { project, files } = await readEnt(new Uint8Array(fs.readFileSync(built.file)), (b) => new Uint8Array(zlib.gunzipSync(b)));
const name = String(project.name ?? built.id), size = sizesOf(project).save;
if (name.length > 45) stop(`작품 이름이 ${name.length}자입니다: 사이트는 45자까지 받습니다 (work.mjs 의 name)`);
if (size > SAVE_MOST) stop(`저장할 때의 크기가 ${mb(size)} 입니다: 사이트는 약 16 MB 까지 받습니다 (node tools/help.mjs 용량)`);
if (read('log.json', []).at(-1)?.end !== '통과' && !args.includes('--anyway')) stop(`먼저 node tools/check.mjs ${target} 이 "결과: 통과" 여야 합니다 (그래도 올리려면 --anyway)`);
const known = args.includes('--new') ? null : read('uploaded.json', null)?.id ?? null;

const chromium = await driver();
if (!chromium) stop('playwright-core 가 없습니다 (이 폴더에서 npm install 을 다시 합니다)');
if (!rehearse) fs.mkdirSync(profile, { recursive: true });
let context = null;
for (const channel of ['chrome', 'msedge', 'chromium']) {
    try {
        const o = { channel, headless: rehearse, locale: 'ko-KR', viewport: rehearse ? { width: 1500, height: 900 } : null, bypassCSP: rehearse };
        context = rehearse ? await (await chromium.launch(o)).newContext(o) : await chromium.launchPersistentContext(path.join(profile, channel), o);
        break;
    } catch (e) { if (/already in use|ProcessSingleton|SingletonLock/i.test(e.message)) stop('이 도구의 창이 이미 열려 있습니다: 닫고 다시 합니다'); }
}
if (!context) stop('Chrome 이나 Edge 를 찾지 못했습니다');
const page = context.pages()[0] ?? await context.newPage(), wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const end = async (m, code = 0) => { (code ? console.error : console.log)(m); await Promise.race([context.close().catch(() => {}), wait(3000)]); process.exit(code); };
if (rehearse) await pretend(page);
const user = () => page.evaluate(() => { const u = window.__NEXT_DATA__?.props?.initialState?.common?.user; return u ? { id: String(u.id ?? u._id ?? ''), nickname: String(u.nickname ?? '') } : null; }).catch(() => null);
const saves = [];           // what the editor sent to be saved, and what the site answered
let owner = null, picture = false;
page.on('response', async (r) => {
    const at = new URL(r.url()), op = /^\/graphql\/(\w+)/.exec(at.pathname)?.[1];
    if (/\/rest\/picture\/project\/thumbnail\//.test(at.pathname)) picture = true;
    if (!op) return;
    try {
        if (/^(CREATE|UPDATE)_PROJECT$/.test(op)) { const j = await r.json(); saves.push({ op, id: j.data?.createProject?.result?.id ?? j.data?.updateProject?.result?.id ?? null, status: r.status(), wrong: j.errors?.[0] }); }
        else { const p = (await r.json()).data?.project; if (p?.user?.id && known && (p.id === known || r.url().includes(known))) owner = String(p.user.id); }
    } catch { /* not for us */ }
});

try {
    // ---- who is signed in
    const editor = `${SITE}/ws/${known ?? 'new'}`;
    await page.goto(editor, { waitUntil: 'domcontentloaded', timeout: 60000 });
    let me = await user();
    if (!me) {
        console.log('열린 창에서 엔트리에 직접 로그인해 주세요 (10분까지 기다립니다). 비밀번호는 이 도구도 AI도 보지 않습니다. 다음에도 쓰려면 "자동 로그인"을 켭니다');
        await page.goto(`${SITE}/signin?cb=${encodeURIComponent(new URL(editor).pathname)}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
        for (const until = Date.now() + 600000; !me;) {
            if (page.isClosed()) stop('창이 닫혔습니다: 올리지 않았습니다');
            if (Date.now() > until) await end('로그인을 기다리다 그만둡니다: 올리지 않았습니다', 1);
            await wait(1500);
            const at = (() => { try { return new URL(page.url()); } catch { return null; } })();
            if (at?.host === 'playentry.org' && !/^\/(signin|signup|api|auth|oauth)/.test(at.pathname)) { await page.goto(editor, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {}); me = await user(); }
        }
    }
    console.log(`${rehearse ? '연습: ' : ''}${me.nickname} 님으로 ${known ? '전에 올린 작품을 고칩니다' : '새 작품을 저장합니다 (비공개)'}`);

    // ---- the site's own editor opens the file and saves it
    const ready = () => page.waitForFunction(() => typeof Entry !== 'undefined' && Entry.variableContainer && Entry.playground?.object && Entry.isLoadProject === true, null, { timeout: 90000 });
    await ready();
    await wait(1500);
    if (rehearse && owner) me.id = owner;
    if (known && owner && owner !== me.id) await end('전에 올린 작품이 지금 로그인한 사람의 것이 아닙니다: 새 작품으로 올리려면 --new 를 붙입니다', 1);
    if (rehearse) await signedIn(page, me);
    // (what the site shows somebody who is there for the first time)
    await page.locator('.tooltipGuide .close').click({ timeout: 2000 }).catch(() => {});
    // the menu's 오프라인 작품 불러오기, as a person would
    await page.locator('button', { hasText: /^file$/ }).first().click({ timeout: 10000 });
    const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 15000 }), page.getByText('오프라인 작품 불러오기', { exact: true }).first().click({ timeout: 10000 })]);
    await chooser.setFiles(built.file);
    await page.waitForFunction((n) => Entry.container?.objects_?.length === n.objects && Object.keys(Entry.variableContainer?.functions_ ?? {}).length === n.functions && Entry.engine?.state === 'stop', { objects: project.objects.length, functions: project.functions.length }, { timeout: 120000 })
        .catch(async () => { await end(`사이트가 작품을 열지 못했습니다${await said(page)}`, 1); });
    await wait(2500);
    await page.evaluate(() => { document.activeElement?.blur?.(); });
    await page.keyboard.press('Control+KeyS');
    for (const until = Date.now() + 90000; !saves.length;) {
        if (Date.now() > until) await end(`저장했다는 답이 없습니다${await said(page)}`, 1);
        await wait(500);
    }
    const [s] = saves;
    if (!s.id) await end(`사이트가 저장하지 않았습니다 (${s.status}${s.wrong?.message ? ' ' + s.wrong.message : ''})${await said(page)}`, 1);
    for (const until = Date.now() + 20000; !picture && Date.now() < until;) await wait(300);
    await wait(1500);
    if (rehearse) await end(`연습을 마쳤습니다: 사이트의 만들기 화면이 작품을 열고 "${name}" 을 저장하려 했습니다 (${s.op === 'CREATE_PROJECT' ? '새 작품' : '고친 작품'}). 사이트로 보낸 것은 없습니다`);
    fs.mkdirSync(home, { recursive: true });
    fs.writeFileSync(path.join(home, 'uploaded.json'), JSON.stringify({ id: s.id, time: new Date().toISOString() }));
    await end(`${s.op === 'CREATE_PROJECT' ? '새 작품으로 저장했습니다' : '고친 것을 저장했습니다'}: ${SITE}/project/${s.id}\n${s.op === 'CREATE_PROJECT' ? '지금은 만든 사람만 볼 수 있습니다(비공개). 작품 설명을 적고 공개하는 것은 이 주소의 작품 페이지에서 직접 합니다' : '공개 여부와 설명은 그대로입니다'}`);
} catch (e) { await end(`올리지 못했습니다: ${String(e.message).split('\n')[0]}`, 1); }

/** what a window of the site says at the moment */
async function said(p) {
    const t = await p.evaluate(() => [...document.querySelectorAll('[class*="modal" i], [class*="popup" i], [role=dialog]')].filter((e) => e.offsetParent !== null || getComputedStyle(e).position === 'fixed').map((e) => e.innerText?.trim()).filter(Boolean).sort((a, b) => a.length - b.length)[0]?.slice(0, 200) ?? '').catch(() => '');
    return t ? `. 화면에 나온 말: ${t.replace(/\s+/g, ' ')}` : '';
}

/** (the rehearsal) the page's own store is told that somebody is signed in */
async function signedIn(p, me) {
    await p.evaluate((user) => {
        const root = document.getElementById('__next'), key = Object.keys(root).find((k) => k.startsWith('__reactContainer')), todo = [root[key]?.stateNode?.current ?? root[key]];
        while (todo.length) { const f = todo.pop(); if (!f) continue; const s = f.memoizedProps?.store; if (s?.dispatch) { s.dispatch({ type: 'common/SET_ME', payload: user }); return; } todo.push(f.sibling, f.child); }
    }, { ...me, username: 'rehearsal', role: 'member', isEmailAuth: true });
    await wait(500);
}

/** The rehearsal: the page believes that somebody is signed in, and all that would change something is answered here. */
async function pretend(p) {
    const TYPES = { png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', mp3: 'audio/mpeg', wav: 'audio/wav' }, assets = new Map(), shown = structuredClone(project);
    for (const o of shown.objects) for (const [list, kind] of [[o.sprite.pictures, 'image'], [o.sprite.sounds, 'sound']]) for (const a of list) { const hit = findAsset(files, a, kind), ext = hit?.path.match(/\.(\w+)$/)?.[1].toLowerCase(); if (hit) { const n = `${assets.size}.${ext}`; assets.set(n, { body: Buffer.from(hit.bytes), contentType: TYPES[ext] }); a.fileurl = a.thumbUrl = HERE + n; } }
    const json = (o) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    await p.route('**/*', async (route) => {
        const q = route.request(), u = new URL(q.url());
        if (u.href.startsWith(HERE)) return assets.has(u.pathname.split('/').pop()) ? route.fulfill(assets.get(u.pathname.split('/').pop())) : route.abort();
        if (q.isNavigationRequest() && u.host === 'playentry.org' && q.frame() === p.mainFrame()) {
            const r = await route.fetch(), t = await r.text();
            return route.fulfill({ response: r, body: t.replace('"user":null', '"user":{"id":"0123456789abcdef01234567","nickname":"연습","username":"rehearsal","role":"member","isEmailAuth":true}') });
        }
        if (q.method() === 'GET') return route.continue();
        if (u.pathname === '/rest/project/upload') return route.fulfill(json(shown));
        const op = /^\/graphql\/(\w+)/.exec(u.pathname)?.[1];
        if (/^(CREATE|UPDATE)_PROJECT$/.test(op ?? '')) return route.fulfill(json({ data: { [op === 'CREATE_PROJECT' ? 'createProject' : 'updateProject']: { status: 200, result: { id: '0123456789abcdef01234567' } } } }));
        if (/\/project\/thumbnail\//.test(u.pathname)) return route.fulfill(json({}));
        return op && !/"query"\s*:\s*"\s*mutation/i.test(q.postData() ?? '') ? route.continue() : route.abort();
    });
}
