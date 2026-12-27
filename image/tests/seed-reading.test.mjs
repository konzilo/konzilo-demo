// The demo content read as the core's seed reads it, which the image's preparation stops on before the seed runs,
// and `konzilo run check:seed` reads through the same function.

import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';

import { CORE, ROOT } from '../../scripts/lib/intake.mjs';
import { readAsSeeded } from '../../scripts/lib/seed-reading.mjs';

const folder = mkdtempSync(join(tmpdir(), 'konzilo-demo-seed-reading-'));
after(() => rmSync(folder, { recursive: true, force: true }));

const NOW = new Date('2026-11-12T12:00:00Z');

// A site with the demo's site description and demo content of two articles in its main language, British English,
// each dated as given, the first with `publishedWith` as given.
function siteWith({ first, second, publishedWith }) {
  const site = mkdtempSync(join(folder, 'site-'));
  copyFileSync(join(ROOT, 'site-description.json'), join(site, 'site-description.json'));
  mkdirSync(join(site, 'demo-content/articles/en-GB'), { recursive: true });
  const article = (title, date, extra = '') => `---\ntitle: "${title}"\ndate: ${date}\nmodified: ${date}\nauthors: []\n${extra}---\n\nA paragraph.\n`;
  writeFileSync(join(site, 'demo-content/articles/en-GB/first.md'), article('First', first, publishedWith ? `publishedWith: ${JSON.stringify(publishedWith)}\n` : ''));
  writeFileSync(join(site, 'demo-content/articles/en-GB/second.md'), article('Second', second));
  return site;
}

describe('the demo content read as the seed reads it', () => {
  test('gives the source files, a publishing set of two scheduled posts among them', async () => {
    const site = siteWith({ first: '2027-12-15T07:00:00Z', second: '2027-12-15T07:00:00Z', publishedWith: ['articles/en-GB/second.md'] });
    const files = await readAsSeeded({ core: CORE, site, now: NOW });
    const sets = JSON.parse(files.find(({ path }) => path === 'publishing-sets.json').content).sets;
    assert.deepEqual(sets.map((set) => set.members.length), [2]);
  });

  test('stops at a path to no post, naming the post and the mark', async () => {
    const site = siteWith({ first: '2027-12-15T07:00:00Z', second: '2027-12-15T07:00:00Z', publishedWith: ['articles/en-GB/gone.md'] });
    await assert.rejects(readAsSeeded({ core: CORE, site, now: NOW }), /the seed reads a mark of a publishing set in .*demo-content as none:\n  articles\/en-GB\/first\.md: publishedWith names "articles\/en-GB\/gone\.md"/);
  });

  test('stops at a mark on a post seeded published, naming the post', async () => {
    const site = siteWith({ first: '2026-01-15T07:00:00Z', second: '2027-12-15T07:00:00Z', publishedWith: ['articles/en-GB/second.md'] });
    await assert.rejects(readAsSeeded({ core: CORE, site, now: NOW }), /\n  articles\/en-GB\/first\.md: publishedWith is read as none/);
  });

  test('reads a post as published or scheduled by the moment it is given, as the seed reads it by its own', async () => {
    const site = siteWith({ first: '2027-12-15T07:00:00Z', second: '2027-12-15T07:00:00Z', publishedWith: ['articles/en-GB/second.md'] });
    await assert.rejects(readAsSeeded({ core: CORE, site, now: new Date('2028-01-01T00:00:00Z') }), /\n  articles\/en-GB\/first\.md: publishedWith is read as none/);
  });
});
