// Forgejo's app.ini from the settings compose.yaml gives Forgejo, and the image's own environment-to-ini, by which the
// core's script gives it one more.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { iniOf, sectionAndKey, settingsOf, substitute, withSettings } from '../runtime/app-ini.mjs';
import { ENVIRONMENT } from '../runtime/programs.mjs';

// The shape of the core's x-forgejo block, as its compose.yaml has it.
const compose = {
  'x-forgejo': {
    environment: {
      FORGEJO__server__ROOT_URL: 'http://localhost:${KONZILO_PORT_GIT}/',
      FORGEJO__server__HTTP_PORT: '3000',
      FORGEJO__security__COOKIE_REMEMBER_NAME: '${KONZILO_SITE}_remember',
      'FORGEJO__service.explore__DISABLE_USERS_PAGE': 'true',
      FORGEJO__cors__ALLOW_DOMAIN: 'http://localhost:${KONZILO_PORT_ADMIN}',
      FORGEJO__webhook__ALLOWED_HOST_LIST: '${KONZILO_WEBHOOK_HOST:-editors}',
      FORGEJO__git__GC_ARGS: '--prune=now',
      FORGEJO__git_0X2E_config__gc_0X2E_reflogExpireUnreachable: 'now',
      FORGEJO__cron_0X2E_gc_lfs__OLDER_THAN: '1m',
      FORGEJO__mailer__ENABLED: '${KONZILO_FORGEJO_MAIL:-false}',
      FORGEJO__mailer__PROTOCOL: '${KONZILO_FORGEJO_MAIL_PROTOCOL:-}',
      FORGEJO__mailer__SMTP_ADDR: '${KONZILO_FORGEJO_SMTP_ADDR:-}',
      FORGEJO__mailer__SMTP_PORT: '${KONZILO_FORGEJO_SMTP_PORT:-}',
      FORGEJO__mailer__PASSWD__FILE: '/run/secrets/forgejo-smtp-password',
    },
  },
};

describe('app.ini', () => {
  test('substitutes as Compose does', () => {
    assert.equal(substitute('a ${A} b', { A: '1' }), 'a 1 b');
    assert.equal(substitute('${A:-x}', {}), 'x');
    assert.equal(substitute('${A:-x}', { A: '' }), 'x');
    assert.equal(substitute('${A-x}', { A: '' }), '');
    assert.equal(substitute('${A-x}', {}), 'x');
    assert.throws(() => substitute('${MISSING}', {}), /nothing sets/);
  });

  test('holds Compose\'s settings for this image\'s ports and name, Forgejo on the loopback, and its user', () => {
    const settings = settingsOf(compose, { environment: ENVIRONMENT, user: 'node', read: () => '' });
    assert.equal(settings.server.ROOT_URL, 'http://localhost:8082/');
    assert.equal(settings.server.HTTP_ADDR, '127.0.0.1');
    assert.equal(settings.security.COOKIE_REMEMBER_NAME, 'ampfield_remember');
    assert.equal(settings['service.explore'].DISABLE_USERS_PAGE, 'true');
    assert.equal(settings.cors.ALLOW_DOMAIN, 'http://localhost:8081');
    assert.equal(settings.webhook.ALLOWED_HOST_LIST, 'loopback');
    assert.equal(settings.DEFAULT.RUN_USER, 'node');
    assert.equal(settings.database.PATH, '/var/lib/gitea/data/gitea.db');
    assert.equal(settings.git.GC_ARGS, '--prune=now');
    assert.equal(settings['git.config']['gc.reflogExpireUnreachable'], 'now');
    assert.equal(settings['cron.gc_lfs'].OLDER_THAN, '1m');
  });

  test('has Forgejo send its mail by SMTP to the local mailbox on the loopback, with no password, at the editors\' service\'s address of it', () => {
    const settings = settingsOf(compose, { environment: ENVIRONMENT, user: 'node', read: () => '' });
    assert.equal(settings.mailer.ENABLED, 'true');
    assert.equal(settings.mailer.PROTOCOL, 'smtp');
    assert.equal(settings.mailer.SMTP_ADDR, '127.0.0.1');
    assert.equal(settings.mailer.SMTP_PORT, '1025');
    assert.equal(`${settings.mailer.SMTP_ADDR}:${settings.mailer.SMTP_PORT}`, ENVIRONMENT.KONZILO_PEER_MAILBOX);
    assert.equal(settings.mailer.PASSWD, '');
    assert.equal('PASSWD__FILE' in settings.mailer, false);
  });

  test('gives a key ending in __FILE the content of the file it names, as environment-to-ini does', () => {
    const asked = [];
    const read = (path) => {
      asked.push(path);
      return 'a secret\n';
    };
    const settings = settingsOf(compose, { environment: ENVIRONMENT, user: 'node', read });
    assert.deepEqual(asked, ['/run/secrets/forgejo-smtp-password']);
    assert.equal(settings.mailer.PASSWD, 'a secret');
  });

  test('reads a section and a key as Forgejo\'s environment-to-ini does: encoded characters, the section in lower case', () => {
    assert.deepEqual(sectionAndKey('FORGEJO__server__ROOT_URL'), { section: 'server', key: 'ROOT_URL' });
    assert.deepEqual(sectionAndKey('FORGEJO__service.explore__DISABLE_USERS_PAGE'), { section: 'service.explore', key: 'DISABLE_USERS_PAGE' });
    assert.deepEqual(sectionAndKey('FORGEJO__git_0X2E_config__gc_0X2E_reflogExpireUnreachable'), { section: 'git.config', key: 'gc.reflogExpireUnreachable' });
    assert.deepEqual(sectionAndKey('FORGEJO__Cron_0x2E_gc_lfs__OLDER_THAN'), { section: 'cron.gc_lfs', key: 'OLDER_THAN' });
    assert.deepEqual(sectionAndKey('FORGEJO__a_0X2D_b__C'), { section: 'a-b', key: 'C' });
  });

  test('writes sections in order, the default section first and unnamed', () => {
    const text = iniOf({ DEFAULT: { RUN_USER: 'node' }, server: { HTTP_PORT: '3000' } });
    assert.equal(text, 'RUN_USER = node\n\n[server]\nHTTP_PORT = 3000\n');
    assert.throws(() => iniOf({ server: { X: 'a\nb' } }), /line break/);
  });

  test('writes a value Forgejo would read otherwise in backticks, and stops on one it cannot write so', () => {
    assert.equal(iniOf({ security: { A: 'a#b', B: 'a;b', C: '"a"', D: 'a"b=c' } }), '[security]\nA = `a#b`\nB = `a;b`\nC = `"a"`\nD = a"b=c\n');
    assert.throws(() => iniOf({ server: { X: 'a`b' } }), /backtick/);
  });

  test('refuses a compose.yaml without Forgejo\'s block, or with a variable of another form', () => {
    assert.throws(() => settingsOf({}, { environment: {}, user: 'node' }), /x-forgejo/);
    assert.throws(() => settingsOf({ 'x-forgejo': { environment: { GITEA_X: '1' } } }, { environment: {}, user: 'node' }), /FORGEJO__section__KEY/);
  });
});

