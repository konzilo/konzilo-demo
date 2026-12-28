#!/usr/bin/env node
// The image as a visitor meets it, on this machine's architecture: built, started by the visitor's command, and
// used in a real browser through the sign-in pages' buttons alone; then stopped with Ctrl-C. It measures as it
// goes and prints what it found, and exits 1 at the first thing that is not as it should be.
//
//   npm run image:check                          build, then check
//   npm run image:check -- --no-build            check the image as it is
//   npm run image:check -- --engine firefox      in Firefox or WebKit rather than Chromium
//   npm run image:check -- --limits              also run it within --memory 2g --cpus 2
//
// What it does: the build, with its time and the image's sizes; the notices' own check in the image; that the image
// holds no apt, dpkg or CPAN, and the core's own Caddy and Git LFS, the same files as in the core's images; a start,
// timed to the printed addresses, whose lines it holds to plain ASCII with the version and the day; a search for
// "battery" on the public site, again and again from the ready line until the builder's first build after the
// start is done, each finding results; the site in both languages, each page's language switcher leading to its
// translation and the search page's example in each language finding that language's posts alone; the Admin
// signed in to the editor, and the same person again within the same half minute, which Forgejo refuses until the
// button has waited for the next code, and a save of the Admin's live on the public site with its release's policy; the Editor signed in,
// the live preview opened in a tab of its own, and a save, timed until it is live on the public site; a post
// dated after the build scheduled, absent from the public site, its list, its feed and its search, and shown so
// in the editor's Publishing page in each language, and each member of a publishing set naming the others under
// "Published with"; each coming version of a published post, a draft and a scheduled one, its post shown on the
// public site in each language as it is published, its post's form listing it and the Publishing page listing it in
// each language; the Editor's save of a Swedish translation, timed too; every host refusing a foreign name with 421, and the visitors' service taking a policy's violation
// report and refusing a consent record it cannot read, and the web server logging an address not found where the
// editors' service folds it from, and the admin host serving the body field's styles and refusing the list of
// titles, the people with a role and where the migration steps stand to one not signed in, the public site's /admin
// leading to the editor with 302 at its root and under each language's prefix, Forgejo's root leading on to the editor, and a share
// link's address on the preview's host answered by the editors' service, the content repository's LFS let through to
// Forgejo; the site's own redirect rule, the landing page in each language kept from search engines, its sitemap and its
// search, and
// the document the seed made an entry of the document library, served with its own headers and linked from the
// landing page with its type and size; the local mailbox's page at 8084, its SMTP port on the container's loopback
// alone and nothing else listening beyond it but the five published ports; the service's two roles run with a PATH of
// /usr/local/bin alone, as the core's service image runs them, each listening on the loopback alone; the backup run
// idle, with no destination, saying so in its log and in the state the editors' service reads, and the saves held as
// the backup holds them and as the purge does, the web server's host on the loopback, 2081, answering 503 while they are
// and 200 before and after, and a write to Forgejo sent meanwhile waiting until the hold ends and then going through;
// what Forgejo keeps: the three people's second factors locked by a key of the site's own and not by the public one,
// and a push by force to the source's main branch refused by the seed's rule; a small picture of an original, as the
// editor's image library shows it; a passage in an old revision purged by the Admin through the editor, the saves held
// meanwhile and Forgejo's rule back after, the live preview, which ends itself after a purge, started again with every
// other program running on, and the saves after it live as before; the Admin's Publishing page saying that nothing of the site is backed up, and the Editor's saying nothing of the backup; the contact form sent by a visitor, its
// mail in the mailbox to the form's fictional recipient, and the Admin's Mail page linking to the mailbox; the
// Admin's Users page listing the three people, linking to the mailbox, and adding a colleague, whose mail Forgejo
// sends to the mailbox, and who, once they have chosen a password and
// set up a second factor in the editor's sign-in window, goes on to the editor by the link beside the recovery key; a search that finds nothing, searched twice,
// written to the web server's log of searches and listed as searched twice on the Admin's Searches without results
// page, where "battery", which finds results, is not; the editor's document library listing each document by its
// title, its form showing the title in each language; the Editor's share link to the draft in each language, read
// in a browser with no session; the Reviewer signed in to the live preview, shown the demo's
// draft there, its link to the document with its type and size, which the public site, its list, its feed and its
// search leave out, and the moment of the scheduled coming version on the preview's timeline, refused by the editor, and
// refused by Forgejo when writing to the source through its API; the site's status address saying `ok`; the memory
// idle and with the preview and a build running; Ctrl-C, timed; and a start in which a program dies, which the
// supervisor must name and stop at. The ports 8080-8084 must be free.

