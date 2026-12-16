import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const root = fileURLToPath(new URL('../', import.meta.url));
const find = (dir) => {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') return [];
      return find(path.join(dir, entry.name));
    }
    if (/\.test\.(ts|mjs|js)$/.test(entry.name)) return [path.join(dir, entry.name)];
    return [];
  });
};
const files = find(path.join(root, 'test'));
if (!files.length) throw Error('No tests discovered');
const result = spawnSync(
  process.execPath,
  ['--experimental-strip-types', '--test', '--test-concurrency=4', ...files],
  { cwd: root, stdio: 'inherit' },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
