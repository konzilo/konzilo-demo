// What the image's checks share: the image started as a visitor starts it, what it prints, its memory, and a
// person signed in through the sign-in pages' buttons in a real browser.

import { execFile, execFileSync, spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { request } from 'node:http';
import { createRequire } from 'node:module';
import { promisify } from 'node:util';

import { FORM_RECIPIENTS, MAIL_PORT, PEOPLE, PORTS, SITE, WEB_ASKED_PORT } from '../runtime/programs.mjs';

const require = createRequire(import.meta.url);
export const playwright = require('playwright-core');
export const origin = (name) => `http://localhost:${PORTS[name]}`;
// The local mailbox's page, Mailpit's, whose API the checks read the mail from.
export const MAILBOX = `http://localhost:${MAIL_PORT}`;
// The site's description, as the image holds it, and its languages, the main language first, each by its tag,
// `sv-SE`, with the prefix of its pages' addresses, its subtag (the demo's two languages share none).
const DESCRIPTION = JSON.parse(readFileSync(new URL('../../site-description.json', import.meta.url), 'utf8'));
export const LANGUAGES = (DESCRIPTION.languages ?? [DESCRIPTION.language]).map((locale) => ({ locale, tag: locale.replace('_', '-'), prefix: locale.split('_')[0] }));
// Each language as the editor names it in its interface language, English, by its tag, as a pane's switcher, the
// Publishing page and a share link's button name it.
const LANGUAGE_NAMES = { 'en-GB': 'English (UK)', 'sv-SE': 'Swedish (Sweden)' };
const several = LANGUAGES.length > 1;
const inLocale = (value, locale) => (value && typeof value === 'object' ? value[locale] : value);
// Where the articles are listed in a language: the article feed and the Insights page, the articles' address without
// its slug, each below the language's prefix.
const listingsIn = (tag) => {
  const language = LANGUAGES.find((one) => one.tag === tag) ?? LANGUAGES[0];
  const prefix = LANGUAGES.length > 1 ? `/${language.prefix}` : '';
  const article = DESCRIPTION.types.article;
  return [`${prefix}${inLocale(article.feed, language.locale)}`, `${prefix}${inLocale(article.address, language.locale).replace('{slug}/', '')}`];
};
export const person = (role) => PEOPLE.find((one) => one.role === role);
export const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const started = Date.now();
export const say = (line) => console.log(`[${((Date.now() - started) / 1000).toFixed(1).padStart(6)} s] ${line}`);

export const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
export const quietly = (...args) => {
  try {
    return docker(...args);
  } catch {
    return null;
  }
};

// The visitor's command, as it is typed, with no terminal: `docker run --rm -p 127.0.0.1:8080-8084:8080-8084
// <image>`, with a name the check can find it by and any options of the check's own before the image. Resolves
// once it prints that it is ready, with what it printed and how long that took from the command.
export async function startImage({ tag, name, options = [], readyWithinMs = 600_000 }) {
  if (quietly('ps', '-aq', '--filter', `name=^${name}$`)) throw new Error(`a container named ${name} exists already`);
  const args = ['run', '--rm', '--name', name, '-p', `127.0.0.1:8080-${MAIL_PORT}:8080-${MAIL_PORT}`, ...options, tag];
  const t0 = Date.now();
  const child = spawn('docker', args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let printed = '';
  child.stdout.on('data', (chunk) => {
    printed += chunk;
  });
  child.stderr.on('data', (chunk) => {
    printed += chunk;
  });
  const exited = new Promise((resolve) => child.on('close', (code, signal) => resolve({ code, signal, at: Date.now() })));
  const until = Date.now() + readyWithinMs;
  while (!/^Ready in /m.test(printed)) {
    const ended = await Promise.race([exited, pause(50).then(() => null)]);
    if (ended) throw new Error(`the image stopped before it was ready (${ended.code ?? ended.signal}):\n${printed}`);
    if (Date.now() > until) throw new Error(`the image was not ready within ${readyWithinMs / 1000} s:\n${printed}`);
  }
  const readySeconds = (Date.now() - t0) / 1000;
  // The rest of what it prints when ready comes in the same moment.
  await pause(300);
  return {
    child,
    name,
    readySeconds,
    printed: () => printed,
    exited,
    // Ctrl-C in the terminal, which reaches the client as SIGINT; resolves to how long the client took to return.
    async interrupt(signal = 'SIGINT') {
      const sent = Date.now();
      child.kill(signal);
      const ended = await Promise.race([exited, pause(30_000).then(() => null)]);
      if (!ended) throw new Error(`the client had not returned 30 s after ${signal}`);
      return { seconds: (ended.at - sent) / 1000, code: ended.code, signal: ended.signal };
    },
  };
}

// The container's memory now, in MiB, as `docker stats` gives it.
export function memory(name) {
  const text = quietly('stats', '--no-stream', '--format', '{{.MemUsage}}', name);
  const found = /^([\d.]+)\s*([KMG]i?B)/.exec(text ?? '');
  if (!found) return null;
  const scale = { KiB: 1 / 1024, KB: 1 / 1024, MiB: 1, MB: 1, GiB: 1024, GB: 1024 }[found[2]];
  return Number(found[1]) * scale;
}

// The highest memory while `work` runs, sampled about every second.
export async function peakWhile(name, work) {
  let peak = 0;
  let running = true;
  const sampling = (async () => {
    while (running) {
      peak = Math.max(peak, memory(name) ?? 0);
      await pause(500);
    }
  })();
  try {
    return { result: await work(), peak: () => peak };
  } finally {
    running = false;
    await sampling;
  }
}

// Until the builder's first build after the start is done.
export async function firstBuildDone(name, withinMs = 900_000) {
  const until = Date.now() + withinMs;
  while (quietly('exec', name, 'test', '-f', '/tmp/built') === null) {
    if (Date.now() > until) throw new Error('the builder\'s first build after the start took too long');
    await pause(1000);
  }
}

// A visitor's search on the public site, for the search page's example, again and again from the ready line until
// the builder's first build after the start is done, while that build indexes search anew and writes the web
// server's route to it again: every search must answer with results. Gives how many searches were made and over
// how long.
export async function searchesUntilFirstBuild(name, withinMs = 900_000) {
  const t0 = Date.now();
  const until = t0 + withinMs;
  let searches = 0;
  let checked = 0;
  for (;;) {
    let what;
    try {
      const answer = await fetch(`${origin('site')}/_konzilo/search?q=battery`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(5000) });
      const text = await answer.text();
      let hits = null;
      try {
        hits = JSON.parse(text).hits;
      } catch {
        // not JSON
      }
      if (!answer.ok || !Array.isArray(hits) || hits.length === 0) what = `status ${answer.status}: ${text.slice(0, 200)}`;
    } catch (error) {
      what = `no answer: ${error.cause?.code ?? error.message}`;
    }
    searches += 1;
    if (what) throw new Error(`search ${searches}, ${((Date.now() - t0) / 1000).toFixed(1)} s after the ready line and before the first build was done, found nothing for "battery": ${what}`);
    if (Date.now() - checked > 500) {
      checked = Date.now();
      if (quietly('exec', name, 'test', '-f', '/tmp/built') !== null) return { searches, seconds: (Date.now() - t0) / 1000 };
    }
    if (Date.now() > until) throw new Error('the builder\'s first build after the start took too long');
    await pause(50);
  }
}

// That the image, for `platform` where given, holds no package manager, neither apt nor dpkg nor Perl's CPAN, while
// dpkg's record stays for the list of its contents, and that its Caddy and Git LFS are the core's own, the same
// files as in the core's web server and builder images that its /konzilo-demo/release.json names, as they are for
// the same platform. The core's images are pulled where they are not here, and removed again: { caddy, gitLfs, web,
// builder }, the core's images and what Git LFS says of its version.
export function coreProgramsOnly(tag, platform) {
  const on = platform ? ['--platform', platform] : [];
  const parts = docker('run', '--rm', ...on, '--entrypoint', 'sh', tag, '-c', [
    'for p in apt apt-get apt-cache apt-config dpkg dpkg-deb dpkg-query cpan instmodsh; do command -v "$p" || true; done',
    'ls -d /var/lib/apt /usr/share/perl/*/CPAN.pm /usr/share/perl/*/CPAN 2>/dev/null || true',
    'echo ::',
    'test -s /var/lib/dpkg/status && echo kept',
    'echo ::',
    'git lfs version',
    'echo ::',
    'git config --system --get filter.lfs.process',
    'echo ::',
    'sha256sum /usr/local/bin/caddy /usr/local/bin/git-lfs',
    'echo ::',
    'cat /konzilo-demo/release.json',
  ].join('; ')).split('\n').reduce((all, line) => (line === '::' ? [...all, ''] : [...all.slice(0, -1), `${all.at(-1)}${line}\n`]), ['']);
  const [managers, record, gitLfs, filter, sums, release] = parts.map((part) => part.trim());
  const where = platform ? `the image for ${platform}` : 'the image';
  if (managers) throw new Error(`${where} holds a package manager: ${managers.split('\n').join(', ')}`);
  if (record !== 'kept') throw new Error(`${where} has lost dpkg's record of its packages, which its list of contents reads`);
  if (filter !== 'git-lfs filter-process') throw new Error(`${where}'s Git has no Git LFS filter set for the system: ${filter}`);
  const [caddy, lfs] = sums.split('\n').map((line) => line.split(/\s+/)[0]);
  const { coreImages } = JSON.parse(release);
  if (!coreImages?.web || !coreImages?.builder) throw new Error(`${where}'s release.json names no images of the core: ${release}`);
  const theirs = (image, program) => {
    const here = quietly('image', 'inspect', '--format', '{{.Id}}', image) !== null;
    try {
      return docker('run', '--rm', ...on, '--entrypoint', 'sha256sum', image, program).split(/\s+/)[0];
    } finally {
      if (!here) quietly('image', 'rm', image);
    }
  };
  if (theirs(coreImages.web, '/usr/bin/caddy') !== caddy) throw new Error(`${where}'s Caddy is not the one in ${coreImages.web}`);
  if (theirs(coreImages.builder, '/usr/local/bin/git-lfs') !== lfs) throw new Error(`${where}'s Git LFS is not the one in ${coreImages.builder}`);
  return { caddy, gitLfs, ...coreImages };
}

// That a start installed nothing: npm keeps its cache in a program's home, which the image holds none of, so a
// start that ran npm in the builder's or the preview's copy of the site leaves one.
export function installedNothing(name) {
  const left = ['/builder-work/home/.npm', '/preview-work/home/.npm'].filter((path) => quietly('exec', name, 'test', '-e', path) !== null);
  if (left.length > 0) throw new Error(`a start ran npm: ${left.join(', ')}`);
}

// A browser of `engine`, whose pages' errors are noted.
export async function openBrowser(engine = 'chromium') {
  const browser = await playwright[engine].launch();
  const errors = [];
  const context = async () => {
    const made = await browser.newContext({ locale: 'en-GB', viewport: { width: 1400, height: 900 } });
    made.on('page', (page) => watch(page));
    return made;
  };
  const watch = (page) => {
    page.on('pageerror', (error) => errors.push(`${page.url()}: ${error.message}`));
  };
  return { browser, context, errors };
}

// Forgejo's sign-in and second-factor pages, gone through on `page` as a visitor does with the demo's buttons:
// the person's button, then the form's own button, then the person's code button, then the form's own Verify.
// `onRefused(page)` is called when Forgejo refuses the code; the visitor then presses the code button again.
export async function throughForgejo(page, who, { onRefused } = {}) {
  const panel = page.locator('#konzilo-demo-people');
  await panel.waitFor({ timeout: 30_000 });
  await panel.getByRole('button', { name: `${who.role}: ${who.name}` }).click();
  const filled = { user: await page.locator('#user_name').inputValue(), password: await page.locator('#password').inputValue() };
  if (filled.user !== who.user || filled.password !== who.password) throw new Error(`the ${who.role}'s button filled in ${JSON.stringify(filled)}`);
  await page.locator('form[action*="/user/login"]').getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL(/\/user\/two_factor/);
  for (let attempt = 1; ; attempt += 1) {
    const codeButton = page.locator('#konzilo-demo-people').getByRole('button', { name: `${who.name}'s code` });
    await codeButton.click();
    await page.waitForFunction(() => /^\d{6}$/.test(document.querySelector('input[name="passcode"]')?.value ?? ''), null, { timeout: 45_000 });
    await page.locator('input[name="passcode"]').evaluate((field) => field.form.querySelector('button.primary, button[type="submit"], button:not([type])').click());
    const outcome = await Promise.race([
      page.waitForEvent('close').then(() => 'closed').catch(() => null),
      page.waitForURL((url) => !/\/user\/(two_factor|login)/.test(url.pathname), { timeout: 30_000 }).then(() => 'through').catch(() => null),
      page.locator('.flash-error, .ui.negative.message').waitFor({ timeout: 30_000 }).then(() => 'refused').catch(() => null),
    ]);
    if (outcome === 'refused') {
      if (attempt > 2) throw new Error(`Forgejo refused ${who.user}'s code ${attempt} times`);
      await onRefused?.(page);
      continue;
    }
    if (!outcome) throw new Error(`nothing happened when ${who.user}'s code was sent`);
    return { attempts: attempt, outcome };
  }
}

// A sign-in to the editor: its button, the popup through Forgejo, and the editor's collections.
export async function signInToEditor(context, who, options) {
  const page = await context.newPage();
  await page.goto(`${origin('admin')}/`);
  const button = page.getByRole('button', { name: /Forgejo/ });
  await button.waitFor({ timeout: 60_000 });
  await page.waitForTimeout(1000);
  const [popup] = await Promise.all([context.waitForEvent('page'), button.click()]);
  const through = await throughForgejo(popup, who, options);
  return { page, ...through };
}

const failed = (message) => {
  throw new Error(message);
};

// An article of the public site's feed in a language, by its tag, the main language's by default, the first or the one
// `index` says: its title and address.
export async function anArticle(index = 0, tag = LANGUAGES[0].tag) {
  const feed = await (await fetch(`${origin('site')}${listingsIn(tag)[0]}`)).text();
  const item = [...feed.matchAll(/<item>([\s\S]*?)<\/item>/g)][index]?.[1] ?? failed(`the feed has no item ${index + 1}`);
  const decode = (text) => text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, '\'');
  return { title: decode(/<title>([\s\S]*?)<\/title>/.exec(item)[1]).trim(), link: decode(/<link>([\s\S]*?)<\/link>/.exec(item)[1]).trim() };
}

