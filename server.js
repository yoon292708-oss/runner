/**
 * BEAT BOX 로컬 개발/플레이 서버 (외부 패키지 불필요, ES Modules 정상 로드용).
 * 127.0.0.1 전용으로 바인딩하며 경로 이탈(traversal)을 차단한다.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname);
const PORT = Number(process.env.PORT || 3717);
const HOST = '127.0.0.1';
const URL = `http://${HOST}:${PORT}`;
const SHOULD_OPEN = process.argv.includes('--open');

function openBrowser() {
  if (!SHOULD_OPEN || process.platform !== 'win32') return;
  try {
    const child = spawn('cmd.exe', ['/c', 'start', '', URL], {
      detached: true,
      stdio: 'ignore',
    });
    child.unref();
  } catch {
    // 수동 접속 안내로 대체
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.md': 'text/markdown; charset=utf-8',
};

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  const targetRel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const fullPath = path.resolve(ROOT, targetRel);

  // 루트 외부 접근 차단
  if (!fullPath.startsWith(ROOT + path.sep) && fullPath !== ROOT) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  fs.stat(fullPath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    fs.createReadStream(fullPath).pipe(res);
  });
});

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    console.log(`BEAT BOX server already running at ${URL}`);
    openBrowser();
    process.exit(0);
  }
  console.error(err);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`BEAT BOX server running at ${URL}`);
  openBrowser();
});
