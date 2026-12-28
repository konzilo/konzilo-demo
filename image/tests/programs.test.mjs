// The check that search answers, against a small web server of the test's own: results, none, an error, and
// silence; and where the start asks it, the data sources, the backup and the service's roles; and the folders the
// image makes and its preparation keeps, alike.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { BACKUP_STATE, environmentOf, FORM_RECIPIENTS, MAIL_PORT, PROGRAMS, searchCheck, SERVICE_PATH, SOURCES_READY, START, WEB_ASKED_PORT } from '../runtime/programs.mjs';

let answer = () => {};
const server = createServer((request, response) => answer(request, response));
let base;
before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
  server.closeAllConnections();
  server.close();
});
const json = (status, body) => (request, response) => {
  response.writeHead(status, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(body));
};

describe('searchCheck', () => {
  test('answers when the search finds something', async () => {
    let asked;
    answer = (request, response) => {
      asked = request.url;
      json(200, { found: 2, hits: [{ document: { title: 'Battery storage' } }, { document: { title: 'Peak shaving' } }] })(request, response);
    };
    const check = searchCheck(`${base}/_konzilo/search?q=battery`);
    assert.equal(await check.ready(), true);
    assert.equal(asked, '/_konzilo/search?q=battery');
  });

  test('does not answer when the search finds nothing, and says so', async () => {
    answer = json(200, { found: 0, hits: [] });
    const check = searchCheck(`${base}/_konzilo/search?q=battery`);
    assert.equal(await check.ready(), false);
    assert.equal(check.lastAnswer(), 'status 200 with no results');
  });

  test('does not answer when the route answers with an error, and says which', async () => {
    answer = json(503, { message: 'Not Ready or Lagging' });
    const check = searchCheck(`${base}/_konzilo/search?q=battery`);
    assert.equal(await check.ready(), false);
    assert.equal(check.lastAnswer(), 'status 503: {"message":"Not Ready or Lagging"}');
  });

  test('says what a page answered in place of search in one short line', async () => {
    answer = (request, response) => {
      response.writeHead(404, { 'Content-Type': 'text/html' });
      response.end(`<!DOCTYPE html>\n<html lang="en-GB">\n  <head><title>Page not found</title></head>${' '.repeat(50)}<body>${'x'.repeat(500)}</body></html>`);
    };
    const check = searchCheck(`${base}/_konzilo/search?q=battery`);
    assert.equal(await check.ready(), false);
    assert.equal(check.lastAnswer(), 'status 404: <!DOCTYPE html> <html lang="en-GB"> <head><title>Page not fo');
  });

  test('does not answer when nothing answers within its time', async () => {
    answer = () => {};
    const check = searchCheck(`${base}/_konzilo/search?q=battery`, { timeoutMs: 200 });
    const t0 = Date.now();
    assert.equal(await check.ready(), false);
    assert.ok(Date.now() - t0 < 2000);
    assert.match(check.lastAnswer(), /^no answer: /);
  });

  test('does not answer when nothing listens', async () => {
    const check = searchCheck('http://127.0.0.1:9/_konzilo/search?q=battery');
    assert.equal(await check.ready(), false);
    assert.match(check.lastAnswer(), /^no answer: /);
  });
});

