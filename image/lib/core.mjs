// Where the image takes Konzilo from, and the check that it is the core the site pins.
//
// The image holds the core twice over: the site's dependency, the package the site pins (a tarball in its
// vendor/), installed from the site's lock; and the core's programs and what builds the editor, from the core's
// Git source at the tag of that package's version, since the package holds only bin/, src/ and the core's demo
// content, not compose/, scripts/, versions.env or the lock its own dependencies are installed from. The build
// stops unless every file of the package is the same file at the tag.
//
// It takes two programs from the core's own images too, as that version's release names them by their digests in
// its Compose file, konzilo-compose-<version>.tgz, whose signature is checked against the core's key at the tag
// before the file is read: Caddy from the web server's image and Git LFS from the builder's, which the core builds
// from their makers' tags (its ADR 0005).

import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';

// The core the site pins, from the tag of its version. To try the image on a core not yet released, make this
// { from: 'integration', branch: '<branch>', worktree: '<a worktree of it>' }: the image then takes that
// worktree's committed tip, and says that it is not the core the site pins.
export const CORE_SOURCE = { from: 'pinned' };

export const CORE_REPOSITORY = 'https://github.com/konzilo/konzilo.git';

// A clone of the core on the building machine, whose tags spare a clone from GitHub; KONZILO_CORE_CLONE names
// another.
const LOCAL_CLONE = process.env.KONZILO_CORE_CLONE ?? join(homedir(), 'Projects/konzilo');

const git = (folder, ...args) => execFileSync('git', ['-C', folder, ...args], { encoding: 'utf8' }).trim();

// What the site's package.json pins the core by: a Git tag (`github:konzilo/konzilo#v0.4.0`), a file such as a
// packed tarball (`file:vendor/kntnt-konzilo-0.5.0.tgz`), or a version from a registry.
export function pinOf(packageJson) {
  const spec = packageJson.dependencies?.['@kntnt/konzilo'];
  if (!spec) throw new Error('the site\'s package.json does not depend on @kntnt/konzilo');
  const tag = /^(?:github:|git\+https:\/\/github\.com\/|https:\/\/github\.com\/)(?:[Kk]onzilo|Kntnt)\/konzilo(?:\.git)?#(.+)$/.exec(spec);
  if (tag) return { kind: 'tag', spec, tag: tag[1] };
  if (spec.startsWith('file:')) return { kind: 'file', spec, path: spec.slice('file:'.length) };
  if (/^\d+\.\d+\.\d+/.test(spec)) return { kind: 'version', spec, version: spec };
  throw new Error(`the site pins the core by ${spec}, which the image cannot take`);
}

// The version of a packed core, from its package.json.
function versionInTarball(tarball) {
  const text = execFileSync('tar', ['-xzOf', tarball, 'package/package.json'], { encoding: 'utf8' });
  return JSON.parse(text).version;
}

// Every file of a packed core that differs from the same file in the core's source at `folder`.
export function tarballDiffers(tarball, folder) {
  const unpacked = mkdtempSync(join(tmpdir(), 'konzilo-pack-'));
  try {
    execFileSync('tar', ['-xzf', tarball, '-C', unpacked]);
    const root = join(unpacked, 'package');
    const files = (dir) => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? files(join(dir, name)) : [join(dir, name)]));
    return files(root).map((path) => relative(root, path)).filter((path) => {
      try {
        return !readFileSync(join(folder, path)).equals(readFileSync(join(root, path)));
      } catch {
        return true;
      }
    });
  } finally {
    execFileSync('rm', ['-rf', unpacked]);
  }
}

