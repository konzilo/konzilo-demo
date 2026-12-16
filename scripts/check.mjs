#!/usr/bin/env node
// Checks the site as it stands, in three steps, and stops at the first that fails:
//
//   1. the site description passes the core's own checker;
//   2. scripts/demo-content.mjs makes the demo content with no refusal and no warning, and makes the same bytes
//      when it is run again;
//   3. `npm run build` builds every address of the table in design/README.md, "The site", in each language, each
//      post and term of design/content/ in the place of its {slug} in each language, but a post scheduled for a
//      later moment and a draft, which demo-content/ holds and the build leaves out of the content it fills; the
//      root leads to the main language's start page, and each page names its counterparts in the other languages
//      as its hreflang alternates, the main language's as x-default; and each coming version of a published post,
//      which demo-content/ holds and the build leaves out, beside its post's page, built as published;
//   4. each vacancy's page holds a job posting that has what Google's guide asks of one, its place the office the
//      vacancy chooses as a Place, and its publisher's country a code (scripts/lib/job-postings.mjs), the contact page
//      holds every office as a LocalBusiness, and no other page holds either.
//
//   npm run check
//
// It removes content/ where it is a copy of the demo content, as scripts/demo-content.mjs does, and stops where
// content/ is the site's own, which the build would be made from.

import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { digestOf, filesIn } from './lib/files.mjs';
import { coreModule, DEMO_MOMENT, isDraftFile, ROOT } from './lib/intake.mjs';
import { graphOf, jobPostingProblems, nodesOf } from './lib/job-postings.mjs';

const DEMO = join(ROOT, 'demo-content');
const DIST = join(ROOT, 'dist');
const DESIGN_CONTENT = join(ROOT, 'design/content');

const fail = (message) => {
  console.error(`check: ${message}`);
  process.exit(1);
};

// A command run to its end, its output printed as it was and given back.
function run(command, args) {
  const result = spawnSync(command, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1024 * 1024 * 256 });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  if (result.error || result.status !== 0) fail(`${command} ${args.join(' ')} failed:\n${output}${result.error ?? ''}`);
  return output;
}

// 1. The core's checker.
const { readSiteDescription } = await coreModule('src/site-description.js');
let site;
try {
  site = readSiteDescription(join(ROOT, 'site-description.json'));
} catch (error) {
  fail(`the core's checker refuses site-description.json:\n${error.message}`);
}
console.log(`check: site-description.json passes the core's checker: ${Object.keys(site.types).length} types (${Object.keys(site.types).join(', ')}), ${Object.keys(site.taxonomies).length} taxonomies, ${Object.keys(site.components).length} components, ${Object.keys(site.presentations).length} presentations, ${Object.keys(site.forms).length} forms, ${Object.keys(site.menus).length} menus, ${site.settings.length} settings of its own`);

// 2. The demo content, made twice.
const once = run(process.execPath, ['scripts/demo-content.mjs', '--force']);
if (!/0 refusals, 0 warnings/.test(once)) fail(`scripts/demo-content.mjs made no demo content:\n${once}`);
const first = digestOf(DEMO);
run(process.execPath, ['scripts/demo-content.mjs', '--force']);
if (digestOf(DEMO) !== first) fail('scripts/demo-content.mjs made other bytes the second time');
console.log(`check: ${once.trim().split('\n').map((line) => line.replace(/^demo-content: /, '')).join('\n       ')}`);
console.log(`check: a second run made the same bytes, ${first.slice(0, 16)}…`);

// 3. The build, and every address of the table.
const built = run('npm', ['run', 'build']);
const pages = /(\d+) page\(s\) built/.exec(built)?.[1] ?? fail(`the build did not say how many pages it built:\n${built}`);
const warnings = built.split('\n').filter((line) => /\[WARN\]|\bwarn(ing)?\b/i.test(line) && !/0 warnings/.test(line));
console.log(`check: npm run build built ${pages} pages${warnings.length > 0 ? `, and warned:\n  ${warnings.join('\n  ')}` : ', with no warning'}`);

// The site's languages, the main language first, each { locale, tag, prefix }, and the folder of its files in
// design/content/: the root for the main language, its tag for each other (design/languages.md).
const { languages } = site;
const [main] = languages;
const folderOf = (language) => (language.main ? '' : `${language.tag}/`);
const addressIn = (owner, language) => (owner.address !== null && typeof owner.address === 'object' ? owner.address[language.locale] : owner.address);