describe('the start', () => {
  test('searches the public site for the search page\'s example once the web server and Typesense answer, before the ready line', () => {
    const stage = START.findIndex((names) => names.includes('search'));
    assert.ok(stage > 0, 'search is checked in a later stage');
    assert.ok(START.slice(0, stage).flat().includes('web') && START.slice(0, stage).flat().includes('typesense'));
    assert.equal(PROGRAMS.search.command, undefined, 'it is a check, which nothing starts');
    assert.notEqual(PROGRAMS.search.background, true, 'the ready line waits for it');
  });

  test('starts the data sources, which only the editors\' service asks, last, in a work folder of their own, and waits for the file they write when ready', () => {
    assert.ok(START.at(-1).includes('sources'));
    assert.ok(START.slice(0, -1).flat().includes('editors'));
    assert.deepEqual(PROGRAMS.sources.command, ['node', '/konzilo/bin/konzilo-sources.js']);
    assert.equal(PROGRAMS.sources.environment.KONZILO_FOLDER_WORK, '/sources-work');
    assert.equal(PROGRAMS.sources.environment.KONZILO_SOURCE_PRIVATE_HOSTS, '');
    assert.equal(SOURCES_READY, '/tmp/ready');
    assert.notEqual(PROGRAMS.sources.background, true, 'the ready line waits for it');
  });

  test('has the builder ask each video\'s service, as the core\'s Compose does by default', () => {
    assert.equal(environmentOf(PROGRAMS.builder, {}).KONZILO_VIDEO_SERVICES, 'on');
  });

  test('runs the local mailbox from the start, its page at the fifth port and its SMTP port on the loopback alone', () => {
    assert.equal(MAIL_PORT, 8084);
    assert.ok(START[0].includes('mailbox'), 'it starts with the first stage, before anything that mails');
    assert.deepEqual(PROGRAMS.mailbox.command, ['mailpit', '--listen', '0.0.0.0:8084', '--smtp', '127.0.0.1:1025']);
    assert.equal(PROGRAMS.mailbox.environment.MP_DISABLE_VERSION_CHECK, 'true');
    assert.notEqual(PROGRAMS.mailbox.background, true, 'the ready line waits for it');
  });

  test('has the editors\' service and Forgejo mail the local mailbox on the loopback, by the core\'s setting, and no mail written to a log', () => {
    const editors = environmentOf(PROGRAMS.editors, {});
    assert.equal(editors.KONZILO_LOCAL_MAILBOX, 'http://localhost:8084');
    assert.equal(editors.KONZILO_PEER_MAILBOX, '127.0.0.1:1025');
    assert.equal(`${editors.KONZILO_FORGEJO_SMTP_ADDR}:${editors.KONZILO_FORGEJO_SMTP_PORT}`, editors.KONZILO_PEER_MAILBOX, 'Forgejo\'s SMTP server is the mailbox\'s address, so the Users page says its mail lands there');
    assert.equal(editors.KONZILO_FORGEJO_MAIL, 'true');
    assert.equal(editors.KONZILO_FORGEJO_MAIL_PROTOCOL, 'smtp');
    assert.equal('KONZILO_MAIL_TO_LOG' in editors, false);
    assert.deepEqual(PROGRAMS.editors.command, ['node', '/konzilo/bin/konzilo-service.js', 'editors']);
  });

  test('gives each form the site description declares a fictional recipient at example.com', async () => {
    const { readFile } = await import('node:fs/promises');
    const { forms } = JSON.parse(await readFile(new URL('../../site-description.json', import.meta.url), 'utf8'));
    assert.deepEqual(Object.keys(FORM_RECIPIENTS).sort(), Object.keys(forms).sort());
    for (const address of Object.values(FORM_RECIPIENTS)) assert.match(address, /^[a-z-]+@example\.com$/);
  });

  test('runs the backup idle in the last stage, with no destination whatever the visitor\'s environment holds, and waits for the state it writes', () => {
    assert.ok(START.at(-1).includes('backup'));
    assert.ok(START.slice(0, -1).flat().includes('editors'), 'the editors\' service, which reads its state, starts before it');
    assert.deepEqual(PROGRAMS.backup.command, ['node', '/konzilo/bin/konzilo-backup.js']);
    const backup = environmentOf(PROGRAMS.backup, { KONZILO_BACKUP_1: 'sftp:backup@backups.example:/ampfield', KONZILO_BACKUP_2: 'rclone:drive:ampfield' });
    for (const number of [1, 2, 3]) assert.equal(backup[`KONZILO_BACKUP_${number}`], '', `KONZILO_BACKUP_${number} is empty`);
    assert.equal(backup.KONZILO_SITE, 'ampfield', 'it names its archives by the site');
    assert.equal(BACKUP_STATE, '/backup-control/state.json');
    assert.notEqual(PROGRAMS.backup.background, true, 'the ready line waits for it');
  });

  // The status address, /_konzilo/health on the admin host, says whether every program answers, and the service learns
  // it of the visitors' role and the preview from the web server.
  test('has the editors\' service ask the web server on the loopback whether the visitors\' service and the preview answer', () => {
    assert.equal(WEB_ASKED_PORT, 2082);
    assert.equal(environmentOf(PROGRAMS.editors, {}).KONZILO_PEER_WEB, 'http://127.0.0.1:2082');
  });

  test('has the live preview alone started again as it ends itself, which it does after a purge', () => {
    assert.deepEqual(Object.keys(PROGRAMS).filter((name) => PROGRAMS[name].startsAgain), ['preview']);
  });

  test('gives Typesense no more threads than the core\'s Compose does', () => {
    const { command } = PROGRAMS.typesense;
    for (const [option, value] of [['--thread-pool-size', '1'], ['--num-collections-parallel-load', '1']]) assert.equal(command[command.indexOf(option) + 1], value, option);
  });

  test('runs the service\'s two roles with a PATH of /usr/local/bin alone, as the core\'s service image does, by the same command', () => {
    assert.equal(SERVICE_PATH, '/usr/local/bin');
    for (const role of ['editors', 'visitors']) {
      const environment = environmentOf(PROGRAMS[role], { PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin' });
      assert.equal(environment.PATH, '/usr/local/bin', `the ${role}' PATH`);
      assert.deepEqual(PROGRAMS[role].command, ['node', '/konzilo/bin/konzilo-service.js', role]);
      assert.equal(environment.KONZILO_LISTEN, '127.0.0.1');
    }
    for (const name of Object.keys(PROGRAMS).filter((one) => !['editors', 'visitors'].includes(one))) {
      assert.equal(PROGRAMS[name].environment?.PATH, undefined, `${name} keeps the image's PATH`);
    }
  });
});

// The folders: every one base.sh makes and gives to `node` is one the preparation writes to the state's tar, and the
// backup's three are among those every copy starts with empty, the web server reading its marks by its own name.
describe('the folders', () => {
  const base = readFileSync(new URL('../base.sh', import.meta.url), 'utf8');
  const prepare = readFileSync(new URL('../runtime/prepare.mjs', import.meta.url), 'utf8');
  const listIn = (name) => [...new RegExp(`const ${name} = \\[([^\\]]*)\\]`).exec(prepare)[1].matchAll(/'([^']+)'/g)].map((found) => found[1]);
  const made = /folders="([^"]*)"/.exec(base)[1].split(/\s+/).filter(Boolean);

  test('base.sh is a script sh reads', () => {
    const read = spawnSync('sh', ['-n', fileURLToPath(new URL('../base.sh', import.meta.url))], { encoding: 'utf8' });
    assert.equal(read.status, 0, read.stderr);
  });

  test('base.sh makes exactly the folders the preparation keeps', () => {
    assert.deepEqual([...made].sort(), [...listIn('STATE')].sort());
  });

  test('the backup\'s folders start empty in every copy, and the web server reads its marks at /srv/backup-control', () => {
    for (const folder of ['/backup-control', '/backup-work', '/purges-made']) {
      assert.ok(made.includes(folder), `base.sh makes ${folder}`);
      assert.ok(listIn('EMPTY').includes(folder), `${folder} starts empty`);
    }
    for (const folder of listIn('EMPTY')) assert.ok(made.includes(folder), `${folder}, emptied, is made`);
    assert.match(base, /^ln -s \/backup-control \/srv\/backup-control$/m);
  });

  test('takes Debian\'s updates before it installs', () => {
    assert.ok(base.indexOf('apt-get upgrade') > base.indexOf('apt-get update'));
    assert.ok(base.indexOf('apt-get upgrade') < base.indexOf('apt-get install'));
  });

  // As the core's builder image does: Debian's Git, Git LFS from the core, and then neither apt, dpkg nor Perl's
  // CPAN, their record staying, so that the list of the image's contents names what is in it.
  test('installs Git with the core\'s Git LFS, then removes CPAN, apt and dpkg, after everything it installs', () => {
    const install = /^apt-get install .*$/m.exec(base)[0];
    assert.doesNotMatch(install, /git-lfs/, 'no Debian Git LFS');
    assert.match(install, /\bgit\b/);
    assert.match(base, /^test -x \/usr\/local\/bin\/git-lfs\b/m, 'the core\'s Git LFS is there before it is set up');
    assert.match(base, /^git lfs install --skip-repo --system\b/m);
    const gone = ['rm -rf /usr/bin/cpan', 'apt-get purge', 'dpkg --purge'].map((step) => base.indexOf(step));
    assert.ok(gone.every((at) => at > base.indexOf(install)), 'each goes after the install');
    assert.deepEqual([...gone].sort((a, b) => a - b), gone, 'CPAN, then apt, then dpkg');
    assert.match(base, /apt-get purge -qq -y --allow-remove-essential --auto-remove apt\b/);
    assert.match(base, /dpkg --purge --force-remove-essential --force-depends dpkg\b/);
    assert.doesNotMatch(base, /rm [^\n]*\/var\/lib\/dpkg/, 'dpkg\'s record stays');
  });
});

