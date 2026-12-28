#!/usr/bin/env node
// What stands for Forgejo's environment-to-ini in the image's stage `prepare`, by that name on the PATH, since Forgejo's
// own does not run on Debian (app-ini.mjs): the core's compose/forgejo/init.sh, which the preparation runs as Compose's
// `forgejo-init` does, puts a new site's key in Forgejo's settings by it. It puts each FORGEJO__section__KEY variable of
// its environment in the app.ini it is given, and leaves the rest of it as it is.
//
//   environment-to-ini --config <app.ini>

import { readFileSync, writeFileSync } from 'node:fs';

import { settingOf, withSettings } from './app-ini.mjs';

const [option, file, ...more] = process.argv.slice(2);
if (option !== '--config' || !file || more.length > 0) {
  console.error(`environment-to-ini: asked with ${JSON.stringify(process.argv.slice(2))}, and the image's own takes --config <app.ini> alone`);
  process.exit(2);
}
const settings = Object.entries(process.env).filter(([name]) => name.startsWith('FORGEJO__')).map(([name, value]) => settingOf(name, value));
writeFileSync(file, withSettings(readFileSync(file, 'utf8'), settings));