// A tab of the live preview, until it shows a page of the site and not the gate's own, within `withinMs`. The gate's
// pages that say the preview is starting or preparing a moment have a `main` too, and load themselves again a little
// later, which aborts a move the tab is asked to make meanwhile; so the tab is shown once its title is none of theirs.
const GATE_TITLES = /^(Starting the preview|Preparing this moment)$/;
export async function previewTab(context, withinMs = 240_000) {
  const tab = await context.newPage();
  const opened = Date.now();
  await tab.goto(`${origin('preview')}/`, { timeout: withinMs });
  for (;;) {
    const html = await tab.content().catch(() => '');
    const title = await tab.title().catch(() => '');
    if (/<main[\s>]/.test(html) && !/Starting the preview/i.test(html) && !GATE_TITLES.test(title.trim())) break;
    if (Date.now() - opened > withinMs) failed(`the preview did not show a page within ${withinMs / 1000} s: ${tab.url()}`);
    await tab.waitForTimeout(500);
  }
  return { tab, seconds: (Date.now() - opened) / 1000 };
}

// A save in the editor's own form, by whoever is signed in on `page`, timed until the public site shows it, within
// `withinMs`, with the headers its release's rules give it, which the web server imports with the folder of the
// releases and which name that release's pages; with the container's peak memory meanwhile. In the main language the
// article is opened from its collection's list by its title; in another, `tag`, by its ID, and that language's form
// is shown beside the main language's, where its main headline is written.
export async function save(page, name, withinMs = 300_000, index = 0, tag = LANGUAGES[0].tag) {
  const article = await anArticle(index, tag);
  const headline = `${article.title} (saved by the check ${new Date().toISOString().slice(11, 19)})`;
  let field;
  if (tag === LANGUAGES[0].tag) {
    await page.goto(`${origin('admin')}/#/collections/articles`);
    await page.getByText(article.title, { exact: true }).first().click({ timeout: 60_000 });
    field = page.getByRole('textbox', { name: 'Main headline' });
  } else {
    const address = new URL(article.link).pathname;
    const post = sourcePosts(name).find((one) => one.language === tag && one.address === address) ?? failed(`no post of the source is at ${address}`);
    await page.goto(`${origin('admin')}/#/collections/${post.collection}/entries/${post.path.split('/').at(-1).replace(/\.md$/, '')}`);
    await page.getByRole('radio', { name: LANGUAGE_NAMES[tag] }).last().click({ timeout: 60_000 });
    field = page.locator(`.pane[data-locale="${tag}"]`).getByRole('textbox', { name: 'Main headline', exact: true });
  }
  await field.waitFor({ timeout: 60_000 });
  await field.fill(headline);
  const { result, peak } = await peakWhile(name, async () => {
    const saved = Date.now();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    for (;;) {
      // A connection the web server closes as it takes a new release's rules is tried again, as a browser does.
      const answer = await fetch(article.link, { cache: 'no-store' }).catch(() => null);
      const html = answer ? await answer.text().catch(() => '') : '';
      if (html.includes(headline.replace(/&/g, '&amp;')) || html.includes(headline)) {
        const policy = answer.headers.get('content-security-policy') ?? '';
        if (!/\breport-uri \/_konzilo\/violations\b/.test(policy)) failed(`${article.link} was live after the save without its release's policy: ${JSON.stringify(policy.slice(0, 200))}`);
        return (Date.now() - saved) / 1000;
      }
      if (Date.now() - saved > withinMs) failed(`the save was not live on ${article.link} within ${withinMs / 1000} s`);
      if (!quietly('ps', '-q', '--filter', `name=^${name}$`)) failed('the image stopped while the save was being built');
      await pause(1000);
    }
  });
  return { seconds: result, peak: peak(), link: article.link, language: tag };
}

// The posts of the source repository as the image's seed made them, read in the container through Forgejo, with
// the core's own YAML reader: each with its collection, its language's tag on a site in several languages, title, main
// headline, status, date, ID, slug and parent, and the address the site gives it, below its language's prefix on a
// site in several, after its parents' slugs where its type's address takes a path.
export function sourcePosts(name) {
  const script = `
    import { readFileSync } from 'node:fs';
    import { createRequire } from 'node:module';
    const { parse } = createRequire('/konzilo/package.json')('yaml');
    const token = readFileSync('/state/instance-token', 'utf8').trim();
    const repository = process.env.KONZILO_REPOSITORY ?? 'ampfield/source';
    const api = async (path) => (await fetch('http://127.0.0.1:3000/api/v1/repos/' + repository + path, { headers: { authorization: 'token ' + token } })).json();
    const site = JSON.parse(readFileSync('/site/site-description.json', 'utf8'));
    const types = Object.values(site.types ?? {});
    const several = (site.languages ?? []).length > 1;
    const { tree } = await api('/git/trees/main?recursive=true&per_page=10000');
    const posts = [];
    for (const { path, type } of tree) {
      const [collection, folder] = path.split('/');
      const kind = types.find((one) => one.collection === collection);
      if (type !== 'blob' || !path.endsWith('.md') || !kind) continue;
      const file = await api('/contents/' + path.split('/').map(encodeURIComponent).join('/'));
      const text = Buffer.from(file.content, 'base64').toString('utf8');
      const fields = parse(/^---\\n([\\s\\S]*?)\\n---/.exec(text)?.[1] ?? '') ?? {};
      // On a site in several languages, the post's language by its folder, its address the type's in its locale after
      // the language's prefix, its subtag (the demo's two languages share none).
      const language = several ? folder : null;
      const template = kind.address && typeof kind.address === 'object' ? kind.address[language.replace('-', '_')] : kind.address;
      const prefix = several ? '/' + language.split('-')[0].toLowerCase() : '';
      const id = path.split('/').at(-1).replace(/\\.md$/, '');
      posts.push({ path, collection, language, title: fields.title, headline: fields.headline ?? null, status: fields.status, date: fields.date ? new Date(fields.date).toISOString() : null, id, slug: fields.slug ?? null, parent: fields.parent ?? null, template, prefix });
    }
    // A post's address: its slug in its type's, or, where the type's address takes a path, the slugs of its parents
    // in its language before its own.
    for (const post of posts) {
      let path = post.slug;
      for (let at = post, seen = 0; post.template?.includes('{path}') && at.parent && seen < 20; seen += 1) {
        at = posts.find((one) => one.collection === post.collection && one.language === post.language && one.id === at.parent);
        if (!at?.slug) break;
        path = at.slug + '/' + path;
      }
      post.address = post.template && post.slug ? post.prefix + post.template.replace('{slug}', post.slug).replace('{path}', path) : null;
      delete post.template;
      delete post.prefix;
    }
    process.stdout.write(JSON.stringify(posts));
  `;
  return JSON.parse(docker('exec', '--env', 'KONZILO_REPOSITORY=ampfield/source', name, 'node', '--input-type=module', '-e', script));
}

// That a post the public site must not show is absent from it: its address, its feed, the list of articles and
// its search. `kind` names the post in what fails.
async function notPublic(post, kind) {
  if (post.address) {
    const answer = await fetch(`${origin('site')}${post.address}`, { redirect: 'manual' });
    if (answer.status !== 404) failed(`the ${kind} post ${post.path} answers ${answer.status} at ${post.address} on the public site`);
  }
  // A post is in a list or the feed by its address, or by its title as the whole text of an element, so that a
  // title that is part of another post's, such as a customer's name, is not taken for it.
  const html = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  for (const listing of listingsIn(post.language).map((address) => `${origin('site')}${address}`)) {
    const text = await (await fetch(listing)).text();
    const named = post.title && [post.title, html(post.title)].some((title) => text.includes(`>${title}<`) || text.includes(`<![CDATA[${title}]]>`));
    const linked = post.address && (text.includes(`"${post.address}"`) || text.includes(`${origin('site')}${post.address}<`) || text.includes(`${post.address}]]>`));
    if (named || linked) failed(`the ${kind} post "${post.title}" is in ${listing}`);
  }
  const search = await (await fetch(`${origin('site')}/_konzilo/search?q=${encodeURIComponent(post.title)}`)).json();
  if (!Array.isArray(search.hits)) failed(`search did not answer: ${JSON.stringify(search).slice(0, 200)}`);
  if (search.hits.some((hit) => hit.document?.title === post.title || (post.address && hit.document?.address === post.address))) failed(`search finds the ${kind} post "${post.title}"`);
}

// What the image holds of a draft: the seed made at least one, each is absent from the public site, its feed, its
// list and its search, and the live preview shows it at its address in `tab`, a tab of the preview signed in as
// anyone who may read it, a Reviewer too. Gives the titles it checked.
export async function draftPosts(name, tab) {
  const drafts = sourcePosts(name).filter((post) => post.status === 'draft');
  if (drafts.length === 0) failed('the seed made no draft, though the demo content holds one');
  for (const post of drafts) {
    await notPublic(post, 'draft');
    if (!post.address) continue;
    // An article's page shows its main headline as its heading, another post its title.
    const heading = post.headline ?? post.title;
    await tab.goto(`${origin('preview')}${post.address}`, { timeout: 240_000 });
    await tab.locator('h1', { hasText: heading }).first().waitFor({ timeout: 240_000 }).catch(async () => {
      const said = (await tab.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300);
      failed(`the live preview does not show the draft "${post.title}" at ${post.address}, with the heading "${heading}"; it shows "${await tab.title().catch(() => '')}" at ${tab.url()}: ${said}`);
    });
  }
  return drafts.map((post) => `${post.title} (${post.address})`);
}

