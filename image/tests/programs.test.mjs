// The check that search answers, against a small web server of the test's own: results, none, an error, and
// silence; and where the start asks it, and the data sources.

import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, describe, test } from 'node:test';

import { environmentOf, FORM_RECIPIENTS, MAIL_PORT, PROGRAMS, searchCheck, SOURCES_READY, START } from '../runtime/programs.mjs';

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

  test('has the editors\' service and Forgejo mail the local mailbox, as a local copy\'s .env has it, and no mail written to a log', () => {
    const editors = environmentOf(PROGRAMS.editors, {});
    assert.equal(editors.KONZILO_LOCAL_MAILBOX, 'http://localhost:8084');
    assert.equal(editors.KONZILO_FORGEJO_SMTP_ADDR, 'mailbox');
    assert.equal(editors.KONZILO_FORGEJO_SMTP_PORT, '1025');
    assert.equal(editors.KONZILO_FORGEJO_MAIL, 'true');
    assert.equal(editors.KONZILO_FORGEJO_MAIL_PROTOCOL, 'smtp');
    assert.equal('KONZILO_MAIL_TO_LOG' in editors, false);
    assert.deepEqual(PROGRAMS.editors.command.slice(0, 2), ['node', '--import']);
    assert.match(PROGRAMS.editors.command[2], /\/mailbox-host\.mjs$/);
  });

  test('gives each form the site description declares a fictional recipient at example.com', async () => {
    const { readFile } = await import('node:fs/promises');
    const { forms } = JSON.parse(await readFile(new URL('../../site-description.json', import.meta.url), 'utf8'));
    assert.deepEqual(Object.keys(FORM_RECIPIENTS).sort(), Object.keys(forms).sort());
    for (const address of Object.values(FORM_RECIPIENTS)) assert.match(address, /^[a-z-]+@example\.com$/);
  });
});

describe('the mailbox\'s name', () => {
  test('has the service\'s lookups find `mailbox` on the loopback, and every other name as before', async () => {
    const dns = (await import('node:dns')).default;
    await import('../runtime/mailbox-host.mjs');
    const found = await new Promise((resolve, reject) => dns.lookup('mailbox', { family: 4 }, (error, address) => (error ? reject(error) : resolve(address))));
    assert.equal(found, '127.0.0.1');
    assert.equal((await dns.promises.lookup('mailbox', { family: 4 })).address, '127.0.0.1');
    assert.equal((await dns.promises.lookup('localhost', { family: 4 })).address, '127.0.0.1');
    const { connect, createServer } = await import('node:net');
    const server = createServer((socket) => socket.end('220 here\r\n'));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const greeting = await new Promise((resolve, reject) => {
        const socket = connect({ host: 'mailbox', port: server.address().port });
        socket.on('data', (data) => resolve(String(data)));
        socket.on('error', reject);
      });
      assert.equal(greeting, '220 here\r\n');
    } finally {
      server.close();
    }
  });
});
