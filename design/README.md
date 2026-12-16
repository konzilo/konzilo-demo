# The design

What the demo site shows, who the fictional company is, and which pages are designed. Everything made in the design phase follows this file.

## Folders

| Folder | Holds |
|---|---|
| `site.design.json` | The design file, made with Konzilo Design |
| `logo/` | Ampfield's logos, and the logos of its fictional customers |
| `fonts/` | The typefaces the design uses, as `konzilo-design fonts` copies them |
| `export/` | What Konzilo Design exports from the design file: the export for agents (`design-md/` and its ZIP), the presentation's ZIP, and four pictures of the design in `preview/`. `design-md`, `design-presentation` and `fonts` run only from Konzilo Design's repository (`~/Projects/konzilo-design/bin/`), not from the package |
| `content/` | The text of every page, in Konzilo's Markdown |
| `images/` | The pictures, with `credits.json` |

## The company

**Ampfield Energy AB** ("Ampfield") designs, builds, finances and operates on-site energy systems for industrial and commercial properties. It is fictional.

- **Offer:** rooftop solar, battery storage, fleet charging, and the energy management software Ampfield Pilot. A customer buys a system outright, or pays nothing up front and buys the power at a fixed price under a power purchase agreement, in which Ampfield owns and runs the system.
- **Buyers:** operations, property and finance managers of manufacturers, logistics companies and owners of retail and commercial property.
- **Founded:** 2014, in Gothenburg. **Offices:** Gothenburg (head office), Malmö, Rotterdam and Leeds. **Works in:** Sweden, Denmark, the Netherlands and the United Kingdom.
- **Figures:** 140 employees, 610 sites, 420 MWp of solar, 95 MWh of storage, 3,800 charge points.
- **Slogan:** On-site energy for industry.
- **Head office:** Fältverksgatan 6, 417 64 Gothenburg, Sweden, a street that does not exist. **Registration number:** 559214-3871, which fails the checksum of a real one. **VAT number:** SE559214387101.
- **Addresses:** e-mail at `ampfield.example`; telephone numbers only from series reserved for fiction (Sweden: 031-390 06 00 to 99); street names that do not exist in their towns.
- **Rules of thumb** every page and article keeps to:
  - A solar system bought outright pays for itself in 6 to 9 years where at least 80% of its output is used on site: 7 to 9 in Sweden and Denmark, 6 to 8 in the Netherlands and the United Kingdom, 6 to 8 for a 1 MWp roof.
  - An east–west roof gives 850 to 910 kWh a year for each kWp in the four countries (Ampfield's model, Gothenburg 870, Malmö 910, Rotterdam 900, Leeds 850); 850 to 1,000 holds for rooftop solar of every kind, south-facing rows giving about a tenth more per panel.
  - An east–west system takes about 6,500 to 7,000 m² of roof for each MWp: 10,000 m² holds about 1.5 MWp, 30,000 m² about 4.5 MWp.
  - Ampfield Pilot steers batteries, chargers and heat pumps, and since its update of 3 November 2026 the loads a customer marks as flexible: cold stores, air compressors and water heaters.
  - A battery bought for peak shaving pays for itself in 6 to 9 years on grid fees alone, 5 to 7 with income from the grid. Kessel Packaging's is the exception: bought to avoid a larger connection, it pays back in about 14 years on its fees, and in about 5 counted against the connection it replaced.

### People

| Name | Role | Writes articles |
|---|---|---|
| Ingrid Sandell | Chief Executive Officer | |
| Mattias Lönn | Chief Technology Officer | |
| Priya Raman | Head of Engineering and Delivery | yes |
| Elias Forsberg | Head of Energy Services | yes |
| Sofia Marklund | Chief Financial Officer | |
| Daniel Okafor | Head of People and Safety | |
| Joost van der Heiden | Country Manager, Netherlands | |
| Hannah Whitcombe | Country Manager, United Kingdom | yes |
| Lena Bergqvist | Energy Market Analyst | yes |

### Customers

Every page that names a customer keeps to these facts.

| Name | Business | What Ampfield built | Result | Speaks for it |
|---|---|---|---|---|
| Norrvik Logistics | Third-party logistics; six distribution centres in Sweden, the largest in Jönköping | 9.4 MWp of rooftop solar and 212 depot charge points for vans and trucks | Solar covers 38 % of its yearly electricity | Karin Öberg, Head of Property |
| Brantevik Foods | Food producer with cold stores; two sites in Skåne | 3.1 MWp of rooftop solar and a 4 MWh battery | Peak demand cut by 27 %; the cold stores pre-cool on solar power | Nils Thulin, Operations Director |
| Lindhagen Furniture | Furniture factory in Värnamo | 2.2 MWp of rooftop solar under a 15-year power purchase agreement | 31 % of its electricity, with nothing paid up front | Maria Lindhagen, Chief Executive |
| Westerport Retail Parks | Eleven retail parks in the north of England | 6.8 MWp of rooftop solar and 340 charge points for visitors | Solar covers the parks' landlord supply in daytime | James Holroyd, Head of Sustainability |
| Kessel Packaging | Packaging plant in Dordrecht | A 5 MWh battery for peak shaving | Grid fees cut by 22 %, and a larger grid connection avoided | Marieke de Wit, Plant Manager |

Four have a case study: Norrvik Logistics, Brantevik Foods, Lindhagen Furniture and Westerport Retail Parks. Kessel Packaging's is dated 15 December 2027, and is published together with the news article that announces it.

## The brand

- **Colours:** a deep green as the primary colour, and a warm amber as the secondary. The design file holds the exact values.
- **Type:** Konzilo Design's own choice for a new design, Mona Sans with Mona Sans Mono.
- **Everything else:** Konzilo Design's defaults, unless a default plainly fails this site, with these exceptions: the header without its link menu, at the window's edge, sliding away and translucent; the footer at the window's edge, revealed by the page, which casts its shadow on it, and the text of its right column set at the column's end; the rule across the tabs above them; shadows; corners of 3 px; and the first heading and the display style light and a little narrow, as display type.
- **Voice:** plain and concrete, written by engineers for people who run buildings and budgets. British English. Figures over adjectives. No hype.

## The site

Two languages: British English, the main language, and Swedish, each under its prefix, `/en/` and `/sv/` (`languages.md`). `/` leads to `/en/` with a `301`, and each English page's address without its prefix leads to it. Each page and post is in both languages, the other's `hreflang` alternate, `x-default` the English. An industry's, a case study's, an article's and a vacancy's Swedish slug is its own, `{slug}` in both columns.

The last column says which pages the design phase drew as mockups. The built site is the reference for the design.

| British English | Swedish | Page | Type | Designed |
|---|---|---|---|---|
| `/en/` | `/sv/` | Home | page | yes, and at phone width |
| `/en/solutions/` | `/sv/losningar/` | Solutions | page | yes |
| `/en/solutions/rooftop-solar/` | `/sv/losningar/solceller-pa-tak/` | Rooftop solar | page | yes, and at phone width |
| `/en/solutions/battery-storage/` | `/sv/losningar/batterilager/` | Battery storage | page | as Rooftop solar |
| `/en/solutions/fleet-charging/` | `/sv/losningar/laddning-for-fordonsflottor/` | Fleet charging | page | as Rooftop solar |
| `/en/solutions/ampfield-pilot/` | `/sv/losningar/ampfield-pilot/` | Ampfield Pilot | page | as Rooftop solar |
| `/en/industries/` | `/sv/branscher/` | Industries | page | as Solutions |
| `/en/industries/{slug}/` | `/sv/branscher/{slug}/` | An industry, three of them: Logistics and warehousing at `logistics` and `logistik`, Manufacturing at `manufacturing` and `tillverkning`, and Retail and commercial property at `retail` and `handel` | the site's own type `industry` | yes, Logistics and warehousing |
| `/en/customers/` | `/sv/kunder/` | Customers, the list of all case studies, reached from the industry pages and the case studies' trails; not in the menu | page with a post list | yes |
| `/en/customers/{slug}/` | `/sv/kunder/{slug}/` | A case study, five of them: Kessel Packaging's dated 15 December 2027 and so scheduled, in a publishing set with the article that announces it | the site's own type `case-study` | yes, Norrvik Logistics |
| `/en/insights/` | `/sv/insikter/` | Insights | page with a post list | yes |
| `/en/insights/{slug}/` | `/sv/insikter/{slug}/` | An article, twenty-three of them: one dated 1 December 2027 and so scheduled, which the site leaves out until then; one dated 15 December 2027, in a publishing set with Kessel Packaging's case study; and one a draft, which only the live preview shows | article | yes, one, and at phone width |
| `/en/insights/category/{slug}/` | `/sv/insikter/kategori/{slug}/` | A category | term page | yes, one |
| `/en/insights/topic/{slug}/` | `/sv/insikter/amne/{slug}/` | A topic | term page | as a category |
| `/en/insights/author/{slug}/` | `/sv/insikter/skribent/{slug}/` | An author | term page | yes, one |
| `/en/about/` | `/sv/om-oss/` | About us | page | yes |
| `/en/about/team/` | `/sv/om-oss/team/` | Team | page | yes |
| `/en/about/careers/` | `/sv/om-oss/karriar/` | Careers | page with a post list | yes |
| `/en/about/careers/{slug}/` | `/sv/om-oss/karriar/{slug}/` | A vacancy, three of them, each at the office it chooses, and a job posting to search engines | the site's own type `job` | yes, one |
| `/en/contact/` | `/sv/kontakt/` | Contact, with the form `contact`, and the four offices, posts of the site's own type `office`, which have no page, listed as cards | page | yes, and at phone width |
| `/en/faq/` | `/sv/fragor-och-svar/` | Questions and answers | page | yes |
| `/en/privacy-policy/` | `/sv/integritetspolicy/` | Privacy policy | page | yes |
| `/en/cookie-policy/` | `/sv/cookiepolicy/` | Cookie policy | page | as Privacy policy |
| `/en/accessibility/` | `/sv/tillganglighet/` | Accessibility statement | page | as Privacy policy |
| `/en/search/` | `/sv/sok/` | Search results | the core's search page | yes |
| any other | any other below `/sv/` | Page not found | the 404 page | yes |
| `/en/go/site-assessment/` | `/sv/kampanj/platsbesok/` | Book a site assessment, with the form `assessment`; kept from search engines and the site's own search | canvas, with no header and footer | yes |

Two published pages have a coming version (Konzilo's ADR 0098), the page's next state saved beside it, which visitors do not see until it goes out and takes the page's place, in both languages, in `content/pages-coming/` and its translation in `content/sv-SE/pages-coming/`:

- **Careers** (`careers-rewritten.md`), a draft: the page being rewritten for electricians and roofers who come from another trade, with the open positions moved up, a section of its own for them, and a line of what is still to be written. A page being rewritten is the commonest coming version a site has, and Careers is the page Ampfield would rewrite as it hires: the published page already says that installers from other trades are trained in their first six months.
- **Ampfield Pilot** (`ampfield-pilot-new-prices.md`), scheduled: the same page with Pilot's new prices, from €99 per site and month to measure, where it says €95, and €199 to control too, where it says €190, from the moment the version goes out. A price list that changes from a day ahead is the natural scheduled change, and Pilot's prices stand on its page alone, so no other page says otherwise once it is out. Its moment is 52 weeks after the seeding (`P52W`), which Compose's seed counts from the minute it seeds and the image's seed from the minute the image is built, so that it lies ahead in every copy of an image for about a year, as the scheduled posts and the vacancies do.

Two addresses are no page: `/references/`, which the site no longer uses, leads to Customers by a redirect rule of the site's own (`content/redirects.json`); and `/documents/sample-site-assessment-report.pdf` is a sample site assessment report (`documents/`), which the landing page links to, and the draft article on what to have ready for a site assessment.

Also designed: the header with its menu open, with its search box open, and come back over a scrolled page, and the footer revealed at the end of a page, at desktop and phone width.

Categories: Guides, Market and policy, Company news. Topics: Solar, Storage, Charging, Financing, Grid, Reporting. Solutions, the case studies' own taxonomy, by which Customers filters them: Rooftop solar, Battery storage, Fleet charging, Ampfield Pilot. Its terms have no pages, since each solution is a page of its own under `/solutions/`.

### The menu

| Level 1 | Level 2, each with a line of description |
|---|---|
| Solutions | Rooftop solar, Battery storage, Fleet charging, Ampfield Pilot |
| Industries | Logistics and warehousing, Manufacturing, Retail and commercial property |
| Insights | Guides, Market and policy, Company news |
| About | About us, Team, Careers, Contact |

Customers is no section of its own: each industry page lists the case studies of its industry, and the case studies keep their addresses under `/customers/` and Customers as their trail's top level. The menu reaches the header's megamenu only: the header shows no link menu, only the menu button, the search and its call to action, "Book a site assessment".

### The footer

Konzilo Design's own arrangement and sample content, with Ampfield's words: the brand, the social links, one sentence about the company, the top level of the menu, the publisher's details, the legal pages, and the consent links. The publisher's details are written as Konzilo Design's `wire` writes them, from the publisher of the core's settings: the name, the organisation number, the postal address, the e-mail address, the VAT number and the trade register. Beside them stand three lines: "Registered office: Gothenburg", "Ampfield Energy is a fictional company." and "This site demonstrates Konzilo.", the word Konzilo a link to Konzilo's site, `https://www.konzilo.com/`. On a wide screen they end at the column's end, flush with the consent links under them.

The footer lies still at the window's bottom edge, under the page, which scrolls off it and casts its shadow on it; scrolled to the end, it stands where a footer at the page's end would.

## Rules the design keeps

- A section's head stands at the start edge, never centred.
- An opening without a picture keeps its height, two thirds of the window's.
- The page's shadow on the footer is gone at the page's end and returns when scrolling back up; it comes and goes at once, as the header's does.
- Ampfield Pilot's tabs are "Measure only" and "Control too", after the question "Measure only, or control too?".
- Insights keeps Latest above Earlier articles, which has Category, Topic and Search filters and shows nine articles a page, in three rows of three.
- Term pages use the same filters and page size as Insights, without the row the page itself settles; a search includes the page's own term.
- An article's meta line uses `By {authors} • Published {date} in {category}`, with the authors and category linked and topics as linked pills.
- Contact and Book a site assessment link the words "privacy policy" in their acceptance labels to the privacy policy.
- A table's title is its caption, above it. Where its figures have a source, the source is the table's note, under it, `Source: …`, never a footnote; a note on how to read them starts `Note: …`.

## Rules for every page

1. **Only what can be rendered.** A page uses only what Konzilo Design's components and its contract for Konzilo's directives (`docs/spec/directives.md` in Konzilo Design) can render, placed as an editor could place it. Where a page wants more, it takes the nearest thing that exists, and the wish goes into `gaps.md` in this folder.
2. **No nesting inside items.** Tabs, accordions and cards hold text, lists and pictures, never a form, a post list or another component.
3. **Real words.** No placeholder text. Invented facts stay within the company described above, and agree across pages.
4. **Credited pictures.** Each picture is free to use in a public demo, and recorded in `images/credits.json`.
