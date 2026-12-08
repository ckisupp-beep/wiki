// Локальный просмотр вики: node src/serve.mjs
// Открывает http://127.0.0.1:8000 в браузере. Нужен только Node.js.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs');
const port = Number(process.env.PORT || 8000);
const host = '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const send = (res, status, body, type = 'text/plain; charset=utf-8') => {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
  res.end(body);
};

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, `http://${host}`).pathname);
  } catch {
    send(res, 400, 'Некорректный адрес');
    return;
  }

  if (pathname === '/') pathname = '/index.html';
  const filePath = path.normalize(path.join(root, pathname));

  if (filePath !== root && !filePath.startsWith(root + path.sep)) {
    send(res, 403, 'Доступ запрещён');
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      fs.readFile(path.join(root, '404.html'), (notFoundError, notFound) => {
        if (notFoundError) send(res, 404, 'Страница не найдена');
        else send(res, 404, notFound, MIME['.html']);
      });
      return;
    }
    send(res, 200, data, MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream');
  });
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Порт ${port} занят. Закрой другой локальный сервер и запусти снова.`);
  } else {
    console.error(error);
  }
  process.exitCode = 1;
});

server.listen(port, host, () => {
  const url = `http://${host}:${port}/`;
  console.log(`Вики открыта: ${url}`);
  console.log('Остановить — Ctrl+C.');

  const open = (command, args) => {
    if (process.env.NO_OPEN) return;
    try {
      spawn(command, args, { stdio: 'ignore', detached: true }).unref();
    } catch {
      /* откроем вручную */
    }
  };

  if (process.platform === 'win32') open('cmd', ['/c', 'start', '', url]);
  else if (process.platform === 'darwin') open('open', [url]);
  else open('xdg-open', [url]);
});
