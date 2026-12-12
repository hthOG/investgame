import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { handleClassroomRequest } from './worker/classroom.js';
import { localDatabase } from './scripts/local-database.mjs';
const root = path.resolve(fileURLToPath(new URL('./dist/', import.meta.url)));
await mkdir(new URL('./.openai/', import.meta.url), { recursive: true });
const database = localDatabase(
  fileURLToPath(new URL('./.openai/classroom-local.sqlite', import.meta.url)),
);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
};
const { values } = parseArgs({
  options: { port: { type: 'string' }, host: { type: 'string' }, strictPort: { type: 'boolean' } },
});
const port = Number(values.port || process.env.PORT || 4173);
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`),
      pathname = decodeURIComponent(url.pathname);
    // Loopback identity simulation; production uses only Sites identity headers.
    let identity = req.headers.cookie?.match(/(?:^|; )fx_local_identity=([a-f0-9-]{36})/)?.[1];
    if (!identity) {
      identity = crypto.randomUUID();
      res.setHeader('Set-Cookie', `fx_local_identity=${identity}; Path=/; HttpOnly; SameSite=Lax`);
    }
    if (pathname.startsWith('/api/')) {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 4096) {
          res.writeHead(413).end('Request too large');
          return;
        }
        chunks.push(chunk);
      }
      const headers = new Headers(req.headers);
      headers.set('oai-authenticated-user-id', `local-${identity}`);
      const response = await handleClassroomRequest(
        new Request(url, {
          method: req.method,
          headers,
          ...(!['GET', 'HEAD'].includes(req.method) ? { body: Buffer.concat(chunks) } : {}),
        }),
        database,
      );
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
      return;
    }
    const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + path.sep) || /[\\/]server[\\/]|[\\/]\.openai[\\/]/.test(file)) {
      res.writeHead(403).end('Forbidden');
      return;
    }
    const data = await readFile(file);
    res.writeHead(200, {
      'Content-Type': types[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(data);
  } catch {
    res.writeHead(404).end('Not found');
  }
});
server.listen(port, '127.0.0.1', () => console.log(`Local: http://127.0.0.1:${port}`));
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () =>
    server.close(() => {
      database.close();
      process.exit(0);
    }),
  );
