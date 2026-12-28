#!/usr/bin/env node
// When the image is built, in the Dockerfile's stage `prepare`: what a first start of the core's Compose project
// does, done once, so that each start of the image takes seconds. Forgejo's setup (the core's init.sh, and its
// konzilo-forgejo-secrets.js, before Forgejo first starts), the seed (the core's seed.js) with the demo's three people, after the demo content is read as the seed reads it and found
// to hold no mark of a publishing set the seed would read as none, with the local mailbox running, as a local copy
// has it, for whatever Forgejo mails meanwhile; each of the site's forms given its fictional recipient; the sign-in
// pages' buttons, the builder's first build with its search index, and the preview's copy of the site; then
// everything stopped cleanly, and the state it left written to one tar, which the Dockerfile copies into the image
// for each target.
//
//   node prepare.mjs <state tar to write>
//
// It runs as `node`, with the network, and with /run/secrets on a tmpfs, where it writes the passwords the
// core's scripts read, so that none of them is in a layer: the people's, which people.json holds and the sign-in
// pages show, and the instance's, made at random here and kept nowhere.

import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

import { writeAppIni } from './app-ini.mjs';
import { ADMIN, BUILT, ENVIRONMENT, environmentOf, FORGEJO_ENVIRONMENT, FORGEJO_HOME, FORGEJO_INI, FORM_RECIPIENTS, MAIL_PORT, PEOPLE, PROGRAMS } from './programs.mjs';
// The site's own, read where the Dockerfile's stage `site` put the site, as the seed reads it.
import { readAsSeeded } from '/site/scripts/lib/seed-reading.mjs';

// Every folder that holds state, as Compose has a volume for each; base.sh makes them, given to `node`.
const STATE = ['/var/lib/gitea', '/typesense-data', '/typesense-secret', '/state', '/builder-secret', '/preview-secret',
  '/editors-secret', '/purge-secret', '/accounts-secret', '/builder-work', '/preview-work', '/purge-work', '/public',
  '/admin-config', '/control', '/purge-control', '/accounts-control', '/sources-work', '/sources-control', '/thumbnails',
  '/search-route', '/service-data', '/not-found', '/not-found-log', '/searches', '/searches-log', '/share-releases',
  '/backup-control', '/backup-work', '/purges-made', '/caddy'];
// Those whose volumes are transient or made again by the program that uses them, which every copy starts with
// empty, as a restore begins without them (the core's compose/README.md, What each volume holds).
const EMPTY = ['/purge-work', '/purge-control', '/accounts-control', '/sources-work', '/sources-control', '/not-found',
  '/not-found-log', '/searches', '/searches-log', '/share-releases', '/backup-control', '/backup-work', '/purges-made'];
const LOGS = '/tmp/prepare-logs';
const SECRETS = '/run/secrets';
const FOOTER = `${FORGEJO_HOME}/custom/templates/custom/footer.tmpl`;
// The site, where the core's seed reads it (its compose/seed/seed.js, `SITE`).
const SITE_FOLDER = '/site';
// The service's data, where the editors' service opens it (the core's bin/konzilo-service.js).
const SERVICE_DATA = '/service-data';

const out = process.argv[2];
const started = Date.now();
const say = (line) => console.log(`prepare [${((Date.now() - started) / 1000).toFixed(1).padStart(6)} s] ${line}`);
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
mkdirSync(LOGS, { recursive: true });
const running = new Map();

const tail = (name, lines = 40) => {
  try {
    return readFileSync(`${LOGS}/${name}.log`, 'utf8').split('\n').slice(-lines).join('\n');
  } catch {
    return '(no log)';
  }
};