import { parseArgs } from 'node:util';

import { buildImage, DEFAULT_TAG } from '../build.mjs';
import { addColleague, backupAndHold, backupOnPublishing, comingTimeline, comingVersions, coreProgramsOnly, docker, draftDocumentLinks, draftPosts, forgejoKeeps, formMail, goOnFromRecoveryKey, hostsAndService, installedNothing, keptFromSearch, languages, libraryTitles, mailbox, memory, openBrowser, origin, pause, person, previewAgain, previewTab, publishedDocuments, publishingSets, purgePassage, quietly, redirectAndHidden, reviewerWrites, codeOf, save, say, scheduledPosts, searchesUntilFirstBuild, searchesWithoutResults, serviceRoles, shareDraft, signInToEditor, smallPicture, startImage, statusAddress, throughForgejo } from './lib.mjs';

const { values } = parseArgs({
  options: {
    'no-build': { type: 'boolean', default: false },
    tag: { type: 'string', default: DEFAULT_TAG },
    site: { type: 'string', default: 'HEAD' },
    engine: { type: 'string', default: 'chromium' },
    limits: { type: 'boolean', default: false },
  },
});
const tag = values.tag;
const NAME = 'kdemo-img-check';
// The site's own redirect rule, from an address it no longer uses, which leads to the post's page in the main
// language, and its landing page, kept from search engines and its own search, which a search for its words would
// otherwise find, and which links to the demo's document; and the landing page in Swedish, likewise.
const LANDING = { from: '/references/', to: '/en/customers/', hidden: '/en/go/site-assessment/', words: 'site assessment' };
const LANDING_SV = { hidden: '/sv/kampanj/platsbesok/', words: 'platsbesök', language: 'sv_SE' };
// The site in both languages: pages of each kind with their translations, each in British English and Swedish, whose
// language switchers link to each other, and the search page's example query in each language
// (design/content/system/search.md and its translation).
const LANGUAGE_PAIRS = [
  ['/en/', '/sv/'],
  ['/en/solutions/battery-storage/', '/sv/losningar/batterilager/'],
  ['/en/customers/norrvik-logistics/', '/sv/kunder/norrvik-logistics/'],
  ['/en/insights/can-your-roof-carry-solar-panels/', '/sv/insikter/klarar-ditt-tak-solpaneler/'],
  ['/en/insights/topic/storage/', '/sv/insikter/amne/energilager/'],
  ['/en/search/', '/sv/sok/'],
];
const EXAMPLES = { en_GB: 'battery', sv_SE: 'batteri' };
const results = {};
const fail = (message) => {
  throw new Error(message);
};
const mib = (value) => (value === null ? 'unknown' : `${Math.round(value)} MiB`);

// --- The build and the image's sizes.
async function build() {
  if (values['no-build']) return;
  const built = await buildImage({ tag, site: values.site });
  results.buildSeconds = Math.round(built.seconds);
  say(`built in ${results.buildSeconds} s`);
}

function sizes() {
  const unpacked = Number(docker('image', 'inspect', '--format', '{{.Size}}', tag));
  results.unpackedMB = Math.round(unpacked / 1e6);
  const tree = quietly('image', 'ls', '--tree', tag);
  results.sizes = tree;
  say(`the image: ${results.unpackedMB} MB unpacked\n${tree ?? ''}`);
}

function notices() {
  const output = docker('run', '--rm', '--entrypoint', 'node', tag, '/konzilo-demo/notices/check.mjs');
  say(output);
}

function coreProgramsAlone() {
  const found = coreProgramsOnly(tag);
  results.coreImages = { web: found.web, builder: found.builder };
  say(`no apt, dpkg or CPAN, dpkg's record kept; Caddy the same file as in ${found.web}, and ${found.gitLfs}, the same file as in ${found.builder}`);
}

