#!/usr/bin/env node
// Makes demo-content/, the site's published demo content (Konzilo's ADR 0025), from the design: the texts in
// design/content/, the pictures in design/images/ and the logos in design/logo/. design/content/ stays the one
// place a text is written: the main language's at its root, and each other language's translation of a file in the
// folder of its tag, design/content/sv-SE/, at the same path (design/languages.md). This script writes them as source
// files, as an editor's saves would leave them, each post in each language's folder under the ID its translations
// share, and the core's own intake command makes the content files from them, so that demo-content/ holds exactly
// what the core would publish. It stops at a translation without its original, an original without its translation,
// and a translation that holds a key its original has not got but its own slug or address. It stops, writing nothing, at any refusal or warning of the intake, at any post that is not
// live, but one dated after the moment the content is made at, which waits for its date as a scheduled post, and a
// draft, which says `status: draft` after its title and has no date, and at anything in design/content/ it does not
// know how to carry over. A scheduled post's file is the one the intake writes once its moment has come; demo-content/
// holds it, and a build leaves it out until then. A draft's file is the one the intake writes for it published, with
// `status: draft` after its title and no date, as the core's demo content holds a draft (its content-format.md);
// Compose's seed makes it a draft, which only the live preview shows, and a build leaves it out. A coming version of
// a published post, a file in the folder beside its post's, `pages-coming/` beside `pages/`, is its post's content
// file as the intake writes it with the version gone out, with `versionOf`, `status: draft` or `moment` after its
// title, in the folder beside the post's collection in demo-content/, as the core's demo content holds one (its
// site-template/README.md); Compose's seed makes it a coming version, and a build leaves the folder out.
//
//   node scripts/demo-content.mjs            make demo-content/ again, and remove content/ if it was a copy
//   node scripts/demo-content.mjs --force    the same, even where nothing it is made from has changed
//   node scripts/demo-content.mjs --credits  print each master in demo-content/ with its picture's credit, as JSON
//
// The same design always gives the same bytes: the intake runs at a fixed moment, DEMO_MOMENT in
// scripts/lib/intake.mjs, and for a scheduled post's file at a fixed moment after its date. So where nothing it is
// made from has changed since it last made demo-content/, and demo-content/ is as it made it, the script leaves both
// as they are: what it is made from is design/content/, design/images/, design/logo/, the design file,
// site-description.json, these scripts, package-lock.json, which pins the core and Konzilo Design by their tarballs
// in vendor/, and the core's own code as installed (INPUTS).
//
// content/, the folder the site is built from ($KONZILO_CONTENT, else content/), is a copy of demo-content/
// that `konzilo-demo-content` makes where there is none. Where content/ is that copy, this script removes it, so
// that the next step copies the new demo content. Where it is anything else, such as the content repository
// Compose's builder builds from, the site is built from content of its own: the script says so and changes
// nothing, since demo content has no use there.

import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { creditsOfMasters } from './lib/credits.mjs';
import { digestOf, filesIn, replaceWithCopy } from './lib/files.mjs';
import { asDraft, coreModule, countsOf, DEMO_MOMENT, isDraftFile, ROOT, runIntake, shortfalls } from './lib/intake.mjs';
import { searchTexts } from '../src/lib/search-texts.js';

// What the core cannot hold, and so is left out of the demo content, each with what it waits for. To put one back, delete its entry and the code that names it (`LEFT_OUT.<name>`).
export const LEFT_OUT = {
  modified: {
    what: 'A post\'s own day of last change, `modified` in design/content/; each post\'s is its date.',
    waits: 'Nothing that is planned: the core derives `modified` from the post\'s history, and no source file sets it (src/intake/post-file.js:3).',
  },
};

// What a language's site.json holds that is no content file's, and why it is not carried over here.
//  - `header.search.label`: the search texts' `label` (design/content/system/search.md, and each other language's,
//    read by astro.config.mjs), which the core's search box and the header's both take; this script holds the two to
//    the same words.
//  - `footer.upper.a1`, `footer.upper.b2`, `footer.lower.a1` and `footer.lower.b2` describe cells the frame fills
//    from the design, the main menu, the publisher above and the core's consent controls.
const FRAME_ONLY = ['header.search.label', 'footer.upper.a1', 'footer.upper.b2', 'footer.lower.a1', 'footer.lower.b2'];
// What a language's site.json holds for the templates alone, which read it themselves (src/lib/words.js): `words`,
// Konzilo Design's words in that language.
const TEMPLATES_ONLY = ['words'];

// The legal pages the core's settings choose, by their addresses in the main language; the footer's legal links must
// be these, in each language at its own address.
const LEGAL_PAGES = { privacyPolicy: '/privacy-policy/', cookiePolicy: '/cookie-policy/', accessibilityStatement: '/accessibility/' };

// The site's identity in its settings: the logo and the site icon, files in design/logo/.
const IDENTITY = { logo: 'ampfield-logo', icon: 'ampfield-mark' };

// The meta line of an article in each language, by its locale (design/README.md, "Rules the design keeps"; the Swedish
// in design/languages.md, "Words").
const META_LINE_FORMAT = { en_GB: 'By {authors} • Published {date} in {category}', sv_SE: 'Av {authors} • Publicerad {date} i {category}' };

// The publisher's details the core holds in each language (its content-format.md, The site settings): the place, the
// register and the supervisory authority. Every other detail is one, the same in each language's site.json, the
// country among them, its two-letter code, `SE`, which the footer names in the page's language.
const PUBLISHER_TRANSLATED = ['locality', 'tradeRegister', 'supervisoryAuthority'];

// The words the templates show that no post holds, `templates` in a language's site.json, as the settings of the site's
// own that hold them (site-description.json): each text as it is, each link as its words and the post at its address,
// set by the post's ID, with the section it leads to, after #, where a setting holds it, and each band a template
// places as the insert that holds it, by its file in design/content/bands/. `postId` and `insertId` give the ID in the
// file's language.
function templateSettings(templates, postId, insertId, file) {
  const words = (value, where) => (typeof value === 'string' && value.trim() !== '' ? value : stop(`${file}: templates.${where} is no text`));
  const page = (link, where) => postId(words(link?.href, `${where}.href`).split('#')[0], `${file}: templates.${where}`);
  const { article, caseStudy, vacancy, termPage } = templates ?? stop(`${file}: has no templates, the words the templates show`);
  return {
    articleMoreLabel: words(article?.more?.label, 'article.more.label'),
    articleMorePage: page(article?.more, 'article.more'),
    caseStudyFactsHeading: words(caseStudy?.factsHeading, 'caseStudy.factsHeading'),
    caseStudyMoreHeading: words(caseStudy?.moreHeading, 'caseStudy.moreHeading'),
    caseStudyMoreLabel: words(caseStudy?.more?.label, 'caseStudy.more.label'),
    caseStudyMorePage: page(caseStudy?.more, 'caseStudy.more'),
    caseStudyClosing: insertId(words(caseStudy?.closing, 'caseStudy.closing'), `${file}: templates.caseStudy.closing`),
    vacancyApplyLabel: words(vacancy?.apply, 'vacancy.apply'),
    vacancyMenuLabel: words(vacancy?.menuLabel, 'vacancy.menuLabel'),
    vacancyOthersHeading: words(vacancy?.othersHeading, 'vacancy.othersHeading'),
    vacancyAllLabel: words(vacancy?.all?.label, 'vacancy.all.label'),
    vacancyAllPage: page(vacancy?.all, 'vacancy.all'),
    vacancyAllAnchor: vacancy.all.href.split('#')[1],
    termNewsletter: insertId(words(termPage?.newsletter, 'termPage.newsletter'), `${file}: templates.termPage.newsletter`),
  };
}

// The settings of the site's own that choose a post or an insert: one choice in every language, whose translation each
// language shows, so each language's site.json must name the same post.
const CHOICES = ['headerActionPage', 'articleMorePage', 'caseStudyMorePage', 'caseStudyClosing', 'vacancyAllPage', 'termNewsletter'];

