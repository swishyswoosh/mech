import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const script = fileURLToPath(new URL('../scripts/check-lfs.mjs', import.meta.url));
function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'mech-lfs-test-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => {
    const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  git('init', '--quiet');
  git('config', 'core.autocrlf', 'false');
  git('config', 'filter.lfs.process', 'git-lfs filter-process');
  git('config', 'filter.lfs.required', 'true');
  const write = (name, data) => writeFileSync(join(cwd, name), data);
  const check = () => spawnSync(process.execPath, [script], { cwd, encoding: 'utf8' });
  return { git, write, check };
}

for (const size of [499_999, 500_000, 500_001]) {
  test(`binary threshold includes 500,000 bytes: ${size}`, (t) => {
    const f = fixture(t);
    f.write('asset with spaces.dat', Buffer.alloc(size));
    f.git('add', 'asset with spaces.dat');
    const result = f.check();
    assert.equal(result.status, size < 500_000 ? 0 : 1, result.stderr);
    if (size >= 500_000) assert.match(result.stderr, /asset with spaces.dat/);
  });
}

test('recognizes printable binary formats without depending on an extension', (t) => {
  const f = fixture(t);
  const gif = Buffer.alloc(500_000, ' ');
  gif.write('GIF89a');
  assert.equal(gif.includes(0), false);
  f.write('image.data', gif);
  f.git('add', 'image.data');
  assert.equal(f.check().status, 1);
});

test('allows large text and JSON files', (t) => {
  const f = fixture(t);
  f.write('text.txt', 'text\n'.repeat(100_001));
  f.write('data.json', JSON.stringify({ value: 'a'.repeat(500_000) }));
  f.git('add', '.');
  const result = f.check();
  assert.equal(result.status, 0, result.stderr);
});

test('LFS attribute alone fails, real pointer succeeds with a hydrated working file', (t) => {
  const f = fixture(t);
  f.write('font.ttf', Buffer.alloc(500_000));
  f.git('add', 'font.ttf');
  f.write('.gitattributes', 'font.ttf filter=lfs diff=lfs merge=lfs -text\n');
  f.git('add', '.gitattributes');
  assert.equal(f.check().status, 1);
  f.git('add', '--renormalize', 'font.ttf');
  assert.match(f.git('show', ':font.ttf'), /^version https:\/\/git-lfs/);
  const result = f.check();
  assert.equal(result.status, 0, result.stderr);
});

test('rejects malformed LFS pointers', (t) => {
  const f = fixture(t);
  f.write('image.png', 'version https://git-lfs.github.com/spec/v1\noid sha256:bad\nsize 500000\n');
  f.git('add', 'image.png');
  f.write('.gitattributes', 'image.png filter=lfs diff=lfs merge=lfs -text\n');
  f.git('add', '.gitattributes');
  const result = f.check();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /not a canonical LFS pointer/);
});

for (const size of [500_000, 876_576]) {
  test(`rejects a small LFS pointer when its tracking rule is removed: ${size}`, (t) => {
    const f = fixture(t);
    f.write('font.ttf', Buffer.alloc(size));
    f.write('.gitattributes', 'font.ttf filter=lfs diff=lfs merge=lfs -text\n');
    f.git('add', '.gitattributes', 'font.ttf');
    const pointer = f.git('show', ':font.ttf');
    assert.ok(Buffer.byteLength(pointer) < 500_000);
    assert.match(pointer, new RegExp(`size ${size}\\n$`));
    assert.equal(f.check().status, 0);

    // Leave the working-tree rule in place; only the staged rule should count.
    f.git('rm', '--cached', '-f', '.gitattributes');
    const missing = f.check();
    assert.equal(missing.status, 1, missing.stdout);
    assert.match(missing.stderr, /font\.ttf.*missing.*filter=lfs/);

    f.git('add', '.gitattributes');
    assert.equal(f.check().status, 0);
    f.write('.gitattributes', 'font.ttf -filter\n');
    f.git('add', '.gitattributes');
    assert.equal(f.check().status, 1);
  });
}

test('uses staged contents and attributes instead of unstaged replacements', (t) => {
  const f = fixture(t);
  f.write('asset.bin', Buffer.alloc(500_000));
  f.git('add', 'asset.bin');
  f.write('asset.bin', 'small');
  f.write('.gitattributes', 'asset.bin filter=lfs diff=lfs merge=lfs -text\n');
  assert.equal(f.check().status, 1);
  f.git('rm', '--cached', '-f', 'asset.bin');
  assert.equal(f.check().status, 0);
});