// What Compose runs before Forgejo, in two containers, one after the other, the preparation runs before it starts
// Forgejo, so that the image's state holds a key of the site's own: the core's init.sh, which asks for Forgejo's
// environment-to-ini, and its konzilo-forgejo-secrets.js, which finds Forgejo's data at /forgejo-data.
describe('what runs before Forgejo', () => {
  const dockerfile = readFileSync(new URL('../../Dockerfile', import.meta.url), 'utf8');
  const prepare = readFileSync(new URL('../runtime/prepare.mjs', import.meta.url), 'utf8');
  const stage = /^FROM [^\n]* AS prepare$([\s\S]*?)^FROM /m.exec(dockerfile)[1];

  test('is both of the core\'s programs, in Compose\'s order, and then the key looked for', () => {
    const at = ["'/konzilo/compose/forgejo/init.sh'", "'/konzilo/bin/konzilo-forgejo-secrets.js'", 'keyOf(FORGEJO_HOME) ===', "start('forgejo')"].map((step) => prepare.indexOf(step));
    assert.ok(at.every((one) => one > 0), JSON.stringify(at));
    assert.deepEqual([...at].sort((a, b) => a - b), at);
  });

  test('finds the image\'s environment-to-ini on its PATH, and Forgejo\'s data where Compose has it', () => {
    assert.match(stage, /^COPY --from=image .*\bruntime\/environment-to-ini\.mjs\b.* \/konzilo-demo\/$/m);
    assert.match(stage, /chmod 755 \/konzilo-demo\/environment-to-ini\.mjs && ln -s \/konzilo-demo\/environment-to-ini\.mjs \/usr\/local\/bin\/environment-to-ini\b/);
    assert.match(stage, /ln -s \/var\/lib\/gitea \/forgejo-data\b/);
  });

  test('leaves no copy of the key outside Forgejo\'s settings', () => {
    assert.match(prepare, /'\/tmp\/secret-key'/);
  });
});

