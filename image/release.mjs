#!/usr/bin/env node
// The image's release, as the core releases its own images (the core's ADR 0005 and scripts/images.js): built for
// linux/amd64 and linux/arm64 under one index digest into a registry of the release's own on this machine, the
// stage; each platform's contents listed by syft and the lists scanned by grype there, the release stopped on a
// known vulnerability rated critical or high for which a fix is available, unless image/accepted-vulnerabilities.json
// lets it through for a time and a reason; then copied into the registry by its digest alone, with no tag, signed
// by the Konzilo maintainers' key, the core's, its index and each platform's image, each platform's list attested
// by the same key; and only then tagged with its version and `latest`. A release the scan stops leaves nothing in
// the registry and no tag anywhere.
//
// The tools run from their images by the digests that the release of Konzilo the site runs pins in its versions.env,
// read by its scripts/versions: cosign signs and checks, syft lists, grype scans, and the stage is Docker's registry.
// Konzilo's command, `konzilo`, finds that release, so it must be on the PATH (image/lib/core.mjs). Signatures and
// attestations are written to the registry beside the image, in no transparency log, so that checking one needs the
// registry and the public key alone, the core's compose/image-signing-key.pub.
//
//   npm run image:release -- --version X.Y.Z --out <folder> --key <cosign.key> [--registry ghcr.io/konzilo]
//                            [--auth <folder>] [--network <network>] [--site <commit>]
//   npm run image:release -- check --version X.Y.Z [--registry ghcr.io/konzilo] [--key <cosign.pub>]
//                            [--network <network>]
//
// `release` builds from the builder's cache, as the image proved by the two checks was built (docs/agents/releasing.md),
// with the site at `--site`, HEAD by default. `--registry` is where the image goes, as <registry>/konzilo-demo; a
// registry on the loopback, such as 127.0.0.1:5000/konzilo, is reached by plain HTTP, and cosign reaches it by
// `--network`, such as `container:<registry>` for one in a container whose ports are those of this machine's
// loopback, as a trial of the whole release reaches one. `--auth` is a folder with a
// Docker config.json that signs cosign in to the registry; Docker's own copy and tag go by Docker's own sign-in. The
// signing key's password is COSIGN_PASSWORD in the environment. `--out` gets image.json, what was pushed, and
// lists/ and scans/, each platform's list of contents, as SPDX, with what syft found of its distribution, and grype's
// findings.
//
// `check` reads the release as anyone does, signed out: with a Docker config of its own and empty, it pulls the
// image for each platform by its digest, checks the signature of its index and of each platform's image and each
// platform's attested list against the public key, and that the version's tag and `latest` name the image signed. The
// key is the file `--key` names, else the one KONZILO_SIGNING_PUBLIC_KEY names, as for Konzilo's command, else the
// core's, read from its repository at the tag of the release the site runs.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { buildImage, cosignOf, picked, pinsOf, ROOT } from './build.mjs';
import { takeCore } from './lib/core.mjs';

// The image's name in its registry.
export const IMAGE = 'konzilo-demo';
export const PLATFORMS = Object.freeze(['linux/amd64', 'linux/arm64']);
export const TAGS = (version) => [version, 'latest'];
const ACCEPTED = fileURLToPath(new URL('./accepted-vulnerabilities.json', import.meta.url));

// By code units, since a sort by the machine's language would differ between machines.
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// How a program ended that did not succeed: its exit status, or the signal that stopped it.
const howItEnded = (status, signal) => (signal ? `stopped by ${signal}` : `exit status ${status}`);