// --- What it prints.
function printedLines(printed) {
  const lines = printed.split('\n');
  const bad = lines.filter((line) => !/^[\x20-\x7e]*$/.test(line));
  if (bad.length > 0) fail(`it printed lines that are not plain ASCII:\n${bad.join('\n')}`);
  if (!/^Konzilo Demo \S+, built \d{4}-\d{2}-\d{2}, on Konzilo \S+\.$/m.test(printed)) fail(`it did not name its version and day:\n${printed}`);
  for (const port of [8080, 8081, 8082, 8083, 8084]) if (!printed.includes(`http://localhost:${port}`)) fail(`it did not print http://localhost:${port}`);
  for (const role of ['Admin', 'Editor', 'Reviewer']) if (!printed.includes(person(role).password)) fail(`it did not print the ${role}'s password`);
}

// --- A run as a visitor, with everything the browser does.
async function visit({ options = [], label, full = true }) {
  say(`${label}: docker run --rm -p 127.0.0.1:8080-8084:8080-8084 ${options.join(' ')}${options.length ? ' ' : ''}${tag}`);
  const run = await startImage({ tag, name: NAME, options });
  try {
    return await visiting(run, { label, full });
  } catch (error) {
    error.message = `${error.message}\nThe image printed last:\n${run.printed().trim().split('\n').slice(-20).join('\n')}`;
    throw error;
  }
}

