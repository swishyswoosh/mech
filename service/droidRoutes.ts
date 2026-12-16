import type { IncomingMessage, ServerResponse } from 'node:http';
import { body, json } from './http.ts';
import { HttpError } from './auth.ts';
import { object, keys } from './validation.ts';
import { privateRuntimeKey } from './preferences.ts';
import type { ServiceRuntime, ServiceOptions } from './serviceRuntime.ts';
export function readDroid(
  res: ServerResponse,
  url: URL,
  id: string,
  suffix: string,
  d: ServiceOptions['droids'][number],
  runtime: ServiceRuntime,
) {
  const { store, snapshot } = runtime;
  if (!suffix) {
    json(res, 200, snapshot(id));
    return true;
  }
  if (suffix === 'capabilities') {
    json(res, 200, {
      motion: {
        available: false,
        reason: 'Remote transport motion safety has not been validated',
      },
      sounds: true,
      lights: true,
      raw_commands: false,
      firmware: false,
    });
    return true;
  }
  if (suffix === 'preferences') {
    json(res, 200, store.preferences(id));
    return true;
  }
  if (suffix.startsWith('catalogs/')) {
    const kind = suffix.slice(9);
    if (!['sounds', 'animations', 'light_presets', 'protocols', 'paths'].includes(kind))
      throw new HttpError(404, 'not_found');
    const all = d.runtime.catalogs(kind).items;
    const revision = store.preferences(id).revision;
    const offset = Number(url.searchParams.get('cursor') ?? 0);
    const limit = Number(url.searchParams.get('limit') ?? 1000);
    if (
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 1000
    )
      throw new HttpError(400, 'invalid_page');
    json(
      res,
      200,
      {
        items: all.slice(offset, offset + limit),
        revision,
        next_cursor: offset + limit < all.length ? String(offset + limit) : null,
      },
      { ETag: `"catalog-${revision}"` },
    );
    return true;
  }
  return false;
}
export async function saveDroidPreferences(
  req: IncomingMessage,
  res: ServerResponse,
  id: string,
  runtime: ServiceRuntime,
) {
  const { store, events } = runtime;
  const input = await body(req);
  keys(input, ['revision', 'values']);
  const values = object(input.values);
  if (
    typeof input.revision !== 'number' ||
    !Number.isSafeInteger(input.revision) ||
    input.revision < 0 ||
    Object.keys(values).length > 256 ||
    Object.entries(values).some(
      ([k, v]) =>
        k.length > 128 ||
        privateRuntimeKey(k) ||
        typeof v !== 'string' ||
        ['__proto__', 'constructor', 'prototype'].includes(k),
    )
  )
    throw new HttpError(400, 'invalid_preferences');
  let saved;
  try {
    saved = store.savePreferences(id, input.revision, values as Record<string, string>);
  } catch (e) {
    if (String(e).includes('revision')) throw new HttpError(409, 'revision_conflict');
    throw new HttpError(503, 'persistence_unavailable');
  }
  events.emit('catalog.changed', { revision: saved.revision }, id);
  json(res, 200, saved);
  return;
}
