// The browser that is already on this computer (Chrome, Edge), without a window.
// Part of the Entry AI kit. Made by spyoham.
import { driver } from './need.mjs';

let kept = null;        // one browser does for all that a tool does

/** -> { browser } or { why } (what to tell the person). Give it back with letGo(). shown: with a window, for the person */
export async function openBrowser(args = [], shown = false) {
    if (!args.length && !shown && kept?.isConnected()) return { browser: kept };
    const chromium = await driver();
    if (!chromium) return { why: 'playwright-core 가 없습니다 (이 폴더에서 npm install 을 다시 합니다)' };
    for (const channel of ['chrome', 'msedge', 'chromium']) {
        try {
            const browser = await chromium.launch({ channel, headless: !shown, args: ['--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required',
            // a page that is not seen would be slowed down (and put on the slow cores of the processor)
            '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-features=UseEcoQoSForBackgroundProcess', ...args] });
            if (!args.length && !shown) kept = browser;
            return { browser };
        } catch { /* the next one */ }
    }
    return { why: 'Chrome 이나 Edge 를 찾지 못했습니다 (설치하거나 npx playwright-core install chromium)' };
}

/** Closes the browser at the end of a tool. On a busy computer that can take a minute: it is not waited for (what is left ends with the tool) */
export async function letGo(browser = kept) {
    if (browser) await Promise.race([browser.close().catch(() => {}), new Promise((r) => { setTimeout(r, 1000); })]);
    if (browser === kept) kept = null;
}