async function visiting(run, { label, full }) {
  const printed = run.printed();
  const own = /^Ready in ([\d.]+) seconds/m.exec(printed)?.[1];
  say(`${label}: ready ${run.readySeconds.toFixed(1)} s after the command (the supervisor's own clock: ${own} s). It printed:\n${printed}`);
  printedLines(printed);
  const result = { readySeconds: Number(run.readySeconds.toFixed(1)), supervisorSeconds: Number(own) };
  result.searches = await searchesUntilFirstBuild(NAME);
  say(`${label}: a search for "battery" on the public site found results ${result.searches.searches} times in a row, from the ready line until the builder's first build after the start was done, ${result.searches.seconds.toFixed(1)} s later`);

  const { browser, context, errors } = await openBrowser(values.engine);
  try {
    await pause(5000);
    result.idle = memory(NAME);
    installedNothing(NAME);
    say(`${label}: the first build after the start is done, and the start installed nothing; idle memory ${mib(result.idle)}`);
    result.answers = await hostsAndService(NAME);
    say(`${label}: each host refused a foreign name with an empty 421, /_konzilo/violations took a report with ${result.answers.violations}, /_konzilo/consent refused an unreadable record with ${result.answers.consent}, the log of addresses not found holds ${result.answers.notFoundLogged}, the admin host serves the body field's styles, ${result.answers.bodyStyles} bytes, /_konzilo/titles, /_konzilo/users and /_konzilo/steps refused one not signed in with ${result.answers.titles}, ${result.answers.users} and ${result.answers.steps}, ${result.answers.adminPaths.join(', ')} led to the editor with 302 and no-store and /admin/anything/ answered ${result.answers.adminBelow}, Forgejo's root led on to the editor with ${result.answers.forgejoRoot}, a share link's address with no cookie answered ${result.answers.share} from the editors' service, and the content repository's LFS answered ${result.answers.contentLfs} from Forgejo`);

    result.mailbox = await mailbox(NAME);
    say(`${label}: the mailbox's page answers at http://localhost:8084, its SMTP port listens on the container's loopback alone, and nothing listens beyond the loopback but ${result.mailbox.beyond.join(', ')}`);
    result.serviceRoles = serviceRoles(NAME);
    say(`${label}: the service's roles run as the core's service image runs them, each once, ${Object.entries(result.serviceRoles).map(([role, { pid, PATH, port, health }]) => `the ${role}' (pid ${pid}) with the PATH ${PATH}, listening at ${port} on the loopback alone, its health answering ${health}`).join(', and ')}`);
    result.backup = await backupAndHold(NAME);
    say(`${label}: the backup runs idle, with its destinations' settings ${JSON.stringify(result.backup.destinations)}, and says in its log and in its state that the site has no backup destination (${JSON.stringify(result.backup.state)})`);
    for (const [by, hold] of Object.entries(result.backup.holds)) say(`${label}: the web server's host for the saves' hold, on the loopback alone, answered ${hold.free}, ${hold.holding} while the saves were held by ${by}-<second>, and ${hold.after} after; a write to Forgejo sent before the hold was answered ${hold.control} in ${hold.controlSeconds.toFixed(1)} s, and the same write sent while the saves were held waited ${hold.waited.toFixed(1)} s, went through ${hold.afterHold.toFixed(1)} s after the hold ended, and was answered ${hold.write} (attempt ${hold.attempts})`);
    result.forgejo = forgejoKeeps(NAME);
    say(`${label}: Forgejo locks ${result.forgejo.locked.join(', ')} by a key of the site's own, and by no key its source shows; it has the seed's rules of ${result.forgejo.rules.join(', ')}, and refused a push by force to main: "${result.forgejo.refused}"`);

    result.redirectAndHidden = await redirectAndHidden(LANDING);
    say(`${label}: ${LANDING.from} answered ${result.redirectAndHidden.redirect}; ${LANDING.hidden} says noindex, is not in the sitemap, and a search for "${LANDING.words}" found ${result.redirectAndHidden.hits} results without it`);
    result.hiddenSv = await keptFromSearch(LANDING_SV);
    say(`${label}: ${LANDING_SV.hidden} says noindex, is not in the sitemap, and a search for "${LANDING_SV.words}" in Swedish found ${result.hiddenSv.hits} results without it`);
    result.documents = [...await publishedDocuments(NAME, LANDING.hidden), ...await publishedDocuments(NAME, LANDING_SV.hidden)];
    say(`${label}: the seed made an entry of the document library, with its cover, for each document, and the public site serves each as a PDF with a document's headers: ${result.documents.join('; ')}`);
    result.languages = await languages(LANGUAGE_PAIRS, EXAMPLES);
    say(`${label}: each page says its language and its language switcher links to its translation: ${result.languages.join('; ')}`);

    if (full) {
      // The Admin, at the start of a half minute, and at once again in another browser: Forgejo has taken the
      // code, refuses it, and the button waits for the next.
      while ((Date.now() / 1000) % 30 > 2) await pause(200);
      const admin = person('Admin');
      const first = await signInToEditor(await context(), admin);
      await first.page.getByText('Articles').first().waitFor({ timeout: 60_000 });
      say(`${label}: the Admin, ${admin.name}, is signed in to the editor through the buttons`);
      let notice = null;
      const again = await signInToEditor(await context(), admin, {
        onRefused: async (page) => {
          notice = await page.locator('.konzilo-demo-notice').textContent();
        },
      });
      result.secondSignIn = { attempts: again.attempts, notice };
      say(`${label}: the Admin again, within the same half minute: ${again.attempts === 1 ? 'Forgejo took the first code (the period had turned)' : `refused once, with the notice "${notice}", then through with the next code`}`);
      const adminSaved = await save(first.page, NAME, 300_000, 1);
      result.adminSaveSeconds = Number(adminSaved.seconds.toFixed(1));
      say(`${label}: the Admin's save was live at ${adminSaved.link} ${result.adminSaveSeconds} s after Save, with its release's policy`);
      result.formMail = await formMail(await context(), first.page);
      say(`${label}: a visitor sent the contact form, and its mail "${result.formMail.subject}" from ${result.formMail.from} landed in the mailbox, to ${result.formMail.recipient}, with no Admin's action; the Mail page links to the mailbox: "${result.formMail.mailPage}"`);
      result.users = await addColleague(first.page, NAME);
      say(`${label}: the Users page lists ${result.users.listed.join(', ')}, each marked as the start puts back, links to the mailbox, and added ${result.users.colleague} as an Editor, whose mail "${result.users.subject}" Forgejo sent to the mailbox with a link that leads to choosing a password`);
      result.goOn = await goOnFromRecoveryKey(await context(), result.users.link);
      say(`${label}: ${result.users.colleague} chose a password by the mail's link, set up a second factor in the editor's sign-in window, and beside the recovery key clicked "${result.goOn.words}" (${result.goOn.lang}), which closed the window with the editor signed in`);
      result.searchesWithoutResults = await searchesWithoutResults(first.page, NAME);
      say(`${label}: a search for "${result.searchesWithoutResults.words}" found nothing twice, the web server logged it twice, and the Admin's Searches without results page counts it ${result.searchesWithoutResults.count} times, and lists no "battery"`);
      result.libraryTitles = await libraryTitles(NAME, first.page);
      say(`${label}: the editor's document library lists each document by its title, and its form shows the title in each language: ${result.libraryTitles.join('; ')}`);
      result.smallPicture = await smallPicture(first.page);
      say(`${label}: the editors' service made a small picture of ${result.smallPicture.of}, ${result.smallPicture.small} bytes of ${result.smallPicture.original}, and gives it to nobody who is not signed in`);
      result.purge = await purgePassage(first.page, NAME);
      say(`${label}: the Admin purged a passage from an old revision of ${result.purge.article} in ${result.purge.seconds.toFixed(1)} s, the saves held for ${result.purge.held.toFixed(1)} s of them; no revision holds it, and Forgejo's rule of main is back. The page said: "${result.purge.said}"`);
      result.previewAgain = await previewAgain(NAME);
      say(`${label}: the live preview ended itself after the purge, was started again, and answered ${result.previewAgain.seconds.toFixed(1)} s after the purge was done, with every other program running on`);
      result.backupToAdmin = await backupOnPublishing(first.page, { told: true });
      say(`${label}: the Admin's Publishing page says under Backup: "${result.backupToAdmin}"`);
    }

    // The Editor, the preview, and a save.
    const editor = person('Editor');
    const editorContext = await context();
    const signedIn = await signInToEditor(editorContext, editor);
    await signedIn.page.getByText('Articles').first().waitFor({ timeout: 60_000 });
    say(`${label}: the Editor, ${editor.name}, is signed in to the editor`);
    const preview = await previewTab(editorContext);
    result.previewSeconds = Number(preview.seconds.toFixed(1));
    await pause(3000);
    result.withPreview = memory(NAME);
    say(`${label}: the live preview showed "${await preview.tab.title()}" ${result.previewSeconds} s after its tab was opened; memory ${mib(result.withPreview)}`);
    const saved = await save(signedIn.page, NAME);
    result.saveSeconds = Number(saved.seconds.toFixed(1));
    result.peakWithPreviewAndBuild = saved.peak;
    say(`${label}: the Editor's save was live at ${saved.link} ${result.saveSeconds} s after Save, with its release's policy; peak memory with the preview and the build ${mib(saved.peak)}`);
    // The Editor's save of a Swedish translation, in its form beside the English one.
    const savedSv = await save(signedIn.page, NAME, 300_000, 2, 'sv-SE');
    result.saveSecondsSv = Number(savedSv.seconds.toFixed(1));
    say(`${label}: the Editor's save of a Swedish translation, in its form beside the English, was live at ${savedSv.link} ${result.saveSecondsSv} s after Save, with its release's policy`);
    if (full) {
      await backupOnPublishing(signedIn.page, { told: false });
      say(`${label}: the Editor's Publishing page says nothing of the backup, which it says to an Admin alone`);
      const scheduled = await scheduledPosts(NAME, signedIn.page);
      result.scheduled = scheduled.scheduled;
      result.sets = await publishingSets(NAME, signedIn.page);
      say(`${label}: each member of a publishing set is scheduled, and its form names the others under Published with: ${result.sets.join('; ')}`);
      result.coming = await comingVersions(NAME, signedIn.page);
      say(`${label}: each coming version's post is published on the public site as it was published, its form lists the version, and the Publishing page lists it under Coming versions: ${result.coming.join('; ')}`);
      say(`${label}: ${scheduled.scheduled.length === 0 ? `of the ${scheduled.posts} posts the seed made, none is dated after the image was built (${scheduled.built}), so none is scheduled` : `scheduled, absent from the public site, its list, its feed and its search, and shown so on the editor's Publishing page: ${scheduled.scheduled.join('; ')}`}`);
    }

    if (full) {
      // A share link to the draft in each language, each followed by someone with no account.
      result.share = [];
      for (const tag of ['en-GB', 'sv-SE']) {
        const shared = await shareDraft(signedIn.page, await context(), NAME, 300_000, tag);
        result.share.push(shared);
        say(`${label}: the Editor made a share link to the draft "${shared.title}" in ${tag}, which a browser with no session read at ${shared.address} ${shared.seconds.toFixed(1)} s after following it, and which answers 403 without the share's cookie`);
      }
    }

    if (full) {
      // The Reviewer: the live preview, and a refusal from the editor.
      const reviewer = person('Reviewer');
      const reviewerContext = await context();
      const page = await reviewerContext.newPage();
      await page.goto(`${origin('preview')}/`);
      await throughForgejo(page, reviewer);
      const shown = await previewTab(reviewerContext);
      const editLinks = await shown.tab.locator(`a[href^="${origin('admin')}"]`).count();
      if (editLinks > 0) fail('the preview offers the Reviewer a link to edit');
      say(`${label}: the Reviewer, ${reviewer.name}, reads the live preview ("${await shown.tab.title()}"), with no link to edit`);
      result.drafts = await draftPosts(NAME, shown.tab);
      say(`${label}: the Reviewer finds the draft in the live preview, which the public site, its list, its feed and its search leave out: ${result.drafts.join('; ')}`);
      result.draftDocuments = await draftDocumentLinks(NAME, shown.tab);
      say(`${label}: in the live preview, ${result.draftDocuments.join('; ')}`);
      result.comingTimeline = await comingTimeline(NAME, shown.tab);
      say(`${label}: the live preview's timeline has the scheduled coming version's moment: ${result.comingTimeline.join('; ')}`);
      const editorPage = await reviewerContext.newPage();
      await editorPage.goto(`${origin('admin')}/`);
      const button = editorPage.getByRole('button', { name: /Forgejo/ });
      await button.waitFor();
      await editorPage.waitForTimeout(1000);
      await button.click();
      const refusal = editorPage.getByText(/reads the site['’]s live preview only/);
      await refusal.waitFor({ timeout: 60_000 });
      result.reviewerRefused = (await refusal.textContent()).trim();
      say(`${label}: the editor refused the Reviewer: "${result.reviewerRefused}"`);
      const written = await reviewerWrites(NAME, reviewer, { after: await codeOf(NAME, reviewer) });
      result.reviewerWrite = written.status;
      say(`${label}: Forgejo refused the Reviewer's write to the source through its API, with a fresh code: ${written.status} "${written.message}"`);
    }
    if (full) {
      result.status = await statusAddress();
      say(`${label}: the site's status address, http://localhost:8081/_konzilo/health, says "${result.status}"`);
    }
    if (errors.length > 0) say(`${label}: the pages reported errors:\n  ${errors.join('\n  ')}`);
    result.pageErrors = errors.length;
  } finally {
    await browser.close();
  }

  const stopped = await run.interrupt('SIGINT');
  result.stopSeconds = Number(stopped.seconds.toFixed(1));
  result.stopStatus = stopped.code;
  const left = quietly('ps', '-aq', '--filter', `name=^${NAME}$`);
  say(`${label}: Ctrl-C (SIGINT): the command returned ${result.stopSeconds} s later with status ${stopped.code}; the container is ${left ? 'still there' : 'gone'}. It printed last:\n${run.printed().trim().split('\n').slice(-2).join('\n')}`);
  if (left) fail('the container is still there after Ctrl-C');
  if (stopped.code !== 0) fail(`the command ended with ${stopped.code} after Ctrl-C`);
  return result;
}

// --- A program that dies: the supervisor names it, shows its last lines, and stops with status 1.
async function dying() {
  const run = await startImage({ tag, name: NAME });
  const before = run.printed().length;
  docker('exec', NAME, 'node', '-e', `
    const { readdirSync, readFileSync } = require('node:fs');
    for (const pid of readdirSync('/proc').filter((name) => /^\\d+$/.test(name))) {
      try {
        if (readFileSync('/proc/' + pid + '/cmdline', 'utf8').includes('konzilo-service.js\\0visitors')) process.kill(Number(pid), 'SIGKILL');
      } catch {}
    }`);
  const ended = await Promise.race([run.exited, pause(30_000).then(() => null)]);
  const after = run.printed().slice(before);
  say(`a program killed: the command ended with ${ended?.code}. The supervisor printed:\n${after}`);
  if (!ended || ended.code !== 1) fail('the image did not stop with status 1 when a program died');
  if (!/The visitors' service stopped unexpectedly, by the signal SIGKILL\./.test(after)) fail('the supervisor did not name the program that died');
  if (!/could not run/.test(after)) fail('the supervisor did not say that the demo could not run');
  return { status: ended.code };
}

try {
  if (quietly('ps', '-aq', '--filter', `name=^${NAME}$`)) fail(`a container named ${NAME} is there already`);
  await build();
  sizes();
  notices();
  coreProgramsAlone();
  results.visit = await visit({ label: 'visit' });
  results.dying = await dying();
  if (values.limits) results.limited = await visit({ label: 'limited', options: ['--memory', '2g', '--cpus', '2'], full: false });
  console.log(`\nimage:check: every step passed\n${JSON.stringify(results, null, 2)}`);
} catch (error) {
  console.error(`\nimage:check: ${error.stack ?? error.message}`);
  quietly('rm', '-f', NAME);
  process.exit(1);
}