// The posts and terms of design/content/ by their folders, each with its slug in each language: a translation's own
// slug, as its file says it, else its address's last step, else its original's. A post dated after the content's
// moment is scheduled for its date: demo-content/ holds its file in each language, from which Compose's seed makes it
// scheduled, and the build leaves it out of the content it fills, and so out of the site, until its moment. A draft,
// which says `status: draft`, demo-content/ holds as a draft, from which the seed makes it a draft, and the build
// leaves out.
const frontmatter = (path) => /^---\n([\s\S]*?)\n---\n/.exec(readFileSync(path, 'utf8'))?.[1] ?? '';
const valueOf = (path, key) => {
  const line = new RegExp(`^${key}: (.+)$`, 'm').exec(frontmatter(path))?.[1];
  return line === undefined ? undefined : line.startsWith('"') ? JSON.parse(line) : line;
};
const slugsIn = (folder) => readdirSync(join(DESIGN_CONTENT, folder)).filter((name) => /\.(md|json)$/.test(name)).map((name) => {
  const file = name.replace(/\.(md|json)$/, '');
  const slugs = Object.fromEntries(languages.map((language) => {
    const path = join(DESIGN_CONTENT, folderOf(language), folder, name);
    if (language.main) return [language.tag, file];
    const own = name.endsWith('.json') ? JSON.parse(readFileSync(path, 'utf8')).slug : valueOf(path, 'slug') ?? valueOf(path, 'address')?.split('/').filter(Boolean).at(-1);
    return [language.tag, own ?? file];
  }));
  const date = name.endsWith('.md') ? valueOf(join(DESIGN_CONTENT, folder, name), 'date') : undefined;
  const scheduled = date !== undefined && new Date(date) > new Date(DEMO_MOMENT) ? date : null;
  const draft = name.endsWith('.md') && isDraftFile(readFileSync(join(DESIGN_CONTENT, folder, name), 'utf8'));
  for (const language of languages) {
    const file = `${folder}/${language.tag}/${slugs[language.tag]}${name.endsWith('.md') ? '.md' : '.json'}`;
    if (scheduled && !existsSync(join(DEMO, file))) fail(`demo-content/ holds no ${file}, scheduled for ${scheduled}`);
    if (scheduled && existsSync(join(ROOT, 'content', file))) fail(`the build put ${file}, scheduled for ${scheduled}, into content/`);
    if (draft && !(existsSync(join(DEMO, file)) && isDraftFile(readFileSync(join(DEMO, file), 'utf8')))) fail(`demo-content/ holds no ${file} as a draft`);
    if (draft && existsSync(join(ROOT, 'content', file))) fail(`the build put ${file}, a draft, into content/`);
  }
  return { slugs, scheduled, draft };
});
const general = (address) => address.replace('{path}', '{slug}');
// The folder of a row's address, by the type's or the taxonomy's address in the main language, the row's own without
// its prefix.
const folderOfRow = (address) => {
  const bare = address.slice(main.prefix.length + 1);
  const type = Object.values(site.types).find((one) => one.address && general(addressIn(one, main)) === bare);
  if (type) return type.collection;
  const taxonomy = Object.values(site.taxonomies).find((one) => one.address && general(addressIn(one, main)) === bare);
  return taxonomy?.collection ?? fail(`design/README.md has the address ${address}, which no type or taxonomy of site-description.json has`);
};

