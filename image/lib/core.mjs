// Where the image takes Konzilo from: the newest release of the major the site's files name, `engines.konzilo` in its
// package.json, found, fetched and checked against its signatures by Konzilo's own command, as on a developer's
// computer and on a server. Nothing here knows where a release is published or how it is signed.
//
// Of the release, the image takes:
//
// - the core and Astro, with their dependencies, the builder's image's /konzilo, and Git LFS beside them;
// - Caddy, its Caddyfile and the editor's files, from the web server's image;
// - the Compose files, by which the image arranges the programs, and the pins of Node, Forgejo, Typesense and Mailpit;
// - the texts of the package that say under what terms Konzilo may be used.
//
// The files are read where the core's guide says a site's own scripts may count on them (its compose/README.md, Where a
// release's files lie), once the release is whole there.
//
// The two images are those the release's Compose file names by their digests, and the Compose file is one of the files
// the command has checked, so that nothing of the core in the image is anything but what that release published.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

// The release store, where Konzilo's command keeps the releases it has taken (the core's compose/README.md, Where a
// release's files lie).
export const storeOf = (env = process.env) => env.KONZILO_STORE || join(env.XDG_DATA_HOME || join(env.HOME || homedir(), '.local/share'), 'konzilo');

// The version Konzilo's command runs for the site in the folder `site`, which it has then taken into its store: the
// newest release of the site's major. `command` is the program and what it is given first, as a test's stand-in needs.
function versionFor(site, { env, command: [program, ...first] }) {
  // A checkout is no release: Compose would build its images, and there would be nothing signed to take.
  if (env.KONZILO_CHECKOUT) throw new Error(`KONZILO_CHECKOUT names ${env.KONZILO_CHECKOUT}, and the image takes Konzilo from a release alone: unset it`);
  const asked = spawnSync(program, [...first, '--version'], { cwd: site, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  if (asked.error?.code === 'ENOENT') throw new Error('Konzilo\'s command, konzilo, is not on the PATH: install it as https://github.com/konzilo/konzilo says');
  if (asked.error) throw asked.error;
  if (asked.status !== 0) throw new Error('konzilo --version, run in the site\'s folder, gave no release, as it says above');
  const version = asked.stdout.trim();
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`konzilo --version said ${JSON.stringify(version)}, which is no version`);
  return version;
}

// The core of the site in the folder `site`: { version, compose, texts, images, note }, `compose` the folder of the
// release's Compose files, `texts` the folder of its package, `images` the core's images { web, builder } by tag and
// digest, and `note` what to say of it.
export function takeCore({ site, env = process.env, command = ['konzilo'] }) {
  const version = versionFor(site, { env, command });
  const release = join(storeOf(env), 'releases', version);
  const compose = join(release, 'core');
  const texts = join(release, 'cli/node_modules/@konzilo/core');
  for (const [what, file] of [['mark of the whole', join(release, 'ready')], ['Compose files', join(compose, 'compose/compose.yaml')], ['package', join(texts, 'package.json')]]) {
    if (!existsSync(file)) throw new Error(`the release store holds no ${what} of Konzilo ${version} at ${file}, where its command keeps them`);
  }
  const images = coreImagesIn(readFileSync(join(compose, 'compose/compose.yaml'), 'utf8'), version);
  const { engines } = JSON.parse(readFileSync(join(site, 'package.json'), 'utf8'));
  return { version, compose, texts, images, note: `Konzilo ${version}, the newest release of ${engines?.konzilo}, which the site names, its files checked against their signatures by Konzilo's command: the core, Astro and Git LFS from ${images.builder}, and Caddy and the editor from ${images.web}` };
}

// The core's images a release's Compose file `compose` names by tag and digest, of the version `version`: the web
// server's and the builder's, each named by one digest.
export function coreImagesIn(compose, version) {
  const found = {};
  for (const role of ['web', 'builder']) {
    const named = [...compose.matchAll(new RegExp(`^\\s+image:\\s+(\\S+/konzilo-${role}):([^@\\s]+)@(sha256:[0-9a-f]{64})\\s*$`, 'gm'))];
    if (named.length === 0) throw new Error(`the release's Compose file names no konzilo-${role} by its digest`);
    const references = [...new Set(named.map(([, name, tag, digest]) => `${name}:${tag}@${digest}`))];
    if (references.length > 1) throw new Error(`the release's Compose file names konzilo-${role} by two digests: ${references.join(', ')}`);
    const [, , tag] = named[0];
    if (tag !== version) throw new Error(`the release's Compose file names konzilo-${role} at ${tag}, not at the release's own version, ${version}`);
    found[role] = references[0];
  }
  return found;
}