// Where a post of each kind is in design/content/, by the folder, and the post type it is.
const POST_FOLDERS = { pages: 'page', canvases: 'canvas', industries: 'industry', articles: 'article', 'case-studies': 'case-study', jobs: 'job', offices: 'office', bands: 'band' };
// The folder of a post folder's coming versions, the core's: the post folder's name with this after it, `pages-coming`.
const COMING = '-coming';
const comingFolder = (folder) => folder.endsWith(COMING) && Object.hasOwn(POST_FOLDERS, folder.slice(0, -COMING.length));
// A coming version's moment, as design/content/ gives it: a span of time from the seeding, as ISO 8601 writes a
// duration, in whole weeks, days, hours and minutes, `P52W`, which Compose's seed counts from the minute it seeds
// (spanOf() in the core's src/demo-source.js).
const SPAN = /^P(?=\d|T\d)(?:\d+W)?(?:\d+D)?(?:T(?=\d)(?:\d+H)?(?:\d+M)?)?$/;
// What a coming version holds that design/content/ does not let it say, since it takes each from its post or has none:
// its type, address and slug are its post's, its date its post's, and it is published with no other post.
const NOT_IN_A_VERSION = ['type', 'address', 'slug', 'date', 'modified', 'publishedWith'];
// The types whose posts design/content/ gives no date, as no visitor reads one: a page, a canvas and an industry's page.
// Each takes the moment the content is made at, as an insert does.
const UNDATED = new Set(['page', 'canvas', 'industry']);
// A type whose eyebrow, the label its teaser shows where it has no category (Konzilo Design's teaserOf()), is a field
// of its own where design/content/ leaves the eyebrow out: a case study's customer, as the design shows it. The field
// stays, since the core lets a site neither label its eyebrow for an editor nor require it, and the case study's facts
// show the customer as a value of its own.
const EYEBROW_FROM = { 'case-study': 'customer' };
// The files in design/content/ that are no post or term: what describes the content and the facts of the videos the
// posts embed, which the intake is handed (scripts/lib/intake.mjs), which the main language alone has, and the site's
// words and the search page's words, which each language has.
const MAIN_ONLY = new Set(['README.md', 'editorial.md', 'redirects.json', 'videos.json']);
const EACH_LANGUAGE = new Set(['site.json', 'system/search.md']);
// The post an Admin chooses for addresses not found.
const NOT_FOUND = 'system/not-found.md';
// What a translation's frontmatter may hold that its original's has not: its own address, for a page and a canvas,
// and its own slug, for a post of any other type with an address. Its keys are otherwise its original's.
const OWN_KEYS = ['slug', 'address'];
// What a translation holds as its original does, since the script reads it itself: its date, its status, its type,
// the posts it is published with, and whether it is kept from search engines.
const SAME_KEYS = ['type', 'date', 'status', 'publishedWith', 'noindex'];

const DESIGN = join(ROOT, 'design');
const SOURCE = join(DESIGN, 'content');
const IMAGES = join(DESIGN, 'images');
const LOGOS = join(DESIGN, 'logo');
const DOCUMENTS = join(DESIGN, 'documents');
const DEMO = join(ROOT, 'demo-content');
const CONTENT = resolve(ROOT, process.env.KONZILO_CONTENT ?? 'content');
const CACHE = join(ROOT, 'node_modules/.cache/konzilo-demo');
const WORK = join(CACHE, 'demo-content');
// What the last run made from what: { inputs, output }, each a digest.
const MADE = join(CACHE, 'demo-content.json');
// package-lock.json stands for the packages, the core and Konzilo Design, whose intake and directive checks run; the
// core's own code is read too, which an install without saving, such as of a pack of an unreleased core, changes
// while the lock stays as it was.
const INPUTS = ['design/content', 'design/documents', 'design/images', 'design/logo', 'design/site.design.json', 'site-description.json', 'scripts/demo-content.mjs', 'scripts/lib', 'package-lock.json', 'node_modules/@kntnt/konzilo/src'];

// One digest of everything demo-content/ is made from.
function inputsDigest() {
  const hash = createHash('sha256');
  for (const input of INPUTS) {
    const at = join(ROOT, input);
    if (!existsSync(at)) continue;
    const paths = statSync(at).isDirectory() ? filesIn(at).map((path) => `${input}/${path}`) : [input];
    for (const path of paths) hash.update(`${path}\0`).update(readFileSync(join(ROOT, path))).update('\0');
  }
  return hash.digest('hex');
}

class Stop extends Error {}
const stop = (message) => {
  throw new Stop(message);
};

// An ID as Compose's seed gives one (idOf() in the core's src/demo-source.js), so that these source files and the
// seed's name each thing alike: on a site in several languages from the translation key a post's translations, or a
// term's files in the languages, share, which their source files hold as the editing tool writes one; the key from the
// main language's place. The page for addresses not found, which the seed names by its place alone, keeps an ID from
// it.
const idOf = (collection, place) => createHash('sha256').update(`${collection}/${place}`).digest('hex').slice(0, 12);
const keyOf = (collection, place) => createHash('sha256').update(`${collection}/${place}`).digest('hex').slice(0, 16);

const read = (path) => readFileSync(join(SOURCE, path), 'utf8');

// A file of design/content/: its frontmatter, each key on one line with a value written as JSON, or a moment,
// a day or a word left bare, then its body.
function readPost(path) {
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(read(path));
  if (!match) stop(`${path}: has no frontmatter between two lines of ---`);
  const fields = {};
  for (const line of match[1].split('\n')) {
    const pair = /^([A-Za-z]+): (.+)$/.exec(line);
    if (!pair) stop(`${path}: a line of its frontmatter is no "key: value" on one line: ${line}`);
    const [, key, text] = pair;
    if (Object.hasOwn(fields, key)) stop(`${path}: ${key} is in its frontmatter twice`);
    try {
      fields[key] = /^["[{]|^(true|false|-?\d+(\.\d+)?)$/.test(text) ? JSON.parse(text) : text;
    } catch {
      stop(`${path}: the value of ${key} is no JSON: ${text}`);
    }
  }
  return { fields, body: match[2] };
}

// A value in a source file's frontmatter: a moment or a day bare, as YAML reads it as a date, anything else JSON.
const scalar = (value) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/.test(value) ? value : JSON.stringify(value));
const postFile = (fields, body) => `---\n${Object.entries(fields).map(([key, value]) => `${key}: ${scalar(value)}`).join('\n')}\n---\n${body}`;
const jsonFile = (value) => `${JSON.stringify(value, null, 2)}\n`;

// A type's or a taxonomy's address in a language: the one it gives for the language's locale, or its one address.
const addressIn = (owner, language) => (owner.address !== null && typeof owner.address === 'object' ? owner.address[language.locale] : owner.address);
// A regular expression of a type's or a taxonomy's address, its slug or path caught.
const addressPattern = (address) => new RegExp(`^${address.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace('{slug}', '([a-z0-9_-]+)').replace('{path}', '([a-z0-9_-]+(?:/[a-z0-9_-]+)*)')}$`);
const fill = (address, place) => address.replace('{slug}', place).replace('{path}', place);
// An address on the site below a language's prefix, as a visitor reaches it: `/` is the language's start page.
const prefixed = (language, address) => `/${language.prefix}${address}`;
// A slug made from a text, as the core makes one (madeSlug() in its src/format/addresses.js).
const slugOf = (text) => text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// A text of a form in each language, as the site description declares it: one text where every language's is the
// same, else one by locale, each link to an address on the site below its language's prefix.
function byLocale(texts, languages) {
  const each = languages.map((language, at) => texts[at].replace(/\]\((\/[^)\s]*)\)/g, (_, href) => `](${prefixed(language, href)})`));
  return each.every((text) => text === each[0]) ? each[0] : Object.fromEntries(languages.map((language, at) => [language.locale, each[at]]));
}

// The forms as the site description must declare them, from each language's site.json: each label, help text,
// option and button by locale where the languages' differ.
function declaredForms(given, languages) {
  const [main] = given;
  return Object.fromEntries(Object.entries(main.forms).map(([name, form]) => {
    const each = given.map((one, at) => one.forms?.[name] ?? stop(`${languages[at].tag}: site.json has no form ${name}`));
    const fields = form.fields.map((field, index) => {
      const translations = each.map((one) => one.fields[index]);
      translations.forEach((one, at) => {
        if (one?.name !== field.name || one.kind !== field.kind || one.required !== field.required || one.maxLength !== field.maxLength || (one.options?.length ?? 0) !== (field.options?.length ?? 0)) {
          stop(`${languages[at].tag}: site.json's form ${name} has not the main language's field ${index + 1}, ${field.name}, of the same kind, need, length and number of options`);
        }
      });
      const out = {};
      for (const [key, value] of Object.entries(field)) {
        if (key === 'label' || key === 'help') out[key] = byLocale(translations.map((one) => one[key]), languages);
        else if (key === 'options') out.options = value.map((_, at) => byLocale(translations.map((one) => one.options[at]), languages));
        else out[key] = value;
      }
      return out;
    });
    const { confirmation, label, fields: _fields, button, editable, ...rest } = form;
    if (Object.keys(rest).length > 0) stop(`site.json: the form ${name} holds ${Object.keys(rest).join(', ')}`);
    return [name, {
      label: byLocale(each.map((one) => one.label), languages),
      fields,
      ...(button !== undefined ? { button: byLocale(each.map((one) => one.button), languages) } : {}),
      ...(editable !== undefined ? { editable } : {}),
    }];
  }));
}

