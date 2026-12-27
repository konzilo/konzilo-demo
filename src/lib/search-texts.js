// The search page's and the search box's words in a language, as design/content/system/search.md gives them for the
// main language and design/content/<tag>/system/search.md for each other, so that the files stay the one place they
// are written: each row of a file's table "The words" names one of the core's texts, `site.search.<name>`, and gives
// the site's own. A row marked "(The core's own text.)" is left to the core.
// The core refuses a name it has not got; this refuses a file it cannot read.

import { readFileSync } from 'node:fs';

const DESCRIPTION = new URL('../../site-description.json', import.meta.url);
const CORES_OWN = ' (The core\'s own text.)';

// The file at `path` of a language's folder in design/content/, by its locale (`sv_SE`): the main language's at the root.
export function fileOf(locale, path) {
  const { languages } = JSON.parse(readFileSync(DESCRIPTION, 'utf8'));
  if (!languages?.includes(locale)) throw new Error(`site-description.json declares no language ${locale}`);
  const folder = locale === languages[0] ? '' : `${locale.replace('_', '-')}/`;
  return new URL(`../../design/content/${folder}${path}`, import.meta.url);
}

/**
 * @param {string} locale The language's locale, as the site description declares it: `en_GB`.
 */
export function searchTexts(locale) {
  const file = fileOf(locale, 'system/search.md');
  const texts = {};
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const row = /^\| `site\.search\.([A-Za-z]+)` \| (.+) \|$/.exec(line);
    if (!row) continue;
    const [, name, text] = row;
    if (Object.hasOwn(texts, name)) throw new Error(`${file.pathname} gives site.search.${name} twice`);
    if (!text.endsWith(CORES_OWN)) texts[name] = text;
  }
  if (Object.keys(texts).length === 0) throw new Error(`${file.pathname} gives no search texts in its table of words`);
  return texts;
}
