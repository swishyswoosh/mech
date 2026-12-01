import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readControllerConfig } from '../../web/localConfig.ts';

test('controller configuration shares ports and exact origins between web and bridge', () => {
    const dir = mkdtempSync(join(tmpdir(), 'mech-config-'));
    const file = join(dir, '.env.local');
    try {
        const defaults = readControllerConfig(file, {});
        assert.equal(defaults.webPort, 5173);
        assert.equal(defaults.previewPort, 5174);
        assert.equal(defaults.bridgeEndpoint, 'http://127.0.0.1:5180');
        writeFileSync(file, 'MECH_WEB_PORT=6201\nMECH_PREVIEW_PORT=6202\nMECH_BRIDGE_PORT="6203"\n');
        const custom = readControllerConfig(file, {});
        assert.equal(custom.bridgePort, 6203);
        assert.equal(custom.bridgeEndpoint, 'http://127.0.0.1:6203');
        assert.deepEqual([...custom.allowedOrigins], [
            'http://127.0.0.1:6201', 'http://localhost:6201',
            'http://127.0.0.1:6202', 'http://localhost:6202',
        ]);
        const override = readControllerConfig(file, { MECH_WEB_PORT: '6301' });
        assert.equal(override.webPort, 6301);
        assert.equal(override.bridgePort, 6203);
        assert.ok(override.allowedOrigins.has('http://localhost:6301'));
        assert.ok(!override.allowedOrigins.has('http://localhost:6201'));
        const standardHttp = readControllerConfig(file, { MECH_WEB_PORT: '80' });
        assert.ok(standardHttp.allowedOrigins.has('http://localhost'));
        assert.ok(standardHttp.allowedOrigins.has('http://127.0.0.1'));
        assert.ok(!standardHttp.allowedOrigins.has('http://localhost:80'));
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('invalid or overlapping ports fail before starting any listener', () => {
    const dir = mkdtempSync(join(tmpdir(), 'mech-config-'));
    const file = join(dir, '.env.local');
    try {
        for (const key of ['MECH_WEB_PORT', 'MECH_PREVIEW_PORT', 'MECH_BRIDGE_PORT']) {
            for (const value of ['', '0', '65536', '-1', '1.5', 'NaN', '6200oops']) {
                assert.throws(() => readControllerConfig(file, { [key]: value }), new RegExp(key));
            }
        }
        for (const env of [
            { MECH_WEB_PORT: '5180' },
            { MECH_PREVIEW_PORT: '5180' },
            { MECH_WEB_PORT: '5174' },
        ]) assert.throws(() => readControllerConfig(file, env), /different ports/);
        assert.throws(() => readControllerConfig(dir, {}));
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
