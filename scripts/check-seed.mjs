#!/usr/bin/env node
// Simulates what Compose's seed does with demo-content/, and takes the result through the core's intake again,
// since that is what the editor will hold: the seed turns the published demo content back into source files
// with the core's demoSource() (compose/seed/seed.js in the core) and commits them to the source repository,
// whose every build runs the intake on them. It stops at any refusal or warning, at any post that is not live but a
// scheduled one or a draft, and at any content file that comes out otherwise than demo-content/ holds it, but for the hash in each
// master's name: the seed takes each master as an original, which the intake encodes again under a hash of its own. A
// post of demo-content/ dated after the moment of seeding must come out of the seed scheduled for its date, and wait
// for it in the intake, with no file and no master of its own yet. A coming version of demo-content/ must come out of
// the seed as one, naming its post by the ID of the post's source file, a draft or scheduled for its span after the
// seeding, and the intake must keep the draft off and the scheduled one waiting for that moment, its post live as
// demo-content/ holds it.
//
//   konzilo run check:seed
//
// It makes demo-content/ first where anything it is made from has changed (scripts/demo-content.mjs).

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { filesIn } from './lib/files.mjs';
import { CORE, countsOf, DEMO_MOMENT, isDraftFile, ROOT, runIntake, shortfalls } from './lib/intake.mjs';
import { readAsSeeded } from './lib/seed-reading.mjs';

const DEMO = join(ROOT, 'demo-content');
const WORK = join(ROOT, 'node_modules/.cache/konzilo-demo/seed');

const fail = (message) => {
  console.error(`check:seed: ${message}`);
  process.exit(1);
};

const made = spawnSync(process.execPath, ['scripts/demo-content.mjs'], { cwd: ROOT, encoding: 'utf8' });
if (made.status !== 0) fail(`scripts/demo-content.mjs failed:\n${made.stdout}${made.stderr}`);
if (!existsSync(DEMO)) fail(`there is no demo-content/ to seed from:\n${made.stdout}`);

// The seed's source files, as compose/seed/seed.js writes them to the source repository, read as the image's
// preparation reads them before its seed (scripts/lib/seed-reading.mjs): it stops at each mark of a publishing set
// the seed reads as none.
const source = join(WORK, 'source');
const content = join(WORK, 'content');
rmSync(WORK, { recursive: true, force: true });
const files = await readAsSeeded({ core: CORE, site: ROOT, now: new Date(DEMO_MOMENT) }).catch((error) => fail(error.message));
// Each publishing set of demo-content/, a post's `publishedWith`, as the seed's publishing-sets.json, each member by
// the ID of its source file.
const marks = filesIn(DEMO).filter((path) => path.endsWith('.md')).flatMap((path) => {
  const listed = /^publishedWith: (.+)$/m.exec(/^---\n([\s\S]*?)\n---\n/.exec(readFileSync(join(DEMO, path), 'utf8'))?.[1] ?? '')?.[1];
  return listed ? [[path, ...JSON.parse(listed)].length] : [];
});
const setsFile = files.find(({ path }) => path === 'publishing-sets.json');
const seededSets = setsFile ? JSON.parse(setsFile.content).sets : [];
if (JSON.stringify(seededSets.map((set) => set.members.length)) !== JSON.stringify(marks)) fail(`demo-content/ says publishing sets of ${JSON.stringify(marks)} posts, and the seed wrote sets of ${JSON.stringify(seededSets.map((set) => set.members.length))}`);
for (const { path, content: contents } of files) {
  mkdirSync(dirname(join(source, path)), { recursive: true });
  writeFileSync(join(source, path), contents);
}

// Each post of demo-content/ dated after the moment of seeding, by its content file, and its source file, which the
// seed must make scheduled for that date.
const dateOf = (text) => /^date: (\S+)$/m.exec(text)?.[1];
const ahead = filesIn(DEMO).filter((path) => path.endsWith('.md') && new Date(dateOf(readFileSync(join(DEMO, path), 'utf8')) ?? 0) > new Date(DEMO_MOMENT));
const seededAhead = files.filter(({ path, content: contents }) => path.endsWith('.md') && typeof contents === 'string' && new Date(dateOf(contents) ?? 0) > new Date(DEMO_MOMENT));
const notScheduled = seededAhead.filter(({ content: contents }) => !/^status: "?scheduled"?$/m.test(contents));
if (seededAhead.length !== ahead.length) fail(`demo-content/ holds ${ahead.length} posts dated after ${DEMO_MOMENT}, and the seed made ${seededAhead.length} source files dated so`);
if (notScheduled.length > 0) fail(`the seed did not make these posts scheduled: ${notScheduled.map(({ path }) => path).join(', ')}`);

// A coming version, in demo-content/ and in the source alike, is a file in the folder beside its post's collection,
// `pages-coming/` beside `pages/`, which the core names so (its src/format/coming-version.js).
const coming = (path) => path.split('/')[0].endsWith('-coming');

