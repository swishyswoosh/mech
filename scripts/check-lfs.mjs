import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const limit = 500_000;
function run(command, args, options = {}) {
  const result = spawnSync(command, args, { maxBuffer: 32 * 1024 * 1024, ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} failed: ${result.stderr?.toString().trim() || result.status}`);
  }
  return result.stdout;
}

function mimeType(data) {
  const directory = mkdtempSync(join(tmpdir(), 'mech-asset-check-'));
  try {
    const file = join(directory, 'blob');
    writeFileSync(file, data);
    return run('file', ['--brief', '--mime', file]).toString().trim();
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

// Inspect the index, not hydrated LFS files or unstaged working-tree edits.
try {
  const entries = run('git', ['ls-files', '--stage', '-z'])
    .toString()
    .split('\0')
    .filter(Boolean)
    .map((line) => {
      const tab = line.indexOf('\t');
      const [mode, oid, stage] = line.slice(0, tab).split(' ');
      if (stage !== '0') throw new Error('Resolve merge conflicts before checking assets.');
      return { mode, oid, path: line.slice(tab + 1) };
    })
    .filter((entry) => entry.mode === '100644' || entry.mode === '100755');
  if (entries.length === 0) {
    console.log('LFS check passed: no staged files.');
    process.exit(0);
  }
  const paths = entries.map((entry) => entry.path).join('\0') + '\0';
  const attrs = run('git', ['check-attr', '--cached', '-z', '--stdin', 'filter'], { input: paths })
    .toString()
    .split('\0');
  const filters = new Map();
  for (let i = 0; i + 2 < attrs.length; i += 3) filters.set(attrs[i], attrs[i + 2]);
  const oids = [...new Set(entries.map((entry) => entry.oid))];
  const sizes = new Map(
    run('git', ['cat-file', '--batch-check=%(objectname) %(objectsize)'], {
      input: oids.join('\n') + '\n',
    })
      .toString()
      .trim()
      .split('\n')
      .map((line) => {
        const [oid, size] = line.split(' ');
        return [oid, Number(size)];
      }),
  );
  const failures = [];
  for (const entry of entries) {
    const size = sizes.get(entry.oid);
    if (!Number.isSafeInteger(size)) throw new Error(`Cannot read ${JSON.stringify(entry.path)}.`);
    const lfs = filters.get(entry.path) === 'lfs';
    const data = run('git', ['cat-file', 'blob', entry.oid], { maxBuffer: size + 1024 });
    // A pointer is small regardless of the size of the asset it represents.
    const pointer = data
      .subarray(0, 128)
      .toString()
      .startsWith('version https://git-lfs.github.com/spec/v1');
    if (lfs || pointer) {
      const check = spawnSync('git', ['lfs', 'pointer', '--check', '--strict', '--stdin'], {
        input: data,
      });
      if (check.error) throw check.error;
      if (check.status !== 0)
        failures.push(`${JSON.stringify(entry.path)}: staged blob is not a canonical LFS pointer.`);
      if (!lfs)
        failures.push(
          `${JSON.stringify(entry.path)}: LFS pointer is missing a staged filter=lfs tracking rule.`,
        );
      continue;
    }
    if (size < limit) continue;
    // libmagic recognizes binary formats even when their bytes happen to be printable.
    const mime = mimeType(data);
    const type = mime.split(';')[0];
    const text =
      type.startsWith('text/') ||
      /^application\/(?:json|xml|javascript|x-javascript|[^;]+\+(?:json|xml))$/.test(type) ||
      type === 'image/svg+xml';
    if (!text || data.includes(0) || /charset=binary/.test(mime)) {
      failures.push(`${JSON.stringify(entry.path)}: ${size} bytes stored directly in Git.`);
    }
  }
  if (failures.length) {
    console.error(
      `Binary assets at or above ${limit} bytes must use Git LFS.\n${failures.join('\n')}\nRun git lfs track --filename <path>, then git add .gitattributes <path>.`,
    );
    process.exitCode = 1;
  } else {
    console.log(`LFS check passed: binary assets at or above ${limit} bytes use LFS.`);
  }
} catch (error) {
  console.error(`LFS check failed: ${error.message}`);
  process.exitCode = 1;
}
