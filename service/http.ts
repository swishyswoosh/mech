import type { IncomingMessage, ServerResponse } from 'node:http';
import { HttpError } from './auth.ts';
import { object } from './validation.ts';
export function json(
  res: ServerResponse,
  status: number,
  data: unknown,
  headers: Record<string, string> = {},
) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(JSON.stringify(data));
}
export async function body(req: IncomingMessage) {
  const parts: Buffer[] = [];
  let size = 0;
  if (!req.headers['content-type']?.startsWith('application/json'))
    throw new HttpError(415, 'json_required');
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 262144) throw new HttpError(413, 'body_too_large');
    parts.push(Buffer.from(chunk));
  }
  try {
    return object(JSON.parse(Buffer.concat(parts).toString('utf8')));
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, 'invalid_json');
  }
}