async function makeSource(site, out) {
  const { languages } = site;
  if (languages.length < 2) stop('site-description.json declares one language; this script makes the demo content of a site in several');
  const [main, ...others] = languages;
  // The folder of a language's files in design/content/: the root for the main language, else its tag.
  const folderOf = (language) => (language.main ? '' : `${language.tag}/`);
  const allFiles = filesIn(SOURCE);
  const own = (language) => (language.main
    ? allFiles.filter((path) => !others.some((other) => path.startsWith(folderOf(other))))
    : allFiles.filter((path) => path.startsWith(folderOf(language))).map((path) => path.slice(folderOf(language).length)));

  // Each source file by its path, and the file of design/content/ it was made from.
  const names = new Map();
  const write = (path, contents, from) => {
    mkdirSync(dirname(join(out, path)), { recursive: true });
    writeFileSync(join(out, path), contents);
    names.set(path, `design/content/${from}`);
  };
  const left = { modified: [] };

  // Every picture by its id in design/images/credits.json, and every logo by its name in design/logo/.
  const credits = new Map(JSON.parse(readFileSync(join(IMAGES, 'credits.json'), 'utf8')).map((credit) => [credit.id, credit]));
  const originals = new Map();
  const picture = (ref, where) => {
    const [, kind, name] = /^(image|logo):([a-z0-9-]+)$/.exec(ref) ?? stop(`${where}: ${ref} is no picture, image:<id> or logo:<name>`);
    let file;
    if (kind === 'image') {
      const credit = credits.get(name) ?? stop(`${where}: design/images/credits.json has no picture ${name}`);
      file = join(IMAGES, credit.file);
    } else {
      file = [join(LOGOS, `${name}.svg`), join(LOGOS, 'customers', `${name}.svg`)].find(existsSync) ?? stop(`${where}: design/logo/ has no logo ${name}`);
    }
    if (!existsSync(file)) stop(`${where}: ${ref} is ${file}, which is not there`);
    const fileName = basename(file);
    if (originals.has(fileName) && originals.get(fileName) !== file) stop(`${where}: two pictures are called ${fileName}`);
    originals.set(fileName, file);
    return `/media/${fileName}`;
  };

  // Each other language's files are translations of the main language's, at the same path: none without an original,
  // and none of the files that describe the content.
  const mainFiles = new Set(own(main));
  for (const language of others) {
    for (const path of own(language)) {
      if (MAIN_ONLY.has(path)) stop(`design/content/${folderOf(language)}${path} is a file the main language alone has`);
      if (!mainFiles.has(path)) stop(`design/content/${folderOf(language)}${path} is a translation of ${path}, which design/content/ has not got`);
    }
    for (const path of mainFiles) {
      if (!MAIN_ONLY.has(path) && !own(language).includes(path)) stop(`design/content/${path} has no translation in ${folderOf(language)}`);
    }
  }

  const typeOf = (name) => site.types[name] ?? stop(`site-description.json declares no type ${name}`);
  const taxonomyOfFolder = (folder) => Object.values(site.taxonomies).find((one) => one.collection === folder);

  // The terms, each with its files in the languages: { taxonomy, slug, id, path, files: Map(tag → { name, slug,
  // description, image, parent, path }) }, its main language's slug its file's name.
  const terms = new Map(Object.values(site.taxonomies).map((taxonomy) => [taxonomy.name, new Map()]));
  // The posts, each translation with its place, address and ID, its original's ID.
  const posts = [];
  // The coming versions' files of the main language, each taken once every post is.
  const comingFiles = [];
  for (const path of [...mainFiles].sort()) {
    if (MAIN_ONLY.has(path) || EACH_LANGUAGE.has(path)) continue;
    const [folder] = path.split('/');
    if (comingFolder(folder)) {
      comingFiles.push(path);
      continue;
    }
    const taxonomy = taxonomyOfFolder(folder);
    if (taxonomy) {
      const slug = /^[^/]+\/([a-z0-9_-]+)\.json$/.exec(path)?.[1] ?? stop(`${path}: a term is <collection>/<slug>.json`);
      const key = keyOf(taxonomy.collection, slug);
      const term = { taxonomy, slug, key, id: idOf(taxonomy.collection, key), path, files: new Map() };
      const { name, description, image, parent, ...rest } = JSON.parse(read(path));
      if (Object.keys(rest).length > 0) stop(`${path}: a term holds a name, a description, an image and a parent, not ${Object.keys(rest).join(', ')}`);
      term.files.set(main.tag, { name, slug, description, image, parent, path });
      for (const language of others) {
        const at = `${folderOf(language)}${path}`;
        const { name: itsName, slug: itsSlug, description: itsDescription, image: itsImage, ...more } = JSON.parse(read(at));
        if (Object.keys(more).length > 0) stop(`${at}: a term's translation holds its name, its slug, its description and its image's alt text, not ${Object.keys(more).join(', ')}`);
        if (typeof itsSlug !== 'string' || !/^[a-z0-9_-]+$/.test(itsSlug)) stop(`${at}: a term's translation gives its own slug`);
        if (itsImage !== undefined && (image === undefined || Object.keys(itsImage).join() !== 'alt')) stop(`${at}: a term's translation gives its image's alt text alone, as image.alt, where its original has an image`);
        if (image !== undefined && itsImage === undefined) stop(`${at}: its original has an image, so its translation gives the image's alt text, as image.alt`);
        term.files.set(language.tag, { name: itsName, slug: itsSlug, description: itsDescription, image: image === undefined ? undefined : { ...image, alt: itsImage.alt }, parent, path: at });
      }
      terms.get(taxonomy.name).set(slug, term);
      continue;
    }
    const notFound = path === NOT_FOUND;
    if (!notFound && (!Object.hasOwn(POST_FOLDERS, folder) || !path.endsWith('.md'))) stop(`design/content/${path} is no file this script knows how to carry over`);
    const type = typeOf(notFound ? 'page' : POST_FOLDERS[folder]);
    let original = null;
    for (const language of languages) {
      const at = `${folderOf(language)}${path}`;
      const { fields, body } = readPost(at);
      if (fields.type !== undefined && fields.type !== type.name) stop(`${at}: says it is a ${fields.type}, in the folder of ${type.name}`);
      if (original) {
        const extra = Object.keys(fields).filter((key) => !Object.hasOwn(original.fields, key) && !OWN_KEYS.includes(key));
        if (extra.length > 0) stop(`${at}: holds ${extra.join(', ')}, which its original, ${path}, has not got`);
        const differ = SAME_KEYS.filter((key) => !same(fields[key], original.fields[key]));
        if (differ.length > 0) stop(`${at}: its ${differ.join(', ')} must be its original's, ${path}'s`);
      }
      const typeAddress = type.address === null ? null : addressIn(type, language);
      let place;
      let address = null;
      if (notFound) {
        place = 'not-found';
      } else if (type.name === 'page' && fields.address === '/') {
        // The start page: a page of its own slug, made from its name in breadcrumbs, which the settings choose
        // (startPage), and which the site shows at its language's prefix and at no other address.
        if (path !== 'pages/index.md') stop(`${at}: the page at / is pages/index.md`);
        place = slugOf(fields.breadcrumb ?? stop(`${at}: the start page has its name in breadcrumbs`));
        address = '/';
      } else if (fields.address !== undefined) {
        const match = addressPattern(typeAddress).exec(fields.address) ?? stop(`${at}: ${fields.address} is no address of a ${type.name} in ${language.tag}, ${typeAddress}`);
        place = match[1];
        address = fields.address;
        if (!original) {
          const files = type.hierarchical ? [`${folder}/${place}.md`, `${folder}/${place}/index.md`] : [`${folder}/${place}.md`];
          if (!files.includes(path)) stop(`${path}: its address, ${address}, says it is ${files.join(' or ')}`);
        } else if (original.place.split('/').length !== place.split('/').length) {
          stop(`${at}: its address, ${address}, stands at another depth than its original's, ${original.address}`);
        }
      } else {
        if (type.name === 'page' || type.name === 'canvas') stop(`${at}: a ${type.name} says its address`);
        if (!original) {
          place = /^[^/]+\/([a-z0-9_-]+)\.md$/.exec(path)?.[1] ?? stop(`${path}: a ${type.name} is ${folder}/<slug>.md`);
        } else if (type.address) {
          place = typeof fields.slug === 'string' && /^[a-z0-9_-]+$/.test(fields.slug) ? fields.slug : stop(`${at}: a translation of a ${type.name} gives its own slug`);
        } else {
          // An insert, a post of a type without an address, keeps its original's slug.
          place = original.place;
        }
        // An insert has no address; a template places it.
        address = typeAddress ? fill(typeAddress, place) : null;
      }
      if (original === null && fields.slug !== undefined) stop(`${path}: the main language's file takes its slug from its file's name or its address`);
      const key = notFound ? null : original?.key ?? keyOf(type.collection, place);
      const post = { path: at, original: original?.path ?? path, language, type, fields, body, place, address, key, id: original?.id ?? (notFound ? idOf(type.collection, place) : idOf(type.collection, key)), notFound };
      original ??= post;
      posts.push(post);
    }
  }
  // A translation of a hierarchical post stands below its parent's translation.
  for (const post of posts) {
    if (!post.type.hierarchical || post.notFound || post.address === '/' || !post.place.includes('/')) continue;
    const above = post.place.split('/').slice(0, -1).join('/');
    const mainPost = posts.find((one) => one.language.main && one.original === post.original);
    const mainAbove = mainPost.place.split('/').slice(0, -1).join('/');
    const parent = posts.find((one) => one.language.main && one.type === post.type && one.place === mainAbove) ?? stop(`${post.path}: stands below ${mainAbove}, which no ${post.type.name} is`);
    const parentHere = posts.find((one) => one.language === post.language && one.id === parent.id);
    if (parentHere.place !== above) stop(`${post.path}: its address says it stands below ${above}, and its parent's translation, ${parentHere.path}, is at ${parentHere.place}`);
    post.parent = parent.id;
  }
  const inLanguage = (language) => posts.filter((post) => post.language === language);

  // The documents, each design/documents/<slug>.pdf with its facts beside it, <slug>.json, its title, its page count and
  // its cover, as an editor's upload leaves one in the source, as Compose's seed makes one of demo content (the core's
  // content-format.md, Source files): its original, documents/<slug>-<ten hex digits of its SHA-256>.pdf, and its entry
  // in the document library, document-library/<ID>.json, the ID made from its slug as the seed makes it. A link to its
  // address, /documents/<slug>.pdf, names it by that ID, in every language. The source it is printed from, <slug>.html,
  // stays out.
  const documentAt = new Map();
  for (const name of existsSync(DOCUMENTS) ? filesIn(DOCUMENTS) : []) {
    if (name.endsWith('.html')) continue;
    const slug = /^([a-z0-9-]+)\.(pdf|json)$/.exec(name)?.[1] ?? stop(`design/documents/${name} is no document, <slug>.pdf with <slug>.json beside it`);
    if (name.endsWith('.json')) {
      if (!existsSync(join(DOCUMENTS, `${slug}.pdf`))) stop(`design/documents/${name} has no ${slug}.pdf beside it`);
      continue;
    }
    if (!existsSync(join(DOCUMENTS, `${slug}.json`))) stop(`design/documents/${name} has no facts, ${slug}.json, beside it`);
    const { title, pages, cover, ...rest } = JSON.parse(readFileSync(join(DOCUMENTS, `${slug}.json`), 'utf8'));
    if (Object.keys(rest).length > 0) stop(`design/documents/${slug}.json: holds a title, a page count and a cover, not ${Object.keys(rest).join(', ')}`);
    // Its title is one text, the title in every language, or one by locale, a text in each of the site's languages,
    // as the entry's title is written either way (the core's content-format.md, Source files).
    const locales = languages.map((language) => language.locale);
    const titled = (text) => typeof text === 'string' && text.trim() !== '';
    if (!(titled(title) || (title !== null && typeof title === 'object' && !Array.isArray(title) && same(Object.keys(title).sort(), [...locales].sort()) && Object.values(title).every(titled)))) {
      stop(`design/documents/${slug}.json: its title is one text, or a text by locale in each of ${locales.join(', ')}`);
    }
    const bytes = readFileSync(join(DOCUMENTS, name));
    const original = `documents/${slug}-${createHash('sha256').update(bytes).digest('hex').slice(0, 10)}.pdf`;
    const id = idOf('document-library', slug);
    mkdirSync(join(out, 'documents'), { recursive: true });
    writeFileSync(join(out, original), bytes);
    names.set(original, `design/documents/${name}`);
    const entry = { title, slug, file: `/${original}`, pages, ...(cover ? { cover: { src: picture(cover.src, `design/documents/${slug}.json`), alt: cover.alt ?? '' } } : {}) };
    mkdirSync(join(out, 'document-library'), { recursive: true });
    writeFileSync(join(out, `document-library/${id}.json`), jsonFile(entry));
    names.set(`document-library/${id}.json`, `design/documents/${slug}.json`);
    documentAt.set(`/documents/${slug}.pdf`, id);
  }

  // What a link may lead to in each language, by the language's tag: a post by its address in that language, a term's
  // page, a document, and the site's own pages that are no post, its search page and its feeds.
  const postAt = new Map(languages.map((language) => [language.tag, new Map(inLanguage(language).filter((post) => post.address).map((post) => [post.address, post]))]));
  const termAt = new Map(languages.map((language) => [language.tag, new Map()]));
  for (const taxonomy of Object.values(site.taxonomies)) {
    if (!taxonomy.address) continue;
    for (const language of languages) {
      for (const term of terms.get(taxonomy.name).values()) termAt.get(language.tag).set(fill(addressIn(taxonomy, language), term.files.get(language.tag).slug), term);
    }
  }
  const pagesOfItsOwn = new Map(languages.map((language) => {
    const feeds = Object.values(site.types).map((type) => type.feed).filter(Boolean).map((feed) => (typeof feed === 'object' ? feed[language.locale] : feed));
    return [language.tag, new Set([site.search ? addressIn(site.search, language) : null, ...feeds].filter(Boolean))];
  }));
  // A link's target as an editor's save holds it: a post or a term by its ID, which leads to it in the linking file's
  // language, a page of the site's own below the language's prefix, else as it is.
  const target = (href, where, ownPost, language) => {
    if (/^(https?:|mailto:|tel:)/.test(href)) return href;
    if (href.startsWith('#')) {
      if (!ownPost) stop(`${where}: links to ${href} alone, where there is no post to name`);
      return `konzilo:${ownPost.id}${href}`;
    }
    const [address, fragment] = href.split('#');
    if (!address.startsWith('/')) stop(`${where}: links to ${href}, which is no address on the site, http, https, mailto or tel`);
    if (documentAt.has(address)) return fragment === undefined ? `konzilo:${documentAt.get(address)}` : stop(`${where}: links to ${href}, and a link to a document takes no fragment`);
    const fragmentPart = fragment === undefined ? '' : `#${fragment}`;
    const post = postAt.get(language.tag).get(address);
    if (post) return `konzilo:${post.id}${fragmentPart}`;
    const term = termAt.get(language.tag).get(address);
    if (term) return `konzilo:${term.id}${fragmentPart}`;
    if (pagesOfItsOwn.get(language.tag).has(address)) return `${prefixed(language, address)}${fragmentPart}`;
    return stop(`${where}: links to ${href}, which no post, term or page of the site's own is at in ${language.tag}`);
  };

  // A body as an editor's save holds it: pictures by their originals in media/, links to posts and terms by ID.
  const bodyOf = (post) => {
    if (/^\s*\[[^\]^]+\]:\s/m.test(post.body)) stop(`${post.path}: holds a link reference definition, which this script does not carry over`);
    if (/<a\s[^>]*href=/i.test(post.body)) stop(`${post.path}: holds an HTML link, which this script does not carry over`);
    const body = post.body.replace(/(!?)\[((?:[^[\]\n]|\[[^\]\n]*\])*)\]\(([^()\s]+)\)/g, (whole, bang, text, href) => {
      if (bang) return `![${text}](${picture(href, post.path)})`;
      return `[${text}](${target(href, post.path, post, post.language)})`;
    });
    if (/\((?:image|logo):/.test(body)) stop(`${post.path}: refers to a picture where this script does not find it`);
    return body;
  };

  // The posts a field of the type `post` chooses, each by its file in design/content/, the main language's, as
  // `publishedWith` names one: as an editor's save holds them, by their IDs, which their translations share, the ID
  // alone where the field takes one at most (the core's content-format.md, Posts that choose posts).
  const chosenIds = (field, value, where) => {
    const idOfFile = (file) => (posts.find((one) => one.language.main && one.path === file) ?? stop(`${where}: ${field.name} names ${file}, which is no post of design/content/`)).id;
    if (field.most === 1) return typeof value === 'string' ? idOfFile(value) : stop(`${where}: ${field.name} names one post, by its file in design/content/`);
    return Array.isArray(value) ? value.map(idOfFile) : stop(`${where}: ${field.name} is a list of the files of the posts it chooses`);
  };
  const termId = (taxonomy, slug, where) => (terms.get(taxonomy.name).get(slug) ?? stop(`${where}: names the ${taxonomy.name} ${slug}, which design/content/${taxonomy.collection}/ has not got`)).id;
  const sourceFile = (post) => `${post.type.collection}/${post.language.tag}/${post.id}.md`;

  // A post's fields in design/content/ as an editor's save holds them, put into `written` after its title, slug,
  // parent, status and date, `date`, beside which its own day of last change is left out; and the post's eyebrow and
  // translation key. A coming version's are its post's next ones, taken alike.
  const savedFields = (post, written, date) => {
    const { path, type, fields } = post;
    const fieldsOf = new Map(type.fields.map((field) => [field.name, field]));
    for (const [key, value] of Object.entries(fields)) {
      if (['type', 'address', 'title', 'date', 'status', ...OWN_KEYS].includes(key)) continue;
      if (key === 'modified') {
        // LEFT_OUT.modified
        if (value !== date) left.modified.push(path);
        continue;
      }
      // The search and sharing fields, by the content file's own keys in its `seo` (the core's content-format.md):
      // `description` and `noindex` in the source's group `search`, `socialImage`, with its alt text and focal point,
      // in its group `sharing`.
      if (key === 'description' && fieldsOf.has('seo')) {
        written.search = { ...written.search, description: value };
        continue;
      }
      if (key === 'noindex' && fieldsOf.has('seo')) {
        if (value !== true) stop(`${path}: noindex is true where it is set`);
        written.search = { ...written.search, noindex: true };
        continue;
      }
      if (key === 'socialImage' && fieldsOf.has('seo')) {
        written.sharing = { image: { ...value, src: picture(value.src, path) } };
        continue;
      }
      // The posts it is set to be published with, by their files in design/content/, the main language's, which the
      // source keeps in publishing-sets.json and never in a post's file (the core's content-format.md, Publishing
      // sets); a set ties a post's translations with it.
      if (key === 'publishedWith') {
        post.publishedWith = Array.isArray(value) ? value : stop(`${path}: publishedWith is a list of the files of the posts it is published with`);
        continue;
      }
      const field = fieldsOf.get(key) ?? stop(`${path}: ${key} is no field of a ${type.name}`);
      if (field.kind === 'terms') written[key] = value.map((slug) => termId(field.taxonomy, slug, path));
      else if (field.kind === 'post') written[key] = chosenIds(field, value, path);
      else if (field.kind === 'image') written[key] = { ...value, src: picture(value.src, path) };
      else if (field.kind === 'teaser') written[key] = value.image ? { ...value, image: { ...value.image, src: picture(value.image.src, path) } } : value;
      else if (field.kind === 'seo') stop(`${path}: sets seo, which this script does not carry over; write description`);
      else written[key] = value;
    }
    const eyebrowFrom = EYEBROW_FROM[type.name];
    if (eyebrowFrom && written.eyebrow === undefined && written[eyebrowFrom] !== undefined) written.eyebrow = written[eyebrowFrom];
    if (post.key) written.translationKey = post.key;
    return written;
  };

  for (const post of posts) {
    const { path, type, fields, place } = post;
    const written = { title: fields.title ?? stop(`${path}: has no title`), slug: place.split('/').at(-1) };
    if (post.parent) written.parent = post.parent;
    // A draft, which design/content/ marks as demo content does, `status: draft` and no date, is saved as a draft.
    if (fields.status !== undefined && fields.status !== 'draft') stop(`${path}: its status is ${fields.status}; design/content/ marks a draft alone, by status: draft`);
    post.draft = fields.status === 'draft';
    if (post.draft && fields.date !== undefined) stop(`${path}: a draft has no date, since it has not been published`);
    const date = post.draft ? null : fields.date ?? (UNDATED.has(type.name) || !type.address ? DEMO_MOMENT : stop(`${path}: a ${type.name} has its date`));
    post.date = date;
    // A post dated after the moment the content is made at is scheduled for its date, as an editor's save of it says;
    // every other post but a draft is published.
    post.scheduled = date !== null && new Date(date) > new Date(DEMO_MOMENT) ? date : null;
    written.status = post.draft ? 'draft' : post.scheduled ? 'scheduled' : 'published';
    if (date !== null) written.date = date;
    write(sourceFile(post), postFile(savedFields(post, written, date), bodyOf(post)), path);
  }

  // The coming versions of published posts (Konzilo's ADR 0098), each a file in the folder beside its post's, as
  // `pages-coming/` is beside `pages/`, under a name of its own, its translation at the same path in each other
  // language's folder, as a post's is. It holds the whole of what its post is then to hold, but its type, address,
  // slug and date, which are its post's, and says three things a post does not, the same in each language: its post,
  // `versionOf`, by the post's file in design/content/, the main language's, as `publishedWith` names one; and
  // `status: draft`, for a draft, or `moment`, for a scheduled one, a span of time from the seeding. Its source here
  // is its post's, with its own fields and body: the post as it will be once the version has gone out, which the
  // intake is to take as it takes the post, and which main() makes the coming version's file of the demo content.
  const versions = [];
  for (const path of comingFiles.sort()) {
    const [folder] = path.split('/');
    const postFolder = folder.slice(0, -COMING.length);
    const type = typeOf(POST_FOLDERS[postFolder]);
    const name = /^[^/]+\/([a-z0-9-]+)\.md$/.exec(path)?.[1] ?? stop(`design/content/${path}: a coming version is ${folder}/<name>.md`);
    let original = null;
    for (const language of languages) {
      const at = `${folderOf(language)}${path}`;
      const { fields: { versionOf, status, moment, ...fields }, body } = readPost(at);
      const said = { versionOf, status, moment };
      if (original) {
        if (!same(said, original.said)) stop(`${at}: its versionOf, status and moment must be its original's, ${path}'s`);
        const extra = Object.keys(fields).filter((key) => !Object.hasOwn(original.fields, key));
        if (extra.length > 0) stop(`${at}: holds ${extra.join(', ')}, which its original, ${path}, has not got`);
      }
      const taken = NOT_IN_A_VERSION.filter((key) => Object.hasOwn(fields, key));
      if (taken.length > 0) stop(`${at}: holds ${taken.join(', ')}, which a coming version takes from its post, or has none of`);
      const named = typeof versionOf === 'string' && versionOf.startsWith(`${postFolder}/`) ? versionOf : stop(`${at}: names its post under versionOf, by the post's file in design/content/, the main language's, one of ${postFolder}/`);
      const mainPost = posts.find((one) => one.language.main && one.path === named) ?? stop(`${at}: versionOf names ${named}, which is no post of design/content/`);
      const post = posts.find((one) => one.language === language && one.id === mainPost.id);
      if (post.notFound || post.address === '/') stop(`${at}: versionOf names ${named}, the page for addresses not found or the start page, whose coming versions this script does not carry over`);
      if (post.draft || post.scheduled) stop(`${at}: versionOf names ${named}, which is ${post.draft ? 'a draft' : `scheduled for ${post.scheduled}`}, and only a published post has a coming version`);
      if (status !== undefined && status !== 'draft') stop(`${at}: its status is ${status}; a coming version is a draft, status: draft, or scheduled for its moment`);
      if (status === undefined && moment === undefined) stop(`${at}: a coming version is a draft, status: draft, or scheduled, with its moment, a span of time from the seeding, such as moment: P52W`);
      if (moment !== undefined && !(typeof moment === 'string' && SPAN.test(moment))) stop(`${at}: its moment, ${moment}, is no span of time in whole weeks, days, hours and minutes, such as P52W, which the seed counts from the minute it seeds`);
      const version = { path: at, original: original?.path ?? path, language, type, fields, body, place: post.place, address: post.address, key: post.key, id: post.id, of: post, draft: status === 'draft', moment: moment ?? null, said };
      original ??= version;
      const written = { title: fields.title ?? stop(`${at}: has no title`), slug: post.place.split('/').at(-1) };
      if (post.parent) written.parent = post.parent;
      written.status = 'published';
      if (post.date !== null) written.date = post.date;
      version.source = postFile(savedFields(version, written, post.date), bodyOf(version));
      version.file = `${type.collection}${COMING}/${language.tag}/${name}.md`;
      versions.push(version);
    }
  }

  // The publishing sets, as an Editor's save of a post's form leaves them: each post of the main language that names
  // others, with them, by their IDs, which are their translations' too. Only a post not yet published can be a member,
  // a scheduled post or a draft.
  const sets = [];
  const marking = posts.filter((one) => one.language.main && one.publishedWith);
  for (const post of marking) {
    const members = [post, ...post.publishedWith.map((other) => posts.find((one) => one.language.main && one.path === other) ?? stop(`${post.path}: publishedWith names ${other}, which is no post of design/content/`))];
    const published = members.filter((one) => !one.scheduled && !one.draft);
    if (published.length > 0) stop(`${post.path}: a publishing set holds posts not yet published alone, and ${published.map((one) => one.path).join(', ')} is published`);
    sets.push({ members: members.map((one) => ({ post: one.id })) });
  }
  if (sets.length > 0) write('publishing-sets.json', jsonFile({ sets }), marking.map((one) => one.path).join(', '));

  for (const taxonomy of Object.values(site.taxonomies)) {
    for (const term of terms.get(taxonomy.name).values()) {
      for (const language of languages) {
        const { name, slug, description, image, parent, path } = term.files.get(language.tag);
        const parentId = parent === undefined ? undefined : termId(taxonomy, parent, path);
        // A term's image, an author's portrait, as a featured image is held: its original in media/, its alt text in the
        // file's language and its focal point.
        const picked = image === undefined ? {} : { image: { ...image, src: picture(image.src, path) } };
        write(`${taxonomy.collection}/${language.tag}/${term.id}.json`, jsonFile({ name, slug, ...(description === undefined ? {} : { description }), ...picked, ...(parentId === undefined ? {} : { parent: parentId }), translationKey: term.key }), path);
      }
    }
  }

  // The settings and the menus, from each language's site.json.
  const given = languages.map((language) => JSON.parse(read(`${folderOf(language)}site.json`)));
  const fileOf = (language) => `${folderOf(language)}site.json`;
  const choices = [];
  const each = languages.map((language, at) => {
    const one = given[at];
    const file = fileOf(language);
    const known = ['title', 'slogan', 'description', 'publisher', 'header', 'menu', 'footer', 'forms', 'ai', 'cookieDeclaration', 'templates', ...TEMPLATES_ONLY];
    const unknown = Object.keys(one).filter((key) => !known.includes(key));
    const carried = new Set(['cookieDeclaration.note', 'header.cta', 'header.menuWord', 'header.search', 'header.search.word', 'header.search.links', 'footer.upper.b1', 'footer.upper.a2', 'footer.lower.b1', 'footer.lower.a2']);
    for (const [where, part] of Object.entries({ header: one.header, 'header.search': one.header.search ?? {}, 'footer.upper': one.footer.upper, 'footer.lower': one.footer.lower, cookieDeclaration: one.cookieDeclaration ?? {} })) {
      unknown.push(...Object.keys(part).map((key) => `${where}.${key}`).filter((key) => !carried.has(key) && !FRAME_ONLY.includes(key)));
    }
    if (unknown.length > 0) stop(`${file}: holds ${unknown.join(', ')}, which this script does not carry over`);
    // The search field's label is the core's search texts', which the header takes too.
    const { label: searchLabel } = searchTexts(language.locale);
    if (one.header.search?.label !== undefined && one.header.search.label !== searchLabel) stop(`${file}: header.search.label is "${one.header.search.label}", and the search page's words in ${language.tag} give site.search.label as "${searchLabel}"; the header's search field takes the latter`);
    const postId = (address, where) => (postAt.get(language.tag).get(address) ?? stop(`${where}: names ${address}, which no post is at in ${language.tag}`)).id;
    // An insert, by its file in design/content/: the ID of a post of a type without an address.
    const insertId = (path, where) => {
      const post = inLanguage(language).find((one) => one.original === path) ?? stop(`${where}: names ${path}, which is no file of design/content/`);
      return post.address === null && !post.notFound ? post.id : stop(`${where}: names ${path}, which is no insert, a post of a type without an address`);
    };
    const entries = (items, where) => items.map(({ title, url, items: under, description, ...rest }, index) => {
      const here = `${where}.${index + 1}`;
      if (Object.keys(rest).length > 0) stop(`${file}: the menu's entry ${here} holds ${Object.keys(rest).join(', ')}`);
      const lead = url === undefined ? {} : target(url, `${file}: the menu's entry ${here}`, null, language);
      const to = typeof lead === 'string' && lead.startsWith('konzilo:') ? { post: lead.slice('konzilo:'.length) } : url === undefined ? {} : { url: lead };
      // The line under the entry, as the large menu shows it.
      return { title, ...to, ...(description !== undefined ? { description } : {}), ...(under ? { items: entries(under, here) } : {}) };
    });
    write(`menus/${language.tag}/main.json`, jsonFile({ items: entries(one.menu.items, 'main') }), file);
    write(`menus/${language.tag}/social.json`, jsonFile({ items: entries(one.footer.upper.b1.links.map(({ label, href }) => ({ title: label, url: href })), 'social') }), file);
    // The links under the search box, where site.json gives them.
    const searchLinks = one.header.search?.links ?? [];
    if (searchLinks.length > 0) write(`menus/${language.tag}/search.json`, jsonFile({ items: entries(searchLinks.map(({ label, href }) => ({ title: label, url: href })), 'search') }), file);

    // The footer's legal links are the legal pages, each by its post's title and at its address in the language, as
    // the frame shows them.
    const legalPages = Object.fromEntries(Object.entries(LEGAL_PAGES).map(([role, address]) => [role, (postAt.get(main.tag).get(address) ?? stop(`the legal page ${role}: names ${address}, which no post is at`)).id]));
    const expected = Object.values(legalPages).map((id) => inLanguage(language).find((post) => post.id === id)).map((post) => ({ label: post.fields.title, href: post.address }));
    if (!same(one.footer.lower.a2.links, expected)) stop(`${file}: footer.lower.a2.links must be the legal pages, each by its title, ${JSON.stringify(expected)}, since the frame shows the core's legal pages there`);

    const own = {
      slogan: one.slogan,
      headerActionLabel: one.header.cta.label,
      headerActionPage: postId(one.header.cta.url, `${file}: header.cta`),
      headerMenuWord: one.header.menuWord,
      headerSearchWord: one.header.search?.word,
      footerAbout: one.footer.upper.a2.text,
      footerNote: one.footer.lower.b1.text,
      // The words after the cookie policy's declaration, where site.json gives them (design/content/README.md asks for them).
      cookieDeclarationNote: one.cookieDeclaration?.note,
      ...templateSettings(one.templates, postId, insertId, file),
    };
    choices.push(Object.fromEntries(CHOICES.map((name) => [name, own[name]])));
    return { own, legalPages };
  });
  // A choice of a post is one in every language: each language's site.json names the same post, at its address there.
  for (const [at, chosen] of choices.entries()) {
    if (!same(chosen, choices[0])) stop(`${fileOf(languages[at])}: chooses other posts than ${fileOf(main)}: ${JSON.stringify(chosen)}`);
    if (!same(each[at].legalPages, each[0].legalPages)) stop(`${fileOf(languages[at])}: its legal pages are other posts than ${fileOf(main)}'s`);
  }
  // A setting the languages give: one value where every language's is the same, else one by locale.
  const inEach = (values) => (values.every((value) => same(value, values[0])) ? values[0] : Object.fromEntries(languages.map((language, at) => [language.locale, values[at]]).filter(([, value]) => value !== undefined)));
  const ownSettings = {};
  for (const setting of site.settings) {
    const values = each.map(({ own: one }) => one[setting.name]);
    if (values.every((value) => value === undefined)) continue;
    if (!setting.translated && !values.every((value) => same(value, values[0]))) stop(`site-description.json holds the setting ${setting.name} the same in every language, and the languages' site.json give it differently`);
    ownSettings[setting.name] = setting.translated ? inEach(values) : values[0];
  }
  const unset = Object.keys(each[0].own).filter((name) => !site.settings.some((setting) => setting.name === name));
  if (unset.length > 0) stop(`site-description.json declares no setting ${unset.join(', ')}, which site.json gives`);

  // The publisher: one, its place, register and supervisory authority in each language.
  const publisher = {};
  for (const key of new Set(given.flatMap((one) => Object.keys(one.publisher ?? {})))) {
    const values = given.map((one) => one.publisher?.[key]);
    if (!PUBLISHER_TRANSLATED.includes(key) && !values.every((value) => same(value, values[0]))) stop(`site.json: the publisher's ${key} is one in every language, and the languages' site.json give it differently`);
    publisher[key] = PUBLISHER_TRANSLATED.includes(key) ? inEach(values) : values[0];
  }

  // The forms: their label, fields and own button text, where it gives one, are site-description.json's, which must be
  // the languages' site.json's, a link in a field's label written as Markdown below its language's prefix, as both take
  // it; the confirmations are settings.
  const declared = JSON.parse(readFileSync(join(ROOT, 'site-description.json'), 'utf8')).forms ?? {};
  const wantedForms = declaredForms(given, languages);
  for (const [name, form] of Object.entries(wantedForms)) {
    if (!same(declared[name], form)) stop(`site-description.json: the form ${name} is not the languages' site.json's: ${JSON.stringify(form)}`);
  }
  const extra = Object.keys(declared).filter((name) => !Object.hasOwn(wantedForms, name));
  if (extra.length > 0) stop(`site-description.json declares the forms ${extra.join(', ')}, which site.json has not got`);
  const forms = Object.fromEntries(Object.keys(wantedForms).map((name) => [name, { confirmation: inEach(given.map((one) => one.forms[name].confirmation)) }]));

  // The AI visibility settings that differ from the core's defaults, one in every language (the core's settings group
  // `ai`), which the intake fills out with the defaults: the industries' pages in llms-full.txt, as a page is, since the
  // core's default holds only the built-in page there.
  const ai = given.map((one) => one.ai);
  if (!ai.every((one) => same(one, ai[0]))) stop('site.json: ai is one in every language, and the languages\' site.json give it differently');

  const notFound = posts.find((post) => post.notFound) ?? stop(`${NOT_FOUND} is missing`);
  const title = inEach(given.map((one) => one.title));
  const settings = {
    title,
    logo: { src: picture(`logo:${IDENTITY.logo}`, 'the site\'s logo'), alt: given[0].title },
    icon: { src: picture(`logo:${IDENTITY.icon}`, 'the site icon') },
    ...ownSettings,
    search: { description: inEach(given.map((one) => one.description)), publisher },
    metaLine: { types: { article: { format: inEach(languages.map((language) => META_LINE_FORMAT[language.locale] ?? stop(`scripts/demo-content.mjs has no meta line in ${language.locale}`))) } } },
    ...(ai[0] === undefined ? {} : { ai: ai[0] }),
    legalPages: each[0].legalPages,
    forms,
    notFound: { page: notFound.id },
    startPage: { page: (postAt.get(main.tag).get('/') ?? stop('the start page, pages/index.md, is missing')).id },
  };
  write('settings.json', jsonFile(settings), languages.map(fileOf).join(', '));

  // The site's own redirect rules, design/content/redirects.json, as the Redirects page saves them: a rule whose target
  // is a post's address in the main language leads to the post by its ID, which the intake writes into the post's file
  // as an address of its own; any other keeps its target.
  if (existsSync(join(SOURCE, 'redirects.json'))) {
    const { rules, ...rest } = JSON.parse(read('redirects.json'));
    if (Object.keys(rest).length > 0 || !Array.isArray(rules)) stop(`redirects.json: holds rules alone, not ${Object.keys(rest).join(', ')}`);
    const saved = rules.map(({ from, to, status, ...other }, at) => {
      if (Object.keys(other).length > 0) stop(`redirects.json: rule ${at + 1} holds ${Object.keys(other).join(', ')}`);
      const post = typeof to === 'string' ? postAt.get(main.tag).get(to) : undefined;
      return post ? { from, post: post.id, status } : { from, ...(to === undefined ? {} : { to }), status };
    });
    write('redirects.json', jsonFile({ rules: saved }), 'redirects.json');
  }

  for (const [name, file] of originals) {
    mkdirSync(join(out, 'media'), { recursive: true });
    cpSync(file, join(out, 'media', name));
  }

  // Each post's content file, by its place in its language's folder, and the address it is at below its prefix.
  for (const post of posts) {
    post.sourceFile = sourceFile(post);
    post.contentFile = `${post.type.collection}/${post.language.tag}/${post.place}.md`;
    post.publicAddress = post.address === null || post.notFound ? null : prefixed(post.language, post.address);
  }
  return { left, posts, scheduled: posts.filter((post) => post.scheduled), drafts: posts.filter((post) => post.draft), sets: marking, versions, originals: originals.size, names, languages };
}

