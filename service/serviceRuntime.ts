import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { OperationStore } from './store.ts';
import type { Operation, OperationState } from './store.ts';
import { Authentication, HttpError } from './auth.ts';
import type { TokenGrant } from './auth.ts';
import { ServiceEvents } from './events.ts';
import { operationBody } from './validation.ts';
import type { SessionSnapshot } from '../app/session/types.ts';
export interface Runtime {
  snapshot(): SessionSnapshot;
  subscribe(fn: (snapshot: SessionSnapshot) => void): () => void;
  catalogs(kind: string): {
    items: unknown[];
  };
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  stop(): Promise<void>;
  execute(
    action: string,
    parameters: Record<string, unknown>,
  ): Promise<{
    state: OperationState;
    confirmation: string;
    evidence?: unknown;
  }>;
  prepare?(
    action: string,
    parameters: Record<string, unknown>,
  ): {
    parameters: Record<string, unknown>;
    execute: () => Promise<{
      state: OperationState;
      confirmation: string;
      evidence?: unknown;
    }>;
  };
  busy(): boolean;
  dispose(): Promise<void>;
}
export type ServiceOptions = {
  database: string;
  tokens: TokenGrant[];
  droids: {
    id: string;
    name: string;
    runtime: Runtime;
    automationWake?: boolean;
  }[];
  origins: string[];
  prefix?: string;
  frameAncestors?: string[];
  secureCookies?: boolean;
  crossSiteCookies?: boolean;
  staticDirectory?: string;
  store?: OperationStore;
};
export function createServiceRuntime(options: ServiceOptions) {
  const prefix = (options.prefix ?? '').replace(/\/$/, '');
  if (prefix && !/^\/[a-zA-Z0-9/_-]+$/.test(prefix)) throw Error('Invalid ingress prefix');
  const auth = new Authentication(options.tokens, options.origins, prefix);
  const store = options.store ?? new OperationStore(options.database);
  const events = new ServiceEvents();
  const instance = store.instanceId();
  if (options.crossSiteCookies && !options.secureCookies)
    throw Error('Cross-site cookies require HTTPS secureCookies');
  for (const id of store.revokedTokens())
    for (const token of options.tokens) if (token.id === id) token.revoked = true;
  const droids = new Map(options.droids.map((d) => [d.id, d]));
  if (droids.size !== options.droids.length) throw Error('Duplicate enrolled droid ID');
  const revisions = new Map<string, number>();
  const observed = new Map<string, string>();
  const powerTransitions = new Set<string>();
  const generations = new Map<string, number>();
  const pending = new Map<string, string>();
  const sources = new Map<string, string>();
  const stopWork = new Map<string, Promise<void>>();
  const memoryOps = new Map<string, Operation>();
  const workers = new Set<Promise<void>>();
  const clients = new Map<
    string,
    {
      principal: TokenGrant;
      droid: string;
      expires: number;
      valid: () => boolean;
    }
  >();
  let closing = false;
  function friendlyName(id: string, fallback: string) {
    try {
      return (
        store.preferences(id).values[`droidName.v1.${encodeURIComponent(id)}`]?.trim() || fallback
      );
    } catch {
      return fallback;
    }
  }
  function snapshot(id: string) {
    const d = droids.get(id)!;
    const session = d.runtime.snapshot();
    const state = session.state;
    const connected = [
      'ready',
      'paused',
      'failed',
      'sleep-requested',
      'checking-compatibility',
    ].includes(session.connection.state);
    return {
      droid_id: id,
      name: friendlyName(id, session.connection.droidName || d.name),
      connection: connected
        ? 'connected'
        : ['scanning', 'connecting', 'discovering', 'initializing', 'awaiting-restart'].includes(
              session.connection.state,
            )
          ? 'connecting'
          : 'disconnected',
      power: powerState(state, connected),
      control: controlState(
        state,
        () => stopWork.has(id) || powerTransitions.has(id),
        () => pending.has(id) || d.runtime.busy(),
      ),
      battery_voltage: connected
        ? (session.cockpitReadings?.['battery.volts']?.value ?? null)
        : null,
      revision: revisions.get(id) ?? 0,
      observed_at: observed.get(id) ?? null,
      session,
    };
  }
  const unsub = options.droids.map((d) =>
    d.runtime.subscribe(() => {
      revisions.set(d.id, (revisions.get(d.id) ?? 0) + 1);
      observed.set(d.id, new Date().toISOString());
      events.emit('snapshot', snapshot(d.id), d.id);
    }),
  );
  function update(id: string, patch: Record<string, unknown>) {
    let op: Operation;
    try {
      op = store.update(id, patch);
    } catch {
      const prior = memoryOps.get(id);
      if (!prior) throw new HttpError(503, 'persistence_unavailable');
      op = {
        ...prior,
        ...patch,
        revision: prior.revision + 1,
        durability: 'unavailable',
      };
    }
    memoryOps.set(id, op);
    events.emit('operation.updated', publicOp(op), op.droid_id);
    return op;
  }
  function publicOp(op: Operation) {
    const { principal, ...data } = op;
    return data;
  }
  function getOp(id: string) {
    const memory = memoryOps.get(id);
    try {
      const saved = store.get(id);
      return memory && (!saved || memory.revision > saved.revision) ? memory : saved;
    } catch {
      return memory;
    }
  }
  function stop(id: string) {
    const existing = stopWork.get(id);
    if (existing) return existing;
    generations.set(id, (generations.get(id) ?? 0) + 1);
    const d = droids.get(id)!;
    const run = Promise.resolve().then(async () => {
      if (['connected', 'connecting'].includes(snapshot(id).connection) || pending.has(id))
        await d.runtime.stop();
      sources.delete(id);
    });
    stopWork.set(id, run);
    void run.then(
      () => {
        stopWork.delete(id);
        events.emit('snapshot', snapshot(id), id);
      },
      () => {
        stopWork.delete(id);
        events.emit('snapshot', snapshot(id), id);
      },
    );
    return run;
  }
  const buckets = new Map<
    string,
    {
      tokens: number;
      at: number;
    }
  >();
  function take(grant: TokenGrant, id: string) {
    const now = performance.now();
    const key = grant.id + ':' + id;
    const b = buckets.get(key) ?? { tokens: 20, at: now };
    b.tokens = Math.min(20, b.tokens + (now - b.at) / 100);
    b.at = now;
    if (b.tokens < 1) {
      buckets.set(key, b);
      return false;
    }
    b.tokens--;
    buckets.set(key, b);
    return true;
  }
  const timer = setInterval(() => {
    for (const [key, c] of clients)
      if (c.expires < Date.now() || !c.valid()) {
        clients.delete(key);
        void stop(c.droid).catch(() => {});
      }
  }, 500);
  timer.unref();
  function scoped(grant: TokenGrant, id: string, scope: string | null = 'read') {
    if (scope) auth.require(grant, scope, id);
    else if (!auth.allowed(grant, id)) throw new HttpError(404, 'not_found');
    const d = droids.get(id);
    if (!d) throw new HttpError(404, 'not_found');
    return d;
  }
  async function run(
    op: Operation,
    request: ReturnType<typeof operationBody>,
    grant: TokenGrant,
    started: number,
    generation: number,
    prepared?: ReturnType<NonNullable<Runtime['prepare']>>,
  ) {
    const id = op.droid_id;
    const d = droids.get(id)!;
    const { action, parameters, policy } = request;
    const check = () => {
      if (closing || grant.revoked || generation !== (generations.get(id) ?? 0))
        throw new HttpError(409, 'interrupted');
      if (performance.now() - started >= policy.expires_in_ms) throw new HttpError(409, 'expired');
    };
    try {
      if (action === 'activity.stop') {
        await stop(id);
        update(op.operation_id, {
          state: 'completed',
          confirmation: snapshot(id).connection === 'connected' ? 'ack' : 'none',
        });
        return;
      }
      check();
      if (action !== 'connection.disconnect' && powerTransitions.has(id))
        throw new HttpError(409, 'power_transition_busy');
      if (action === 'connection.disconnect') {
        if (powerTransitions.has(id)) throw new HttpError(409, 'power_transition_busy');
        powerTransitions.add(id);
        generations.set(id, (generations.get(id) ?? 0) + 1);
        try {
          if (snapshot(id).connection === 'connected') {
            await d.runtime.disconnect();
            update(op.operation_id, { state: 'completed', confirmation: 'notification' });
          } else {
            if (snapshot(id).connection === 'connecting' || pending.has(id)) await stop(id);
            update(op.operation_id, { state: 'completed', confirmation: 'none' });
          }
        } finally {
          powerTransitions.delete(id);
        }
        return;
      }
      if (snapshot(id).control === 'failed') throw new HttpError(409, 'safety_failed');
      if (action === 'connection.connect') {
        if (snapshot(id).connection !== 'connected') await d.runtime.connect();
        check();
        update(op.operation_id, { state: 'completed', confirmation: 'ack' });
        return;
      }
      if (snapshot(id).connection !== 'connected') {
        if (policy.if_unavailable === 'skip') {
          update(op.operation_id, { state: 'skipped', reason: 'unavailable' });
          return;
        }
        if (policy.if_unavailable !== 'connect') throw new HttpError(503, 'connection_unavailable');
        if (!d.automationWake) throw new HttpError(403, 'automation_wake_disabled');
        auth.require(grant, 'power', id);
        await d.runtime.connect();
        check();
      }
      if (d.runtime.busy()) {
        if (policy.if_busy === 'skip') {
          update(op.operation_id, { state: 'skipped', reason: 'busy' });
          return;
        }
        if (policy.if_busy !== 'replace') throw new HttpError(409, 'resource_busy');
        await stop(id);
        generation = generations.get(id) ?? 0;
        check();
      }
      if (
        policy.cooldown_ms &&
        !store.claimCooldown(`${grant.id}:${id}:${policy.cooldown_key}`, policy.cooldown_ms)
      ) {
        update(op.operation_id, { state: 'skipped', reason: 'cooldown' });
        return;
      }
      check();
      sources.set(id, op.operation_id);
      update(op.operation_id, { state: 'running' });
      const result = await (prepared ? prepared.execute() : d.runtime.execute(action, parameters));
      if (generation !== (generations.get(id) ?? 0)) {
        update(op.operation_id, {
          state: 'interrupted',
          outcome_uncertain: true,
          confirmation: result.confirmation,
        });
        return;
      }
      update(op.operation_id, result);
    } catch (error) {
      const code = error instanceof HttpError ? error.code : 'execution_failed';
      update(op.operation_id, {
        state: code === 'expired' ? 'expired' : code === 'interrupted' ? 'interrupted' : 'failed',
        reason: code,
        outcome_uncertain: !(error instanceof HttpError),
      });
    } finally {
      if (pending.get(id) === op.operation_id) pending.delete(id);
      events.emit('snapshot', snapshot(id), id);
    }
  }
  async function cancelOperation(op: Operation, grant: TokenGrant, key: string) {
    let accepted;
    try {
      accepted = store.accept(grant.id, key, op.droid_id, {
        action: 'activity.stop',
        cancels_operation_id: op.operation_id,
      });
    } catch (e) {
      if (String(e).includes('idempotency conflict'))
        throw new HttpError(409, 'idempotency_conflict');
      const now = new Date().toISOString();
      accepted = {
        created: true,
        operation: {
          operation_id: randomUUID(),
          droid_id: op.droid_id,
          action: 'activity.stop',
          state: 'accepted',
          confirmation: 'none',
          revision: 1,
          created_at: now,
          updated_at: now,
          principal: grant.id,
          durability: 'unavailable',
        } as Operation,
      };
    }
    memoryOps.set(accepted.operation.operation_id, accepted.operation);
    if (accepted.created) {
      update(accepted.operation.operation_id, { cancels_operation_id: op.operation_id });
      const owns =
        sources.get(op.droid_id) === op.operation_id ||
        pending.get(op.droid_id) === op.operation_id;
      try {
        if (owns) await stop(op.droid_id);
        update(accepted.operation.operation_id, {
          state: 'completed',
          confirmation: owns ? 'ack' : 'none',
        });
      } catch {
        update(accepted.operation.operation_id, {
          state: 'failed',
          reason: 'safety_failed',
          outcome_uncertain: true,
        });
      }
    }
    return publicOp(getOp(accepted.operation.operation_id)!);
  }
  function submitOperation(
    id: string,
    input: ReturnType<typeof operationBody>,
    grant: TokenGrant,
    key: string,
    receivedAt: number,
  ) {
    const d = droids.get(id)!;
    const start = receivedAt;
    let accepted;
    let prepared: ReturnType<NonNullable<Runtime['prepare']>> | undefined;
    try {
      accepted = store.accept(grant.id, key, id, input, () => {
        if (
          !input.action.startsWith('connection.') &&
          input.action !== 'activity.stop' &&
          d.runtime.prepare
        ) {
          try {
            prepared = d.runtime.prepare(input.action, input.parameters);
          } catch {
            throw new HttpError(422, 'unsupported_action_or_parameters');
          }
        }
        return {
          parameters: prepared?.parameters ?? input.parameters,
          policy: input.policy,
          catalog_revision: store.preferences(id).revision,
        };
      });
    } catch (e) {
      if (e instanceof HttpError) throw e;
      if (String(e).includes('idempotency conflict'))
        throw new HttpError(409, 'idempotency_conflict');
      if (input.action !== 'activity.stop') throw new HttpError(503, 'persistence_unavailable');
      const now = new Date().toISOString();
      accepted = {
        created: true,
        operation: {
          operation_id: randomUUID(),
          droid_id: id,
          action: input.action,
          state: 'accepted',
          confirmation: 'none',
          revision: 1,
          created_at: now,
          updated_at: now,
          principal: grant.id,
          durability: 'unavailable',
        } as Operation,
      };
    }
    memoryOps.set(accepted.operation.operation_id, accepted.operation);
    if (memoryOps.size > 1000) memoryOps.delete(memoryOps.keys().next().value!);
    const rateLimited =
      accepted.created &&
      !['activity.stop', 'connection.disconnect'].includes(input.action) &&
      !take(grant, id);
    if (rateLimited) {
      update(accepted.operation.operation_id, { state: 'failed', reason: 'rate_limited' });
      throw new HttpError(429, 'rate_limited');
    }
    if (accepted.created) {
      const priority = ['activity.stop', 'connection.disconnect'].includes(input.action);
      const wasPending = pending.has(id);
      const pendingOperationBlocksRequest =
        wasPending && !priority && input.policy.if_busy !== 'replace';
      if (pendingOperationBlocksRequest) {
        update(accepted.operation.operation_id, {
          state: input.policy.if_busy === 'error' ? 'failed' : 'skipped',
          reason: 'busy',
        });
      } else {
        if (!priority) pending.set(id, accepted.operation.operation_id);
        const task = (async () => {
          const replacesPendingOperation = wasPending && !priority;
          if (replacesPendingOperation) {
            try {
              await stop(id);
            } catch {
              update(accepted.operation.operation_id, {
                state: 'failed',
                reason: 'safety_failed',
              });
              if (pending.get(id) === accepted.operation.operation_id) pending.delete(id);
              return;
            }
          }
          await run(accepted.operation, input, grant, start, generations.get(id) ?? 0, prepared);
        })();
        workers.add(task);
        void task.catch(() => {}).finally(() => workers.delete(task));
      }
    }
    return {
      operation: publicOp(getOp(accepted.operation.operation_id) ?? accepted.operation),
      location: `${prefix}/api/v1/operations/${accepted.operation.operation_id}`,
    };
  }
  function revokeToken(id: string) {
    const target = options.tokens.find((token) => token.id === id);
    if (!target) throw new HttpError(404, 'not_found');
    store.revokeToken(id);
    target.revoked = true;
    events.prune();
    for (const [droid, operationId] of new Map([...sources, ...pending]))
      if (getOp(operationId)?.principal === id) void stop(droid).catch(() => {});
  }
  async function releaseClient(grant: TokenGrant, id: string, client: string) {
    clients.delete(`${grant.id}:${id}:${client}`);
    try {
      await stop(id);
    } catch {
      throw new HttpError(409, 'safety_failed');
    }
  }
  function heartbeat(grant: TokenGrant, id: string, client: string, valid: () => boolean) {
    const key = `${grant.id}:${id}:${client}`;
    if (clients.size >= 1000 && !clients.has(key)) throw new HttpError(429, 'client_limit');
    clients.set(key, { principal: grant, droid: id, expires: Date.now() + 3500, valid });
  }
  async function close() {
    closing = true;
    clearInterval(timer);
    events.close();
    for (const unsubscribe of unsub) unsubscribe();
    await Promise.allSettled([...droids.keys()].map(stop));
    await Promise.allSettled([...workers]);
    await Promise.allSettled(options.droids.map((d) => d.runtime.dispose()));
  }
  return {
    prefix,
    auth,
    events,
    store,
    instance,
    snapshot,
    scoped,
    getOp,
    publicOp,
    snapshots: (grant: TokenGrant) =>
      [...droids.keys()].filter((id) => auth.allowed(grant, id)).map(snapshot),
    revokeToken,
    cancelOperation,
    submitOperation,
    releaseClient,
    heartbeat,
    close,
    isClosing: () => closing,
  };
}
export type ServiceRuntime = ReturnType<typeof createServiceRuntime>;

function powerState(state: SessionSnapshot['state'], connected: boolean) {
  if (state === 'sleeping') return 'asleep';
  if (state === 'sleep-requested') return 'sleep_requested';
  return connected ? 'awake' : 'unknown';
}
function controlState(
  state: SessionSnapshot['state'],
  stopping: () => boolean,
  busy: () => boolean,
) {
  if (state === 'failed') return 'failed';
  if (stopping()) return 'stopping';
  if (busy()) return 'busy';
  return 'ready';
}