// Runs `command` with `args`, its output to this one's, or, with `capture`, gives what it printed; where it fails, an
// error that says `what` it did and how it ended, what the command said on standard error being this one's.
export function run(command, args, { capture = false, env, what = `${command} ${args[0] ?? ''}`.trim() } = {}) {
  const done = spawnSync(command, args, { cwd: ROOT, env: env ?? process.env, encoding: 'utf8', maxBuffer: 1 << 30, stdio: ['ignore', capture ? 'pipe' : 'inherit', 'inherit'] });
  if (done.error) throw new Error(`${what}: ${done.error.message}`);
  if (done.status !== 0) throw new Error(`${what}: ${howItEnded(done.status, done.signal)}`);
  return done.stdout;
}

const SERIOUS = new Set(['Critical', 'High']);

// How far ahead of a release's day an acceptance may run: six weeks, by when it is looked at again.
const ACCEPTED_DAYS = 42;

// The ISO date `days` after the ISO date `day`.
const daysAfter = (day, days) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

// The scan's verdict on `scans`, [{ image, platform, matches, distribution, osPackages }], grype's findings in each
// platform's list of contents, the distribution the list names, or null, and how many of its packages, with what is
// accepted, `accepted`, on `today`, the release's day, an ISO date: { passed, stops, stale, ahead, blind, text },
// `stops` each vulnerability rated critical or high for which a fix is available and that no acceptance in force
// lets through, `stale` each acceptance that meets nothing, `ahead` each that runs more than six weeks past `today`,
// `blind` each list that names its distribution and none of its packages, which a scan would find nothing in,
// `passed` whether the release goes on, with none of them, and `text` what to say of them. The core's verdict, by
// the same rules.
export function verdict({ scans, accepted, today }) {
  const stops = [];
  const met = new Set();
  for (const { image, platform, matches } of scans) {
    for (const { vulnerability, artifact } of matches) {
      if (!SERIOUS.has(vulnerability.severity) || vulnerability.fix?.state !== 'fixed') continue;
      const finding = { image, platform, package: artifact.name, version: artifact.version, id: vulnerability.id, severity: vulnerability.severity, fixed: vulnerability.fix.versions ?? [] };
      const acceptance = accepted.find((entry) => entry.image === image && entry.package === artifact.name && entry.version === artifact.version && entry.vulnerabilities.includes(vulnerability.id));
      if (acceptance) met.add(acceptance);
      if (acceptance && acceptance.until >= today) continue;
      stops.push({ ...finding, until: acceptance?.until ?? null });
    }
  }
  const stale = accepted.filter((entry) => !met.has(entry));
  const latest = daysAfter(today, ACCEPTED_DAYS);
  const ahead = accepted.filter((entry) => entry.until > latest);
  const blind = scans.filter(({ distribution, osPackages }) => distribution && !(osPackages > 0)).map(({ image, platform, distribution }) => ({ image, platform, distribution }));
  const lines = [];
  if (blind.length > 0) {
    lines.push('A list of contents names its distribution and none of its packages, whose records the image has lost, so that a scan finds nothing of them:');
    for (const { image, platform, distribution } of blind) lines.push(`- ${image}, ${platform}: ${distribution}`);
  }
  if (stops.length > 0) {
    lines.push('A known vulnerability rated critical or high, for which a fix is available, stops the release:');
    for (const stop of stops) lines.push(`- ${stop.image}, ${stop.platform}: ${stop.package} ${stop.version}, ${stop.id}, ${stop.severity}, fixed in ${stop.fixed.join(', ') || 'a later version'}${stop.until ? `, accepted until ${stop.until}, which has passed` : ''}`);
  }
  if (stale.length > 0) {
    lines.push('An acceptance in image/accepted-vulnerabilities.json meets nothing any more; remove it:');
    for (const entry of stale) lines.push(`- ${entry.image}: ${entry.package} ${entry.version}, ${entry.vulnerabilities.join(', ')}`);
  }
  if (ahead.length > 0) {
    lines.push(`An acceptance in image/accepted-vulnerabilities.json runs more than six weeks after the release's day, ${today}; give it ${latest} at the latest:`);
    for (const entry of ahead) lines.push(`- ${entry.image}: ${entry.package} ${entry.version}, ${entry.vulnerabilities.join(', ')}, until ${entry.until}`);
  }
  if (stops.length > 0) {
    // What would let each package through, for one who takes the vulnerability rather than a raise, to give a
    // reason and a day.
    const entries = new Map();
    for (const stop of stops) {
      const key = `${stop.image}\0${stop.package}\0${stop.version}`;
      const entry = entries.get(key) ?? { image: stop.image, package: stop.package, version: stop.version, vulnerabilities: [], until: 'YYYY-MM-DD', why: '' };
      if (!entry.vulnerabilities.includes(stop.id)) entry.vulnerabilities.push(stop.id);
      entries.set(key, entry);
    }
    for (const entry of entries.values()) entry.vulnerabilities.sort(byText);
    lines.push('Raise what holds it, or, where no raise is to be had, accept it for a time in image/accepted-vulnerabilities.json, with a reason:');
    lines.push(JSON.stringify([...entries.values()], null, 2));
  }
  return { passed: stops.length + stale.length + ahead.length + blind.length === 0, stops, stale, ahead, blind, text: lines.join('\n') };
}

