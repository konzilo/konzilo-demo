#!/usr/bin/env node
// Screenshots of the built site, each page under a name of its own, at a phone's width and a wide window's and in the
// frame's states below, in light mode, so that a page can be put beside a shot of it taken earlier, such as before a
// change. It serves dist/ over HTTP itself, as the site's pages name their files by addresses from the root, and builds
// nothing: run `npm run build` first. It runs on the computer, `npm install` first, since it needs a browser, which
// Konzilo's image has not, and it takes nothing from Konzilo, which the computer's Node cannot reach.
//
//   npm run shoot -- <page> [<page> …]       shots/<page>-1440.png and shots/<page>-390.png, the whole page
//   npm run shoot -- --all                   every page built
//   npm run shoot -- <page> --state <state>  the window alone, in a state of the frame:
//       menu      the header's menu open
//       search    the header's search box open
//       scrolled  scrolled down by the wheel and a little back up, the header come back over the content
//       down      scrolled down by the wheel, the header slid away
//       end       scrolled down by the wheel to the very end, the footer revealed
//       ending    likewise, but half the footer's height short of the end, the page leaving the footer
//   --widths 1024,768   other widths
//   --banner            with the consent banner, which is otherwise answered once, "Reject optional", before the shots
//   --compare <folder>  also each shot beside the shot of the same name in that folder, taken earlier, such as before
//                       a change, the earlier on the left, in compare/ of the folder written to, with the parts of a
//                       tall pair, about 2,000 px each, beside it
//   --firefox [path]    in the installed Firefox, not Playwright's Chromium, driven by puppeteer-core over WebDriver
//                       BiDi, into shots/firefox/; with no path, the FIREFOX environment variable, else
//                       /Applications/Firefox.app/Contents/MacOS/firefox. Motion is not reduced there, as in the
//                       browser a visitor uses
//   --dist <folder>, --out <folder>   read and write elsewhere
//   --search <origin>   the running site whose search answers the search page, http://localhost:8080 for the image's, by
//                       default the local copy's that `konzilo up` starts, at KONZILO_PORT_SITE in .env
//
// A page's name is its address with the slashes as hyphens: / is `home`, /solutions/rooftop-solar/ is
// `solutions-rooftop-solar`; `not-found` is the 404 page, and `sv-not-found` a language's, below its prefix. An address,
// such as /insights/page/2/ or /search/?q=battery, may be given in a name's place; the shot takes the address's name
// without its query. Each shot prints what the frame was doing, read from computed style: whether the header's bar is
// in the window and casts its shadow, whether the page casts its shadow on the footer, and whether the footer fits to
// be revealed.
//
// The search page's results come from Typesense, which a built site alone has not got: the shots' server hands the
// page's questions on to a site that runs (--search), and where none does the page says that search is not answering.

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { parseArgs, parseEnv } from 'node:util';
import { filesIn } from './lib/files.mjs';
import { ROOT } from './lib/intake.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    all: { type: 'boolean' }, state: { type: 'string', default: 'closed' }, widths: { type: 'string', default: '1440,390' },
    banner: { type: 'boolean' }, compare: { type: 'string' }, firefox: { type: 'boolean' },
    dist: { type: 'string' }, out: { type: 'string' }, search: { type: 'string' },
  },
});
const STATES = ['closed', 'menu', 'search', 'scrolled', 'down', 'end', 'ending'];
const fail = (message) => {
  console.error(`shoot: ${message}`);
  process.exit(2);
};
if (!STATES.includes(values.state)) fail(`--state is one of ${STATES.join(', ')}`);
const dist = resolve(values.dist ?? join(ROOT, 'dist'));
const firefoxPath = values.firefox ? (positionals[0]?.startsWith('/') && positionals[0].endsWith('firefox') ? positionals.shift() : process.env.FIREFOX ?? '/Applications/Firefox.app/Contents/MacOS/firefox') : null;
const out = resolve(values.out ?? join(ROOT, 'shots', ...(firefoxPath ? ['firefox'] : [])));
const earlier = values.compare === undefined ? null : resolve(values.compare);
if (earlier === out) fail('--compare names the folder the shots are written to: give the folder of the earlier shots');
const widths = values.widths.split(',').map(Number);
const HEIGHTS = { 390: 844, 768: 1024, 1024: 768, 1440: 900 };
if (!existsSync(join(dist, 'index.html'))) fail(`${dist} holds no built site: run npm run build first`);

