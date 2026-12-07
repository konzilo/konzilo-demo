import { defineConfig } from 'astro/config';
import konzilo from '@kntnt/konzilo/astro';
import { DESIGN_DIRECTIVES, DESIGN_PRESENTATIONS, fromDesign } from '@kntnt/konzilo-design/konzilo';
import { readFileSync } from 'node:fs';
import { searchTexts } from './src/lib/search-texts.js';

// The site's languages, as site-description.json declares them, the main language first.
const { languages } = JSON.parse(readFileSync(new URL('./site-description.json', import.meta.url), 'utf8'));

// Every page is built for the site's public host, which the build's environment names. A local copy answers at
// Astro's dev server.
process.env.KONZILO_ORIGIN ??= 'http://localhost:4321';

export default defineConfig({
  integrations: [konzilo({
    // The design, used where it is (Konzilo Design's docs/spec/konzilo.md): the body styles it generates, with
    // the typefaces in design/fonts/, and the colours the core takes as the site's theme. Its logos are in
    // public/logos/, which `npm run logos` writes from the design file before every build.
    ...await fromDesign('./design/site.design.json'),
    // The design's components for its directives, and the site's own form, which wraps the core's.
    directives: { ...DESIGN_DIRECTIVES, form: './src/components/Form.astro' },
    // The design's presentations of a post list, `cards`, `featured`, `filtered` and `rows`, and the site's own,
    // `offices`, which the contact page lists its offices by.
    presentations: { ...DESIGN_PRESENTATIONS, offices: './src/components/OfficeCards.astro' },
    searchPage: './src/components/SearchPage.astro',
    termPage: './src/components/TermPage.astro',
    // The search page's and the search box's words in each language, from design/content/system/search.md and each
    // other language's translation of it.
    texts: Object.fromEntries(languages.map((locale) => [locale, { search: searchTexts(locale) }])),
  })],
  // Code blocks take their colours from the custom properties konzilo.css gives them.
  markdown: {
    shikiConfig: { theme: 'css-variables' },
  },
  // The dev server shows the pages as the public site does. Astro's dev toolbar would sit over them at the foot
  // of the window, where the consent banner is.
  devToolbar: { enabled: false },
});
