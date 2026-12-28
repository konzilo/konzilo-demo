// Where the image takes Konzilo from: the release that Konzilo's own command takes for the site's major, out of its
// store, and the core's images as that release's Compose file names them. The command here is a stand-in that keeps a
// release in a store as Konzilo's does, and says its version.

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';

import { coreImagesIn, storeOf, takeCore } from '../lib/core.mjs';

const folder = realpathSync(mkdtempSync(join(tmpdir(), 'core-test-')));
after(() => rmSync(folder, { recursive: true, force: true }));

const web = `ghcr.io/konzilo/konzilo-web:0.45.1@sha256:${'1'.repeat(64)}`;
const builder = `ghcr.io/konzilo/konzilo-builder:0.45.1@sha256:${'2'.repeat(64)}`;
const COMPOSE = [
  'services:',
  '  forgejo:',
  '    image: data.forgejo.org/forgejo/forgejo:${FORGEJO}-rootless@sha256:${FORGEJO_DIGEST}',
  '  web:',
  `    image: ${web}`,
  '  builder:',
  `    image: ${builder}`,
  '  preview:',
  `    image: ${builder}`,
  '  editors:',
  `    image: ghcr.io/konzilo/konzilo-service:0.45.1@sha256:${'3'.repeat(64)}`,
].join('\n');

const write = (path, text) => {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, text);
};

// A site that names the major 0.45, a store that holds the release 0.45.1, and a command that says `says`, exits with
// `exit`, and writes the folder it ran in to `asked`.
function given({ says = '0.45.1', exit = 0, without = [] } = {}) {
  const root = mkdtempSync(join(folder, 'given-'));
  const site = join(root, 'site');
  write(join(site, 'package.json'), JSON.stringify({ engines: { konzilo: '0.45' } }));
  const store = join(root, 'store');
  const release = join(store, 'releases/0.45.1');
  if (!without.includes('ready')) write(join(release, 'ready'), '');
  if (!without.includes('compose')) write(join(release, 'core/compose/compose.yaml'), COMPOSE);
  if (!without.includes('package')) write(join(release, 'cli/node_modules/@konzilo/core/package.json'), '{}');
  // A script of Node's own, since nothing below /tmp may be run in Konzilo's image, where `konzilo run` runs the tests.
  const script = join(root, 'konzilo.mjs');
  write(script, `import { writeFileSync } from 'node:fs';
writeFileSync(${JSON.stringify(join(root, 'asked'))}, [process.cwd(), ...process.argv.slice(2)].join('\\n'));
console.log(${JSON.stringify(says)});
process.exitCode = ${exit};
`);
  const command = [process.execPath, script];
  const env = { PATH: process.env.PATH, HOME: join(root, 'home'), KONZILO_STORE: store };
  return { site, store, release, command, env, asked: () => readFileSync(join(root, 'asked'), 'utf8').trim().split('\n') };
}

describe('the core', () => {
  test('is the release Konzilo\'s command takes for the site, asked in the site\'s folder, out of its store', () => {
    const { site, release, command, env, asked } = given();
    const core = takeCore({ site, env, command });
    assert.deepEqual(asked(), [site, '--version']);
    assert.equal(core.version, '0.45.1');
    assert.equal(core.compose, join(release, 'core'));
    assert.equal(core.texts, join(release, 'cli/node_modules/@konzilo/core'));
    assert.deepEqual(core.images, { web, builder });
    assert.match(core.note, /^Konzilo 0\.45\.1, the newest release of 0\.45,/);
  });

  test('is found in the store the command keeps where nothing names one', () => {
    assert.equal(storeOf({ HOME: '/home/a' }), '/home/a/.local/share/konzilo');
    assert.equal(storeOf({ HOME: '/home/a', XDG_DATA_HOME: '/data' }), '/data/konzilo');
    assert.equal(storeOf({ HOME: '/home/a', KONZILO_STORE: '/store' }), '/store');
    assert.equal(storeOf({}), join(homedir(), '.local/share/konzilo'));
  });

  test('is never a checkout, whose images nobody has signed', () => {
    const { site, command, env } = given();
    assert.throws(() => takeCore({ site, env: { ...env, KONZILO_CHECKOUT: '/a/checkout' }, command }), /KONZILO_CHECKOUT names \/a\/checkout, and the image takes Konzilo from a release alone/);
  });

  test('stops, saying why, where the command is not there, gives no release, or says no version', () => {
    const { site, env } = given();
    assert.throws(() => takeCore({ site, env, command: [join(folder, 'no-konzilo')] }), /konzilo, is not on the PATH/);
    const refused = given({ exit: 1 });
    assert.throws(() => takeCore(refused), /gave no release/);
    const odd = given({ says: 'Konzilo' });
    assert.throws(() => takeCore(odd), /said "Konzilo", which is no version/);
  });

  test('stops where the store holds no part of the release where the command keeps it, naming the part', () => {
    assert.throws(() => takeCore(given({ without: ['ready'] })), /holds no mark of the whole of Konzilo 0\.45\.1/);
    assert.throws(() => takeCore(given({ without: ['compose'] })), /holds no Compose files of Konzilo 0\.45\.1/);
    assert.throws(() => takeCore(given({ without: ['package'] })), /holds no package of Konzilo 0\.45\.1/);
  });

  // The core with Astro, Git LFS, Caddy and the editor are copied from the core's own images, as the release's Compose
  // file names them by their digests: the web server's and the builder's, each once, of the release's version.
  test('reads the web server\'s and the builder\'s images from a release\'s Compose file, by tag and digest', () => {
    assert.deepEqual(coreImagesIn(COMPOSE, '0.45.1'), { web, builder });
    assert.throws(() => coreImagesIn(COMPOSE, '0.46.0'), /names konzilo-web at 0\.45\.1, not at the release's own version, 0\.46\.0/);
    assert.throws(() => coreImagesIn(COMPOSE.replace(/^ {4}image: .*konzilo-builder.*$/gm, '    build: .'), '0.45.1'), /names no konzilo-builder by its digest/);
    assert.throws(() => coreImagesIn(`${COMPOSE}\n  sources:\n    image: ghcr.io/konzilo/konzilo-builder:0.45.1@sha256:${'4'.repeat(64)}`, '0.45.1'), /names konzilo-builder by two digests/);
  });
});