// Every page built, by its name, but the pages the core writes for its redirects, such as a list's page/1/, which send
// the browser on to another while it is shot; and the 404 page, at an address nothing holds.
const redirects = (path) => /<meta http-equiv="refresh"/.test(readFileSync(join(dist, path), 'utf8'));
const pages = new Map(filesIn(dist).filter((path) => (path === 'index.html' || path.endsWith('/index.html')) && !redirects(path)).map((path) => {
  const address = `/${path.slice(0, -'index.html'.length)}`;
  return [address === '/' ? 'home' : address.slice(1, -1).replaceAll('/', '-'), address];
}));
pages.set('not-found', '/no-page-is-here/');
// On a site in several languages, each language's 404 page, below its prefix: `en-not-found`, `sv-not-found`.
for (const path of filesIn(dist).filter((one) => /^[a-z-]+\/404\.html$/.test(one))) pages.set(`${path.split('/')[0]}-not-found`, `/${path.split('/')[0]}/no-page-is-here/`);
const wanted = values.all ? [...pages.keys()] : positionals;
if (wanted.length === 0) fail('name the pages to shoot, such as: npm run shoot -- home, or every page with --all');
const shots = wanted.map((given) => {
  if (given.startsWith('/')) {
    const path = given.split('?')[0];
    return { name: path === '/' ? 'home' : path.replace(/^\/|\/$/g, '').replaceAll('/', '-'), address: given };
  }
  if (!pages.has(given)) fail(`no page is called ${given}; the pages are ${[...pages.keys()].join(', ')}`);
  return { name: given, address: pages.get(given) };
});

// dist/ over HTTP: an address that ends in / is its folder's index.html, a file is itself, and any other address the
// 404 page with its status, its language's below a language's prefix, as the web server answers.
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.rss': 'application/rss+xml', '.webmanifest': 'application/manifest+json' };
const searched = values.search ?? `http://localhost:${parseEnv(readFileSync(join(ROOT, '.env'), 'utf8')).KONZILO_PORT_SITE}`;

