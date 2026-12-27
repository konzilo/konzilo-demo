// The state made ready for a target: each copy of the site's code says that it was installed on the target, in both of
// the core's records of it, so that no start there installs it again, and holds nothing made for one processor.

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';

import { madeFor } from '../assemble.mjs';

const folder = mkdtempSync(join(tmpdir(), 'konzilo-demo-assemble-'));
after(() => rmSync(folder, { recursive: true, force: true }));

function copyWith(files) {
  const site = join(mkdtempSync(join(folder, 'work-')), 'site');
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(site, path, '..'), { recursive: true });
    writeFileSync(join(site, path), text);
  }
  return site;
}
const RECORD = 'node_modules/.konzilo-installed-from';
const NOTE = 'node_modules/.konzilo-made-by-install';
const installed = { [RECORD]: 'here\n', [NOTE]: JSON.stringify({ from: 'here', files: ['package-lock.json'], written: [] }) };

describe('the state for a target', () => {
  test('has both records of a copy say what the target\'s install is made from, and keeps what the install made', () => {
    const site = copyWith(installed);
    madeFor(site, 'there');
    assert.equal(readFileSync(join(site, RECORD), 'utf8'), 'there\n');
    assert.deepEqual(JSON.parse(readFileSync(join(site, NOTE), 'utf8')), { from: 'there', files: ['package-lock.json'], written: [] });
  });

  test('stops where the preparation left a copy without either record', () => {
    assert.throws(() => madeFor(copyWith({ [NOTE]: installed[NOTE] }), 'there'), /holds no .*\.konzilo-installed-from/);
    assert.throws(() => madeFor(copyWith({ [RECORD]: installed[RECORD] }), 'there'), /holds no .*\.konzilo-made-by-install/);
  });

  test('stops where the two records are of different installs, of which a start would trust neither', () => {
    assert.throws(() => madeFor(copyWith({ ...installed, [RECORD]: 'another\n' }), 'there'), /another install/);
  });

  test('stops where a package of the site\'s holds a part made for one processor, naming it', () => {
    const site = copyWith({ ...installed, 'node_modules/fast/build/fast.node': 'ELF', 'node_modules/fast/index.js': '' });
    assert.throws(() => madeFor(site, 'there'), /node_modules\/fast\/build\/fast\.node/);
  });
});