// Each draft of demo-content/, by its content file, and its source file, which the seed must make a draft.
const drafts = filesIn(DEMO).filter((path) => path.endsWith('.md') && !coming(path) && isDraftFile(readFileSync(join(DEMO, path), 'utf8')));
const seededDrafts = files.filter(({ path, content: contents }) => path.endsWith('.md') && !coming(path) && typeof contents === 'string' && isDraftFile(contents));
if (seededDrafts.length !== drafts.length) fail(`demo-content/ holds ${drafts.length} drafts, and the seed made ${seededDrafts.length} draft source files`);

// Each coming version of demo-content/, by its file, with its post's content file, `versionOf`, and what it says it is:
// a draft, or scheduled for its span of time after the seeding, which the seed counts from the minute of
// DEMO_MOMENT here (spanOf() in the core's src/demo-source.js). The seed must make each a coming version's source file.
const spanOf = (text) => {
  const [, weeks = 0, days = 0, hours = 0, minutes = 0] = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(text) ?? fail(`a coming version's moment, ${text}, is no span of time`);
  return (((Number(weeks) * 7 + Number(days)) * 24 + Number(hours)) * 60 + Number(minutes)) * 60_000;
};
const titleOf = (text) => JSON.parse(/^title: (.+)$/m.exec(text)?.[1] ?? 'null');
const versions = filesIn(DEMO).filter(coming).map((path) => {
  const text = readFileSync(join(DEMO, path), 'utf8');
  const head = /^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] ?? '';
  const of = /^versionOf: (\S+)$/m.exec(head)?.[1] ?? fail(`demo-content/${path} names no post under versionOf`);
  if (!existsSync(join(DEMO, of))) fail(`demo-content/${path} is a coming version of ${of}, which demo-content/ has not got`);
  const span = /^moment: (\S+)$/m.exec(head)?.[1];
  const at = span ? new Date(Math.floor(new Date(DEMO_MOMENT).valueOf() / 60_000) * 60_000 + spanOf(span)).toISOString().replace(/\.\d{3}Z$/, 'Z') : null;
  return { path, folder: path.split('/').slice(0, 2).join('/'), of, ofTitle: titleOf(readFileSync(join(DEMO, of), 'utf8')), draft: isDraftFile(text), at };
});
const seededVersions = files.filter(({ path }) => coming(path));
if (seededVersions.length !== versions.length) fail(`demo-content/ holds ${versions.length} coming versions, and the seed made ${seededVersions.length} coming versions' source files`);

const started = Date.now();
const report = await runIntake({ source, content });
const seconds = ((Date.now() - started) / 1000).toFixed(1);
// Each coming version as the intake reports it, beside the posts, with the ID of its post's source file, which the
// seed named it by: in the folder of its own of the demo content's language, of its post, live with the title of the
// post's content file, a draft kept off or scheduled and waiting for its moment.
const reported = report.posts.filter((post) => post.versionOf !== undefined);
const postOf = (one) => report.posts.find((post) => post.versionOf === undefined && post.file === `${one.file.split('/')[0].slice(0, -'-coming'.length)}/${one.file.split('/')[1]}/${one.versionOf}.md`);
const seededAs = new Map();
for (const version of versions) {
  const found = reported.filter((one) => one.file.startsWith(`${version.folder}/`) && postOf(one)?.title === version.ofTitle);
  if (found.length !== 1) fail(`demo-content/${version.path}, a coming version of ${version.of}, "${version.ofTitle}", is ${found.length} coming versions of the seed's source: ${found.map((one) => one.file).join(', ')}`);
  const [one] = found;
  if (postOf(one).state !== 'live') fail(`${one.file}, the seed's coming version of "${version.ofTitle}", names ${postOf(one).file}, which is ${postOf(one).state}, not live`);
  if (version.draft ? one.status !== 'draft' : one.status !== 'scheduled' || new Date(one.at).valueOf() !== new Date(version.at).valueOf()) fail(`${one.file}, the seed's coming version of "${version.ofTitle}", is ${one.status}${one.at ? ` for ${one.at}` : ''}, not ${version.draft ? 'a draft' : `scheduled for ${version.at}`}`);
  seededAs.set(version.path, one);
}
const problems = shortfalls(report, new Map(), {
  waiting: [...seededAhead.map(({ path, content: contents }) => ({ file: path, at: dateOf(contents) })), ...versions.filter((one) => !one.draft).map((one) => ({ file: seededAs.get(one.path).file, at: one.at }))],
  drafts: [...seededDrafts.map(({ path }) => path), ...versions.filter((one) => one.draft).map((one) => seededAs.get(one.path).file)],
});
if (problems.length > 0) fail(`the intake did not take the seeded content as it is (kept in ${WORK}):\n  ${problems.join('\n  ')}`);

