// What the kit needs from npm (package.json). The first tool that runs fetches it by itself, once, so that nobody has
// to know about npm. Part of the Entry AI kit. Made by spyoham.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import url from 'node:url';

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
/** (by its place: Node remembers that a name was not found) */
const placed = (file) => import(url.pathToFileURL(path.join(ROOT, 'node_modules', file)).href);

/** npm install in the kit's folder -> what went wrong, or null */
export function fetchPackages() {
    const r = spawnSync('npm install --no-audit --no-fund --loglevel=error', { cwd: ROOT, shell: true, stdio: ['ignore', 'ignore', 'pipe'], encoding: 'utf8', timeout: 300000 });
    return r.status === 0 ? null : (r.stderr || r.error?.message || 'npm install').trim().split('\n').slice(0, 4).join('\n');
}

async function need() {
    try { return await import('acorn'); } catch { /* not there yet */ }
    console.error('처음이라 필요한 꾸러미를 내려받습니다 (한 번만)…');
    const why = fetchPackages();
    try { return await placed('acorn/dist/acorn.mjs'); } catch { /* told below */ }
    console.error(`꾸러미를 내려받지 못했습니다. 인터넷을 확인하고 이 폴더에서 npm install 을 해 봅니다.\n${why ?? ''}`);
    process.exit(1);
}
export const acorn = await need();

/** playwright-core, which drives the browser that is already on this computer; null when it cannot be had */
export async function driver() {
    try { return (await import('playwright-core')).chromium; } catch { /* left out when it was installed, or not yet */ }
    try { return (await placed('playwright-core/index.mjs')).chromium; } catch { return null; }
}