const readme = readFileSync(join(ROOT, 'design/README.md'), 'utf8');
const table = readme.slice(readme.indexOf('## The site'), readme.indexOf('### The menu'));
// Each row, its address in each language, by the table's columns in the order of the languages.
const rows = table.split('\n').filter((line) => /^\| (`\/|any other)/.test(line)).map((line) => line.split('|').slice(1, 1 + languages.length).map((cell) => cell.trim().replace(/`/g, '')));
const results = [];
const page = (address) => join(DIST, address, 'index.html');
const isBuilt = (file) => existsSync(file) && /<main[\s>]/.test(readFileSync(file, 'utf8'));
// Each page built in the main language, with its address in every language, whose hreflang alternates it gives.
const pairs = [];
for (const row of rows) {
  if (row[0] === 'any other') {
    for (const language of languages) results.push({ address: `any other below /${language.prefix}/ (the 404 page)`, built: isBuilt(join(DIST, language.prefix, '404.html')) });
    results.push({ address: 'any other (the 404 page)', built: isBuilt(join(DIST, '404.html')) });
    continue;
  }
  if (!row[0].includes('{slug}')) {
    row.forEach((address) => results.push({ address, built: isBuilt(page(address)) }));
    pairs.push(row);
    continue;
  }
  for (const { slugs, scheduled, draft } of slugsIn(folderOfRow(row[0]))) {
    const addresses = languages.map((language, at) => row[at].replace('{slug}', slugs[language.tag]));
    const leftOut = scheduled ? `scheduled for ${scheduled}, in demo-content/ and not in content/` : draft ? 'a draft, in demo-content/ and not in content/' : null;
    addresses.forEach((address) => results.push({ address, built: isBuilt(page(address)), leftOut }));
    if (!leftOut) pairs.push(addresses);
  }
}
// What the table names in its words, and the start page: the Home page, which the settings choose and the site shows
// at each language's prefix and at no other address, and the root, which leads to the main language's.
for (const language of languages) {
  const feed = typeof site.types.article.feed === 'object' ? site.types.article.feed[language.locale] : site.types.article.feed;
  results.push({ address: `/${language.prefix}${feed} (the article feed in ${language.tag})`, built: existsSync(join(DIST, language.prefix, feed, 'index.rss')) });
  const home = readFileSync(join(DESIGN_CONTENT, folderOf(language), 'pages/index.md'), 'utf8');
  const homeTitle = JSON.parse(/^title: (.+)$/m.exec(home)[1]);
  const homeSlug = /^breadcrumb: (.+)$/m.exec(home)[1];
  results.push({ address: `/${language.prefix}/ shows the Home page, the start page the settings choose`, built: readFileSync(page(`/${language.prefix}/`), 'utf8').includes(homeTitle) });
  const own = JSON.parse(homeSlug).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-');
  results.push({ address: `/${language.prefix}/${own}/ is not built, the start page being at /${language.prefix}/ alone`, built: !isBuilt(page(`/${language.prefix}/${own}/`)) });
}
const rootRule = readFileSync(join(DIST, '_redirects'), 'utf8').split('\n').find((line) => line.startsWith('/ '));
results.push({ address: `/ leads to /${main.prefix}/ with a 301`, built: rootRule === `/ /${main.prefix}/ 301` });

// Each page in every language names its counterparts as its hreflang alternates, and the main language's as x-default;
// the search page, which the core keeps from search engines, and a page kept from them, `noindex`, name none.
const alternatesOf = (address) => Object.fromEntries([...readFileSync(page(address), 'utf8').matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map(([, tag, href]) => [tag, new URL(href).pathname]));
const kept = (address) => /<meta name="robots" content="[^"]*noindex/.test(readFileSync(page(address), 'utf8'));
for (const addresses of pairs) {
  if (!addresses.every((address) => isBuilt(page(address)))) continue;
  const wanted = addresses.some(kept) || addresses[0] === `/${main.prefix}${addressIn(site.search, main)}`
    ? {}
    : { ...Object.fromEntries(languages.map((language, at) => [language.tag, addresses[at]])), 'x-default': addresses[0] };
  for (const address of addresses) {
    const given = alternatesOf(address);
    results.push({ address: `${address} names ${Object.keys(wanted).length > 0 ? 'its counterparts as its hreflang alternates' : 'no hreflang alternates'}`, built: JSON.stringify(given) === JSON.stringify(wanted), given });
  }
}

for (const { address, built: done, leftOut, given } of results) console.log(`  ${done ? 'built     ' : leftOut ? 'left out  ' : 'NOT BUILT '} ${address}${leftOut && !done ? ` (${leftOut})` : ''}${!done && given ? `: ${JSON.stringify(given)}` : ''}`);
const missing = results.filter((one) => !one.built && !one.leftOut);
const surplus = results.filter((one) => one.built && one.leftOut);
if (surplus.length > 0) fail(`built though the demo content leaves it out: ${surplus.map((one) => one.address).join(', ')}`);
if (missing.length > 0) fail(`not built: ${missing.map((one) => one.address).join(', ')}`);
console.log(`check: every address of design/README.md's table is built in ${languages.length} languages, ${results.filter((one) => one.built).length} pages and checks, ${results.filter((one) => one.leftOut?.startsWith('scheduled')).length} scheduled for later and ${results.filter((one) => one.leftOut?.startsWith('a draft')).length} draft left out`);