// Every content file as demo-content/ holds it, a master's hash aside; and as many masters.
const masked = (text) => text.replace(/-[0-9a-f]{10}\.(webp|svg)/g, '-<hash>.$1');
const texts = (folder) => new Map(filesIn(folder).filter((path) => !path.startsWith('media/') && path !== '.post-ids.json').map((path) => [path, masked(readFileSync(join(folder, path), 'utf8'))]));
const [before, after] = [texts(DEMO), texts(content)];
// A scheduled post's file, and the masters it alone names, stay out until its moment; a draft's for as long as it is
// one; and a coming version's, which the intake writes as its post's file once it has gone out. A master is named by
// its original, one for every post that shows it, so one that a live post or a setting names too comes back with that.
const waiting = new Set([...ahead, ...drafts, ...versions.map((one) => one.path)]);
const mastersNamedBy = (paths) => new Set(paths.flatMap((path) => [...readFileSync(join(DEMO, path), 'utf8').matchAll(/media\/([^)\s"'\\]+)/g)].map(([, name]) => `media/${name}`)));
const liveMasters = mastersNamedBy(filesIn(DEMO).filter((path) => !path.startsWith('media/') && !waiting.has(path)));
const theirMasters = new Set([...mastersNamedBy([...waiting])].filter((path) => !liveMasters.has(path)));
const early = ahead.filter((path) => after.has(path));
if (early.length > 0) fail(`the intake wrote these scheduled posts' files before their moments: ${early.join(', ')}`);
const versionsWritten = versions.filter((one) => after.has(one.path));
if (versionsWritten.length > 0) fail(`the intake wrote these coming versions' files: ${versionsWritten.map((one) => one.path).join(', ')}`);
const draftsWritten = drafts.filter((path) => after.has(path));
if (draftsWritten.length > 0) fail(`the intake wrote these drafts' files: ${draftsWritten.join(', ')}`);
const differ = [...new Set([...before.keys(), ...after.keys()])].sort().filter((path) => !waiting.has(path) && before.get(path) !== after.get(path));
const masters = (folder) => filesIn(folder).filter((path) => path.startsWith('media/'));
const [mastersBefore, mastersAfter] = [masters(DEMO).filter((path) => !theirMasters.has(path)), masters(content)];
if (differ.length > 0) fail(`these content files come back otherwise than demo-content/ holds them (kept in ${WORK}):\n  ${differ.map((path) => `${path}${!before.has(path) ? ', only after' : !after.has(path) ? ', only before' : ''}`).join('\n  ')}`);
if (mastersAfter.length !== mastersBefore.length) fail(`${mastersBefore.length} masters of live posts went in and ${mastersAfter.length} came back`);
const sameNames = mastersAfter.filter((path) => mastersBefore.includes(path)).length;

rmSync(WORK, { recursive: true, force: true });
const live = report.posts.filter((post) => post.state === 'live').length;
console.log(`check:seed: ${files.length} source files seeded from demo-content/; the intake made ${live} posts live (${countsOf(report)})${ahead.length > 0 ? `, kept ${ahead.length} scheduled (${seededAhead.map(({ content: contents }) => dateOf(contents)).join(', ')})` : ''}${drafts.length > 0 ? ` and ${drafts.length} a draft (${drafts.join(', ')})` : ''} in ${seconds} s, with 0 refusals and 0 warnings`);
if (marks.length > 0) console.log(`check:seed: the seed wrote ${marks.length} publishing set${marks.length === 1 ? '' : 's'} of ${marks.join(', ')} posts, as demo-content/ says ${marks.length === 1 ? 'it' : 'them'}`);
if (versions.length > 0) console.log(`check:seed: the seed made ${versions.length} coming versions, each of its post by the ID of the post's source file, which the intake kept off, as a draft, or waiting for its moment: ${versions.map((one) => `${seededAs.get(one.path).file}, ${one.path}, of "${one.ofTitle}" (${seededAs.get(one.path).versionOf}), ${one.draft ? 'a draft' : `scheduled for ${one.at}`}`).join('; ')}`);
console.log(`check:seed: all ${before.size - ahead.length - drafts.length - versions.length} content files of live posts come back as demo-content/ holds them, but for the hashes in the masters' names; ${mastersAfter.length} masters, ${sameNames} under the same name; ${ahead.length > 0 ? `${ahead.join(', ')} waits for its moment` : 'no post waits'}${drafts.length > 0 ? `, ${drafts.join(', ')} stays a draft` : ''}${versions.length > 0 ? `, ${versions.map((one) => one.path).join(', ')} waits to go out in its post's place` : ''}, with ${theirMasters.size} master${theirMasters.size === 1 ? '' : 's'} of ${ahead.length + drafts.length + versions.length === 1 ? 'its' : 'their'} own`);