// Everything of the core comes from the core's own images, by the digests its release names (image/lib/core.mjs), for
// the target and for the build machine alike: the core with Astro, Caddy, the editor and Git LFS, none of them built or
// installed here, and none from a makers' image of its own.
describe('what is the core\'s', () => {
  const dockerfile = readFileSync(new URL('../../Dockerfile', import.meta.url), 'utf8');
  const stages = Object.fromEntries([...dockerfile.matchAll(/^FROM (?:--platform=(\S+) )?(\S+) AS (\S+)$/gm)].map(([, platform, from, name]) => [name, { platform, from }]));

  test('takes the web server\'s and the builder\'s images by the references the build passes', () => {
    assert.deepEqual(stages['core-web'], { platform: undefined, from: '${CORE_WEB}' });
    assert.deepEqual(stages['core-web-here'], { platform: '$BUILDPLATFORM', from: '${CORE_WEB}' });
    assert.deepEqual(stages['core-builder'], { platform: undefined, from: '${CORE_BUILDER}' });
    assert.deepEqual(stages['core-builder-here'], { platform: '$BUILDPLATFORM', from: '${CORE_BUILDER}' });
    assert.ok(!Object.values(stages).some(({ from }) => /^caddy:/.test(from)), 'no stage of Caddy\'s makers\' image');
  });

  test('copies the core, Caddy, its Caddyfile, the editor and Git LFS from them alone', () => {
    const copies = (path) => [...new Set([...dockerfile.matchAll(/^COPY --from=(\S+) (\S+) /gm)].filter(([, , named]) => named.endsWith(path)).map(([, from, named]) => `${from} ${named}`))].sort();
    assert.deepEqual(copies('/caddy'), ['core-web /usr/bin/caddy', 'core-web-here /usr/bin/caddy']);
    assert.deepEqual(copies('/Caddyfile'), ['core-web /etc/caddy/Caddyfile', 'core-web-here /etc/caddy/Caddyfile']);
    assert.deepEqual(copies('/srv/admin'), ['core-web /srv/admin', 'core-web-here /srv/admin']);
    assert.deepEqual(copies('/git-lfs'), ['core-builder /usr/local/bin/git-lfs', 'core-builder-here /usr/local/bin/git-lfs']);
    // The two stages that put the release's Compose files beside the builder image's core, and those that take it there.
    assert.deepEqual(copies('/konzilo'), ['core-builder /konzilo', 'core-builder-here /konzilo', 'core-here /konzilo', 'core-target /konzilo']);
  });

  test('installs and builds nothing of the core\'s', () => {
    assert.doesNotMatch(dockerfile, /\bnpm (ci|install)\b/);
    assert.doesNotMatch(dockerfile, /build-editor/);
  });

  test('has Git LFS in place before the Debian base is made, on the target and on the build machine', () => {
    for (const [stage, from] of [['base', 'core-builder'], ['base-here', 'core-builder-here']]) {
      const body = new RegExp(`^FROM [^\\n]* AS ${stage}$([\\s\\S]*?)^FROM `, 'm').exec(dockerfile)[1];
      assert.ok(body.indexOf(`COPY --from=${from} /usr/local/bin/git-lfs /usr/local/bin/git-lfs`) >= 0, stage);
      assert.ok(body.indexOf('COPY --from=') < body.indexOf('RUN sh /tmp/base.sh'), `${stage}: before base.sh`);
    }
  });
});
