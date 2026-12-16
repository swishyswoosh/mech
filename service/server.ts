import { json, body } from './http.ts';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { serveController } from './staticController.ts';
import { performance } from 'node:perf_hooks';
import { HttpError } from './auth.ts';
import { readDroid, saveDroidPreferences } from './droidRoutes.ts';
import { keys, text, operationBody } from './validation.ts';
import { createServiceRuntime } from './serviceRuntime.ts';
import type { ServiceOptions } from './serviceRuntime.ts';
export type { ServiceOptions, Runtime } from './serviceRuntime.ts';
export function createService(options: ServiceOptions) {
  const runtime = createServiceRuntime(options);
  const {
    prefix,
    auth,
    events,
    store,
    instance,
    scoped,
    getOp,
    publicOp,
    snapshots,
    revokeToken,
    cancelOperation,
    submitOperation,
    releaseClient,
    heartbeat,
    isClosing,
  } = runtime;

  const server = createServer(async (req, res) => {
    const receivedAt = performance.now();
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    const ancestors = options.frameAncestors ?? [];
    if (ancestors.some((o) => !/^https?:\/\/[a-zA-Z0-9.:[\]-]+$/.test(o)))
      throw Error('Invalid frame ancestor');
    res.setHeader(
      'Content-Security-Policy',
      `frame-ancestors 'self' ${ancestors.join(' ')}; object-src 'none'; base-uri 'self'`,
    );
    try {
      if (isClosing()) throw new HttpError(503, 'service_stopping');
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (prefix && !(url.pathname === prefix || url.pathname.startsWith(prefix + '/')))
        throw new HttpError(404, 'not_found');
      const path = url.pathname.slice(prefix.length) || '/';
      if (path === '/health' && req.method === 'GET') {
        json(res, 200, { status: 'ok' });
        return;
      }
      if (!path.startsWith('/api/')) {
        await serveController(req, res, url, path, prefix, options);
        return;
      }
      if (path === '/api/v1/session' && req.method === 'POST') {
        const input = await body(req);
        keys(input, ['token']);
        const login = auth.login(req, text(input.token, 1024));
        json(
          res,
          200,
          { authenticated: true, csrf_token: login.csrf, principal: login.grant.id },
          {
            'Set-Cookie': auth.cookie(
              login.id,
              !!options.secureCookies,
              !!options.crossSiteCookies,
            ),
          },
        );
        return;
      }
      const mutating = !['GET', 'HEAD'].includes(req.method ?? 'GET');
      const { grant, csrf, valid } = auth.authenticate(req, mutating);
      if (path === '/api/v1/session') {
        if (req.method === 'GET') {
          json(res, 200, { authenticated: true, csrf_token: csrf, principal: grant.id });
          return;
        }
        if (req.method === 'DELETE') {
          auth.logout(req);
          events.prune();
          json(
            res,
            200,
            { authenticated: false },
            { 'Set-Cookie': auth.cookie('', !!options.secureCookies, !!options.crossSiteCookies) },
          );
          return;
        }
      }
      const revoke = path.match(/^\/api\/v1\/admin\/tokens\/([^/]+)\/revoke$/);
      if (revoke && req.method === 'POST') {
        auth.require(grant, 'admin');
        const id = decodeURIComponent(revoke[1]);
        revokeToken(id);
        json(res, 200, { revoked: true });
        return;
      }
      if (req.method === 'GET') {
        if (path === '/api/v1') {
          auth.require(grant, 'read');
          json(res, 200, {
            api_version: '1',
            instance_id: instance,
            features: ['catalogs', 'operations', 'events', 'preferences', 'remote-ui'],
            motion: false,
          });
          return;
        }
        if (path === '/api/v1/droids') {
          auth.require(grant, 'read');
          json(res, 200, {
            items: snapshots(grant),
          });
          return;
        }
        if (path === '/api/v1/events') {
          auth.require(grant, 'read');
          events.attach(
            res,
            (id) => valid() && (!id || auth.allowed(grant, id)),
            req.headers['last-event-id'] as string | undefined,
            snapshots(grant),
          );
          return;
        }
      }
      const operation = path.match(/^\/api\/v1\/operations\/([^/]+)(\/cancel)?$/);
      if (operation) {
        const op = getOp(decodeURIComponent(operation[1]));
        if (!op) throw new HttpError(404, 'not_found');
        scoped(grant, op.droid_id, operation[2] ? 'stop' : 'read');
        if (req.method === 'GET' && !operation[2]) {
          json(res, 200, publicOp(op));
          return;
        }
        if (req.method === 'POST' && operation[2]) {
          const key = text(req.headers['idempotency-key']);
          const canceled = await cancelOperation(op, grant, key);
          json(res, 202, canceled);
          return;
        }
      }
      if (['/api/v1/ui/heartbeat', '/api/v1/ui/release'].includes(path) && req.method === 'POST') {
        const input = await body(req);
        keys(input, ['client_id', 'droid_id', 'visible']);
        const id = text(input.droid_id);
        const client = text(input.client_id);
        scoped(grant, id, 'stop');
        if (path.endsWith('release') || input.visible === false) {
          await releaseClient(grant, id, client);
          json(res, 200, { released: true });
          return;
        }
        if (input.visible !== true) throw new HttpError(400, 'visibility_required');
        heartbeat(grant, id, client, valid);
        json(res, 200, { lease_ms: 3500, motion: false });
        return;
      }
      const match = path.match(/^\/api\/v1\/droids\/([^/]+)(?:\/(.*))?$/);
      if (!match) throw new HttpError(404, 'not_found');
      const id = decodeURIComponent(match[1]);
      const suffix = match[2] ?? '';
      let scope: string | null = 'operate';
      if (req.method === 'GET') scope = 'read';
      else if (suffix === 'operations') scope = null;
      const d = scoped(grant, id, scope);
      if (req.method === 'GET' && readDroid(res, url, id, suffix, d, runtime)) return;
      if (suffix === 'preferences' && req.method === 'PUT') {
        await saveDroidPreferences(req, res, id, runtime);
        return;
      }
      if (suffix === 'operations' && req.method === 'POST') {
        const input = operationBody(await body(req));
        const scope =
          input.action === 'activity.stop'
            ? 'stop'
            : input.action.startsWith('connection.')
              ? 'power'
              : 'operate';
        auth.require(grant, scope, id);
        auth.require(grant, 'stop', id);
        const key = text(req.headers['idempotency-key']);
        const accepted = submitOperation(id, input, grant, key, receivedAt);
        json(res, 202, accepted.operation, {
          Location: accepted.location,
        });
        return;
      }
      throw new HttpError(405, 'method_not_allowed');
    } catch (error) {
      if (res.headersSent) {
        res.end();
        return;
      }
      const e =
        error instanceof HttpError
          ? error
          : new HttpError(
              (error as NodeJS.ErrnoException)?.code === 'ENOENT' ? 404 : 500,
              'request_failed',
            );
      json(res, e.status, {
        error: { code: e.code, message: e.message, retryable: false },
        request_id: randomUUID(),
      });
    }
  });
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  return {
    server,
    store,
    instanceId: instance,
    async close() {
      await runtime.close();
      server.closeAllConnections();
      if (server.listening) await new Promise<void>((r) => server.close(() => r()));
      store.close();
    },
  };
}
