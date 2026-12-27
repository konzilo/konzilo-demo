// The core's own intake command, run on a folder of source files as the site's build runs it, and what it
// reports, held to the demo's standard: no refusal, no warning, every post live.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));

// The moment the demo's content is made at: the day the design was approved. The intake runs at it (its option
// `--now`), so that it writes the same bytes on any day, and it is the date of every post that has none of its own.
export const DEMO_MOMENT = '2026-11-12T12:00:00Z';

// The core, as Konzilo's image gives it to the copy of the site's code that `konzilo run` runs a script in.
export const CORE = join(ROOT, 'node_modules/@konzilo/core');

// A module of the core's that its package does not export, by its path in the package.
export const coreModule = (path) => import(pathToFileURL(join(CORE, path)).href);

const intakeCommand = () => join(CORE, JSON.parse(readFileSync(join(CORE, 'package.json'), 'utf8')).bin['konzilo-intake']);

// What the services of the videos the demo's posts embed said of them, design/content/videos.json: by each video's
// address, its facts as the core keeps them, { name, thumbnailUrl, uploadDate, duration, description }, the last three
// where the service gave them (askVideoFacts() in the core's src/intake/videos.js), each as its oEmbed endpoint
// answered when it was asked, by hand. The intake never asks them here, so that the demo content is made offline and
// the same on any day: it is handed these, kept for each post's source file as a build that took up the post's save
// would have kept them, and writes them into the post's content file as `videoFacts` (the core's content-format.md,
// Embeds).
export const VIDEO_FACTS = join(ROOT, 'design/content/videos.json');

// The ledger's `videos` for the source files in `source`: each post the build that takes up its save would ask its
// videos' services for, by its key, { source, videos }, its source file's hash and, by each video's address, the facts
// design/content/videos.json keeps. Throws where a post embeds a video whose facts it does not keep.
async function keptVideos(source, site) {
  const [{ videosToAsk }, { sourceFilesIn }, { readSiteDescription }] = await Promise.all(['src/intake/videos.js', 'src/intake/content-folder.js', 'src/site-description.js'].map(coreModule));
  const kept = existsSync(VIDEO_FACTS) ? JSON.parse(readFileSync(VIDEO_FACTS, 'utf8')) : {};
  const asked = videosToAsk({ files: sourceFilesIn(source), site: readSiteDescription(join(site, 'site-description.json')), ledger: null });
  const missing = asked.flatMap(({ key, videos }) => videos.filter(({ address }) => !kept[address]).map(({ address }) => `${address}, which the post ${key} embeds`));
  if (missing.length > 0) throw new Error(`design/content/videos.json keeps no facts of ${missing.join('; ')}: ask its service's oEmbed endpoint, and keep its title as name and its thumbnail_url as thumbnailUrl there`);
  return Object.fromEntries(asked.map(({ key, source: hash, videos }) => [key, { source: hash, videos: Object.fromEntries(videos.map(({ address }) => [address, kept[address]])) }]));
}

// Runs `konzilo-intake <source> --no-roles --site <site> --content <content> --now <moment>`, and gives what it
// prints: { refusals, warnings, posts, written, removed, next }. Throws when the command fails or stops. It asks no
// video's service: the ledger in <content> is handed what design/content/videos.json keeps (keptVideos()).
export async function runIntake({ source, content, site = ROOT, moment = DEMO_MOMENT }) {
  const env = { ...process.env, KONZILO_VIDEO_SERVICES: 'off' };
  // A link to the editors' host is a refusal only where one is named; a local copy names none.
  delete env.KONZILO_ADMIN_ORIGIN;
  const videos = await keptVideos(source, site);
  const ledgerFile = join(content, '.post-ids.json');
  const ledger = existsSync(ledgerFile) ? JSON.parse(readFileSync(ledgerFile, 'utf8')) : { posts: {} };
  mkdirSync(content, { recursive: true });
  writeFileSync(ledgerFile, `${JSON.stringify({ ...ledger, videos: { ...ledger.videos, ...videos } }, null, 2)}\n`);
  const run = spawnSync(process.execPath, [intakeCommand(), source, '--no-roles', '--site', site, '--content', content, '--now', moment], { env, encoding: 'utf8', maxBuffer: 1024 * 1024 * 256 });
  if (run.error) throw run.error;
  if (run.status !== 0) throw new Error(`konzilo-intake exited with ${run.status}${run.status === 3 ? ', stopped by its guard' : ''}:\n${run.stderr || run.stdout}`);
  return JSON.parse(run.stdout);
}