// The packages of a distribution, by their purls' types, which grype scans by its records.
const OS_PACKAGES = /^pkg:(deb|apk|rpm|alpm)\//;

// What the verdict needs of a platform's list of contents, from the list as SPDX, `spdx`, and syft's own record of
// the same scan, `syft`: { distribution, osPackages }, the distribution syft read from the image's os-release, or
// null, and how many of the list's packages are a distribution's.
export function contentsOf({ spdx, syft }) {
  const distro = syft.distro ?? {};
  const distribution = distro.prettyName || [distro.name ?? distro.id, distro.version ?? distro.versionID].filter(Boolean).join(' ') || null;
  const osPackages = (spdx.packages ?? []).filter(({ externalRefs = [] }) => externalRefs.some(({ referenceType, referenceLocator }) => referenceType === 'purl' && OS_PACKAGES.test(referenceLocator))).length;
  return { distribution, osPackages };
}

// --- What runs Docker. ---

// The release of Konzilo the site runs, { version, pins }, `pins` those of its versions.env, read once.
let coreRead;
function core() {
  if (!coreRead) {
    const { version, compose } = takeCore({ site: ROOT });
    coreRead = { version, pins: pinsOf(compose) };
  }
  return coreRead;
}

// The core's public key, from its repository at the tag of the release `version`, as a reader of the README fetches it.
async function coreKey(version) {
  const address = `https://raw.githubusercontent.com/konzilo/konzilo/v${version}/compose/image-signing-key.pub`;
  const answer = await fetch(address, { signal: AbortSignal.timeout(60_000) });
  if (!answer.ok) throw new Error(`the core's public key could not be read: ${address} answered ${answer.status}`);
  return answer.text();
}

// The image of the tool `name`, by the digest the core pins.
function toolImage(name) {
  const { pins } = core();
  if (name === 'cosign') return cosignOf(pins);
  const { SYFT, SYFT_DIGEST, GRYPE, GRYPE_DIGEST, REGISTRY, REGISTRY_DIGEST } = picked(pins, ['SYFT', 'SYFT_DIGEST', 'GRYPE', 'GRYPE_DIGEST', 'REGISTRY', 'REGISTRY_DIGEST']);
  return {
    syft: `docker.io/anchore/syft:v${SYFT}@sha256:${SYFT_DIGEST}`,
    grype: `docker.io/anchore/grype:v${GRYPE}@sha256:${GRYPE_DIGEST}`,
    registry: `docker.io/library/registry:${REGISTRY}@sha256:${REGISTRY_DIGEST}`,
  }[name];
}

