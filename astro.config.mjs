import { defineConfig } from 'astro/config';
import konzilo from '@konzilo/core/astro';
import { readFileSync } from 'node:fs';
import { siteTexts } from './src/lib/texts.js';

// The site's languages, as site-description.json declares them, the main language first.
const { languages } = JSON.parse(readFileSync(new URL('./site-description.json', import.meta.url), 'utf8'));

// Every page is built for the site's public host, which the build's environment names. A local copy answers at
// Astro's dev server.
process.env.KONZILO_ORIGIN ??= 'http://localhost:4321';

export default defineConfig({
  // Konzilo draws the site in its design, with its own components. What is the site's own beside them: the presentation
  // `offices`, which the contact page lists its offices by, its styles, the search page and the terms' pages, and the
  // words it has in place of Konzilo's in each language, from design/content/.
  integrations: [konzilo({
    presentations: { offices: './src/components/OfficeCards.astro' },
    bodyStyles: ['./src/styles/offices.css'],
    searchPage: './src/components/SearchPage.astro',
    termPage: './src/components/TermPage.astro',
    texts: Object.fromEntries(languages.map((locale) => [locale, siteTexts(locale)])),
  })],
  // Code blocks take their colours from the design.
  markdown: {
    shikiConfig: { theme: 'css-variables' },
  },
  // The dev server shows the pages as the public site does. Astro's dev toolbar would sit over them at the foot
  // of the window, where the consent banner is.
  devToolbar: { enabled: false },
});