// The files of the source repository below `prefix`, or the one file at it, as the image's seed made them, read in
// the container through Forgejo: each { path, text }.
export function sourceFiles(name, prefix) {
  const script = `
    import { readFileSync } from 'node:fs';
    const token = readFileSync('/state/instance-token', 'utf8').trim();
    const repository = process.env.KONZILO_REPOSITORY ?? 'ampfield/source';
    const api = async (path) => (await fetch('http://127.0.0.1:3000/api/v1/repos/' + repository + path, { headers: { authorization: 'token ' + token } })).json();
    const { tree } = await api('/git/trees/main?recursive=true&per_page=10000');
    const prefix = process.env.PREFIX;
    const files = [];
    for (const { path, type } of tree) {
      if (type !== 'blob' || !(path === prefix || path.startsWith(prefix))) continue;
      const file = await api('/contents/' + path.split('/').map(encodeURIComponent).join('/'));
      files.push({ path, text: Buffer.from(file.content, 'base64').toString('utf8') });
    }
    process.stdout.write(JSON.stringify(files));
  `;
  return JSON.parse(docker('exec', '--env', 'KONZILO_REPOSITORY=ampfield/source', '--env', `PREFIX=${prefix}`, name, 'node', '--input-type=module', '-e', script));
}

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The words a page writes after its link to the document at `address`, its type and size, or null where it links
// to it without them, or not at all.
function documentWords(html, address) {
  const link = new RegExp(`<a [^>]*href="(?:[^"]*)?${escaped(address)}"[^>]*>[\\s\\S]*?</a>(?:<span class="kz-link-note"[^>]*>[^<]*</span>)?\\s*<span class="kz-content-file">([^<]+)</span>`).exec(html);
  return link ? link[1] : null;
}

// What the image holds of its documents: the seed made an entry of the document library for each, with its cover,
// and the public site serves each at its address as the PDF it is, with a document's own headers, while `page`, a
// published page of the site that names it, links to it with its type and size. Gives each address with its size
// and the words after its link.
export async function publishedDocuments(name, page) {
  const entries = sourceFiles(name, 'document-library/').map(({ path, text }) => ({ path, ...JSON.parse(text) }));
  if (entries.length === 0) failed('the seed made no entry of the document library, though the demo content holds a document');
  const html = await (await fetch(`${origin('site')}${page}`)).text();
  const found = [];
  for (const entry of entries) {
    if (!entry.cover?.src) failed(`the document library's entry "${inLocale(entry.title, LANGUAGES[0].locale)}" (${entry.path}) has no cover`);
    const address = `/documents/${entry.slug}.pdf`;
    const answer = await fetch(`${origin('site')}${address}`);
    const bytes = Buffer.from(await answer.arrayBuffer());
    if (answer.status !== 200) failed(`${address} answers ${answer.status} on the public site`);
    const wanted = { 'content-type': 'application/pdf', 'x-content-type-options': 'nosniff', 'content-security-policy': 'sandbox', 'content-disposition': `inline; filename="${entry.slug}.pdf"`, 'cache-control': 'public, no-cache' };
    for (const [header, value] of Object.entries(wanted)) {
      if (answer.headers.get(header) !== value) failed(`${address} answers with ${header}: ${JSON.stringify(answer.headers.get(header))}, not ${JSON.stringify(value)}`);
    }
    if (!answer.headers.get('etag')) failed(`${address} answers with no ETag`);
    if (bytes.subarray(0, 5).toString('latin1') !== '%PDF-') failed(`${address} is no PDF by its first bytes`);
    const words = documentWords(html, address);
    if (!words) failed(`${page} does not link to ${address} with its type and size after the link`);
    found.push(`${address}, ${bytes.length} bytes, linked from ${page} with "${words}"`);
  }
  return found;
}

// The document library in the editor, where `page` is signed in: each entry the seed made listed by its title in the
// main language, as the editor names an entry, and its form showing its title in each language's field, its one text
// in every field where the entry gives one (the core's content-format.md, document-library/<ID>.json). Gives each
// entry's title in each language.
export async function libraryTitles(name, page) {
  const entries = sourceFiles(name, 'document-library/').map(({ path, text }) => ({ id: path.split('/').at(-1).replace(/\.json$/, ''), ...JSON.parse(text) }));
  const found = [];
  for (const entry of entries) {
    const listed = inLocale(entry.title, LANGUAGES[0].locale);
    await page.goto(`${origin('admin')}/#/collections/document-library`);
    await page.locator('[role=row]').filter({ hasText: listed }).first().waitFor({ timeout: 60_000 }).catch(() => failed(`the editor's document library does not list "${listed}"`));
    await page.goto(`${origin('admin')}/#/collections/document-library/entries/${entry.id}`);
    const shown = [];
    for (const { locale } of LANGUAGES) {
      const input = page.locator(`section.field[data-key-path="title.${locale}"] input`);
      await input.waitFor({ timeout: 30_000 });
      const value = await input.inputValue();
      if (value !== inLocale(entry.title, locale)) failed(`the document "${listed}"'s form shows its title in ${locale} as ${JSON.stringify(value)}, not ${JSON.stringify(inLocale(entry.title, locale))}`);
      shown.push(`${locale} "${value}"`);
    }
    found.push(`listed as "${listed}", its form's title ${shown.join(', ')}`);
  }
  return found;
}