// The coming versions of design/content/, each a file of a folder beside a post's, `pages-coming/` beside `pages/`, in
// each language (scripts/demo-content.mjs): demo-content/ holds each, in the folder beside its post's collection,
// naming its post's content file, a post it holds published; the build leaves every such folder out of content/ and
// says so of each file, and builds the post's page from the post's own content file, as demo-content/ holds it, so
// that the page reads as published: with each line of prose its post alone holds, and none its coming version alone
// holds.
const comingFolders = (folder) => (existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith('-coming')) : []);
const designVersions = languages.flatMap((language) => comingFolders(join(DESIGN_CONTENT, folderOf(language))).flatMap((folder) => filesIn(join(DESIGN_CONTENT, folderOf(language), folder)).map((name) => `${folderOf(language)}${folder}/${name}`)));
const demoVersions = comingFolders(DEMO).flatMap((folder) => filesIn(join(DEMO, folder)).map((name) => `${folder}/${name}`));
if (demoVersions.length !== designVersions.length) fail(`design/content/ holds ${designVersions.length} coming versions (${designVersions.join(', ')}), and demo-content/ ${demoVersions.length} (${demoVersions.join(', ')})`);
const inContent = comingFolders(join(ROOT, 'content'));
if (inContent.length > 0) fail(`the build put ${inContent.join(', ')}, coming versions, into content/`);
// A body's lines of prose, each without the marker of a list item: no directive, heading, picture, table or quotation,
// and none that holds a link or a mark of emphasis, which the page writes otherwise.
const proseOf = (text) => new Set(text.slice(text.indexOf('\n---\n', 4) + 5).split('\n').map((line) => line.trim().replace(/^[-*] /, '')).filter((line) => line.length >= 12 && !/^[:#!|<>]/.test(line) && !/[[\]*_{}<|`]/.test(line)));
// A built page's words, without its markup, its spaces as one.
const wordsOf = (html) => html.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&(amp|lt|gt|quot|#39|#x27|nbsp);/g, (_, name) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#x27': "'", nbsp: ' ' })[name]).replace(/\s+/g, ' ');
const pageOfFile = (file) => {
  const [collection, tag, ...rest] = file.replace(/\.md$/, '').split('/');
  const type = Object.values(site.types).find((one) => one.collection === collection) ?? fail(`${file} is the file of no type's post`);
  const language = languages.find((one) => one.tag === tag) ?? fail(`${file} is in no language's folder`);
  return `/${language.prefix}${addressIn(type, language).replace('{path}', rest.join('/')).replace('{slug}', rest.at(-1))}`;
};
const shownVersions = [];
for (const file of demoVersions) {
  const text = readFileSync(join(DEMO, file), 'utf8');
  const of = valueOf(join(DEMO, file), 'versionOf') ?? fail(`demo-content/${file} names no post under versionOf`);
  const kind = isDraftFile(text) ? 'a draft' : `scheduled ${valueOf(join(DEMO, file), 'moment') ?? fail(`demo-content/${file} is neither a draft nor given a moment`)} after the seeding`;
  if (!file.startsWith(`${of.split('/')[0]}-coming/${of.split('/')[1]}/`)) fail(`demo-content/${file} is a coming version of ${of}, which is no post of the collection and language beside whose folder it lies`);
  if (!existsSync(join(DEMO, of))) fail(`demo-content/${file} is a coming version of ${of}, which demo-content/ has not got`);
  const post = readFileSync(join(DEMO, of), 'utf8');
  const date = valueOf(join(DEMO, of), 'date');
  if (isDraftFile(post) || date === undefined || new Date(date) > new Date(DEMO_MOMENT)) fail(`demo-content/${file} is a coming version of ${of}, which demo-content/ holds as no published post`);
  if (!built.includes(`left out ${file}, a coming version`)) fail(`the build did not say that it left out ${file}, a coming version`);
  if (!existsSync(join(ROOT, 'content', of)) || !readFileSync(join(ROOT, 'content', of)).equals(readFileSync(join(DEMO, of)))) fail(`content/ holds ${of} otherwise than demo-content/, which it is the post of ${file}`);
  const address = pageOfFile(of);
  if (!isBuilt(page(address))) fail(`${address}, the page of ${of}, which ${file} is a coming version of, is not built`);
  const words = wordsOf(readFileSync(page(address), 'utf8'));
  const [own, its] = [proseOf(post), proseOf(text)];
  const missing = [...own].filter((line) => !its.has(line) && !words.includes(line));
  const shown = [...its].filter((line) => !own.has(line) && words.includes(line));
  if (missing.length > 0) fail(`${address} does not say what its post alone says, beside ${file}: ${missing.join(' / ')}`);
  if (shown.length > 0) fail(`${address} says what ${file}, a coming version of its post, alone says: ${shown.join(' / ')}`);
  if ([...its].every((line) => own.has(line))) fail(`${file} says no line of prose its post does not, so the check cannot tell the two apart on ${address}`);
  shownVersions.push(`${address} as published, beside ${file}, ${kind}`);
}
if (demoVersions.length > 0) console.log(`check: demo-content/ holds ${demoVersions.length} coming versions, each of a post it holds published, which the build leaves out, building each post's page from its own file: ${shownVersions.join('; ')}`);

// 4. The structured data of the vacancies and the offices. Each vacancy, by its file in design/content/jobs/, with its
// page in each language and the office it chooses, by the office's file, whose slug names its LocalBusiness, `@id`
// `<origin>/#office-<slug>`, in every language, since an office's translation keeps its slug.
const jobs = site.types.job;
const fill = (address, slug) => address.replace('{slug}', slug);
const offices = readdirSync(join(DESIGN_CONTENT, site.types.office.collection)).filter((name) => name.endsWith('.md'));
const vacancies = slugsIn(jobs.collection).filter(({ scheduled, draft }) => !scheduled && !draft).flatMap(({ slugs }) => {
  const chosen = valueOf(join(DESIGN_CONTENT, jobs.collection, `${slugs[main.tag]}.md`), 'office');
  const office = /^offices\/([a-z0-9-]+)\.md$/.exec(chosen ?? '')?.[1] ?? fail(`design/content/${jobs.collection}/${slugs[main.tag]}.md chooses no office by its file: ${chosen}`);
  return languages.map((language) => ({ address: `/${language.prefix}${fill(addressIn(jobs, language), slugs[language.tag])}`, office }));
});
const contactPages = new Set(pairs.find((addresses) => addresses[0] === `/${main.prefix}/contact/`) ?? fail('design/README.md\'s table has no /contact/'));
const problems = [];
for (const { address, office } of vacancies) {
  const found = jobPostingProblems(graphOf(readFileSync(page(address), 'utf8')), { office: `/#office-${office}` });
  problems.push(...found.map((problem) => `${address}: its JobPosting ${problem}`));
}
const vacancyPages = new Set(vacancies.map(({ address }) => address));
for (const address of pairs.flat().filter((one) => isBuilt(page(one)))) {
  const graph = graphOf(readFileSync(page(address), 'utf8'));
  const named = nodesOf(graph, 'LocalBusiness').map((node) => node['@id']?.split('#office-')[1]);
  if (!vacancyPages.has(address) && nodesOf(graph, 'JobPosting').length > 0) problems.push(`${address}: holds a JobPosting, and is no vacancy's page`);
  if (contactPages.has(address)) {
    const wanted = offices.map((name) => name.replace(/\.md$/, '')).sort();
    if (JSON.stringify([...named].sort()) !== JSON.stringify(wanted)) problems.push(`${address}: holds the offices ${JSON.stringify(named)}, not ${JSON.stringify(wanted)}`);
  } else if (!vacancyPages.has(address) && named.length > 0) problems.push(`${address}: holds the offices ${JSON.stringify(named)}, and is neither the contact page nor a vacancy's page`);
}
if (problems.length > 0) fail(`the structured data of the vacancies and the offices falls short:\n  ${problems.join('\n  ')}`);
console.log(`check: each of the ${vacancies.length} vacancies' pages holds a JobPosting with what Google's guide asks, at its office; each contact page holds the ${offices.length} offices; no other page holds either`);