const server = createServer(async (request, response) => {
  const address = new URL(request.url, 'http://localhost');
  if (address.pathname === '/_konzilo/search') {
    const answer = await fetch(new URL(request.url, searched)).catch(() => null);
    response.writeHead(answer?.status ?? 502, { 'content-type': 'application/json' });
    response.end(answer ? Buffer.from(await answer.arrayBuffer()) : '{}');
    return;
  }
  const path = decodeURIComponent(address.pathname);
  const file = normalize(join(dist, path.endsWith('/') ? `${path}index.html` : path));
  const found = file.startsWith(dist) && existsSync(file) && statSync(file).isFile();
  // The 404 page of the language whose prefix the address is below, where the build wrote one, else the root's.
  const prefix = /^\/([a-z-]+)\//.exec(path)?.[1];
  const notFound = prefix && existsSync(join(dist, prefix, '404.html')) ? join(dist, prefix, '404.html') : join(dist, '404.html');
  response.writeHead(found ? 200 : 404, { 'content-type': TYPES[extname(found ? file : '404.html')] ?? 'application/octet-stream' });
  response.end(readFileSync(found ? file : notFound));
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;

// The two browsers behind one small set of calls.
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
async function chromium() {
  const { chromium: engine } = await import('playwright-core');
  const browser = await engine.launch();
  const contexts = new Map();
  return {
    async open(width) {
      if (!contexts.has(width)) contexts.set(width, await browser.newContext({ viewport: { width, height: HEIGHTS[width] ?? 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' }));
      const tab = await contexts.get(width).newPage();
      return { goto: (url) => tab.goto(url, { waitUntil: 'load' }), evaluate: (fn, arg) => tab.evaluate(fn, arg), move: (x, y) => tab.mouse.move(x, y), wheel: (dy) => tab.mouse.wheel(0, dy), screenshot: (full) => tab.screenshot({ fullPage: full }), click: (selector) => tab.click(selector), close: () => tab.close() };
    },
    settle: 250,
    close: () => browser.close(),
  };
}
async function firefox(executablePath) {
  const { default: puppeteer } = await import('puppeteer-core');
  const browser = await puppeteer.launch({ browser: 'firefox', executablePath, protocol: 'webDriverBiDi', headless: true });
  return {
    async open(width) {
      const tab = await browser.newPage();
      await tab.setViewport({ width, height: HEIGHTS[width] ?? 900, deviceScaleFactor: 1 });
      return { goto: (url) => tab.goto(url, { waitUntil: 'load' }), evaluate: (fn, arg) => tab.evaluate(fn, arg), move: (x, y) => tab.mouse.move(x, y), wheel: (dy) => tab.mouse.wheel({ deltaY: dy }), screenshot: async (full) => Buffer.from(await tab.screenshot({ fullPage: full })), click: (selector) => tab.click(selector), close: () => tab.close() };
    },
    settle: 700,
    close: () => browser.close(),
  };
}

// What the frame is doing, from computed style. A shadow is cast where one of an element's box-shadows has a colour
// that shows and a blur: the page's edge always declares two, a hairline and a shadow, transparent while they are off.
const frameState = () => {
  const bar = document.querySelector('.kz-header-bar');
  const main = document.querySelector('.kz-page-main');
  const footer = document.querySelector('.kz-footer');
  const casts = (element) => {
    const value = element ? getComputedStyle(element).boxShadow : 'none';
    if (value === 'none') return false;
    return value.split(/,(?![^(]*\))/).some((layer) => {
      const alpha = /rgba?\([^)]*?,\s*([\d.]+)\)/.exec(layer)?.[1] ?? (/rgb\(/.test(layer) ? '1' : '0');
      const lengths = [...layer.replace(/\([^)]*\)/g, '').matchAll(/(-?[\d.]+)px/g)].map((match) => Number(match[1]));
      return Number(alpha) > 0 && (lengths[2] ?? 0) > 0;
    });
  };
  const shadow = (element) => (casts(element) ? 'shadow' : 'no shadow');
  const header = bar ? `header ${bar.getBoundingClientRect().bottom > 1 ? 'in the window' : 'away'}, ${shadow(bar)}` : 'no header';
  return `${header}; page ${shadow(main)}; footer ${footer ? `fit ${footer.dataset.konziloFit ?? 'unset'}` : 'none'}; scrolled ${Math.round(scrollY)} of ${document.documentElement.scrollHeight - innerHeight}`;
};

// A PNG's width and height in pixels, which its header gives.
const sizeOf = (png) => ({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) });

// One picture, `width` by `height` pixels on the colour `ground`, drawn in a tab of the browser: each of `pieces`, a
// `png` with its corner at `left`, `top`, its rows from `from` on; and each of `words`, a `text` at `left`.
async function drawn(tab, { width, height, ground, pieces, words = [] }) {
  const url = await tab.evaluate(async (given) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: given.width, height: given.height });
    const pen = canvas.getContext('2d');
    if (given.ground) {
      pen.fillStyle = given.ground;
      pen.fillRect(0, 0, given.width, given.height);
    }
    for (const { png, left, top, from = 0 } of given.pieces) {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const rows = Math.min(image.height - from, given.height - top);
      pen.drawImage(image, 0, from, image.width, rows, left, top, image.width, rows);
    }
    pen.fillStyle = '#333';
    pen.font = '22px Helvetica, Arial, sans-serif';
    for (const { text, left } of given.words) pen.fillText(text, left, 30);
    return canvas.toDataURL('image/png');
  }, { width, height, ground, words, pieces: pieces.map((piece) => ({ ...piece, png: piece.png.toString('base64') })) });
  return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
}

// The whole page. Where the footer lies at the window's edge, a full-page capture paints it at the window's bottom,
// so its last rows, as tall as the footer, are taken from the window scrolled to the end.
async function wholePage(tab, settle) {
  // A picture that loads lazily loads only near the window, which a full-page capture does not move: load them all.
  await tab.evaluate(() => Promise.all([...document.images].map((image) => {
    image.loading = 'eager';
    return image.decode().catch(() => {});
  })));
  const whole = await tab.screenshot(true);
  const footer = await tab.evaluate(() => {
    const element = document.querySelector('.kz-footer[data-konzilo-attachment="reveal"][data-konzilo-fit="true"]');
    return element ? Math.ceil(element.getBoundingClientRect().height) : 0;
  });
  if (!footer) return whole;
  await tab.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await pause(settle);
  const atEnd = await tab.screenshot(false);
  const { width, height } = sizeOf(whole);
  return drawn(tab, { width, height, pieces: [{ png: whole, left: 0, top: 0 }, { png: atEnd, left: 0, top: height - footer, from: sizeOf(atEnd).height - footer }] });
}

// Down by the wheel, as a visitor scrolls, to `target` or as far as the page goes.
async function wheelTo(tab, target, settle) {
  for (let left = target - (await tab.evaluate(() => scrollY)); left >= 1; left = target - (await tab.evaluate(() => scrollY))) {
    const before = await tab.evaluate(() => scrollY);
    // A whole number: WebDriver BiDi takes no other, and Firefox's scroll position may be fractional.
    await tab.wheel(Math.round(Math.min(400, left)));
    await pause(80);
    if ((await tab.evaluate(() => scrollY)) === before) {
      await pause(settle);
      if ((await tab.evaluate(() => scrollY)) === before) break;
    }
  }
}

async function shoot(tab, { width, state, settle }) {
  await tab.evaluate(() => document.fonts.ready);
  if (state === 'scrolled' || state === 'down') {
    await tab.move(width / 2, 400);
    for (let step = 0; step < 6; step += 1) {
      await tab.wheel(250);
      await pause(80);
    }
    await pause(settle);
    if (state === 'scrolled') await tab.wheel(-120);
    await tab.move(1, 600);
  }
  if (state === 'end' || state === 'ending') {
    await tab.move(width / 2, 400);
    const target = await tab.evaluate((ending) => {
      const end = document.documentElement.scrollHeight - innerHeight;
      const footer = document.querySelector('.kz-footer');
      return Math.max(0, ending && footer ? end - Math.round(footer.getBoundingClientRect().height / 2) : end);
    }, state === 'ending');
    await wheelTo(tab, target, settle);
    await tab.move(1, 600);
  }
  if (state === 'menu' || state === 'search') {
    const opened = await tab.evaluate((which) => {
      const dialog = document.querySelector(which === 'menu' ? '.kz-header .kz-megamenu' : '.kz-header .kz-header-search-overlay');
      dialog?.showModal();
      // Opened by a click, the menu shows no focus ring; the search field always does.
      if (which === 'menu') document.activeElement?.blur();
      return !!dialog;
    }, state);
    if (!opened) return { picture: null, said: `the page has no ${state === 'menu' ? 'menu' : 'search box'} to open` };
  }
  await pause(settle);
  const said = await tab.evaluate(frameState);
  const picture = state === 'closed' ? await wholePage(tab, settle) : await tab.screenshot(false);
  return { picture, said };
}

// A shot beside the earlier one of its name, the earlier on the left, each under its label, and the parts of a tall
// pair.
async function compare(tab, name, file) {
  const before = join(earlier, name);
  if (!existsSync(before)) return 'no earlier shot of that name';
  const [left, right] = [before, file].map((path) => readFileSync(path));
  const [a, b] = [left, right].map(sizeOf);
  const gap = 40;
  const top = 44;
  const width = a.width + gap + b.width;
  const height = top + Math.max(a.height, b.height);
  const pair = await drawn(tab, {
    width, height, ground: '#d9d9d9',
    pieces: [{ png: left, left: 0, top }, { png: right, left: a.width + gap, top }],
    words: [{ text: 'Before', left: 0 }, { text: 'After', left: a.width + gap }],
  });
  const target = join(out, 'compare', name);
  mkdirSync(join(out, 'compare'), { recursive: true });
  writeFileSync(target, pair);
  const PART = 2000;
  for (let part = 0, at = 0; height > PART * 1.1 && at < height; part += 1, at += PART) {
    const piece = await drawn(tab, { width, height: Math.min(PART, height - at), pieces: [{ png: pair, left: 0, top: 0, from: at }] });
    writeFileSync(target.replace(/\.png$/, `.part-${part + 1}.png`), piece);
  }
  return target.replace(ROOT, '');
}

const browser = firefoxPath ? await firefox(firefoxPath) : await chromium();
mkdirSync(out, { recursive: true });
let failed = false;
try {
  for (const width of widths) {
    // The consent banner answered once in this window's storage, as a visitor answers it, unless it is wanted.
    if (!values.banner) {
      const tab = await browser.open(width);
      // The start page, where the root leads on to it, as on a site in several languages.
      const root = readFileSync(join(dist, 'index.html'), 'utf8');
      await tab.goto(`${origin}${redirects('index.html') ? /http-equiv="refresh" content="0;url=([^"]+)"/.exec(root)?.[1] ?? '/' : '/'}`);
      // Firefox's tabs share one storage, where the first width's answer is kept already.
      if (!(await tab.evaluate(() => localStorage.getItem('konzilo-consent')))) {
        await tab.click('.kz-consent-banner [data-konzilo-consent-action="reject"]');
        await pause(browser.settle);
      }
      if (!(await tab.evaluate(() => localStorage.getItem('konzilo-consent')))) fail('the consent banner kept no choice');
      await tab.close();
    }
    for (const { name, address } of shots) {
      const tab = await browser.open(width);
      await tab.goto(`${origin}${address}`);
      const { picture, said } = await shoot(tab, { width, state: values.state, settle: browser.settle });
      const file = join(out, `${name}-${width}${values.state === 'closed' ? '' : `-${values.state}`}.png`);
      if (picture) {
        writeFileSync(file, picture);
        const paired = earlier ? `; beside the earlier: ${await compare(tab, file.split('/').at(-1), file)}` : '';
        console.log(`${file.replace(ROOT, '')}: ${said}${paired}`);
      } else {
        console.error(`${name} at ${width}: ${said}`);
        failed = true;
      }
      await tab.close();
    }
  }
} finally {
  await browser.close();
  server.close();
}
if (failed) process.exit(1);