// The core's source in a new folder under `into`, ready to be the build context `core`, and what it is:
// { folder, version, commit, described, agrees, note }.
export function takeCore({ site, into, source = CORE_SOURCE }) {
  const packageJson = JSON.parse(readFileSync(join(site, 'package.json'), 'utf8'));
  const pin = pinOf(packageJson);
  const folder = join(into, 'core');
  execFileSync('mkdir', ['-p', folder]);
  // The released version the site pins, whose images the image takes Caddy and Git LFS from, whichever core it takes.
  const pinned = pin.kind === 'file' ? versionInTarball(resolve(site, pin.path)) : pin.kind === 'version' ? pin.version : pin.tag.replace(/^v/, '');

  if (source.from === 'integration') {
    const commit = git(source.worktree, 'rev-parse', 'HEAD');
    const uncommitted = git(source.worktree, 'status', '--porcelain', '--untracked-files=no');
    execFileSync('sh', ['-c', 'git -C "$1" archive --format=tar "$2" | tar -xf - -C "$3"', 'sh', source.worktree, commit, folder]);
    const { version } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
    return {
      folder,
      version,
      pinned,
      commit,
      described: `${version}+${source.branch}.${commit.slice(0, 7)}`,
      agrees: false,
      note: `the core is the committed tip of ${source.branch}, ${commit.slice(0, 12)} (${version} and later)${uncommitted ? ', and the worktree\'s uncommitted changes are left out' : ''}; the site pins ${pin.spec}. The two agree once the site pins the release, and CORE_SOURCE in image/lib/core.mjs is { from: 'pinned' }.`,
    };
  }

  if (source.from !== 'pinned') throw new Error(`CORE_SOURCE.from is ${source.from}, neither integration nor pinned`);
  const version = pin.kind === 'file' ? versionInTarball(resolve(site, pin.path)) : pin.kind === 'version' ? pin.version : null;
  const tag = pin.kind === 'tag' ? pin.tag : `v${version}`;
  let commit;
  let from;
  const local = (() => {
    try {
      return git(LOCAL_CLONE, 'rev-parse', '--verify', '--quiet', `${tag}^{commit}`);
    } catch {
      return null;
    }
  })();
  if (local) {
    execFileSync('sh', ['-c', 'git -C "$1" archive --format=tar "$2" | tar -xf - -C "$3"', 'sh', LOCAL_CLONE, tag, folder]);
    commit = local;
    from = `the clone in ${LOCAL_CLONE}`;
  } else {
    execFileSync('git', ['clone', '--quiet', '--depth', '1', '--branch', tag, CORE_REPOSITORY, folder], { stdio: ['ignore', 'ignore', 'inherit'] });
    commit = git(folder, 'rev-parse', 'HEAD');
    execFileSync('rm', ['-rf', join(folder, '.git')]);
    from = CORE_REPOSITORY;
  }
  const tagged = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')).version;
  const problems = [];
  if (version !== null && tagged !== version) problems.push(`the tag ${tag} is version ${tagged}, and the site pins ${version}`);
  if (pin.kind === 'tag' && `v${tagged}` !== tag) problems.push(`the tag ${tag} holds version ${tagged}`);
  if (pin.kind === 'file') {
    const differ = tarballDiffers(resolve(site, pin.path), folder);
    if (differ.length > 0) problems.push(`${pin.path} differs from the tag ${tag} in ${differ.slice(0, 10).join(', ')}${differ.length > 10 ? ` and ${differ.length - 10} more` : ''}`);
  }
  if (problems.length > 0) throw new Error(`the core the site pins and the tag the image would take disagree: ${problems.join('; ')}`);
  return { folder, version: tagged, pinned, commit, tag, described: tagged, agrees: true, note: `the core is ${tag}, ${commit.slice(0, 12)}, from ${from}, which the site pins by ${pin.spec}${pin.kind === 'file' ? `, every file of which is the same at the tag` : ''}` };
}

// The core's images a release's Compose file `compose` names by tag and digest, of the version `version`: the web
// server's, which holds Caddy, and the builder's, which holds Git LFS, each named by one digest.
export function coreImagesIn(compose, version) {
  const found = {};
  for (const role of ['web', 'builder']) {
    const named = [...compose.matchAll(new RegExp(`^\\s+image:\\s+(\\S+/konzilo-${role}):([^@\\s]+)@(sha256:[0-9a-f]{64})\\s*$`, 'gm'))];
    if (named.length === 0) throw new Error(`the release's Compose file names no konzilo-${role} by its digest`);
    const references = [...new Set(named.map(([, name, tag, digest]) => `${name}:${tag}@${digest}`))];
    if (references.length > 1) throw new Error(`the release's Compose file names konzilo-${role} by two digests: ${references.join(', ')}`);
    const [, , tag] = named[0];
    if (tag !== version) throw new Error(`the release's Compose file names konzilo-${role} at ${tag}, not at the version the site pins, ${version}`);
    found[role] = references[0];
  }
  return found;
}

const RELEASES = 'https://github.com/konzilo/konzilo/releases/download';

async function downloaded(url, file) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const answer = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (!answer.ok) throw new Error(`${answer.status}`);
      writeFileSync(file, Buffer.from(await answer.arrayBuffer()));
      return file;
    } catch (error) {
      if (attempt === 3) throw new Error(`could not fetch ${url}: ${error.message}`);
      await new Promise((done) => setTimeout(done, 2000 * attempt));
    }
  }
}

// The core's images of the release `version`, { web, builder, compose }, read from its Compose file, fetched with
// the bundle of its signature into the folder `into`, once the cosign image `cosign` has checked the signature
// against the public key in the file `key`, with no network, as the core checks a release's files (verifyFiles in
// its src/core-signatures.js).
export async function coreImagesOf({ version, key, cosign, into }) {
  const name = `konzilo-compose-${version}.tgz`;
  const file = await downloaded(`${RELEASES}/v${version}/${name}`, join(into, name));
  await downloaded(`${RELEASES}/v${version}/${name}.sigstore.json`, `${file}.sigstore.json`);
  const checked = spawnSync('docker', ['run', '--rm', '--network', 'none', '--volume', `${key}:/cosign.pub:ro`, '--volume', `${file}:/check/${name}:ro`, '--volume', `${file}.sigstore.json:/check/${name}.sigstore.json:ro`,
    cosign, 'verify-blob', '--key', '/cosign.pub', '--insecure-ignore-tlog=true', '--bundle', `/check/${name}.sigstore.json`, `/check/${name}`], { encoding: 'utf8' });
  if (checked.status !== 0) throw new Error(`${name} is not signed by the core's key: ${(checked.stderr || checked.error?.message || '').trim().split('\n').at(-1)}`);
  const compose = execFileSync('tar', ['-xzOf', file, 'compose/compose.yaml'], { encoding: 'utf8' });
  return { ...coreImagesIn(compose, version), compose: name };
}
