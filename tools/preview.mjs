// Shows a work in the browser: builds it on every page load and runs it in the kit's own runner.
//   node tools/preview.mjs works/<name> [--port 3210]
// Part of the Entry AI kit. Made by spyoham.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import url from 'node:url';
import { buildWork, BuildError, workDir } from './build.mjs';
import { checkCredit, ROOT } from './credit.mjs';
import { letGo } from './browser.mjs';

const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png' };

/** Serves tools/ (the page and the runner) and builds works on request; files: { '/path': file } besides. Listens on this computer only. */
export function serve(port = 0, files = {}, { alone = false } = {}) {
    const server = http.createServer(async (req, res) => {
        const u = new URL(req.url, 'http://x');
        try {
            if (u.pathname === '/ent') {
                try {
                    const r = await buildWork(path.join(ROOT, 'works', path.basename(u.searchParams.get('work') ?? '')));
                    if (alone) letGo();         // (a tool that shows the work closes the browser itself)
                    res.writeHead(200, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' });
                    res.end(fs.readFileSync(r.file));
                } catch (e) {
                    res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
                    res.end(e instanceof BuildError ? '빌드 실패: ' + e.message : String(e.stack || e));
                }
                return;
            }
            if (Object.hasOwn(files, u.pathname)) {
                res.writeHead(200, { 'content-type': TYPES[path.extname(files[u.pathname])] ?? 'application/octet-stream', 'cache-control': 'no-store' });
                res.end(fs.readFileSync(files[u.pathname]));
                return;
            }
            const rel = decodeURIComponent(u.pathname === '/' ? '/preview.html' : u.pathname);
            const file = path.join(ROOT, 'tools', rel);
            if (!file.startsWith(path.join(ROOT, 'tools')) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end('not found'); return; }
            res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
            res.end(fs.readFileSync(file));
        } catch (e) { res.writeHead(500); res.end(String(e)); }
    });
    return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({ server, port: server.address().port, base: `http://127.0.0.1:${server.address().port}` })));
}

if (process.argv[1] && import.meta.url === url.pathToFileURL(path.resolve(process.argv[1])).href) {
    checkCredit();
    const args = process.argv.slice(2);
    const pi = args.indexOf('--port');
    const target = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--port');
    let name = '';
    try { if (target) name = path.basename(workDir(target)); } catch (e) { console.error(e.message); process.exit(1); }
    const { base } = await serve(pi >= 0 ? Number(args[pi + 1]) : 3210, {}, { alone: true });
    console.log(`미리보기: ${base}/${name ? '?work=' + encodeURIComponent(name) : ''}`);
    console.log('브라우저에서 위 주소를 엽니다. 소스를 고친 뒤 새로 고치면 다시 빌드합니다. 끝내려면 Ctrl+C.');
}
