// A site's demo content read as the core's seed reads it (compose/seed/seed.js in the core): its folder by the core's
// demoContentOf(), the site description, and the source files by the core's demoSource(), stopping where the seed says
// it reads a mark of a publishing set as none. `konzilo run check:seed` reads it so in Konzilo's copy of the site, and
// the image's preparation (image/runtime/prepare.mjs) in the image, before the seed runs, so that the two cannot read
// it apart. It takes nothing from the site's node_modules/, which the image has not.

import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// The source files the seed writes from the demo content of `site`, each { path, content }; `core`, the folder of the
// core whose modules read it, and `now`, the moment of seeding, after which a post's date makes it scheduled. It
// throws where the seed says it reads a mark of a publishing set as none, its words each line the seed says, naming
// the post and its mark.
export async function readAsSeeded({ core, site, now }) {
  const module = (path) => import(pathToFileURL(join(core, path)).href);
  const [{ readSiteDescription }, { demoContentOf }, { demoSource }] = await Promise.all([
    module('src/site-description.js'), module('src/demo-content.js'), module('src/demo-source.js'),
  ]);
  const description = readSiteDescription(join(site, 'site-description.json'));
  const demo = demoContentOf(site);
  const said = [];
  const files = demoSource(description, demo, { now, warn: (line) => said.push(line) });
  if (said.length > 0) throw new Error(`the seed reads a mark of a publishing set in ${demo} as none:\n  ${said.join('\n  ')}`);
  return files;
}
