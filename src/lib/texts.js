// The site's own words in place of Konzilo's in a language, for `konzilo({ texts })`: the search page's and the search
// box's, from the language's system/search.md (src/lib/search-texts.js), and those its site.json gives under `texts`,
// by the names Konzilo has them, so that design/content/ stays the one place a text is written: the main language's
// design/content/site.json, each other's design/content/<tag>/site.json (design/languages.md).

import { readFileSync } from 'node:fs';
import { fileOf, searchTexts } from './search-texts.js';

/**
 * @param {string} locale The language's locale, as the site description declares it: `sv_SE`.
 */
export function siteTexts(locale) {
  return { ...JSON.parse(readFileSync(fileOf(locale, 'site.json'), 'utf8')).texts, search: searchTexts(locale) };
}
