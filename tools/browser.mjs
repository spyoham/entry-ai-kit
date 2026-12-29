// The browser that is already on this computer (Chrome, Edge), without a window.
// Part of the Entry AI kit. Made by spyoham.

let kept = null;        // one browser does for all that a tool does

/** -> { browser } or { why } (what to tell the person). Give it back with letGo() */
export async function openBrowser(args = []) {
    if (!args.length && kept?.isConnected()) return { browser: kept };
    let chromium;
    try { ({ chromium } = await import('playwright-core')); } catch { return { why: 'playwright-core 가 없습니다 (npm install 을 다시 합니다)' }; }
    for (const channel of ['chrome', 'msedge', 'chromium']) {
        try {
            const browser = await chromium.launch({ channel, headless: true, args: ['--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required',
            // a page that is not seen would be slowed down (and put on the slow cores of the processor)
            '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-features=UseEcoQoSForBackgroundProcess', ...args] });
            if (!args.length) kept = browser;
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