// A program of programs.mjs, or a command of its own, started in a process group of its own with its output in
// a log; `exited` settles when it ends.
function start(name, { command = PROGRAMS[name].command, environment = environmentOf(PROGRAMS[name] ?? {}), cwd = '/' } = {}) {
  const log = createWriteStream(`${LOGS}/${name}.log`, { flags: 'a' });
  const child = spawn(command[0], command.slice(1), { env: environment, cwd, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  child.stdout.pipe(log);
  child.stderr.pipe(log);
  child.exited = new Promise((resolve) => child.on('close', (code, signal) => {
    running.delete(name);
    resolve(code ?? signal);
  }));
  running.set(name, child);
  return child;
}

// Runs a command to its end, its output in a log of its own, and stops the build if it fails.
async function run(name, command, environment, cwd) {
  const status = await start(name, { command, environment, cwd }).exited;
  if (status !== 0) throw new Error(`${name} ended with ${status}:\n${tail(name)}`);
}

async function answering(name, seconds = 120) {
  const until = Date.now() + seconds * 1000;
  const child = running.get(name);
  while (Date.now() < until) {
    if (!running.has(name)) throw new Error(`${name} stopped while it was awaited:\n${tail(name)}`);
    if (await PROGRAMS[name].ready()) return;
    await pause(200);
  }
  throw new Error(`${name} did not answer within ${seconds} s${child ? '' : ' (it never started)'}:\n${tail(name)}`);
}

async function stopAll() {
  const children = [...running.values()];
  for (const child of children) {
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      // gone already
    }
  }
  const late = setTimeout(() => children.forEach((child) => {
    try {
      process.kill(-child.pid, 'SIGKILL');
    } catch {
      // gone already
    }
  }), 10_000);
  await Promise.all(children.map((child) => child.exited));
  clearTimeout(late);
}

const instanceToken = () => readFileSync('/state/instance-token', 'utf8').trim();
const forgejoApi = async (method, path, body) => {
  const answer = await fetch(`${ENVIRONMENT.KONZILO_PEER_FORGEJO}/api/v1${path}`, {
    method,
    headers: { authorization: `token ${instanceToken()}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!answer.ok) throw new Error(`${method} ${path}: ${answer.status} ${await answer.text()}`);
};

// Each form's recipient, kept in the service's data through the core's own store, as the Mail page keeps an Admin's
// (the core's src/service/mail-admin.js), with no retention of its own; the mail's settings are left unkept, so that
// the Mail page starts at the local mailbox, as on a local copy. The store is made here, so every copy shares its key,
// as it shares the seed's people, passwords and keys.
async function keepRecipients() {
  const { forms = {} } = JSON.parse(readFileSync(`${SITE_FOLDER}/site-description.json`, 'utf8'));
  const missing = Object.keys(forms).filter((form) => !Object.hasOwn(FORM_RECIPIENTS, form));
  const unknown = Object.keys(FORM_RECIPIENTS).filter((form) => !Object.hasOwn(forms, form));
  if (missing.length > 0 || unknown.length > 0) throw new Error(`the forms' recipients do not match the site description's forms: ${missing.length > 0 ? `none for ${missing.join(', ')}` : ''}${missing.length > 0 && unknown.length > 0 ? '; ' : ''}${unknown.length > 0 ? `${unknown.join(', ')} declared nowhere` : ''}`);
  const { openStore, STORE_FILE } = await import('/konzilo/src/service/store.js');
  const store = openStore(`${SERVICE_DATA}/${STORE_FILE}`);
  try {
    for (const [form, address] of Object.entries(FORM_RECIPIENTS)) store.setFormSettings(form, { recipients: [address], retention: null });
  } finally {
    store.close();
  }
}

async function prepare() {
  // The passwords the core's scripts read from Compose's secrets.
  writeFileSync(`${SECRETS}/instance-password`, `${randomBytes(24).toString('base64url')}\n`, { mode: 0o600 });
  writeFileSync(`${SECRETS}/account-password`, `${ADMIN.password}\n`, { mode: 0o600 });
  for (const person of PEOPLE) writeFileSync(`${SECRETS}/account-password-${person.user}`, `${person.password}\n`, { mode: 0o600 });
  // The password of the SMTP server Forgejo sends its mail through, as Compose gives a local copy it: the core's
  // empty one, since Forgejo sends its mail to the local mailbox, which asks for none.
  copyFileSync('/konzilo/compose/forgejo/no-password', `${SECRETS}/forgejo-smtp-password`);

  // Forgejo's setup, as Compose's forgejo-init does it with the core's init.sh, from an app.ini written from the
  // settings compose.yaml gives Forgejo. Its SMTP server is the mailbox on the loopback, as the image's settings
  // name it to the editors' service too (programs.mjs).
  for (const folder of [FORGEJO_ENVIRONMENT.HOME, FORGEJO_ENVIRONMENT.GITEA_TEMP]) mkdirSync(folder, { recursive: true, mode: 0o700 });
  writeAppIni({ composeFile: '/konzilo/compose/compose.yaml', out: FORGEJO_INI, environment: { ...process.env, ...ENVIRONMENT } });
  const forgejoEnvironment = { ...process.env, ...FORGEJO_ENVIRONMENT };
  // The editor's origin, which Compose gives forgejo-init alone, and which init.sh writes into the core's footer, the
  // link beside a recovery key that goes on to the editor (Konzilo 0.35.0, ADR 0007).
  await run('forgejo-init', ['sh', '/konzilo/compose/forgejo/init.sh'], { ...forgejoEnvironment, KONZILO_ADMIN_ORIGIN: ENVIRONMENT.KONZILO_ADMIN_ORIGIN });
  // What Compose's forgejo-secrets does next, before Forgejo starts (Konzilo 0.46.0): it gives the administrator, whom
  // init.sh makes with a password nobody is told, the one in /run/secrets, and sees to it that Forgejo's settings hold
  // the site's own key, by which it locks people's second factors (the core's ADR 0005 and ADR 0007). It ends well
  // where a site goes on without a key too, and says so, so the key is looked for here.
  await run('forgejo-secrets', ['node', '/konzilo/bin/konzilo-forgejo-secrets.js'], environmentOf({}));
  const { keyOf } = await import('/konzilo/src/forgejo-secrets/key.js');
  if (keyOf(FORGEJO_HOME) === '') throw new Error(`Forgejo's settings hold no key of the site's own:\n${tail('forgejo-secrets')}`);
  say('Forgejo is set up, with a key of the site\'s own');

  start('mailbox');
  start('forgejo');
  start('web');
  await Promise.all([answering('mailbox'), answering('forgejo'), answering('web')]);
  say('the mailbox, Forgejo and the web server answer');

  // The demo content as the seed is about to read it: the seed says each mark of a publishing set it reads as none
  // and goes on, so the preparation stops here, naming each post and mark, as `konzilo run check:seed` does.
  await readAsSeeded({ core: '/konzilo', site: SITE_FOLDER, now: new Date() });
  say('the demo content holds no mark of a publishing set the seed reads as none');
  await run('seed', ['node', '/konzilo/compose/seed/seed.js'], environmentOf({}));
  say(`seeded, with ${PEOPLE.map((person) => `${person.user} as the ${person.role}`).join(', ')}`);
  // The demo's own: each person's full name, which the editor shows.
  for (const person of PEOPLE) {
    await forgejoApi('PATCH', `/admin/users/${person.user}`, { full_name: person.name, login_name: person.user, source_id: 0 });
  }
  await run('buttons', ['node', '/konzilo-demo/buttons/footer.mjs', FOOTER], environmentOf({}));
  say('the sign-in pages have their buttons');
  await keepRecipients();
  say(`the forms' recipients are kept: ${Object.entries(FORM_RECIPIENTS).map(([form, address]) => `${form} to ${address}`).join(', ')}`);

  start('typesense');
  await answering('typesense');
  say('search answers');
  start('builder');
  const until = Date.now() + 30 * 60 * 1000;
  while (!existsSync(BUILT)) {
    if (!running.has('builder')) throw new Error(`the builder stopped before its first build was done:\n${tail('builder', 80)}`);
    if (Date.now() > until) throw new Error(`the builder's first build took more than 30 minutes:\n${tail('builder', 80)}`);
    await pause(500);
  }
  if (/could not be made|unindexed/i.test(tail('builder', 200))) throw new Error(`the builder's first build made no search index:\n${tail('builder', 60)}`);
  say('the builder\'s first build is done, with the search index');

  // The preview's copy of the site, as the preview makes it at its start, in the site's folder.
  await run('preview-copy', ['sh', '/konzilo/compose/builder/prepare-site.sh', PROGRAMS.preview.environment.KONZILO_FOLDER_WORK, '--exclude=./content', '--exclude=./demo-content'], environmentOf(PROGRAMS.preview), '/site');
  mkdirSync('/preview-work/site/content', { recursive: true });
  say('the preview\'s copy of the site is made');

  const mailed = await fetch(`http://127.0.0.1:${MAIL_PORT}/api/v1/messages?limit=1`).then((answer) => answer.json()).then((list) => list.total, () => 'an unknown number of');
  await stopAll();
  say(`everything stopped, and with the mailbox the ${mailed} mails Forgejo sent while the people were made`);

  // What would hold the build's own traces, or is made again at need.
  for (const path of [BUILT, '/tmp/gitea', '/tmp/secret-key', '/builder-work/home/.npm', '/preview-work/home/.npm', '/builder-work/home/.cache', '/preview-work/home/.cache']) {
    rmSync(path, { recursive: true, force: true });
  }
  for (const folder of EMPTY) {
    for (const name of readdirSync(folder)) rmSync(`${folder}/${name}`, { recursive: true, force: true });
  }
  const missing = ['/public/current', '/search-route/search-route.caddy', '/admin-config/config.json', '/purge-secret/token',
    '/builder-secret/migrator-token', '/builder-secret/version-writer-token', '/accounts-secret/token', '/editors-secret/pushes-token', '/editors-secret/feed-token', '/editors-secret/people.json', FOOTER]
    .filter((path) => !existsSync(path));
  if (missing.length > 0) throw new Error(`the first start left no ${missing.join(', ')}\n--- the builder's last lines\n${tail('builder', 60)}\n--- Typesense's last lines\n${tail('typesense', 20)}`);

  const tar = spawnSync('tar', ['-cf', out, '-C', '/', ...STATE.map((folder) => folder.slice(1))], { stdio: 'inherit' });
  if (tar.status !== 0) throw new Error('the state could not be written to its tar');
  say(`the state is in ${out}`);
}

try {
  await prepare();
  rmSync(LOGS, { recursive: true, force: true });
} catch (error) {
  console.error(`prepare: ${error.stack ?? error.message}`);
  for (const name of running.keys()) console.error(`--- the last lines of ${name}\n${tail(name)}`);
  await stopAll();
  process.exit(1);
}
