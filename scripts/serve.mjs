import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';

const root = new URL('../web/', import.meta.url);
const assets = {
  'index.html': 'text/html; charset=utf-8',
  'style.css': 'text/css; charset=utf-8',
  'app.mjs': 'text/javascript; charset=utf-8',
  'data.mjs': 'text/javascript; charset=utf-8',
  'input.mjs': 'text/javascript; charset=utf-8',
  'emblems.mjs': 'text/javascript; charset=utf-8',
  'solver.mjs': 'text/javascript; charset=utf-8',
  'worker.mjs': 'text/javascript; charset=utf-8',
};
const port = process.argv[2] ? Number(process.argv[2]) : 41623;

createServer(async (request, response) => {
  const path = new URL(request.url, 'http://127.0.0.1').pathname.slice(1) || 'index.html';
  if (!Object.hasOwn(assets, path)) return response.writeHead(404).end();
  const file = new URL(path, root);
  try {
    const details = await stat(file);
    response.writeHead(200, { 'Content-Type': assets[path], 'Content-Length': details.size, 'Cache-Control': 'no-store' });
    if (request.method === 'HEAD') response.end();
    else createReadStream(file).pipe(response);
  } catch {
    response.writeHead(404).end();
  }
}).listen(port, '127.0.0.1', function () {
  console.log(`http://127.0.0.1:${this.address().port}/`);
});