// That each draft's link to a document shows, in the live preview's `tab`, its type and size after it, as the
// published page's does: the demo's draft names one. Gives each draft's address and the words.
export async function draftDocumentLinks(name, tab) {
  const found = [];
  for (const post of sourcePosts(name).filter((one) => one.status === 'draft' && one.address)) {
    await tab.goto(`${origin('preview')}${post.address}`, { timeout: 240_000 });
    const html = await tab.content();
    for (const [address] of html.matchAll(/\/documents\/[a-z0-9_-]+\.pdf(?=")/g)) {
      const words = documentWords(html, address);
      if (!words) failed(`the live preview shows the draft at ${post.address} with a link to ${address} without its type and size`);
      found.push(`${post.address} links to ${address} with "${words}"`);
    }
  }
  if (found.length === 0) failed('no draft in the live preview links to a document, though the demo content\'s draft names one');
  return [...new Set(found)];
}

// What the image holds of a publishing set: the seed wrote the sets of the demo content into the source's
// publishing-sets.json, each member is scheduled, and each member's form in the editor, on `page`, signed in,
// names every other member under "Published with". Gives each set as its members' titles.
export async function publishingSets(name, page) {
  const [file] = sourceFiles(name, 'publishing-sets.json');
  if (!file) failed('the seed wrote no publishing-sets.json, though the demo content says a publishing set');
  const sets = JSON.parse(file.text).sets ?? [];
  if (sets.length === 0) failed('the source\'s publishing-sets.json holds no set');
  const posts = sourcePosts(name);
  const shown = [];
  for (const set of sets) {
    const members = set.members.map(({ post }) => ({ id: post, ...(posts.find((one) => one.path.endsWith(`/${post}.md`)) ?? failed(`a publishing set names ${post}, which no post of the source is`)) }));
    for (const member of members) {
      if (member.status !== 'scheduled') failed(`"${member.title}", a member of a publishing set, is ${member.status}, not scheduled`);
      await page.goto(`${origin('admin')}/#/collections/${member.collection}/entries/${member.id}`);
      const box = page.locator('.kz-published-with');
      for (const other of members.filter((one) => one !== member)) {
        await box.getByRole('link', { name: other.title, exact: true }).waitFor({ timeout: 60_000 }).catch(() => failed(`the form of "${member.title}" does not name "${other.title}" under Published with`));
      }
    }
    shown.push(members.map((member) => `"${member.title}"`).join(' with '));
  }
  return shown;
}

// The coming versions of the source repository as the image's seed made them (Konzilo's ADR 0098), each a file in
// the folder beside its post's collection, `pages-coming/` beside `pages/`: each with its path, its collection's, its
// language's tag, its ID, its own title, its status, its moment where it is scheduled, the ID of its post under
// `versionOf`, its body's lines of prose, and its post, as sourcePosts() gives it, with its own body's lines of prose.
// A line of prose is one of a body without a list item's marker that is no directive, heading, picture, table or
// quotation, and that holds no link, mark of emphasis or markup, which the page writes otherwise.
const proseOf = (text) => new Set(text.replace(/^---\n[\s\S]*?\n---\n/, '').split('\n').map((line) => line.trim().replace(/^[-*] /, '')).filter((line) => line.length >= 12 && !/^[:#!|<>]/.test(line) && !/[[\]*_{}<|`]/.test(line)));
function comingVersionsOf(name) {
  const posts = sourcePosts(name);
  const value = (text, key) => {
    const line = new RegExp(`^${key}: (.+)$`, 'm').exec(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '')?.[1];
    return line === undefined ? null : line.startsWith('"') ? JSON.parse(line) : line;
  };
  return Object.values(DESCRIPTION.types).flatMap((type) => sourceFiles(name, `${type.collection}-coming/`).map(({ path, text }) => {
    const [folder, language] = path.split('/');
    const collection = folder.slice(0, -'-coming'.length);
    const versionOf = value(text, 'versionOf');
    const post = posts.find((one) => one.path === `${collection}/${several ? `${language}/` : ''}${versionOf}.md`) ?? failed(`the coming version ${path} names ${versionOf}, which is no post of the source in its language`);
    const [postFile] = sourceFiles(name, post.path);
    return { path, collection, language: several ? language : null, id: path.split('/').at(-1).replace(/\.md$/, ''), title: value(text, 'title'), status: value(text, 'status'), moment: value(text, 'moment'), versionOf, prose: proseOf(text), post: { ...post, prose: proseOf(postFile.text) } };
  }));
}

// What the image holds of coming versions: the seed made a draft one and a scheduled one, each in every language, of a
// published post; the public site shows each post at its address as it is published, with each line of prose its own
// source file alone holds and none its coming version alone holds; each post's form in the editor, on `page`, signed
// in, lists its coming version; and the editor's Publishing page lists each, in each language, in its part Coming
// versions. Gives each as its post's address with how the version stands.
export async function comingVersions(name, page) {
  const versions = comingVersionsOf(name);
  for (const status of ['draft', 'scheduled']) {
    const these = versions.filter((one) => one.status === status);
    if (these.length === 0) failed(`the seed made no coming version that is ${status === 'draft' ? 'a draft' : 'scheduled'}, though the demo content holds one`);
    for (const language of several ? LANGUAGES.map((one) => one.tag) : [null]) {
      if (!these.some((one) => one.language === language)) failed(`the seed made no coming version that is ${status === 'draft' ? 'a draft' : 'scheduled'} in ${language}`);
    }
  }
  const shown = [];
  for (const version of versions) {
    const { post } = version;
    if (post.status !== 'published') failed(`the coming version ${version.path} is of "${post.title}", which is ${post.status}, not published`);
    if (version.status === 'scheduled' && !(Date.parse(version.moment) > Date.now())) failed(`the coming version ${version.path} is scheduled for ${version.moment}, which is not ahead`);
    const answer = await fetch(`${origin('site')}${post.address}`);
    if (answer.status !== 200) failed(`"${post.title}", which ${version.path} is a coming version of, answers ${answer.status} at ${post.address} on the public site`);
    const words = (await answer.text()).replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&(amp|lt|gt|quot|#39|#x27|nbsp);/g, (_, entity) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#x27': "'", nbsp: ' ' })[entity]).replace(/\s+/g, ' ');
    const own = [...post.prose].filter((line) => !version.prose.has(line));
    const its = [...version.prose].filter((line) => !post.prose.has(line));
    if (its.length === 0) failed(`the coming version ${version.path} says no line of prose its post does not, so the check cannot tell them apart`);
    const missing = own.filter((line) => !words.includes(line));
    if (missing.length > 0) failed(`the public site's ${post.address} does not say what "${post.title}" says as it is published: ${missing.join(' / ')}`);
    const early = its.filter((line) => words.includes(line));
    if (early.length > 0) failed(`the public site's ${post.address} says what ${version.path}, a coming version, alone says: ${early.join(' / ')}`);
    // The post's form lists the version among its coming versions, by its own ID.
    await page.goto(`${origin('admin')}/#/collections/${post.collection}/entries/${post.id}`);
    const row = page.locator(`.kz-coming-versions-list li[data-version="${version.id}"]`).first();
    await row.waitFor({ timeout: 60_000 }).catch(() => failed(`the form of "${post.title}" does not list its coming version ${version.id} under Coming versions`));
    const listed = (await row.innerText()).replace(/\s+/g, ' ').trim();
    shown.push({ version, listed });
  }
  // The Publishing page's part Coming versions lists each in each language, by its title, as a link to its form.
  const lines = [];
  for (const collection of new Set(versions.map((one) => one.collection))) {
    await page.goto(`${origin('admin')}/#/collections/${collection}`);
    await page.getByRole('radio', { name: 'Publishing' }).click({ timeout: 60_000 });
    const part = page.locator('section[data-coming]');
    await part.waitFor({ timeout: 60_000 }).catch(() => failed(`the Publishing page of ${collection} has no part Coming versions`));
    for (const { version, listed } of shown.filter((one) => one.version.collection === collection)) {
      const row = part.getByRole('row').filter({ has: page.getByRole('link', { name: version.title, exact: true }) }).filter({ has: page.locator(`a[href*="${version.id}"]`) });
      await row.first().waitFor({ timeout: 60_000 }).catch(() => failed(`the Publishing page's Coming versions does not list "${version.title}", ${version.path}`));
      const words = (await row.first().innerText()).replace(/\s+/g, ' ').trim();
      if (!(version.status === 'draft' ? /\bdraft\b/i : /\bScheduled\b/).test(words)) failed(`the Publishing page lists ${version.path} as "${words}", not as ${version.status}`);
      lines.push(`${version.post.address}, ${version.status}${version.moment ? ` for ${version.moment}` : ''}: its form lists "${listed}", and Publishing "${words}"`);
    }
  }
  return lines;
}

// That the live preview's timeline, in `tab`, a tab of the preview signed in as anyone who may read it, a Reviewer
// too, has each scheduled coming version's moment, as its post's coming version, on the post's page in each
// language. Gives each moment as the timeline names it.
export async function comingTimeline(name, tab) {
  const found = [];
  for (const version of comingVersionsOf(name).filter((one) => one.status === 'scheduled')) {
    await tab.goto(`${origin('preview')}${version.post.address}`, { timeout: 240_000 });
    const choice = tab.locator('select#moment');
    await choice.waitFor({ state: 'attached', timeout: 240_000 }).catch(() => failed(`the live preview shows no timeline on ${version.post.address}`));
    const options = await choice.locator('option').evaluateAll((all) => all.map((option) => ({ value: option.value, text: option.textContent })));
    const at = options.find((option) => Date.parse(option.value) === Date.parse(version.moment));
    if (!at) failed(`the live preview's timeline on ${version.post.address} has no ${version.moment}, the moment of ${version.path}: ${options.map((option) => option.text).join(' | ')}`);
    if (!at.text.includes('(coming version)')) failed(`the live preview's timeline names ${version.moment} "${at.text}", not as a coming version`);
    found.push(`${version.post.address}: "${at.text}"`);
  }
  if (found.length === 0) failed('the seed made no scheduled coming version for the timeline to show');
  return found;
}

// The site's own redirect rule, an address it no longer uses, `from`, answering with a permanent redirect to `to`;
// and its page kept from search engines, `hidden`, saying so, left out of the sitemap and not found by the site's
// own search for `words`, which finds other pages. Gives what each answered.
export async function redirectAndHidden({ from, to, hidden, words }) {
  const moved = await fetch(`${origin('site')}${from}`, { redirect: 'manual' });
  const location = moved.headers.get('location') ?? '';
  if (moved.status !== 301 || new URL(location, origin('site')).pathname !== to) failed(`${from} answers ${moved.status} to ${JSON.stringify(location)}, not a 301 to ${to}`);
  const { hits } = await keptFromSearch({ hidden, words });
  return { redirect: `${moved.status} to ${location}`, hits };
}

// That a page, `hidden`, says noindex, is not in the sitemap, and is not found by a search for `words`, which finds
// others, in `language`, a locale, the search page's filter on a site in several languages, else in every language.
export async function keptFromSearch({ hidden, words, language = null }) {
  const page = await fetch(`${origin('site')}${hidden}`);
  const html = await page.text();
  if (page.status !== 200) failed(`${hidden} answers ${page.status}`);
  if (!/<meta name="robots" content="[^"]*\bnoindex\b[^"]*">/.test(html)) failed(`${hidden} does not say noindex`);
  const sitemap = await (await fetch(`${origin('site')}/sitemap.xml`)).text();
  if (sitemap.includes(hidden)) failed(`the sitemap names ${hidden}, which is noindex`);
  const filter = language ? `&filter_by=${encodeURIComponent(`language:=${language}`)}` : '';
  const search = await (await fetch(`${origin('site')}/_konzilo/search?q=${encodeURIComponent(words)}${filter}`, { headers: { Accept: 'application/json' } })).json();
  if (!Array.isArray(search.hits) || search.hits.length === 0) failed(`a search for "${words}" found nothing, so it proves nothing of ${hidden}: ${JSON.stringify(search).slice(0, 200)}`);
  if (search.hits.some((hit) => hit.document?.address === hidden)) failed(`a search for "${words}" finds ${hidden}, which is noindex`);
  return { hits: search.hits.length };
}

// The site in each of its languages: each page of `pairs`, one page's address in each language in the order of the
// site's languages, answers, says its language, and its language switcher links to the others, each at its own
// address; and the search page's example in each language, `examples` by locale, finds that language's posts alone.
// Gives what it found.
export async function languages(pairs, examples) {
  const found = [];
  for (const addresses of pairs) {
    for (const [at, address] of addresses.entries()) {
      const answer = await fetch(`${origin('site')}${address}`);
      const html = await answer.text();
      if (answer.status !== 200) failed(`${address} answers ${answer.status}`);
      if (!html.includes(`<html lang="${LANGUAGES[at].tag}"`)) failed(`${address} does not say it is in ${LANGUAGES[at].tag}`);
      for (const [other, there] of addresses.entries()) {
        if (other === at) continue;
        const link = new RegExp(`<a [^>]*href="${escaped(there)}"[^>]*hreflang="${LANGUAGES[other].tag}"|<a [^>]*hreflang="${LANGUAGES[other].tag}"[^>]*href="${escaped(there)}"`);
        if (!link.test(html)) failed(`${address}'s language switcher does not link to ${there}, its page in ${LANGUAGES[other].tag}`);
      }
    }
    found.push(addresses.join(' and '));
  }
  for (const [locale, words] of Object.entries(examples)) {
    const search = await (await fetch(`${origin('site')}/_konzilo/search?q=${encodeURIComponent(words)}&filter_by=${encodeURIComponent(`language:=${locale}`)}`, { headers: { Accept: 'application/json' } })).json();
    if (!Array.isArray(search.hits) || search.hits.length === 0) failed(`a search for "${words}" in ${locale} found nothing: ${JSON.stringify(search).slice(0, 200)}`);
    // A hit's language by its address's prefix, since the search gives its documents' public fields alone.
    const prefix = `/${LANGUAGES.find((one) => one.locale === locale).prefix}/`;
    const other = search.hits.filter((hit) => !String(hit.document?.address ?? '').startsWith(prefix));
    if (other.length > 0) failed(`a search for "${words}" in ${locale} found posts in another language: ${other.map((hit) => hit.document?.address).join(', ')}`);
    found.push(`"${words}" found ${search.found} posts in ${locale}`);
  }
  return found;
}

// An HTTP request to one of the four ports, naming `host` as its host, as no fetch() may: { status, type, body }.
export function ask({ port, method = 'GET', path = '/', host = 'localhost', headers = {}, body }) {
  return new Promise((resolve, reject) => {
    const asked = request({ host: '127.0.0.1', port, method, path, headers: { host: `${host}:${port}`, ...headers } }, (answer) => {
      const chunks = [];
      answer.on('data', (chunk) => chunks.push(chunk));
      answer.on('end', () => resolve({ status: answer.statusCode, type: answer.headers['content-type'] ?? null, headers: answer.headers, body: Buffer.concat(chunks).toString('utf8') }));
    });
    asked.setTimeout(10_000, () => asked.destroy(new Error(`no answer from ${host}:${port}${path}`)));
    asked.on('error', reject);
    asked.end(body);
  });
}

// What the web server and the service answer that a browser in the check does not ask for: every host refuses a
// name that is not the loopback's with 421 and nothing in it, and the visitors' service takes a policy's violation
// report and refuses a consent record it cannot read, at /_konzilo/violations and /_konzilo/consent, as it would
// not when nothing answered there (404); and the web server writes an address not found to its log in the folder
// the editors' service folds it from, in the container `name`. The admin host serves the site's body styles as
// the body field loads them, at /body.css, and the list of titles internal links are chosen from, at
// /_konzilo/titles, only to one who may read the source, and the people with a role, at /_konzilo/users, and the
// data sources, at /_konzilo/sources, only to an Admin, and where the site's migration steps stand, at
// /_konzilo/steps, only to one signed in. The public site leads its admin path, /admin, to the editor with 302. The data sources' program, with no source declared, is
// ready and says it reaches nothing. Forgejo's root leads on to the editor, and the preview's host passes a share link's address to the
// editors' service, which refuses one that has no share's cookie, rather than to the preview's gate. Gives what
// each answered.
export async function hostsAndService(name) {
  const refused = {};
  for (const [name, port] of Object.entries(PORTS)) {
    const answer = await ask({ port, host: 'konzilo-demo.example' });
    if (answer.status !== 421 || answer.body !== '') failed(`the ${name} host answered a foreign name with ${answer.status} ${JSON.stringify(answer.body.slice(0, 80))}, not an empty 421`);
    refused[name] = answer.status;
    const own = await ask({ port, host: '127.0.0.1' });
    if (own.status === 421) failed(`the ${name} host refused 127.0.0.1 with 421`);
  }
  const fromSite = { origin: origin('site'), 'content-type': 'application/csp-report' };
  const report = JSON.stringify({ 'csp-report': { 'document-uri': `${origin('site')}/`, 'effective-directive': 'img-src', 'blocked-uri': 'https://images.example/a.png' } });
  const violations = await ask({ port: PORTS.site, method: 'POST', path: '/_konzilo/violations', headers: fromSite, body: report });
  if (violations.status !== 204) failed(`/_konzilo/violations answered a report with ${violations.status}, not 204: ${violations.body.slice(0, 200)}`);
  const consent = await ask({ port: PORTS.site, method: 'POST', path: '/_konzilo/consent', headers: { ...fromSite, 'content-type': 'application/json' }, body: '{}' });
  if (consent.status !== 400 || !/"outcome":"refused"/.test(consent.body)) failed(`/_konzilo/consent answered a record it cannot read with ${consent.status}, not 400 refused: ${consent.body.slice(0, 200)}`);
  // The log of addresses not found, which the web server writes where the editors' service folds it from.
  const missing = `/konzilo-demo-check-${Date.now()}/`;
  const notFound = await ask({ port: PORTS.site, path: missing, host: 'localhost' });
  if (notFound.status !== 404) failed(`${missing} answered ${notFound.status}, not 404`);
  await pause(1000);
  if (!(quietly('exec', name, 'cat', '/not-found-log/not-found.log') ?? '').includes(missing)) failed(`the web server's log of addresses not found, /not-found-log/not-found.log, does not hold ${missing}`);
  const bodyStyles = await ask({ port: PORTS.admin, path: '/body.css' });
  if (bodyStyles.status !== 200 || !/^text\/css/.test(bodyStyles.type ?? '') || !bodyStyles.body.includes('.kz-site-body')) failed(`/body.css on the admin host answered ${bodyStyles.status} ${bodyStyles.type}, not the body field's styles: ${bodyStyles.body.slice(0, 200)}`);
  const titles = await ask({ port: PORTS.admin, path: '/_konzilo/titles' });
  if (titles.status !== 401) failed(`/_konzilo/titles answered one not signed in with ${titles.status}, not 401: ${titles.body.slice(0, 200)}`);
  const users = await ask({ port: PORTS.admin, path: '/_konzilo/users' });
  if (users.status !== 401) failed(`/_konzilo/users answered one not signed in with ${users.status}, not 401: ${users.body.slice(0, 200)}`);
  const sources = await ask({ port: PORTS.admin, path: '/_konzilo/sources' });
  if (sources.status !== 401) failed(`/_konzilo/sources answered one not signed in with ${sources.status}, not 401: ${sources.body.slice(0, 200)}`);
  const steps = await ask({ port: PORTS.admin, path: '/_konzilo/steps' });
  if (steps.status !== 401) failed(`/_konzilo/steps answered one not signed in with ${steps.status}, not 401: ${steps.body.slice(0, 200)}`);
  const sourcesLog = quietly('exec', name, 'cat', '/tmp/konzilo-logs/sources.log') ?? '';
  if (quietly('exec', name, 'test', '-f', '/tmp/ready') === null || !sourcesLog.includes('declares no data source yet')) failed(`the data sources' program is not idle and ready, with no source declared: ${sourcesLog.slice(-300)}`);
  // The public site's admin path, which the release's rules lead to the editor with a temporary redirect that no cache
  // keeps, at the root and under each language's prefix, with and without its last slash; an address below it is
  // answered as any the site does not have (Konzilo 0.37.0, its ADR 0093).
  const adminPaths = ['/admin', '/admin/', ...LANGUAGES.flatMap(({ prefix }) => [`/${prefix}/admin`, `/${prefix}/admin/`])];
  for (const path of adminPaths) {
    const led = await ask({ port: PORTS.site, path });
    const location = led.headers?.location;
    if (led.status !== 302 || location !== `${origin('admin')}/` || !/no-store/.test(led.headers?.['cache-control'] ?? '')) failed(`${path} on the public site answered ${led.status} to ${location} with Cache-Control ${led.headers?.['cache-control']}, not 302 to ${origin('admin')}/ with no-store`);
  }
  const below = await ask({ port: PORTS.site, path: '/admin/anything/' });
  if (below.status !== 404) failed(`/admin/anything/ on the public site answered ${below.status}, not 404`);
  const root = await fetch(`${origin('git')}/`, { redirect: 'manual' });
  if (root.status !== 303 || root.headers.get('location') !== `${origin('admin')}/`) failed(`Forgejo's root answered ${root.status} to ${root.headers.get('location')}, not 303 to ${origin('admin')}/`);
  const share = await ask({ port: PORTS.preview, path: '/share/AAAAAAAAAAAAAAAAAAAAAA/' });
  if (share.status !== 403) failed(`a share link's address with no cookie answered ${share.status} on the preview's host, not 403: ${share.body.slice(0, 200)}`);
  // The content repository's LFS, which the web server lets through to Forgejo at the setting's address alone, and
  // answers 404 itself, with nothing in it, everywhere else on Forgejo's host.
  const lfs = { 'content-type': 'application/vnd.git-lfs+json', accept: 'application/vnd.git-lfs+json' };
  const batch = JSON.stringify({ operation: 'download', transfers: ['basic'], objects: [] });
  const contentLfs = await ask({ port: PORTS.git, method: 'POST', path: `/${SITE}/content.git/info/lfs/objects/batch`, headers: lfs, body: batch });
  if (contentLfs.status === 404 && contentLfs.body === '') failed(`the content repository's LFS, /${SITE}/content.git/info/lfs/, is not let through to Forgejo`);
  if (!/git-lfs\+json/.test(contentLfs.type ?? '')) failed(`the content repository's LFS answered ${contentLfs.status} ${contentLfs.type}, not as Git LFS: ${contentLfs.body.slice(0, 200)}`);
  return { refused, violations: violations.status, consent: consent.status, notFoundLogged: missing, bodyStyles: bodyStyles.body.length, titles: titles.status, users: users.status, sources: sources.status, steps: steps.status, adminPaths, adminBelow: below.status, forgejoRoot: root.status, share: share.status, contentLfs: contentLfs.status };
}

// The log of searches without results, as the Admin signed in on `page` meets it: words that find nothing, searched
// twice on the public site, written by the web server to its log in the folder the editors' service folds it from,
// in the container `name`, and listed on the editor's *Searches without results* page as searched twice, where the
// search page's example, "battery", which finds results and was searched from the ready line, is not. Gives the
// words and what the page said of them.
export async function searchesWithoutResults(page, name) {
  const words = `zqxv${Array.from({ length: 8 }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join('')}`;
  // On a site in several languages a search counts in the language of the search page it is made from, which its
  // filter names, as the main language's search page sends it; one in no language is not counted.
  const filter = several ? `&filter_by=${encodeURIComponent(`language:=${LANGUAGES[0].locale}`)}` : '';
  for (let time = 0; time < 2; time += 1) {
    const answer = await fetch(`${origin('site')}/_konzilo/search?q=${encodeURIComponent(words)}${filter}`, { headers: { Accept: 'application/json' } });
    const text = await answer.text();
    let hits = null;
    try {
      hits = JSON.parse(text).hits;
    } catch {
      // not JSON
    }
    if (!answer.ok || !Array.isArray(hits) || hits.length !== 0) failed(`a search for "${words}" answered ${answer.status}, not 200 with no results: ${text.slice(0, 200)}`);
  }
  for (const until = Date.now() + 10_000; ; await pause(500)) {
    const logged = (quietly('exec', name, 'cat', '/searches-log/searches.log') ?? '').split('\n').filter((line) => line.includes(words)).length;
    if (logged === 2) break;
    if (Date.now() > until) failed(`the web server's log of searches, /searches-log/searches.log, holds "${words}" ${logged} times, not twice`);
  }
  await page.goto(`${origin('admin')}/#/pages/searches-without-results`);
  const row = page.locator(`tr[data-words="${words}"]`);
  await row.waitFor({ timeout: 60_000 });
  // The count is the row's first cell that is a number; on a site in several languages the language stands before it.
  const count = (await row.locator('td').allTextContents()).map((text) => text.trim()).find((text) => /^\d+$/.test(text));
  if (count !== '2') failed(`the Searches without results page counts "${words}" ${count} times, not 2`);
  if (await page.locator('tr[data-words="battery"]').count() > 0) failed('the Searches without results page lists "battery", which finds results');
  return { words, count: Number(count) };
}

// The mail the local mailbox holds for `address`, newest first, each as Mailpit's API lists it, { ID, Subject, To,
// ... }, and `read(message)` its whole, with its plain text in `Text`.
async function mailsTo(address) {
  const answer = await fetch(`${MAILBOX}/api/v1/search?query=${encodeURIComponent(`to:"${address}"`)}`);
  if (!answer.ok) failed(`the mailbox's search answered ${answer.status}: ${(await answer.text()).slice(0, 200)}`);
  return (await answer.json()).messages ?? [];
}
const read = async (message) => (await fetch(`${MAILBOX}/api/v1/message/${message.ID}`)).json();

// The first mail to `address` that `matches(whole)`, waited for for at most `withinMs`; gives its whole.
async function mailTo(address, matches = () => true, withinMs = 60_000) {
  for (const until = Date.now() + withinMs; ; await pause(1000)) {
    for (const message of await mailsTo(address)) {
      const whole = await read(message);
      if (matches(whole)) return whole;
    }
    if (Date.now() > until) failed(`the mailbox holds no mail to ${address} within ${withinMs / 1000} s`);
  }
}

// Each port that listens in the container `name`, { loopback, port }, by the kernel's own tables, IPv4 and IPv6.
function listeningIn(name) {
  return ['/proc/net/tcp', '/proc/net/tcp6'].flatMap((file) => (quietly('exec', name, 'cat', file) ?? '').split('\n').slice(1)
    .map((line) => line.trim().split(/\s+/)).filter((fields) => fields[3] === '0A')
    .map((fields) => {
      const [address, port] = fields[1].split(':');
      return { loopback: address === '0100007F' || address === '00000000000000000000000001000000', port: Number.parseInt(port, 16) };
    }));
}

// That `port` listens in `listening`, as listeningIn() gives it, and on the loopback alone; `what` names it in what
// fails.
function onLoopbackAlone(listening, port, what) {
  const found = listening.filter((one) => one.port === port);
  if (found.length === 0 || found.some((one) => !one.loopback)) failed(`${what}, ${port}, listens ${found.length === 0 ? 'nowhere' : 'beyond the loopback'}`);
}

// The local mailbox in the container `name`: its page answers at MAIL_PORT, its SMTP port, 1025, listens on the
// loopback alone, and nothing in the container listens beyond the loopback but the four hosts' ports, the mailbox's
// page and the web server's port for the editors' service, which nothing publishes. Gives the ports that listen beyond
// the loopback.
export async function mailbox(name) {
  const page = await fetch(`${MAILBOX}/`);
  const html = await page.text();
  if (page.status !== 200 || !/Mailpit/.test(html)) failed(`the mailbox's page answered ${page.status}, not Mailpit's page: ${html.slice(0, 200)}`);
  const listening = listeningIn(name);
  onLoopbackAlone(listening, 1025, 'the mailbox\'s SMTP port');
  const beyond = [...new Set(listening.filter((one) => !one.loopback).map((one) => one.port))].sort();
  const allowed = [WEB_ASKED_PORT, ...Object.values(PORTS), MAIL_PORT];
  if (beyond.some((port) => !allowed.includes(port))) failed(`the container listens beyond the loopback on ${beyond.join(', ')}, not only on ${allowed.join(', ')}`);
  return { beyond };
}

// What the site's status address, /_konzilo/health on the admin host, says to anyone: `ok`, where every program answers
// where the image has it and the site's builds and schedule are as they should be, else the name of each check that
// fails. A program that does not answer is told once it has been silent for a minute, so it is asked late in a visit.
export async function statusAddress() {
  const answer = await fetch(`${origin('admin')}/_konzilo/health`);
  const said = (await answer.text()).trim();
  if (answer.status !== 200 || said !== 'ok') failed(`the status address answered ${answer.status} "${said}", not 200 "ok"`);
  return said;
}

// The core's programs in the container `name` that the checks look into, as /proc has them, each run as `node`, as
// the checks' `docker exec` is: the service's two roles, by their role, and the backup, each with its PATH, its
// KONZILO_LISTEN and the three destinations' settings it was started with.
const PROCESSES_SCRIPT = `
  const { readdirSync, readFileSync } = require('node:fs');
  const found = {};
  for (const pid of readdirSync('/proc').filter((name) => /^[0-9]+$/.test(name))) {
    try {
      const command = readFileSync('/proc/' + pid + '/cmdline', 'utf8').split('\\0').filter(Boolean);
      const who = command[1] === '/konzilo/bin/konzilo-service.js' ? command[2] : command[1] === '/konzilo/bin/konzilo-backup.js' ? 'backup' : null;
      if (!who) continue;
      const environment = Object.fromEntries(readFileSync('/proc/' + pid + '/environ', 'utf8').split('\\0').filter(Boolean)
        .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]));
      (found[who] ??= []).push({ pid: Number(pid), command, PATH: environment.PATH ?? null, KONZILO_LISTEN: environment.KONZILO_LISTEN ?? null,
        destinations: [1, 2, 3].map((number) => environment['KONZILO_BACKUP_' + number] ?? null) });
    } catch {
      // gone meanwhile
    }
  }
  process.stdout.write(JSON.stringify(found));
`;

// What each role's health answers, asked in the container on the loopback, as the start asks it.
const HEALTH_SCRIPT = `
  (async () => {
    const said = {};
    for (const port of [4100, 4200]) {
      try {
        said[port] = (await fetch('http://127.0.0.1:' + port + '/health', { signal: AbortSignal.timeout(5000) })).status;
      } catch (error) {
        said[port] = String(error.cause?.code ?? error.message);
      }
    }
    process.stdout.write(JSON.stringify(said));
  })();
`;

// The service's two roles in the container `name` as the core's service image runs them since Konzilo 0.41.0: each
// role started once, by the core's command, with a PATH of /usr/local/bin alone, in which no program of Debian's is
// found, listening on the loopback alone, the editors' at 4100 and the visitors' at 4200, and answering 200 there.
// Gives what each was started with and answered.
export function serviceRoles(name) {
  const found = JSON.parse(docker('exec', name, 'node', '-e', PROCESSES_SCRIPT));
  const listening = listeningIn(name);
  const health = JSON.parse(docker('exec', name, 'node', '-e', HEALTH_SCRIPT));
  const roles = {};
  for (const [role, port] of [['editors', 4100], ['visitors', 4200]]) {
    const processes = found[role] ?? [];
    if (processes.length !== 1) failed(`the ${role}' service runs ${processes.length} times, not once`);
    const [{ pid, PATH, KONZILO_LISTEN }] = processes;
    if (PATH !== '/usr/local/bin') failed(`the ${role}' service runs with the PATH ${JSON.stringify(PATH)}, not /usr/local/bin alone, as the core's service image has it`);
    if (KONZILO_LISTEN !== '127.0.0.1') failed(`the ${role}' service listens on ${JSON.stringify(KONZILO_LISTEN)}, not the loopback`);
    onLoopbackAlone(listening, port, `the ${role}' service`);
    if (health[port] !== 200) failed(`the ${role}' service's health at 127.0.0.1:${port} answered ${health[port]}, not 200`);
    roles[role] = { pid, PATH, port, health: health[port] };
  }
  return roles;
}

// How long the check holds the saves, in seconds: long enough for the web server's check of its own host, each
// second, to see the hold, and for a write sent once it has to wait.
const HOLD_SECONDS = 7;
// The saves held, in the container `name`, as the backup holds them while it takes a consistent point of the site,
// by a file for each second in /backup-control, `saves-held-<second>`, or as the purge does while it pushes the source,
// `purge-held-<second>`, the script's one argument saying which, and a write to Forgejo sent through the git host
// meanwhile, the same write sent once before the hold too, which goes through at once: what the web server's host on
// the loopback, 2081, answers before, during and after, how long each write took, and whether the backup's sweep, once
// a minute, took the files away meanwhile, so that the check is made again. Run as `node`, in the container, on its one
// clock, which the web server reads the second from.
const HOLD_SCRIPT = `
  const { existsSync, rmSync, writeFileSync } = require('node:fs');
  const ask = async (url, init = {}) => {
    try {
      const answer = await fetch(url, { ...init, signal: AbortSignal.timeout(120000) });
      await answer.arrayBuffer();
      return { status: answer.status, at: Date.now() };
    } catch (error) {
      return { status: String(error.cause?.code ?? error.message), at: Date.now() };
    }
  };
  const write = () => ask('http://localhost:${PORTS.git}/api/v1/markdown', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ Text: 'held', Mode: 'markdown' }) });
  (async () => {
    const free = await ask('http://127.0.0.1:2081/saves');
    const controlSent = Date.now();
    const control = await write();
    const from = Math.floor(Date.now() / 1000);
    const held = Array.from({ length: ${HOLD_SECONDS} }, (_, at) => '/backup-control/' + process.argv[1] + '-' + (from + at));
    for (const file of held) writeFileSync(file, JSON.stringify({ by: 'check', id: 'kdemo-img-check', at: new Date().toISOString() }));
    const holding = await ask('http://127.0.0.1:2081/saves');
    await new Promise((resolve) => setTimeout(resolve, 2500));
    const sent = Date.now();
    const written = await write();
    const kept = held.filter((file) => existsSync(file)).length;
    for (const file of held) rmSync(file, { force: true });
    const after = await ask('http://127.0.0.1:2081/saves');
    process.stdout.write(JSON.stringify({ free: free.status, control: control.status, controlMs: control.at - controlSent, holding: holding.status, sent, write: written.status, answered: written.at, until: (from + ${HOLD_SECONDS}) * 1000, kept, held: held.length, after: after.status }));
  })();
`;

// The backup in the container `name`, run idle, as the image names no destination: its log says that nothing of the
// site is backed up, the state it writes for the editors' service says it has no destination and refused no
// setting, and it runs with each destination's setting empty. And the saves' hold, which it never takes, by the
// backup's name and by the purge's, which it does take: the web server's host on the loopback, 2081, listening there
// alone, answers 200, and 503 while the saves are held, and a write to Forgejo sent meanwhile waits until the hold ends
// and then goes through, answered as the same write sent before the hold was, which went through within two seconds.
// Gives what it found, each hold by the name of its files.
export async function backupAndHold(name) {
  const log = quietly('exec', name, 'cat', '/tmp/konzilo-logs/backup.log') ?? '';
  if (!log.includes('konzilo-backup: warning: the site has no backup destination, so nothing of it is backed up')) failed(`the backup's log does not say that the site has no backup destination: ${log.slice(-300)}`);
  let state = null;
  try {
    state = JSON.parse(quietly('exec', name, 'cat', '/backup-control/state.json') ?? '');
  } catch {
    // unreadable: said below
  }
  if (!Array.isArray(state?.destinations) || state.destinations.length !== 0 || !Array.isArray(state.refused) || state.refused.length !== 0) failed(`the backup's state, /backup-control/state.json, does not say that it has no destination and refused nothing: ${JSON.stringify(state)}`);
  const backups = JSON.parse(docker('exec', name, 'node', '-e', PROCESSES_SCRIPT)).backup ?? [];
  if (backups.length !== 1) failed(`the backup runs ${backups.length} times, not once`);
  if (backups[0].destinations.some((setting) => setting !== '')) failed(`the backup runs with its destinations' settings ${JSON.stringify(backups[0].destinations)}, not each empty`);
  onLoopbackAlone(listeningIn(name), 2081, 'the web server\'s host for the saves\' hold');
  return { state, destinations: backups[0].destinations, holds: { 'saves-held': savesHeld(name, 'saves-held'), 'purge-held': savesHeld(name, 'purge-held') } };
}

// One hold of the saves, by files of the name `by`, as backupAndHold() says.
function savesHeld(name, by) {
  for (let attempt = 1; ; attempt += 1) {
    const hold = JSON.parse(docker('exec', name, 'node', '-e', HOLD_SCRIPT, by));
    if (hold.kept < hold.held && attempt < 3) continue;
    if (hold.free !== 200 || hold.after !== 200) failed(`the web server's host for the saves' hold answered ${hold.free} before the hold and ${hold.after} after it, not 200`);
    if (typeof hold.control !== 'number' || [502, 503, 504].includes(hold.control) || hold.controlMs > 2000) failed(`a write to Forgejo sent before the hold was answered ${hold.control} after ${hold.controlMs} ms, not by Forgejo within two seconds`);
    if (hold.holding !== 503) failed(`the web server's host for the saves' hold answered ${hold.holding} while the saves were held, not 503`);
    if (hold.write !== hold.control) failed(`a write to Forgejo sent while the saves were held was answered ${hold.write}, not ${hold.control}, as the same write before the hold`);
    if (hold.answered < hold.until) failed(`a write to Forgejo sent while the saves were held went through ${((hold.until - hold.answered) / 1000).toFixed(1)} s before the hold ended`);
    return { attempts: attempt, free: hold.free, control: hold.control, controlSeconds: hold.controlMs / 1000, holding: hold.holding, after: hold.after, write: hold.write, waited: (hold.answered - hold.sent) / 1000, afterHold: (hold.answered - hold.until) / 1000 };
  }
}

// What Forgejo keeps in the container `name`, read there as `node`. Its settings hold a key of the site's own, by which
// it locks people's second factors: everything it has locked opens by that key, and nothing by the one Forgejo falls
// back on where its settings hold none, which its source shows to anybody. And the rules the seed makes for the source:
// nobody pushes to `main` by force, which a commit of no history, pushed there as the instance's account, is refused
// for, `main` standing as it stood; and the record of purges, every other branch
// and each tag are the instance's account's alone, and the source takes no pull request.
const KEPT_SCRIPT = `
  import { spawnSync } from 'node:child_process';
  import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
  import { DatabaseSync } from 'node:sqlite';
  import { keyOf } from '/konzilo/src/forgejo-secrets/key.js';
  import { PUBLIC_KEY, sealedValues } from '/konzilo/src/forgejo-secrets/sealed.js';
  const key = keyOf('/var/lib/gitea');
  const database = new DatabaseSync('/var/lib/gitea/data/gitea.db', { readOnly: true });
  const locked = sealedValues(database).map((one) => ({ what: one.what, own: key !== '' && one.open(key) !== null, public: one.open(PUBLIC_KEY) !== null }));
  database.close();
  const token = readFileSync('/state/instance-token', 'utf8').trim();
  const forgejo = 'http://127.0.0.1:3000';
  const api = async (path) => (await fetch(forgejo + '/api/v1/repos/ampfield/source' + path, { headers: { authorization: 'token ' + token } })).json();
  const rules = (await api('/branch_protections')).map((rule) => ({ name: rule.rule_name || rule.branch_name, push: rule.enable_push, only: rule.enable_push_whitelist ? rule.push_whitelist_usernames : null }));
  const tags = (await api('/tag_protections')).map((rule) => ({ name: rule.name_pattern, only: rule.whitelist_usernames }));
  const pulls = (await api('')).has_pull_requests;
  const head = async () => (await api('/branches/main')).commit.id;
  const before = await head();
  const folder = mkdtempSync('/tmp/kdemo-check-');
  const env = { ...process.env, HOME: folder, GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'http.extraHeader', GIT_CONFIG_VALUE_0: 'Authorization: Basic ' + Buffer.from('konzilo:' + token).toString('base64'), GIT_AUTHOR_NAME: 'check', GIT_AUTHOR_EMAIL: 'check@example.com', GIT_COMMITTER_NAME: 'check', GIT_COMMITTER_EMAIL: 'check@example.com' };
  const git = (...args) => spawnSync('git', args, { cwd: folder, env, encoding: 'utf8' });
  const clone = git('clone', '--quiet', '--bare', '--depth', '1', forgejo + '/ampfield/source.git', 'source.git');
  const alone = git('--git-dir=source.git', 'commit-tree', 'main^{tree}', '-m', 'A commit of no history').stdout.trim();
  const forced = git('--git-dir=source.git', 'push', '--force', 'origin', alone + ':refs/heads/main');
  rmSync(folder, { recursive: true, force: true });
  process.stdout.write(JSON.stringify({ key: key.length, locked, rules, tags, pulls, clone: clone.status, alone, forced: { status: forced.status, said: forced.stderr.trim() }, before, after: await head() }));
`;
export function forgejoKeeps(name) {
  const kept = JSON.parse(docker('exec', name, 'node', '--input-type=module', '-e', KEPT_SCRIPT));
  if (kept.key === 0) failed('Forgejo\'s settings hold no key of the site\'s own');
  if (!PEOPLE.every(({ user }) => kept.locked.some(({ what }) => what === `the second factor of ${user}`))) failed(`Forgejo has not locked the second factor of each of the three people: ${JSON.stringify(kept.locked)}`);
  const open = kept.locked.filter((one) => !one.own || one.public);
  if (open.length > 0) failed(`what Forgejo locks is not locked by the site's own key: ${JSON.stringify(open)}`);
  const main = kept.rules.find((rule) => rule.name === 'main');
  if (!main?.push || main.only !== null) failed(`Forgejo has no rule of the seed's for the branch main: ${JSON.stringify(kept.rules)}`);
  if (JSON.stringify(kept.rules.find((rule) => rule.name === 'konzilo-purges')?.only) !== '["konzilo"]') failed(`Forgejo's rule for the branch konzilo-purges is not the instance's account's alone: ${JSON.stringify(kept.rules)}`);
  // One of a pattern, for every branch but those two, which Forgejo would otherwise let an Admin or an Editor make.
  if (!kept.rules.some((rule) => /[*?]/.test(rule.name) && JSON.stringify(rule.only) === '["konzilo"]')) failed(`Forgejo has no rule that only the instance's account makes another branch: ${JSON.stringify(kept.rules)}`);
  if (kept.pulls !== false) failed('the source takes pull requests in Forgejo');
  if (JSON.stringify(kept.tags.find((rule) => rule.name === '*')?.only) !== '["konzilo"]') failed(`Forgejo's rule for the source's tags is not the instance's account's alone: ${JSON.stringify(kept.tags)}`);
  if (kept.clone !== 0 || !/^[0-9a-f]{40,}$/.test(kept.alone)) failed(`the source could not be cloned to push by force from: ${JSON.stringify(kept)}`);
  if (kept.forced.status === 0 || !/protected/i.test(kept.forced.said) || kept.after !== kept.before) failed(`a push by force to main was not refused by its rule: status ${kept.forced.status}, main ${kept.before} before and ${kept.after} after: ${kept.forced.said}`);
  return { locked: kept.locked.map(({ what }) => what), rules: [...kept.rules, ...kept.tags].map((rule) => rule.name), refused: /[^\n]*protected[^\n]*/i.exec(kept.forced.said)[0].replace(/^remote:\s*/, '').trim() };
}

// A small picture of an original, as the editor's image library shows it: whoever is signed in on `page` is answered
// with a picture smaller than the original, which the editors' service made in a process of its own (Konzilo 0.46.0),
// and one not signed in with 401. The original is the largest of the demo content's. Gives its name and both sizes.
export async function smallPicture(page) {
  const media = new URL('../../demo-content/media/', import.meta.url);
  const { of, size } = readdirSync(media).filter((file) => file.endsWith('.webp')).map((file) => ({ of: file, size: statSync(new URL(file, media)).size })).sort((a, b) => b.size - a.size)[0];
  const address = `${origin('admin')}/_konzilo/thumbnail?of=${encodeURIComponent(of)}`;
  const stranger = await fetch(address);
  if (stranger.status !== 401) failed(`the small picture of ${of} was answered ${stranger.status} to one not signed in, not 401`);
  const answer = await page.evaluate(async (from) => {
    const { token } = JSON.parse(localStorage.getItem('sveltia-cms.user'));
    const picture = await fetch(from, { headers: { authorization: `token ${token}` } });
    return { status: picture.status, type: picture.headers.get('content-type'), bytes: (await picture.arrayBuffer()).byteLength };
  }, address);
  if (answer.status !== 200 || answer.type !== 'image/webp' || answer.bytes === 0 || answer.bytes >= size) failed(`the small picture of ${of}, ${size} bytes, was answered ${JSON.stringify(answer)}`);
  return { of, original: size, small: answer.bytes };
}

// Watches /backup-control until a hold of the purge's has come and gone, for at most ten minutes, and says how long it
// stood, in seconds.
const PURGE_WATCH_SCRIPT = `
  const { readdirSync } = require('node:fs');
  const [from, seen] = [Date.now(), { first: null, last: null }];
  const look = () => {
    const now = Date.now();
    if (readdirSync('/backup-control').some((file) => file.startsWith('purge-held-'))) {
      seen.first ??= now;
      seen.last = now;
    } else if (seen.first !== null || now - from > 600000) {
      process.stdout.write(JSON.stringify({ held: seen.first === null ? null : (seen.last - seen.first) / 1000 }));
      return;
    }
    setTimeout(look, 50);
  };
  look();
`;
// Two saves of an article from outside the editor, as the Admin: one with the passage PASSAGE in a paragraph of its own at the
// end of the file FILE, and one without it again.
const PASSAGE_SCRIPT = `
  import { readFileSync } from 'node:fs';
  const token = readFileSync('/state/instance-token', 'utf8').trim();
  const { FILE, PASSAGE, AS } = process.env;
  const at = 'http://127.0.0.1:3000/api/v1/repos/ampfield/source/contents/' + FILE.split('/').map(encodeURIComponent).join('/');
  const headers = { authorization: 'token ' + token, 'content-type': 'application/json' };
  const said = async (answer) => {
    if (!answer.ok) throw new Error(answer.status + ' ' + (await answer.text()).slice(0, 200));
    return answer.json();
  };
  const { content, sha } = await said(await fetch(at, { headers }));
  const text = Buffer.from(content, 'base64').toString('utf8');
  const save = async (now, from) => (await said(await fetch(at + '?sudo=' + AS, { method: 'PUT', headers, body: JSON.stringify({ branch: 'main', message: 'A save from outside the editor', sha: from, content: Buffer.from(now).toString('base64') }) }))).content.sha;
  await save(text, await save(text.trimEnd() + '\\n\\nFor a visit, ask for ' + PASSAGE + '.\\n', sha));
`;
// An Admin's purge of a passage, by whoever is signed in on `page`, from the page Purge a passage: an old revision of an
// article holds the passage, the Admin finds it once the site is built without it, goes through the purge's steps, and
// reads what it changed; no revision holds it any longer; the purge held the saves meanwhile, in the image's
// /backup-control; and the rule of `main`, which it lifts to push, is back. Gives how long it took and what the page said.
export async function purgePassage(page, name, withinMs = 600_000) {
  const passage = `Nils Holm ${Date.now().toString(36)}`;
  const article = sourcePosts(name).filter((post) => post.collection === 'articles' && post.language === LANGUAGES[0].tag && post.status === 'published' && Date.parse(post.date) < Date.now()).at(-1) ?? failed('the source holds no published article');
  docker('exec', '--env', `FILE=${article.path}`, '--env', `PASSAGE=${passage}`, '--env', `AS=${person('Admin').user}`, name, 'node', '--input-type=module', '-e', PASSAGE_SCRIPT);
  // While the published site may still hold it, the page offers no purge, so the passage is asked for again until it does.
  const purge = page.getByRole('button', { name: 'Purge from every old revision…' });
  const find = async () => {
    await page.goto(`${origin('admin')}/#/pages/purge-passage`);
    const field = page.getByRole('searchbox', { name: 'Passage' });
    await field.waitFor({ timeout: 60_000 });
    await field.fill(passage);
    await field.press('Enter');
  };
  for (const until = Date.now() + withinMs; ; ) {
    await find();
    if (await purge.waitFor({ timeout: 10_000 }).then(() => true, () => false)) break;
    if (Date.now() > until) failed(`the page Purge a passage offers no purge of a passage an old revision of ${article.path} holds: ${(await page.locator('.kz-passage').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 400)}`);
  }
  const watched = promisify(execFile)('docker', ['exec', name, 'node', '-e', PURGE_WATCH_SCRIPT]);
  await purge.click();
  const dialog = page.getByRole('dialog', { name: 'Purge the passage from every old revision?' });
  await dialog.getByRole('button', { name: 'I mean it: go on' }).click();
  await dialog.getByRole('textbox', { name: 'To purge it for good, write the passage again:' }).fill(passage);
  await dialog.getByRole('button', { name: 'Purge for good', exact: true }).click();
  // Nobody else has a form open, or somebody has, of whom the Admin then goes ahead anyway.
  await dialog.getByRole('button', { name: /^(Purge for good now|Run anyway)$/ }).click();
  const from = Date.now();
  const done = page.getByText(/^The passage was purged\./);
  await done.waitFor({ timeout: withinMs }).catch(async () => failed(`the purge was not done within ${withinMs / 1000} s; the page says: ${(await page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 600)}`));
  const seconds = (Date.now() - from) / 1000;
  const said = (await done.textContent()).trim();
  const { held } = JSON.parse((await watched).stdout);
  if (held === null) failed('the purge held no save: /backup-control never had a file purge-held-<second>');
  await find();
  await page.getByText(/^No revision holds it, nor any old version of what was published/).waitFor({ timeout: 60_000 });
  forgejoKeeps(name);
  return { passage, article: article.path, seconds, held, said };
}

// The live preview after a purge: within half a minute it ends itself, so that nothing of what went is left in its
// memory, and the supervisor starts it again, as Compose does, with every other program running on. Waits until it
// answers again, and gives the seconds that took.
export async function previewAgain(name, withinMs = 180_000) {
  const from = Date.now();
  for (;;) {
    const lines = (quietly('exec', name, 'cat', '/tmp/konzilo-logs/supervisor.log') ?? failed('the image stopped after the purge')).split('\n');
    if (lines.some((line) => / preview starts again, /.test(line)) && quietly('exec', name, 'node', '-e', "fetch('http://127.0.0.1:4000/_konzilo/preview/health').then((answer) => process.exit(answer.ok ? 0 : 1), () => process.exit(1))") !== null) {
      const others = lines.filter((line) => / ended: /.test(line) && !/ preview ended: status 0$/.test(line));
      if (others.length > 0) failed(`a program ended beside the preview: ${others.join('; ')}`);
      return { seconds: (Date.now() - from) / 1000 };
    }
    if (Date.now() - from > withinMs) failed(`the live preview did not start again within ${withinMs / 1000} s of the purge; the supervisor's log ends: ${lines.slice(-6).join(' / ')}`);
    await pause(1000);
  }
}

// The site's backup on the editor's Publishing page, where `page` is signed in: to an Admin, `told`, a part Backup
// saying that the site has no backup destination, so that nothing of it is backed up, as the image's backup, which
// names none, says; to anyone else no such part, once the page lists the posts. Gives what it said, or null.
export async function backupOnPublishing(page, { told }) {
  const collection = DESCRIPTION.types.article.collection;
  await page.goto(`${origin('admin')}/#/collections/${collection}`);
  await page.getByRole('radio', { name: 'Publishing' }).click({ timeout: 60_000 });
  const part = page.locator('section[data-backup]');
  if (!told) {
    await page.getByRole('row').first().waitFor({ timeout: 60_000 }).catch(() => failed(`the Publishing page of ${collection} lists no post`));
    if (await part.count() > 0) failed(`the Publishing page says how the backup stands to one who is no Admin: ${(await part.innerText()).replace(/\s+/g, ' ').trim()}`);
    return null;
  }
  await part.waitFor({ timeout: 60_000 }).catch(async () => failed(`the Admin's Publishing page has no part Backup: ${(await page.locator('body').innerText()).slice(0, 600)}`));
  const heading = (await part.locator('h3').innerText()).trim();
  const lines = (await part.locator('li').allInnerTexts()).map((text) => text.replace(/\s+/g, ' ').trim());
  if (heading !== 'Backup' || lines.length !== 1 || !/no backup destination, so nothing of it is backed up/.test(lines[0])) failed(`the Admin's Publishing page says under "${heading}": ${lines.join(' / ')}`);
  return lines[0];
}

// A form sent on the public site, in `context`, a browser context of its own, as a visitor sends it: the contact
// form, filled in and sent once its timing token is a few seconds old, says it is sent, and its mail lands in the
// local mailbox, to the form's recipient, with the visitor's words, with no Admin's action. Then the Admin signed in
// on `page` finds the Mail page saying that the site's mail goes to the mailbox, with a link to its page. Gives the
// mail's subject and recipient.
export async function formMail(context, page) {
  const visitor = await context.newPage();
  await visitor.goto(`${origin('site')}/en/contact/`);
  const reject = visitor.locator('.kz-consent-banner [data-konzilo-consent-action="reject"]');
  if (await reject.isVisible().catch(() => false)) await reject.click();
  const form = visitor.locator('#konzilo-form-contact');
  const words = `The demo's mailbox, checked at ${new Date().toISOString()}`;
  // Each field by its id, which the core makes of the form's and the field's names.
  const field = (name) => form.locator(`#konzilo-form-contact-${name}`);
  await field('name').fill('Morgan Example');
  await field('email').fill('morgan@example.org');
  await field('subject').selectOption({ label: 'Press' });
  await field('message').fill(words);
  await field('privacy').check();
  await visitor.waitForTimeout(4000);
  await form.getByRole('button', { name: 'Send' }).click();
  await visitor.locator('#konzilo-form-contact-sent').waitFor({ state: 'visible', timeout: 30_000 }).catch(async () => failed(`the contact form did not say it was sent: ${(await form.innerText()).slice(0, 400)}`));
  const recipient = FORM_RECIPIENTS.contact;
  const mail = await mailTo(recipient, (whole) => (whole.Text ?? '').includes(words));
  await visitor.close();
  await page.goto(`${origin('admin')}/#/pages/mail`);
  const link = page.locator(`a[href^="${MAILBOX}"]`);
  await link.first().waitFor({ timeout: 60_000 }).catch(async () => failed(`the Mail page has no link to the mailbox: ${(await page.locator('body').innerText()).slice(0, 600)}`));
  return { subject: mail.Subject, recipient, from: mail.From?.Address ?? null, mailPage: (await link.first().innerText()).trim() };
}

// The Users page, as the Admin signed in on `page` finds it: the demo's three people, each in their role and marked
// as the start puts back, and a link to the local mailbox, where Forgejo's mail lands; and a colleague added as an
// Editor, through the accounts' own program, whose one mail Forgejo sends to the mailbox, as a local copy does, with
// a link that leads to choosing a password. Gives the people listed and the colleague's mail.
export async function addColleague(page, name) {
  const colleague = { login: `erin${Date.now() % 100000}`, name: 'Erin Example', email: 'erin@example.org' };
  await page.goto(`${origin('admin')}/#/pages/users`);
  const listed = [];
  for (const who of PEOPLE) {
    const row = page.locator(`tr[data-login="${who.user}"]`);
    await row.waitFor({ timeout: 60_000 });
    const text = await row.textContent();
    if (!text.includes(who.role) || !/KONZILO_PEOPLE/.test(text)) failed(`the Users page lists ${who.user} as "${text.trim()}", not as the ${who.role} the start puts back`);
    listed.push(`${who.user} (${who.role})`);
  }
  await page.getByLabel('Username').fill(colleague.login);
  await page.getByLabel('Full name').fill(colleague.name);
  await page.getByLabel('E-mail address').fill(colleague.email);
  await page.getByLabel('Role', { exact: true }).selectOption('editor');
  await page.getByRole('button', { name: 'Add the colleague' }).click();
  const told = page.locator('.kz-users [role=status], .kz-users [role=alert]').filter({ hasNotText: 'Working…' });
  await told.first().waitFor({ timeout: 90_000 });
  const said = (await told.allTextContents()).join(' | ');
  const expected = `${colleague.name} is added, and a mail with the link to choose a password is on its way to ${colleague.email}.`;
  if (said !== expected) failed(`the Users page said "${said}", not "${expected}"\n${(quietly('exec', name, 'tail', '-n', '20', '/tmp/konzilo-logs/accounts.log') ?? '')}`);
  await page.locator(`tr[data-login="${colleague.login}"]`).waitFor({ timeout: 30_000 });
  if (await page.locator(`.kz-users a[href^="${MAILBOX}"]`).count() === 0) failed('the Users page has no link to the mailbox, where Forgejo\'s mail lands');
  const mail = await mailTo(colleague.email, (whole) => /\/user\/recover_account\?code=/.test(whole.Text ?? ''));
  const link = /http\S+\/user\/recover_account\?code=[^\s>"]+/.exec(mail.Text)?.[0];
  if (!link || new URL(link).origin !== origin('git')) failed(`Forgejo's mail to ${colleague.email} holds no link to choose a password at ${origin('git')}: ${mail.Text.slice(0, 400)}`);
  const choosing = await fetch(link);
  if (choosing.status !== 200 || !/id="password"/.test(await choosing.text())) failed(`the mail's link answered ${choosing.status}, not the page to choose a password`);
  return { listed, colleague: colleague.login, subject: mail.Subject, link };
}

// The words of the link beside the recovery key, which the editor gives in its interface language (Konzilo 0.35.0,
// ADR 0007).
const GO_ON = 'I have kept my single-use recovery key – go to the editor';

// A colleague added on the Users page, in `context`, a browser context of their own, with `link`, the one in
// Forgejo's mail: they choose a password, and Forgejo's root leads them to the editor, whose sign-in through Forgejo
// has them set up a second factor first; beside their recovery key, the core's footer, which the image's buttons
// follow, shows the editor's link on, and one click on it closes the window the sign-in opened, with the editor
// signed in and no second sign-in. Gives the link's words and language.
export async function goOnFromRecoveryKey(context, link) {
  const page = await context.newPage();
  await page.goto(`${origin('admin')}/`);
  await page.getByRole('button', { name: /Forgejo/ }).waitFor({ timeout: 60_000 });
  await page.goto(link);
  await page.locator('#password').fill(`A-colleague-chose-this-${Date.now()}`);
  await page.locator('#password').press('Enter');
  await page.waitForURL(`${origin('admin')}/`, { timeout: 30_000 }).catch(async () => failed(`choosing a password led to ${page.url()}, not the editor: ${(await page.locator('body').innerText()).slice(0, 600)}`));
  const button = page.getByRole('button', { name: /Forgejo/ });
  await button.waitFor({ timeout: 60_000 });
  await page.waitForTimeout(1000);
  const [enrolling] = await Promise.all([context.waitForEvent('page'), button.click()]);
  const security = `${origin('git')}/user/settings/security`;
  await enrolling.waitForURL(security, { timeout: 30_000 }).catch(async () => failed(`the sign-in window went to ${enrolling.url()}, not to setting up a second factor`));
  const goOn = enrolling.getByRole('link', { name: GO_ON });
  if (await goOn.count() > 0) failed('the link on stood beside no recovery key, before a second factor was set up');
  await enrolling.goto(`${security}/two_factor/enroll`);
  const key = /Or enter the secret: ([A-Z2-7]+)/.exec(await enrolling.content())?.[1] ?? failed('Forgejo showed no key to enrol with');
  await enrolling.locator('input[name=passcode]').fill(totpAt(key, await forgejoNow()));
  await enrolling.locator('input[name=passcode]').press('Enter');
  await enrolling.waitForURL(security, { timeout: 30_000 });
  if (!/single-use recovery key \([^)]+\)/i.test(await enrolling.locator('body').innerText())) failed(`Forgejo showed no recovery key: ${(await enrolling.locator('body').innerText()).slice(0, 600)}`);
  await goOn.waitFor({ timeout: 30_000 }).catch(() => failed(`no link "${GO_ON}" beside the recovery key`));
  const lang = await goOn.getAttribute('lang');
  await enrolling.waitForTimeout(2000);
  if (enrolling.isClosed()) failed('the sign-in window closed before the link on was clicked');
  await Promise.all([
    enrolling.waitForEvent('close', { timeout: 120_000 }).catch(() => failed(`the link on left the sign-in window open at ${enrolling.url()}`)),
    goOn.click(),
  ]);
  await page.getByText('Articles').first().waitFor({ timeout: 60_000 });
  if (await page.getByRole('button', { name: 'Cancel' }).count() > 0) failed('the editor still offered a sign-in to cancel');
  return { words: GO_ON, lang };
}

// A share link to the demo's draft, made by whoever is signed in on `page` in the draft's form, and followed in
// `stranger`, a browser context with no session, which reads the draft from the share's own build on the preview's
// host, below the link's own address; that address, asked without the share's cookie, answers 403. Gives how long
// the share took to open.
export async function shareDraft(page, stranger, name, withinMs = 300_000, tag = LANGUAGES[0].tag) {
  const draft = sourcePosts(name).find((post) => post.status === 'draft' && post.address && (!several || post.language === tag)) ?? failed(`the seed made no draft with an address${several ? ` in ${tag}` : ''}`);
  const entry = draft.path.replace(/\.md$/, '').split('/').at(-1);
  await page.goto(`${origin('admin')}/#/collections/${draft.collection}/entries/${entry}`);
  // On a site in several languages the form makes a link in each language, its button naming the language, in each
  // language's pane where two stand side by side; the first is taken.
  const make = (several
    ? page.getByRole('button', { name: new RegExp(`^Make a share link in (${tag}|${LANGUAGE_NAMES[tag].replace(/[()]/g, '\\$&')})$`) })
    : page.getByRole('button', { name: 'Make a share link' })).first();
  await make.waitFor({ timeout: 60_000 });
  // The link just made is the one the form shows that it did not before, since a link made in another language of
  // the same post may still be shown.
  const shown = page.getByRole('textbox', { name: 'The share link just made' });
  const before = new Set(await shown.evaluateAll((fields) => fields.map((field) => field.value)));
  await make.click();
  let link = null;
  for (const until = Date.now() + 30_000; link === null; await pause(250)) {
    link = (await shown.evaluateAll((fields) => fields.map((field) => field.value))).find((value) => !before.has(value)) ?? null;
    if (link === null && Date.now() > until) failed('the form showed no new share link within 30 s');
  }
  if (!new RegExp(`^${origin('preview')}/share/#[A-Za-z0-9_-]{43}$`).test(link)) failed(`the share link made is ${link}, not one on the preview's host`);
  const tab = await stranger.newPage();
  const opened = Date.now();
  await tab.goto(link);
  const heading = draft.headline ?? draft.title;
  await tab.getByRole('heading', { level: 1, name: heading }).first().waitFor({ timeout: withinMs }).catch(() => failed(`the share link did not show the draft "${heading}" within ${withinMs / 1000} s: ${tab.url()}`));
  const seconds = (Date.now() - opened) / 1000;
  const at = new URL(tab.url());
  if (at.origin !== origin('preview') || !/^\/share\/[A-Za-z0-9_-]{22}\//.test(at.pathname) || at.hash !== '') failed(`the shared draft opened at ${tab.url()}, not below the share's own address with the secret gone`);
  const bare = await fetch(tab.url(), { redirect: 'manual' });
  if (bare.status !== 403) failed(`the shared draft answered ${bare.status} with no share's cookie, not 403`);
  return { title: draft.title, address: at.pathname, seconds, language: draft.language };
}

// What the image holds of a scheduled post: every post dated after the image was built is scheduled, and each
// scheduled one is absent from the public site, its address and its feed, and shown as scheduled on the editor's
// Publishing page, where `page` is signed in. Gives the titles it checked; none where the demo content holds no post
// dated ahead.
export async function scheduledPosts(name, page) {
  const built = JSON.parse(docker('exec', name, 'cat', '/konzilo-demo/release.json')).created;
  const posts = sourcePosts(name);
  if (posts.length === 0) failed('the source repository holds no posts');
  const ahead = posts.filter((post) => post.status !== 'scheduled' && post.date && post.date > built);
  if (ahead.length > 0) failed(`dated after the image was built (${built}), yet seeded otherwise than scheduled: ${ahead.map((post) => `${post.path} (${post.status})`).join(', ')}`);
  const scheduled = posts.filter((post) => post.status === 'scheduled');
  for (const post of scheduled) {
    await notPublic(post, 'scheduled');
    await page.goto(`${origin('admin')}/#/collections/${post.collection}`);
    await page.getByRole('radio', { name: 'Publishing' }).click({ timeout: 60_000 });
    // The post's own row, by its title as the whole of a text in it, since another post's title may hold this one's,
    // and on a site in several languages by its language too, which the page names each row's translation by, since
    // a case study's translations may share their title.
    const rows = page.getByRole('row').filter({ has: page.getByText(post.title, { exact: true }) });
    const row = several ? rows.filter({ hasText: `${LANGUAGE_NAMES[post.language]}: Scheduled: goes live` }) : rows;
    await row.getByText(/Scheduled: goes live/).waitFor({ timeout: 60_000 });
  }
  return { built, scheduled: scheduled.map((post) => `${post.title}${post.language ? ` in ${post.language}` : ''} (${post.date})`), posts: posts.length };
}

// A person's current second-factor code, made here from the key the image's seed keeps for them, at Forgejo's
// own time, and never one already given: it waits for the next half minute when `after` is this one's code.
export async function codeOf(name, who, { after } = {}) {
  const file = who.user === person('Admin').user ? '/state/account-totp' : `/state/people/${who.user}-totp`;
  const key = docker('exec', name, 'cat', file).trim();
  let code = totpAt(key, await forgejoNow());
  while (code === after) {
    await pause(1000);
    code = totpAt(key, await forgejoNow());
  }
  return code;
}

// A time-based one-time code (RFC 6238: HMAC-SHA-1, six digits) from a key in base32, at `moment`.
function totpAt(key, moment) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits = [...key].map((c) => alphabet.indexOf(c).toString(2).padStart(5, '0')).join('');
  const secret = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(moment / 30000)));
  const digest = createHmac('sha1', secret).update(counter).digest();
  const offset = digest[digest.length - 1] & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, '0');
}

// Forgejo's own time, from the Date header of its answer.
const forgejoNow = async () => Date.parse((await fetch(`${origin('git')}/api/healthz`)).headers.get('date')) + 500;

// What a Reviewer may not do, tried where the editor cannot stop it: write to the source repository through
// Forgejo's own API, with the Reviewer's password and a fresh second-factor code. Forgejo must refuse with 403;
// gives its answer.
export async function reviewerWrites(name, who, { after } = {}) {
  const code = await codeOf(name, who, { after });
  const path = `articles/written-by-the-reviewer-${Date.now()}.md`;
  const answer = await fetch(`${origin('git')}/api/v1/repos/ampfield/source/contents/${path}`, {
    method: 'POST',
    headers: {
      authorization: `Basic ${Buffer.from(`${who.user}:${who.password}`).toString('base64')}`,
      'x-forgejo-otp': code,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ content: Buffer.from('---\ntitle: "Not mine to write"\n---\nA Reviewer wrote this.\n').toString('base64'), message: 'A Reviewer tries to write' }),
  });
  const text = await answer.text();
  if (answer.status !== 403) failed(`Forgejo answered the Reviewer's write with ${answer.status}, not 403: ${text.slice(0, 200)}`);
  return { status: answer.status, message: (() => {
    try {
      return JSON.parse(text).message;
    } catch {
      return text.slice(0, 120);
    }
  })() };
}