// `docker run` of a tool, in the network `network` where given, as this machine's user, with the Docker config in the
// folder `auth` where given, `mounts` and the environment `env`.
const toolRun = (image, { network, auth, mounts = [], env = [] } = {}) => [
  'run', '--rm',
  ...(network ? ['--network', network] : []),
  '--user', `${process.getuid?.() ?? 0}:${process.getgid?.() ?? 0}`,
  ...(auth ? ['--volume', `${resolve(auth)}:/auth:ro`, '--env', 'DOCKER_CONFIG=/auth'] : []),
  ...mounts.flatMap((mount) => ['--volume', mount]),
  ...env.flatMap((pair) => ['--env', pair]),
  image,
];
const runTool = (name, options, args, what, { env } = {}) => run('docker', [...toolRun(toolImage(name), options), ...args], { capture: true, env, what: `${name}, ${what}` });

// Whether `reference`'s registry is on the loopback, which is reached by plain HTTP.
const onLoopback = (reference) => /^(localhost|127\.[0-9.]+|\[::1\])(:\d+)?(\/|$)/.test(reference);

const today = () => new Date().toISOString().slice(0, 10);
const listName = (platform) => `${IMAGE}.${platform.replaceAll('/', '-')}`;
const digestOf = (bytes) => `sha256:${createHash('sha256').update(bytes).digest('hex')}`;

// The platforms' images under the index `raw`, platform to digest, BuildKit's attestations left out.
const platformsIn = (raw) => Object.fromEntries((JSON.parse(raw).manifests ?? []).filter(({ platform }) => platform && platform.os !== 'unknown').map(({ digest, platform }) => [`${platform.os}/${platform.architecture}`, digest]));

const freePort = () => new Promise((done, fail) => {
  const probe = createServer().listen(0, '127.0.0.1', () => {
    const { port } = probe.address();
    probe.close(() => done(port));
  });
  probe.on('error', fail);
});

// A registry of this machine's own, in a container named `name`, on a free port of its loopback, the same within the
// container, so that a tool in its network and Docker here reach it by one address: { registry, network, from,
// remove() }, `registry` its `konzilo` namespace, and `from` the same as the image's builder reaches it, by the
// registry's address in Docker's network, since the builder runs in a container of its own.
export async function localRegistry(name) {
  const port = await freePort();
  run('docker', ['run', '--detach', '--name', name, '--env', `REGISTRY_HTTP_ADDR=:${port}`, '--publish', `127.0.0.1:${port}:${port}`, toolImage('registry')], { capture: true, what: `docker, starting the registry ${name}` });
  const remove = () => spawnSync('docker', ['rm', '--force', '--volumes', name], { stdio: 'ignore' });
  for (let tries = 0; ; tries += 1) {
    if (await fetch(`http://127.0.0.1:${port}/v2/`).then((answer) => answer.ok, () => false)) break;
    if (tries > 60) {
      remove();
      throw new Error(`the registry ${name} did not answer`);
    }
    await new Promise((go) => setTimeout(go, 500));
  }
  const address = run('docker', ['inspect', '--format', '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}', name], { capture: true, what: `docker, reading the address of ${name}` }).trim().split(/\s+/)[0];
  if (!address) {
    remove();
    throw new Error(`the registry ${name} has no address in Docker's network`);
  }
  return { port, registry: `127.0.0.1:${port}/konzilo`, from: `${address}:${port}/konzilo`, network: `container:${name}`, remove };
}

// Builds the image for PLATFORMS from the builder's cache, the site at `site`, and pushes it to the stage as
// `<IMAGE>:<version>`: { digest, platforms }, its index's digest and the digest of each platform's image under it.
async function build({ stage, version, site }) {
  const { digest } = await buildImage({ platform: 'both', version, tag: `${stage.from}/${IMAGE}:${version}`, push: true, insecure: true, site });
  const platforms = platformsIn(run('docker', ['buildx', 'imagetools', 'inspect', '--raw', `${stage.registry}/${IMAGE}@${digest}`], { capture: true, what: 'docker buildx, reading the index in the stage' }));
  if (JSON.stringify(Object.keys(platforms).sort()) !== JSON.stringify([...PLATFORMS].sort())) throw new Error(`the image in the stage holds ${Object.keys(platforms).join(', ')}, not ${PLATFORMS.join(', ')}`);
  return { digest, platforms };
}

