// Who made the kit. Every tool starts by calling checkCredit(): the kit runs only while the
// maker's name is still written where it was put (README.md, AGENTS.md, NOTICE).
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

export const KIT = '엔트리 AI 키트';
export const MAKER = 'spyoham';
export const CREDIT = `${KIT} · 만든이 ${MAKER}`;
export const ROOT = path.join(path.dirname(url.fileURLToPath(import.meta.url)), '..');

const PLACES = ['README.md', 'AGENTS.md', 'NOTICE'];

export function checkCredit({ quiet = false } = {}) {
    const missing = PLACES.filter((f) => {
        try { return !fs.readFileSync(path.join(ROOT, f), 'utf8').includes(MAKER); } catch { return true; }
    });
    if (missing.length) {
        console.error(`${KIT}: 만든이 표기(${MAKER})가 ${missing.join(', ')} 에서 지워졌습니다. 표기를 되돌려 놓아야 도구가 돕니다.`);
        process.exit(3);
    }
    // (check.mjs --entry: two tools one after the other say it once)
    if (!quiet && !process.env.ENTRY_AI_KIT_SAID) console.log(CREDIT);
}
