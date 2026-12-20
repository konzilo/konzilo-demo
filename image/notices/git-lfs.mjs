#!/usr/bin/env node
// When the image is built, in the Dockerfile's stage `git-lfs-modules`: what the notices need of Git LFS, which the
// image copies from the core's builder image. Its version and the Go modules it is built from come from the build
// information the program holds (buildInfoIn() of caddy-modules.mjs), since the program is the target's and may not
// run here; each module's licence and notice files from the Go module proxy, as Caddy's. The core builds Git LFS as
// what a module of the build's own requires, so Git LFS is itself among those modules, with its own licence. The
// build stops when any of it cannot be read.
//
//   node git-lfs.mjs <git-lfs program> <folder to write>
//
// It writes <out>/git-lfs.json ({ version, tag, go }), <out>/build-info.txt and <out>/modules/, as caddy-modules.mjs
// writes Caddy's.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { buildInfoIn, modulesOf, writeModules } from './caddy-modules.mjs';

const MODULE = 'github.com/git-lfs/git-lfs/v3';

// Git LFS's version as its build information names it, the main module's in its makers' build or a module's
// required in the core's, and the tag it stands for, without what follows a `+`.
export function versionOf(info) {
  const version = new RegExp(`^(?:mod|dep)\\s+${MODULE.replaceAll('.', '\\.')}\\s+(v\\S+)`, 'm').exec(info)?.[1];
  if (!version) throw new Error('git-lfs: its build information names no version of github.com/git-lfs/git-lfs');
  return { version, tag: version.split('+')[0] };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [program, out] = process.argv.slice(2);
  const { go, info } = buildInfoIn(readFileSync(program));
  const { version, tag } = versionOf(info);
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'build-info.txt'), `${go}\n${info.trimEnd()}\n`);
  const listed = await writeModules(modulesOf(info), join(out, 'modules'));
  if (!listed.some((one) => one.module === MODULE && one.texts.length > 0)) throw new Error(`git-lfs: its build information names no ${MODULE} with a licence among its modules`);
  writeFileSync(join(out, 'git-lfs.json'), `${JSON.stringify({ version, tag, go }, null, 2)}\n`);
  const without = listed.filter((one) => one.texts.length === 0);
  console.log(`git-lfs: ${version}, built with ${go}, ${listed.length} Go modules${without.length > 0 ? `; modules with no licence file at their root: ${without.map((one) => `${one.module}@${one.version}`).join(', ')}` : ''}`);
}
