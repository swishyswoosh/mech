import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ServiceOptions } from './serviceRuntime.ts';
import { HttpError } from './auth.ts';
export async function serveController(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  path: string,
  prefix: string,
  options: ServiceOptions,
) {
  if (prefix && url.pathname === prefix) {
    res.writeHead(308, { Location: prefix + '/' });
    res.end();
    return;
  }
  if (req.method !== 'GET' || !options.staticDirectory) throw new HttpError(404, 'not_found');
  const root = resolve(options.staticDirectory);
  let file = resolve(root, '.' + decodeURIComponent(path));
  if (file !== root && !file.startsWith(root + sep)) throw new HttpError(404, 'not_found');
  if (path === '/' || path === '/index.html') file = resolve(root, 'index.html');
  const info = await stat(file);
  if (!info.isFile()) throw new HttpError(404, 'not_found');
  let data = await readFile(file);
  if (extname(file) === '.html')
    data = Buffer.from(
      data.toString().replace('<head>', '<head><meta name="mech-session" content="remote">'),
    );
  const mime: Record<string, string> = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.woff2': 'font/woff2',
  };
  res.writeHead(200, {
    'Content-Type': mime[extname(file)] ?? 'application/octet-stream',
    'Cache-Control': file.endsWith('.html') ? 'no-store' : 'public,max-age=3600',
  });
  res.end(data);
  return;
}