// Everything in an intake's report that falls short of the demo's standard, as lines to print: each refusal,
// each warning, and each post that is not live. `names`, by a source file's path, the file it was made from.
// `waiting`, the source files of the posts expected to wait for their moments, each { file, at }; `passed`, those of
// the scheduled posts whose moments are expected to have passed, each with the core's one warning that says so;
// `drafts`, those of the posts expected to be drafts, which the intake keeps off the site.
export function shortfalls(report, names = new Map(), { waiting = [], passed = [], drafts = [] } = {}) {
  const file = (path) => (names.has(path) ? `${names.get(path)} (${path})` : path);
  const waits = (post) => post.state === 'waiting' && waiting.some((one) => one.file === post.file && new Date(one.at).valueOf() === new Date(post.at).valueOf());
  const drafted = (post) => post.state === 'off' && post.status === 'draft' && drafts.includes(post.file);
  const expected = (item) => passed.includes(item.file) && scheduledPassed().test(item.message);
  return [
    ...report.refusals.map((item) => `refused: ${file(item.file)}: ${item.message}`),
    ...report.warnings.filter((item) => !expected(item)).map((item) => `warning: ${file(item.file)}: ${item.message}`),
    ...passed.filter((path) => !report.warnings.some((item) => item.file === path && expected(item))).map((path) => `no warning: ${file(path)} is scheduled for a moment that had passed, which the intake did not say`),
    ...report.posts.filter((post) => post.state !== 'live' && !waits(post) && !drafted(post)).map((post) => `not live: ${file(post.file)}, "${post.title}", is ${post.state}${post.at ? ` until ${post.at}` : ''}`),
    ...waiting.filter((one) => !report.posts.some((post) => post.file === one.file && waits(post))).map((one) => `not waiting: ${file(one.file)} is not scheduled for ${one.at}`),
    ...drafts.filter((path) => !report.posts.some((post) => post.file === path && drafted(post))).map((path) => `not a draft: ${file(path)} is not kept off the site as a draft`),
  ];
}

// A post's content file as demo content holds a draft (the core's content-format.md, demo content): `status: draft`
// after its title, and no `date` or `modified`, since it has not been published.
export function asDraft(text) {
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
  if (!match) throw new Error('a content file without frontmatter cannot be made a draft');
  const lines = match[1].split('\n').filter((line) => !/^(date|modified|status): /.test(line));
  const title = lines.findIndex((line) => line.startsWith('title: '));
  if (title === -1) throw new Error('a content file without a title cannot be made a draft');
  lines.splice(title + 1, 0, 'status: draft');
  return `---\n${lines.join('\n')}\n---\n${match[2]}`;
}

// Whether a content file of demo content says it is a draft, as the core reads it (isDraft() in its
// src/demo-content.js): `status: draft` in its frontmatter.
export const isDraftFile = (text) => /^status: "?draft"?$/m.test(/^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] ?? '');

// The core's warning that a scheduled post's moment had passed when the site first read it, as a pattern of its words
// in the site's language, English (the core's src/catalogues/en.json, warning.scheduled-passed), any moment in it, as
// the reason the report's message ends with, after the post and its field.
function scheduledPassed() {
  const words = JSON.parse(readFileSync(join(CORE, 'src/catalogues/en.json'), 'utf8'))['warning.scheduled-passed'];
  if (typeof words !== 'string') throw new Error('the core has no warning.scheduled-passed, the warning a scheduled post whose moment had passed gives');
  return new RegExp(`(^|: )${words.split('{moment}').map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.+')}$`);
}

// How many posts of each type an intake made live, as `12 articles, 3 jobs`.
export function countsOf(report) {
  const counts = new Map();
  for (const post of report.posts) if (post.state === 'live') counts.set(post.type, (counts.get(post.type) ?? 0) + 1);
  return [...counts].map(([type, count]) => `${count} ${type}`).join(', ');
}
