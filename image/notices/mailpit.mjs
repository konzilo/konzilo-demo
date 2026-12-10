#!/usr/bin/env node
// When the image is built, in the Dockerfile's stage `mailpit-modules`: what the notices need of Mailpit, the local
// mailbox, gathered from its program and from its source at the tag of its version. Its version and the Go modules it
// is built from come from the build information the program holds (buildInfoIn() of caddy-modules.mjs), since the
// program is the target's and may not run here; each module's licence and notice files from the Go module proxy, as
// Caddy's; and Mailpit's own licence and the JavaScript packages its page bundles, by its package-lock.json, each with
// the license it declares, from its repository at that tag. The build stops when any of it cannot be read.
//
//   node mailpit.mjs <mailpit program> <folder to write>
//
// It writes <out>/mailpit.json ({ version, tag, go }), <out>/build-info.txt, <out>/LICENSE, <out>/ui-packages.json
// and <out>/modules/, as caddy-modules.mjs writes Caddy's.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { buildInfoIn, modulesOf, writeModules } from './caddy-modules.mjs';

export const REPOSITORY = 'https://github.com/axllent/mailpit';

// Mailpit's version as its build information names its main module, such as `v1.34.1+dirty`, and the tag it stands
// for, without what follows a `+`.
export function versionOf(info) {
  const version = /^mod\s+github\.com\/axllent\/mailpit\s+(\S+)/m.exec(info)?.[1];
  if (!version) throw new Error('mailpit: its build information names no version of github.com/axllent/mailpit');
  return { version, tag: version.split('+')[0] };
}

// The packages a package-lock.json installs for use, not for development, each with its version and the license it
// declares, sorted by name.
export function packagesOf(lock) {
  return Object.entries(lock.packages ?? {})
    .filter(([path, one]) => path !== '' && !one.dev && !one.devOptional)
    .map(([path, one]) => ({ name: one.name ?? path.replace(/^.*node_modules\//, ''), version: one.version, license: one.license ?? null }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
}

async function fetched(url) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const answer = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (!answer.ok) throw new Error(`${answer.status}`);
      return await answer.text();
    } catch (error) {
      if (attempt === 3) throw new Error(`mailpit: could not fetch ${url}: ${error.message}`);
      await new Promise((resolve) => setTimeout(resolve, 2000 * attempt));
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [program, out] = process.argv.slice(2);
  const { go, info } = buildInfoIn(readFileSync(program));
  const { version, tag } = versionOf(info);
  mkdirSync(out, { recursive: true });
  const raw = (file) => fetched(`https://raw.githubusercontent.com/axllent/mailpit/${tag}/${file}`);
  writeFileSync(join(out, 'LICENSE'), await raw('LICENSE'));
  const packages = packagesOf(JSON.parse(await raw('package-lock.json')));
  if (packages.length === 0) throw new Error(`mailpit: its package-lock.json at ${tag} installs no package for use`);
  writeFileSync(join(out, 'ui-packages.json'), `${JSON.stringify(packages, null, 2)}\n`);
  writeFileSync(join(out, 'build-info.txt'), `${go}\n${info.trimEnd()}\n`);
  const listed = await writeModules(modulesOf(info), join(out, 'modules'));
  writeFileSync(join(out, 'mailpit.json'), `${JSON.stringify({ version, tag, go }, null, 2)}\n`);
  const without = listed.filter((one) => one.texts.length === 0);
  console.log(`mailpit: ${version}, built with ${go}, ${listed.length} Go modules, ${packages.length} JavaScript packages${without.length > 0 ? `; modules with no licence file at their root: ${without.map((one) => `${one.module}@${one.version}`).join(', ')}` : ''}`);
}