// Whether content/ is a copy of the demo content, as a build fills it: every file of it as demo-content/ holds it, and
// every file of demo-content/ there but a post dated after now, which the core's konzilo-demo-content leaves out until
// its moment, and a draft, which it leaves out.
function isDemoCopy() {
  if (!existsSync(DEMO)) return false;
  const [inContent, inDemo] = [filesIn(CONTENT), filesIn(DEMO)];
  const held = new Set(inContent);
  if (!inContent.every((path) => inDemo.includes(path) && readFileSync(join(CONTENT, path)).equals(readFileSync(join(DEMO, path))))) return false;
  const ahead = (path) => path.endsWith('.md') && new Date(/^date: (\S+)$/m.exec(readFileSync(join(DEMO, path), 'utf8'))?.[1] ?? 0) > new Date();
  const draft = (path) => path.endsWith('.md') && isDraftFile(readFileSync(join(DEMO, path), 'utf8'));
  const coming = (path) => path.split('/')[0].endsWith(COMING);
  return inDemo.every((path) => held.has(path) || ahead(path) || draft(path) || coming(path));
}

// A post's content file, as the intake writes it with a coming version gone out, as demo content holds the coming
// version (the core's site-template/README.md, Demo content): without the keys the seed takes from the post, or makes,
// or leaves out of a coming version's source file, its date, its day of last change, its old addresses, its
// translation key and its videos' facts; with `status: draft`, `versionOf`, its post's content file, and `moment`
// after its title, as the version says them; and with each master named from the coming version's own folder.
function asComingVersion(text, { file, of, draft, moment }) {
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text) ?? stop(`${of.contentFile}: has no frontmatter`);
  const lines = match[1].split('\n').filter((line) => !/^(date|modified|status|oldAddresses|translationKey|videoFacts): /.test(line));
  const title = lines.findIndex((line) => line.startsWith('title: '));
  if (title === -1) stop(`${of.contentFile}: has no title`);
  lines.splice(title + 1, 0, ...(draft ? ['status: draft'] : []), `versionOf: ${of.contentFile}`, ...(moment ? [`moment: ${moment}`] : []));
  const up = '../'.repeat(file.split('/').length - 1);
  return `---\n${lines.join('\n')}\n---\n${match[2]}`.replace(/(?:\.\.\/)+media\//g, `${up}media/`);
}

