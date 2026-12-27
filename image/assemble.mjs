// When the image is built, in the Dockerfile's stage `assemble`: the builder's and the preview's copies of the site's
// code, which the preparation made on the build machine, made to say that they were installed on the target. The core's
// prepare-site.sh keeps two records in each copy's node_modules (its compose/builder/site-copy.js): what the copy was
// installed from, a hash that holds the Node, the platform and the processor, and what that install made among the
// code, which names the same hash. Where either says another, a start would install the copy again.
//
// The site's own packages are the same on every processor, and the core and Astro are links to the target's own
// /konzilo, so nothing else differs. The build stops where a package of the site's holds a part made for one processor.
//
//   node assemble.mjs <the hash's file, as installed-from.js printed it on the target> <a copy's folder>...

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const RECORD = 'node_modules/.konzilo-installed-from';
const NOTE = 'node_modules/.konzilo-made-by-install';

// The files in `folder` that a processor runs, as a package holds them: Node's addons and shared libraries. A link is
// not followed: it leads to the core's packages or to a file already looked at.
const native = (folder) => readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
  const path = join(folder, entry.name);
  if (entry.isDirectory()) return native(path);
  return entry.isFile() && /\.(node|so(\.\d+)*)$/.test(entry.name) ? [path] : [];
});

// Makes the copy of the site's code in `site` say that it was installed from `hash`.
export function madeFor(site, hash) {
  for (const name of [RECORD, NOTE]) if (!existsSync(join(site, name))) throw new Error(`the preparation left a copy in ${site} that holds no ${name}`);
  const note = JSON.parse(readFileSync(join(site, NOTE), 'utf8'));
  if (note.from !== readFileSync(join(site, RECORD), 'utf8').trim()) throw new Error(`in ${site}, ${NOTE} is of another install than ${RECORD}`);
  const found = native(join(site, 'node_modules')).map((path) => relative(site, path));
  if (found.length > 0) throw new Error(`the site's packages in ${site} hold parts made for one processor, which the image for another would have to install anew: ${found.join(', ')}`);
  // Written where they are, so that each stays its owner's, `node`.
  writeFileSync(join(site, RECORD), `${hash}\n`);
  writeFileSync(join(site, NOTE), JSON.stringify({ ...note, from: hash }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file, ...sites] = process.argv.slice(2);
  for (const site of sites) madeFor(site, readFileSync(file, 'utf8').trim());
}