// Lists each platform's image's contents in the stage, into `out`/lists: as SPDX, and syft's own record of the same
// scan, which names the distribution it read from the image's os-release. Syft keeps the image's layers in a folder
// on this machine's disk while it reads them, not in memory, for the image is large.
function list({ stage: { registry, network }, built, out }) {
  mkdirSync(join(out, 'lists'), { recursive: true });
  for (const [platform, digest] of Object.entries(built.platforms)) {
    const work = mkdtempSync(join(out, 'syft-'));
    try {
      runTool('syft', { network, mounts: [`${resolve(work)}:/tmp`, `${resolve(out, 'lists')}:/lists`], env: ['TMPDIR=/tmp', 'SYFT_CACHE_DIR=/tmp/cache', 'SYFT_CHECK_FOR_APP_UPDATE=false', 'SYFT_REGISTRY_INSECURE_USE_HTTP=true'] },
        ['scan', `registry:${registry}/${IMAGE}@${digest}`, '--output', `spdx-json=/lists/${listName(platform)}.spdx.json`, '--output', `syft-json=/lists/${listName(platform)}.syft.json`, '--quiet'], `listing ${IMAGE} for ${platform}`);
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  }
}

// Scans each list of contents with grype, into `out`/scans, and gives the verdict on `day`, with what
// image/accepted-vulnerabilities.json lets through.
function scan({ built, out, day }) {
  const database = mkdtempSync(join(out, 'scanner-'));
  mkdirSync(join(out, 'scans'), { recursive: true });
  const scans = [];
  try {
    for (const platform of Object.keys(built.platforms)) {
      const file = listName(platform);
      const said = runTool('grype', { mounts: [`${resolve(out, 'lists')}:/lists:ro`, `${resolve(database)}:/database`], env: ['GRYPE_DB_CACHE_DIR=/database', 'TMPDIR=/database', 'GRYPE_CHECK_FOR_APP_UPDATE=false'] },
        [`sbom:/lists/${file}.spdx.json`, '--output', 'json', '--quiet'], `scanning ${IMAGE} for ${platform}`);
      writeFileSync(join(out, 'scans', `${file}.grype.json`), said);
      const contents = contentsOf({ spdx: JSON.parse(readFileSync(join(out, 'lists', `${file}.spdx.json`), 'utf8')), syft: JSON.parse(readFileSync(join(out, 'lists', `${file}.syft.json`), 'utf8')) });
      scans.push({ image: IMAGE, platform, matches: JSON.parse(said).matches ?? [], ...contents });
    }
  } finally {
    rmSync(database, { recursive: true, force: true });
  }
  const said = verdict({ scans, accepted: JSON.parse(readFileSync(ACCEPTED, 'utf8')), today: day });
  const serious = scans.map(({ platform, matches }) => `${platform} ${matches.filter(({ vulnerability }) => SERIOUS.has(vulnerability.severity)).length}`);
  return { ...said, counted: `findings rated critical or high, with a fix or none: ${serious.join(', ')}` };
}

// Copies the image from the stage into `registry` by its digest alone, with no tag: { reference, platforms }.
function publish({ stage: { registry: from }, built, registry }) {
  const reference = `${registry}/${IMAGE}@${built.digest}`;
  run('docker', ['buildx', 'imagetools', 'create', '--tag', reference, `${from}/${IMAGE}@${built.digest}`], { what: `docker buildx, copying ${IMAGE} into ${registry} by its digest` });
  return { reference, platforms: built.platforms };
}

// Runs `then` with the folder of a copy of the key `key` and a signing configuration of cosign's with no
// transparency log and no timestamp authority, so that a signature is made and checked with the key alone, which
// goes after.
function withKey(key, then) {
  if (!existsSync(key)) throw new Error(`no signing key at ${key}`);
  if (!process.env.COSIGN_PASSWORD) throw new Error('COSIGN_PASSWORD holds the signing key\'s password');
  const work = mkdtempSync(join(tmpdir(), 'konzilo-demo-signing-'));
  try {
    copyFileSync(key, join(work, 'cosign.key'));
    writeFileSync(join(work, 'signing-config.json'), runTool('cosign', {}, ['signing-config', 'create'], 'writing a signing configuration with no transparency log'));
    return then(work);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

// Signs the image in the registry, its index and each platform's image, with the key `key`, and attests each
// platform's list of contents with it, in the registry beside them.
function sign({ published: { reference, platforms }, out, key, auth, network }) {
  withKey(key, (work) => {
    const http = onLoopback(reference) ? ['--allow-http-registry'] : [];
    const cosign = (args, what) => runTool('cosign', { network, auth, mounts: [`${work}:/signing:ro`, `${resolve(out, 'lists')}:/lists:ro`], env: ['COSIGN_PASSWORD'] }, args, what);
    cosign(['sign', '--key', '/signing/cosign.key', '--signing-config', '/signing/signing-config.json', '--recursive', '--yes', ...http, reference], `signing ${IMAGE}`);
    const repository = reference.slice(0, reference.indexOf('@'));
    for (const [platform, digest] of Object.entries(platforms)) {
      cosign(['attest', '--key', '/signing/cosign.key', '--signing-config', '/signing/signing-config.json', '--type', 'spdxjson', '--predicate', `/lists/${listName(platform)}.spdx.json`, '--yes', ...http, `${repository}@${digest}`], `attesting ${IMAGE}'s list for ${platform}`);
    }
  });
}

// Tags the signed image in `registry` with each of `tags`, the index as it is, and reads each tag back.
function tag({ registry, published: { reference }, tags }) {
  const digest = reference.slice(reference.indexOf('@') + 1);
  for (const one of tags) {
    run('docker', ['buildx', 'imagetools', 'create', '--tag', `${registry}/${IMAGE}:${one}`, reference], { what: `docker buildx, tagging ${IMAGE} ${one}` });
    const tagged = digestOf(run('docker', ['buildx', 'imagetools', 'inspect', '--raw', `${registry}/${IMAGE}:${one}`], { capture: true, what: `docker buildx, reading ${IMAGE}:${one}` }));
    if (tagged !== digest) throw new Error(`${registry}/${IMAGE}:${one} names ${tagged}, not the image signed, ${digest}`);
  }
}

// The release's steps, each a function, which a test may stand in for.
export const STEPS = { stage: localRegistry, build, list, scan, publish, sign, tag };

// Makes the release `version` of the image into `registry`, as the header says, each step by `steps`, with `out`
// its folder, `key` the signing key's file, `auth` how cosign signs in to the registry, `site` the commit the site
// is built from, `network` how cosign reaches the registry, `stageName` the stage's container's name, and `say` what
// tells of each step: what was published, { reference, platforms }, as `out`/image.json records it.
export async function release({ registry, version, out, key, auth, network, site = 'HEAD', stageName = `kdemo-img-release-stage-${process.pid}`, day = today(), say = (text) => console.log(`image:release: ${text}`) }, steps = STEPS) {
  if (out) mkdirSync(out, { recursive: true });
  say(`starting the release's own registry, ${stageName}`);
  const stage = await steps.stage(stageName);
  try {
    say(`building ${IMAGE} ${version} for ${PLATFORMS.join(' and ')} into ${stage.registry}`);
    const built = await steps.build({ stage, version, site });
    say('listing what each platform\'s image holds');
    steps.list({ stage, built, out });
    say('scanning the lists');
    const said = steps.scan({ built, out, day });
    if (!said.passed) throw new Error(`the scan stops the release:\n${said.text}`);
    if (said.counted) say(`the scan passes: ${said.counted}`);
    say(`copying the image into ${registry} by its digest, ${built.digest}`);
    const published = steps.publish({ stage, built, registry });
    if (out) writeFileSync(join(out, 'image.json'), `${JSON.stringify({ registry, version, ...published }, null, 2)}\n`);
    say('signing the image and attesting its lists');
    steps.sign({ published, out, key, auth, network });
    say(`tagging it ${TAGS(version).join(' and ')}`);
    steps.tag({ registry, published, tags: TAGS(version) });
    return published;
  } finally {
    stage.remove();
  }
}

// --- Reading the release as anyone does. ---

// The answer of `url`, asked as one signed out: where the registry answers with where to get a token, as GitHub's
// does, with the token it gives anyone.
async function signedOut(url, headers) {
  const first = await fetch(url, { headers });
  const challenge = first.status === 401 ? first.headers.get('www-authenticate') ?? '' : '';
  if (!/^Bearer /i.test(challenge)) return first;
  const said = Object.fromEntries([...challenge.matchAll(/(\w+)="([^"]*)"/g)].map(([, name, value]) => [name, value]));
  const asking = new URL(said.realm);
  for (const name of ['service', 'scope']) if (said[name]) asking.searchParams.set(name, said[name]);
  const given = await fetch(asking);
  if (!given.ok) return first;
  const { token, access_token: access } = await given.json();
  return fetch(url, { headers: { ...headers, authorization: `Bearer ${token ?? access}` } });
}

// The index `<registry>/<IMAGE>:<tag>` names, read from its registry signed out: { digest, platforms }.
async function indexOf(registry, tagged) {
  const [host, ...path] = registry.split('/');
  const url = `${onLoopback(registry) ? 'http' : 'https'}://${host}/v2/${[...path, IMAGE].join('/')}/manifests/${tagged}`;
  const answer = await signedOut(url, { accept: 'application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json' });
  if (!answer.ok) throw new Error(`${registry}/${IMAGE}:${tagged}: its registry answered ${answer.status}`);
  const bytes = Buffer.from(await answer.arrayBuffer());
  return { digest: digestOf(bytes), platforms: platformsIn(bytes.toString('utf8')) };
}

// The address of the Docker this machine's Docker config leads to, for a run with a config of its own, which holds no
// context.
const dockerHost = () => process.env.DOCKER_HOST || run('docker', ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'], { capture: true, what: 'docker context, reading where Docker is' }).trim();

// Checks the release `version` in `registry` as anyone reads it, signed out, against the public key in the file `key`,
// with `network` how cosign reaches the registry, as the header says.
export async function check({ registry, version, key = process.env.KONZILO_SIGNING_PUBLIC_KEY, network, say = (text) => console.log(`image:release: ${text}`) }) {
  const { digest, platforms } = await indexOf(registry, version);
  const missing = PLATFORMS.filter((platform) => !platforms[platform]);
  if (missing.length > 0) throw new Error(`${registry}/${IMAGE}:${version} holds no image for ${missing.join(', ')}`);
  for (const other of TAGS(version).slice(1)) {
    const named = (await indexOf(registry, other)).digest;
    if (named !== digest) throw new Error(`${registry}/${IMAGE}:${other} names ${named}, not ${version}'s, ${digest}`);
  }
  const repository = `${registry}/${IMAGE}`;
  const config = mkdtempSync(join(tmpdir(), 'konzilo-demo-signed-out-'));
  const env = { ...process.env, DOCKER_CONFIG: config, DOCKER_HOST: dockerHost() };
  const pulled = [];
  let against = key;
  try {
    if (!key) {
      against = join(config, 'image-signing-key.pub');
      writeFileSync(against, await coreKey(core().version));
    }
    say(`${TAGS(version).join(' and ')} name ${digest}; pulling it for ${PLATFORMS.join(' and ')}, signed out`);
    for (const platform of PLATFORMS) {
      run('docker', ['pull', '--quiet', '--platform', platform, `${repository}@${digest}`], { capture: true, env, what: `docker, pulling ${repository}@${digest} for ${platform} signed out` });
      pulled.push(`${repository}@${digest}`);
    }
    const options = { network, mounts: [`${resolve(against)}:/cosign.pub:ro`] };
    const http = onLoopback(registry) ? ['--allow-http-registry'] : [];
    const under = PLATFORMS.map((platform) => `${repository}@${platforms[platform]}`);
    say('checking the signatures of its index and of each platform\'s image');
    runTool('cosign', options, ['verify', '--key', '/cosign.pub', '--insecure-ignore-tlog=true', '--output', 'text', ...http, `${repository}@${digest}`, ...under], `checking the signatures of ${IMAGE} ${version}`, { env });
    say('checking each platform\'s attested list of contents');
    const said = runTool('cosign', options, ['verify-attestation', '--key', '/cosign.pub', '--insecure-ignore-tlog=true', '--type', 'spdxjson', ...http, ...under], `checking the lists of contents of ${IMAGE} ${version}`, { env });
    // Each envelope cosign verified, a line, whose statement names the image it lists.
    const attested = new Set();
    for (const line of said.split('\n')) {
      if (!line.trim().startsWith('{')) continue;
      const statement = JSON.parse(Buffer.from(JSON.parse(line).payload, 'base64').toString('utf8'));
      if (statement.predicateType !== 'https://spdx.dev/Document') continue;
      for (const { digest: one } of statement.subject ?? []) if (one?.sha256) attested.add(`sha256:${one.sha256}`);
    }
    for (const platform of PLATFORMS) if (!attested.has(platforms[platform])) throw new Error(`${IMAGE} ${version}, ${platform}: no list of its contents attested by the key`);
    say(`${version}: ${digest}, pulled signed out for both platforms, its index's and each platform's signature and each platform's list checked against ${key || `Konzilo's key at the tag v${core().version}`}`);
    return { digest, platforms };
  } finally {
    if (pulled.length > 0) spawnSync('docker', ['image', 'rm', `${repository}@${digest}`], { stdio: 'ignore', env });
    rmSync(config, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const stageName = `kdemo-img-release-stage-${process.pid}`;
  // A release stopped by a signal takes its own registry with it.
  for (const [signal, number] of [['SIGINT', 2], ['SIGTERM', 15]]) {
    process.once(signal, () => {
      spawnSync('docker', ['rm', '--force', '--volumes', stageName], { stdio: 'ignore' });
      process.exit(128 + number);
    });
  }
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      version: { type: 'string' },
      registry: { type: 'string', default: 'ghcr.io/konzilo' },
      out: { type: 'string' },
      key: { type: 'string' },
      auth: { type: 'string' },
      network: { type: 'string' },
      site: { type: 'string', default: 'HEAD' },
    },
  });
  try {
    if (!values.version) throw new Error('--version is needed');
    if (positionals[0] === 'check') {
      await check({ registry: values.registry, version: values.version, network: values.network, ...(values.key ? { key: values.key } : {}) });
    } else if (positionals.length === 0) {
      if (!values.out || !values.key) throw new Error('--out and --key are needed');
      const published = await release({ ...values, stageName });
      console.log(`image:release: ${values.registry}/${IMAGE} ${TAGS(values.version).join(' and ')}, ${published.reference}`);
    } else {
      throw new Error('usage: release.mjs [check] --version X.Y.Z [--option value]…');
    }
  } catch (error) {
    console.error(`image:release: ${error.message}`);
    process.exitCode = 1;
  }
}
