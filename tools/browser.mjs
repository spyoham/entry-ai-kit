// The browser that is already on this computer (Chrome, Edge), without a window.
// Part of the Entry AI kit. Made by spyoham.

/** -> { browser } or { why } (what to tell the person) */
export async function openBrowser(args = []) {
    let chromium;
    try { ({ chromium } = await import('playwright-core')); } catch { return { why: 'playwright-core 가 없습니다 (npm install 을 다시 합니다)' }; }
    for (const channel of ['chrome', 'msedge', 'chromium']) {
        try { return { browser: await chromium.launch({ channel, headless: true, args: ['--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required',
            // a page that is not seen would be slowed down (and put on the slow cores of the processor)
            '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-features=UseEcoQoSForBackgroundProcess', ...args] }) }; } catch { /* the next one */ }
    }
    return { why: 'Chrome 이나 Edge 를 찾지 못했습니다' };
}