// The core's compose/forgejo/init.sh gives a new site its key by it, from a file: `environment-to-ini --config <app.ini>`.
describe('environment-to-ini', () => {
  const folder = mkdtempSync(join(tmpdir(), 'environment-to-ini-test-'));
  after(() => rmSync(folder, { recursive: true, force: true }));
  const program = fileURLToPath(new URL('../runtime/environment-to-ini.mjs', import.meta.url));
  const given = (args, environment) => spawnSync(process.execPath, [program, ...args], { encoding: 'utf8', env: environment });

  test('puts a setting in its section, in place of the key\'s line where it has one, and changes nothing else', () => {
    const text = 'RUN_USER = node\n\n[security]\nINSTALL_LOCK = true\n\n[server]\nHTTP_PORT = 3000\n';
    assert.equal(withSettings(text, [{ section: 'security', key: 'SECRET_KEY', value: 'k' }]), text.replace('[security]\n', '[security]\nSECRET_KEY = k\n'));
    assert.equal(withSettings(text, [{ section: 'server', key: 'HTTP_PORT', value: '3001' }]), text.replace('3000', '3001'));
    assert.equal(withSettings(text, [{ section: 'oauth2', key: 'HTTP_PORT', value: '1' }]), `${text}\n[oauth2]\nHTTP_PORT = 1\n`);
    assert.equal(withSettings(text, []), text);
    assert.throws(() => withSettings(text, [{ section: 'security', key: 'SECRET_KEY', value: 'a\nb' }]), /line break/);
  });

  test('takes each FORGEJO__ variable of its environment, a key by the file it names, says nothing, and leaves the file\'s other lines', () => {
    const [ini, key] = [join(folder, 'app.ini'), join(folder, 'secret-key')];
    const text = iniOf({ DEFAULT: { RUN_USER: 'node' }, security: { INSTALL_LOCK: 'true' }, server: { HTTP_PORT: '3000' } });
    writeFileSync(ini, text);
    writeFileSync(key, 'a+key/of=64');
    const run = given(['--config', ini], { FORGEJO__security__SECRET_KEY__FILE: key, GITEA_WORK_DIR: '/var/lib/gitea' });
    assert.deepEqual([run.status, run.stdout, run.stderr], [0, '', '']);
    assert.equal(readFileSync(ini, 'utf8'), text.replace('[security]\n', '[security]\nSECRET_KEY = a+key/of=64\n'));
  });

  test('stops where it is asked for what Forgejo\'s own does and it does not', () => {
    const run = given(['--config', join(folder, 'app.ini'), '--out', '/x'], {});
    assert.equal(run.status, 2);
    assert.match(run.stderr, /takes --config <app\.ini> alone/);
  });
});
