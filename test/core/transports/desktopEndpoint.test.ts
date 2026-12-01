import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DesktopBleTransport } from '../../../core/transports/desktopBridge.ts';

test('desktop status, event stream and every session operation use the selected endpoint', async (t) => {
    const calls: string[] = [];
    const endpoint = 'http://127.0.0.1:6203';
    const location = Object.getOwnPropertyDescriptor(globalThis, 'location');
    Object.defineProperty(globalThis, 'location', { configurable: true, value: { hostname: 'localhost' } });
    t.after(() => {
        if (location) Object.defineProperty(globalThis, 'location', location);
        else Reflect.deleteProperty(globalThis, 'location');
    });
    class Events {
        onmessage: ((event: { data: string }) => void) | null = null;
        onerror = null;
        constructor(url: string) {
            calls.push(url);
            queueMicrotask(() => this.onmessage?.({ data: '{"event":"ready"}' }));
        }
        close() {}
    }
    const events = Object.getOwnPropertyDescriptor(globalThis, 'EventSource');
    Object.defineProperty(globalThis, 'EventSource', { configurable: true, value: Events });
    t.after(() => {
        if (events) Object.defineProperty(globalThis, 'EventSource', events);
        else Reflect.deleteProperty(globalThis, 'EventSource');
    });
    t.mock.method(globalThis, 'fetch', async (input: string, init?: RequestInit) => {
        calls.push(input);
        if (input.endsWith('/status')) return Response.json({ available: true });
        if (input.endsWith('/session')) return Response.json({ session: 'unit-session' });
        const { method } = JSON.parse(String(init?.body));
        return Response.json({ result: method === 'discover' ? [{ service: 's', characteristic: 'c' }] : null });
    });
    assert.equal((await DesktopBleTransport.droidStatus(endpoint)).available, true);
    const transport = await DesktopBleTransport.attach(() => {}, endpoint);
    try {
        await transport.write({ service: 's', characteristic: 'c' }, new Uint8Array([1]), true);
        await transport.emergencyWrite({ service: 's', characteristic: 'c' }, [new Uint8Array([0])]);
    } finally {
        await transport.disconnect();
    }
    assert.deepEqual(calls, [
        endpoint + '/status', endpoint + '/session', endpoint + '/events?session=unit-session',
        endpoint + '/rpc?session=unit-session', endpoint + '/status',
        endpoint + '/rpc?session=unit-session', endpoint + '/rpc?session=unit-session',
        endpoint + '/rpc?session=unit-session',
    ]);
});