async function main() {
  const { values } = parseArgs({ options: { credits: { type: 'boolean' }, force: { type: 'boolean' } } });
  if (values.credits) {
    console.log(JSON.stringify(creditsOfMasters(DEMO), null, 2));
    return;
  }

  if (existsSync(CONTENT) && !isDemoCopy()) {
    console.log(`demo-content: ${CONTENT} is no copy of demo-content/, so the site builds from content of its own; nothing is changed. Remove it to build from the demo content.`);
    return;
  }

  const inputs = inputsDigest();
  const last = existsSync(MADE) ? JSON.parse(readFileSync(MADE, 'utf8')) : null;
  if (!values.force && last?.inputs === inputs && existsSync(DEMO) && last.output === digestOf(DEMO)) {
    console.log('demo-content: nothing it is made from has changed, so demo-content/ stays as it is');
    return;
  }
  rmSync(MADE, { force: true });

  const { readSiteDescription } = await coreModule('src/site-description.js');
  const site = readSiteDescription(join(ROOT, 'site-description.json'));
  const source = join(WORK, 'source');
  const content = join(WORK, 'content');
  rmSync(WORK, { recursive: true, force: true });
  const made = await makeSource(site, source);
  const sourceFile = (post) => post.sourceFile;

  // The demo content, as the intake writes it at the moment the content is made at: every post live but the scheduled
  // ones, which wait for their moments and have no file yet, and the drafts, which it keeps off the site.
  const report = await runIntake({ source, content });
  const problems = shortfalls(report, made.names, { waiting: made.scheduled.map((post) => ({ file: sourceFile(post), at: post.scheduled })), drafts: made.drafts.map(sourceFile) });
  // Each post at the address design/content/ gives it, below its language's prefix.
  for (const post of made.posts.filter((one) => !one.notFound)) {
    const found = report.posts.find((one) => one.file === sourceFile(post));
    if (!found) problems.push(`missing: the intake says nothing of ${post.path}`);
    else if (found.state === 'live' && found.address !== post.publicAddress) problems.push(`moved: ${post.path} is at ${found.address}, not ${post.publicAddress}`);
  }
  if (report.posts.length !== made.posts.length) problems.push(`the intake read ${report.posts.length} posts, of ${made.posts.length} written`);

  // The file of each scheduled post, as the intake writes it once its moment has come: the intake run again after every
  // date the posts hold, which publishes each scheduled post at once, with its own date, and says that its moment had
  // passed, the one warning expected of it. The file, and the masters it names, join the demo content, from which
  // Compose's seed makes the post scheduled again, and which a build leaves out of the content it fills (the core's
  // konzilo-demo-content) until its moment.
  if (made.scheduled.length > 0) {
    const later = new Date(Math.max(...made.scheduled.map((post) => new Date(post.scheduled).valueOf())) + 60_000).toISOString().replace(/\.\d{3}Z$/, 'Z');
    const ahead = join(WORK, 'ahead');
    const second = await runIntake({ source, content: ahead, moment: later });
    problems.push(...shortfalls(second, made.names, { passed: made.scheduled.map(sourceFile), drafts: made.drafts.map(sourceFile) }).map((line) => `at ${later}: ${line}`));
    for (const post of made.scheduled) {
      const found = second.posts.find((one) => one.file === sourceFile(post));
      if (found?.state === 'live' && found.address !== post.publicAddress) problems.push(`moved: ${post.path} is at ${found.address}, not ${post.publicAddress}`);
      const file = post.contentFile;
      if (existsSync(join(content, file))) problems.push(`${post.path}: the intake wrote ${file} at ${DEMO_MOMENT}, before its moment, ${post.scheduled}`);
      if (!existsSync(join(ahead, file))) {
        problems.push(`${post.path}: the intake wrote no ${file} at ${later}`);
        continue;
      }
      cpSync(join(ahead, file), join(content, file));
      for (const [, name] of readFileSync(join(ahead, file), 'utf8').matchAll(/media\/([^)\s"'\\]+)/g)) {
        if (!existsSync(join(content, 'media', name))) cpSync(join(ahead, 'media', name), join(content, 'media', name));
      }
    }
  }
  // The file of each draft, as the intake writes it for the draft published at the moment the content is made at,
  // with `status: draft` after its title and no date, as demo content holds a draft. The file, and the masters it
  // names, join the demo content, from which Compose's seed makes the post a draft again, and which a build leaves out
  // of the content it fills (the core's konzilo-demo-content).
  if (made.drafts.length > 0) {
    const published = join(WORK, 'drafts-published');
    cpSync(source, published, { recursive: true });
    for (const post of made.drafts) {
      const path = join(published, sourceFile(post));
      const text = readFileSync(path, 'utf8');
      if (!/^status: "draft"$/m.test(text)) stop(`${post.path}: its source file says no status: "draft"`);
      writeFileSync(path, text.replace(/^status: "draft"$/m, `status: "published"\ndate: ${DEMO_MOMENT}`));
    }
    const drafted = join(WORK, 'drafts');
    const third = await runIntake({ source: published, content: drafted });
    problems.push(...shortfalls(third, made.names, { waiting: made.scheduled.map((post) => ({ file: sourceFile(post), at: post.scheduled })) }).map((line) => `with the drafts published: ${line}`));
    for (const post of made.drafts) {
      const found = third.posts.find((one) => one.file === sourceFile(post));
      if (found?.state === 'live' && found.address !== post.publicAddress) problems.push(`moved: ${post.path} is at ${found.address}, not ${post.publicAddress}`);
      const file = post.contentFile;
      if (existsSync(join(content, file))) problems.push(`${post.path}: the intake wrote ${file} for a draft`);
      if (!existsSync(join(drafted, file))) {
        problems.push(`${post.path}: the intake wrote no ${file} with the draft published`);
        continue;
      }
      writeFileSync(join(content, file), asDraft(readFileSync(join(drafted, file), 'utf8')));
      for (const [, name] of readFileSync(join(drafted, file), 'utf8').matchAll(/media\/([^)\s"'\\]+)/g)) {
        if (!existsSync(join(content, 'media', name))) cpSync(join(drafted, 'media', name), join(content, 'media', name));
      }
    }
  }
  // The file of each coming version, as the intake writes its post's with the version gone out: the source with each
  // post that has one read from the version's own source, as the post the version makes it, which the intake must
  // take at the post's address with no refusal and no warning, as it takes the post. The file, as demo content holds a
  // coming version (asComingVersion()), and the masters it names, join the demo content, from which Compose's seed
  // makes the coming version of its post, and which a build leaves out of the content it fills (the core's
  // konzilo-demo-content).
  if (made.versions.length > 0) {
    const replaced = join(WORK, 'versions-source');
    cpSync(source, replaced, { recursive: true });
    const names = new Map(made.names);
    for (const version of made.versions) {
      writeFileSync(join(replaced, version.of.sourceFile), version.source);
      names.set(version.of.sourceFile, `design/content/${version.path}`);
    }
    const gone = join(WORK, 'versions');
    const fourth = await runIntake({ source: replaced, content: gone });
    problems.push(...shortfalls(fourth, names, { waiting: made.scheduled.map((post) => ({ file: sourceFile(post), at: post.scheduled })), drafts: made.drafts.map(sourceFile) }).map((line) => `with the coming versions gone out: ${line}`));
    for (const version of made.versions) {
      const found = fourth.posts.find((one) => one.file === version.of.sourceFile);
      if (found?.state === 'live' && found.address !== version.of.publicAddress) problems.push(`moved: ${version.path} would put its post at ${found.address}, not ${version.of.publicAddress}`);
      const file = version.of.contentFile;
      if (!existsSync(join(gone, file))) {
        problems.push(`${version.path}: the intake wrote no ${file} with the coming version gone out`);
        continue;
      }
      const text = asComingVersion(readFileSync(join(gone, file), 'utf8'), version);
      mkdirSync(dirname(join(content, version.file)), { recursive: true });
      writeFileSync(join(content, version.file), text);
      for (const [, name] of text.matchAll(/media\/([^)\s"'\\]+)/g)) {
        if (!existsSync(join(content, 'media', name))) cpSync(join(gone, 'media', name), join(content, 'media', name));
      }
    }
  }
  // The publishing sets, as demo content says them: each post of the main language that names others lists them under
  // `publishedWith`, by their files in the demo content, at the end of its frontmatter, a key no other content file
  // holds, from which Compose's seed writes the sets, by the posts' IDs, which their translations share, and which a
  // build without it leaves out (the core's content-format.md, Source files).
  for (const post of made.sets) {
    const file = post.contentFile;
    const others = post.publishedWith.map((path) => made.posts.find((one) => one.language.main && one.path === path).contentFile);
    const text = existsSync(join(content, file)) ? readFileSync(join(content, file), 'utf8') : stop(`${post.path}: the demo content has no ${file} to say its publishing set in`);
    const match = /^---\n([\s\S]*?)\n---\n/.exec(text) ?? stop(`${file}: has no frontmatter`);
    writeFileSync(join(content, file), `---\n${match[1]}\npublishedWith: ${JSON.stringify(others)}\n---\n${text.slice(match[0].length)}`);
  }
  if (problems.length > 0) stop(`the intake did not take the demo content as it is (its folders are kept in ${WORK}):\n  ${problems.join('\n  ')}`);

  // content/ goes first, so that a run cut short here leaves no copy of the old demo content beside the new.
  // The ledger of which post each file is stays out: demo content has no history of builds, as the core's has none.
  rmSync(CONTENT, { recursive: true, force: true });
  replaceWithCopy(content, DEMO, { leaveOut: (path) => path === '.post-ids.json' });
  rmSync(WORK, { recursive: true, force: true });
  writeFileSync(MADE, jsonFile({ inputs, output: digestOf(DEMO) }));

  const files = filesIn(DEMO);
  const masters = files.filter((path) => path.startsWith('media/')).length;
  const live = report.posts.filter((post) => post.state === 'live').length;
  const scheduled = made.scheduled.map((post) => `${post.path}, for ${post.scheduled}`).join('; ');
  const drafts = made.drafts.map((post) => post.path).join('; ');
  const versions = made.versions.map((version) => `${version.file}, ${version.draft ? 'a draft' : `scheduled ${version.moment} after the seeding`}, of ${version.of.contentFile}`).join('; ');
  console.log(`demo-content: ${live} posts live (${countsOf(report)})${scheduled ? `, ${made.scheduled.length} scheduled (${scheduled})` : ''}${drafts ? `, ${made.drafts.length} draft${made.drafts.length === 1 ? '' : 's'} (${drafts})` : ''}${versions ? `, ${made.versions.length} coming version${made.versions.length === 1 ? '' : 's'} (${versions})` : ''}, ${files.length} files, ${masters} masters of ${made.originals} originals; 0 refusals, 0 warnings`);
  const { left } = made;
  console.log(`demo-content: left out: ${left.modified.length} days of last change (LEFT_OUT in scripts/demo-content.mjs)`);
}

try {
  await main();
} catch (error) {
  console.error(`demo-content: ${error instanceof Stop ? error.message : error.stack}`);
  process.exit(1);
}
