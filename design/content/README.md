# The content

The text of every page of the demo site, in Konzilo's Markdown with Konzilo Design's directives, written so that the build phase can turn each file into a content file with little change. Everything here follows `../README.md`: its company, people, customers, pages, menu and footer.

## What is here

| Path | Holds | Written by |
|---|---|---|
| `site.json` | The site's title, slogan and description, the publisher, the header's call to action and search box, the menu with a line per second-level entry (Customers is not in it), the footer cell by cell, the forms `contact`, `assessment`, with a button text of its own, and `newsletter`, each with its confirmation, the note after the cookie declaration, `ai`, the AI visibility settings that differ from the core's defaults, the same in each language: the industries' pages in `llms-full.txt`, as the pages are, and `templates`, the words the templates show that no post holds: an article's link under Read more; a case study's heading over its facts, "More case studies" with its link, and its closing band, by the file in `bands/` that holds it; a vacancy's action to how to apply, its menu's label, "Other vacancies" with its link, and the words before its last day to apply in a list of vacancies; and a term page's newsletter band, by the file in `bands/` that holds it. An acceptance field's label writes its link to the privacy policy as Markdown, `[privacy policy](/privacy-policy/)`, as a link anywhere in `site.json` is written, without the language's prefix, which the site description's form adds | the pages' agent |
| `pages/` | Every page but the term pages and the industries, at the path of its address: `pages/index.md` is `/`, `pages/solutions/index.md` is `/solutions/`, `pages/solutions/rooftop-solar.md` is `/solutions/rooftop-solar/` | the pages' agent |
| `pages-coming/` | The coming versions of published pages, each `pages-coming/<name>.md`, a name of its own: the whole page as it is to read once the version goes out, its type, address, slug and date its page's, which it does not say, with `versionOf`, the page's file here, `"pages/about/careers.md"`, and `status: "draft"`, for a draft, or `moment`, for a scheduled one, a span of time from the seeding in whole weeks, days, hours and minutes, `"P52W"`, after its title, the same in its translation; a folder beside any other post folder, `articles-coming/` beside `articles/`, holds its posts' (`../README.md`, *The site*) | the build |
| `industries/` | The three industries' pages, posts of the site's own type `industry`, each `industries/<slug>.md` at `/industries/<slug>/`, which a case study chooses by its `industry` | the pages' agent |
| `offices/` | The four offices, posts of the site's own type `office`, with no page: each its name as its title, the line over it as its `eyebrow`, its postal address part by part, its telephone, with a note before it where calls go elsewhere, its e-mail address and its place in the list. The contact page lists them, and a vacancy chooses one by its `office`, `offices/gothenburg.md` (`editorial.md`) | the build |
| `bands/` | The bands a template places, each an insert a setting chooses: a case study's closing band and a term page's newsletter band | the build |
| `canvases/site-assessment.md` | The landing page at `/go/site-assessment/`, with no header and footer | the pages' agent |
| `system/not-found.md` | The 404 page, as the post an Admin chooses for it | the pages' agent |
| `system/search.md` | The search page's words, by the core's keys, and an example query with what it should find | the pages' agent |
| `articles/`, `case-studies/`, `jobs/`, `authors/`, `categories/`, `topics/`, `solutions/`, `editorial.md` | The articles, case studies, vacancies and their terms | the posts' agent |
| `sv-SE/` | The Swedish translation of each file above but this file, `editorial.md`, `redirects.json` and `videos.json`, at the same path, as `../languages.md` says; its `site.json` adds `words`, the Swedish words of Konzilo Design | the translators |
| `videos.json` | What the service of each video a post embeds said of it, by the video's address: its title as `name` and its thumbnail as `thumbnailUrl`, and its day as `uploadDate`, its length as `duration` and its description where the service gives them, as its oEmbed endpoint answered when asked by hand. The build hands them to the core's intake, which asks no service here, and writes them into the post's content file as `videoFacts`, from which the page marks the video up as a `VideoObject`; a video without them stops the build. Asked again when a video is added or changed | the build |
| `redirects.json` | The site's own redirect rules, as the core's `redirects.json` holds them, each `from`, `to` and `status`; a rule to a post's address leads to the post | the build |

## A file's form

Front matter, then the body.

- `type`: `page` or `canvas`.
- `address`: where a page or a canvas answers. The build makes the slug and the parent from it. An industry's page has neither `type` nor `address`: its slug is its file's name, and its Swedish file gives its own, `slug`.
- `title`: the post's title, which the hero shows as the page's H1. It is often a statement rather than the page's name.
- `breadcrumb`: the page's name in breadcrumbs, menus and the hero's eyebrow, where the title is a statement.
- `teaser`: `headline` and `text`, as a JSON object on one line, as the exact form writes it.
- `description`: the meta description, which the exact form writes as `seo.description`.
- `noindex`: `true` to keep the post from search engines and the site's own search, `seo.noindex`.
- `socialImage`: the picture a shared link shows, where it is not the post's own, `{"src":"image:<id>","alt":"…","focalPoint":{"x":…,"y":…}}`, which the exact form writes as `seo.socialImage` with its alt text and focal point.
- `publishedWith`: the files of the posts, here, that a scheduled post or a draft is published together with, a publishing set, as a JSON list: `["case-studies/kessel-packaging.md"]`.

`date` and `modified` are left to the build. The 404 page has a title alone, as `not-found.md` does.

**Pictures** are `![alt text](image:<id>)`, an id from `../images/shot-list.md` or one proposed below; the build replaces the address with the master's. **Logos** are `![name](logo:<slug>)`, a file in `../logo/`: `ampfield`, `norrvik-logistics`, `brantevik-foods`, `lindhagen-furniture`, `westerport-retail-parks` and `kessel-packaging`. Alt texts of portraits and places are written to hold for any fitting photograph; refine them once the pictures are chosen.

**Pictures not in the shot list** that the pages use:

| Id | Shows | Used on |
|---|---|---|
| `pilot-controller` | An open electrical cabinet with energy meters, a small industrial computer and network cabling on DIN rails; no readable brand | Ampfield Pilot, the section beside "What you get" |
| `icon-solar`, `icon-battery`, `icon-charging`, `icon-pilot` | One-colour line symbols, SVG on a square `viewBox`: a solar panel, a battery, a charging plug, a line chart | Solutions, Logistics, Manufacturing and Retail, each as the cards' symbols, `symbol="item"` |
| `badge-iso-9001`, `badge-iso-14001`, `badge-iso-45001` | Plain round badges of Ampfield's own making that read "ISO 9001 certified" and so on; no certification body's mark | About us, the badges of "What we hold to" |

**Documents** are PDFs in `../documents/`, each `<slug>.pdf` with its title, page count and cover in `<slug>.json` beside it, and the source it is printed from by `scripts/print-document.mjs`, `<slug>.html`; a link to `/documents/<slug>.pdf` names it.

**Links** are the addresses in `../README.md`, without the language's prefix: an English file's in English, a Swedish file's in Swedish (`../languages.md`). Anchors are a section's `anchor` or a heading's `<a id>`. Links into the other agent's posts: the author pages `/insights/author/priya-raman/`, `/insights/author/elias-forsberg/`, `/insights/author/hannah-whitcombe/` and `/insights/author/lena-bergqvist/` (Team), the category pages `/insights/category/guides/`, `/insights/category/market-and-policy/` and `/insights/category/company-news/` (menu, Insights), the case studies `/customers/norrvik-logistics/`, `/customers/brantevik-foods/`, `/customers/lindhagen-furniture/` and `/customers/westerport-retail-parks/` (the Customers page, the list on the industry page it belongs to, and the solution it belongs to), and the feed `/insights/feed/` (footer).

**Writing:** British English. Percentages as `38%`, thousands with a comma, prices in euros, `MWp`, `kWh` and `m²` after a space. The Swedish as `../languages.md` says, *How the Swedish is written*.

## Directive syntax

Konzilo Design declares its directives, with each attribute and the values it takes, in `src/directives/components.json`, which the site description takes by `componentsFrom`, and `docs/spec/directives.md` gives what each renders; the intake refuses a file that breaks them. These are the forms every file here keeps to.

**Names and forms.** Containers `hero`, `section`, `aside`, `list`, `cards`, `accordion`, `tabs`, `toc` and `choice`; leaves `eyebrow` and `small`, each with its text as a label, `::eyebrow[…]`; the leaf `breadcrumbs` with no body. The five forms (cards, accordion, tabs, toc, choice) are directives of their own (`:::cards`), not `:::list{form="…"}`.

**Attributes**, each left out at its default:

| Directive | Attributes, as written here |
|---|---|
| `hero` | `surface`: `page`, `raised`, `inverse`, `tint`, `brand` or `accent`; left out, the design's default |
| `section` | `type="cta"`, a call-to-action band; `surface`, the same values, `page` the default; `anchor`, the section's `id` |
| `aside` | `anchor` |
| `list` | `type`: `description`, `values`, `logos`, `actions` or `figures`; `markers`, as `markerAttributes` reads it (`v`, `x`, `1.`, `1./a)` and so on) |
| `cards` | `type`: `navigation` or `people`; `markers`, `1` for steps, `heading` for steps marked by their headings, such as years, and `v` for reasons or signed cards; `picture="behind"`; `symbol`: `item` or `heading` |
| `accordion` | `first`: `open` or `closed`; `expand`: `one` or `many` |
| `tabs`, `toc`, `choice` | none |

**What goes where.**

- **Hero:** `::breadcrumbs` first, a logo picture next where there is one, then `::eyebrow`, the deck as the first paragraph, the actions, `::small`, and the hero's picture last. The heading is the post's title; no `#` is written.
- **Section:** pictures first (the first is the section's picture, each further one a badge, every picture a paragraph of its own so that they do not read as a gallery), then eyebrows, the `##` heading, the deck and actions, then the body. A section with no heading has no head.
- **Items** of cards, accordion, tabs, toc and choice begin at their headings, `###` in a section with a heading and `##` in one without. What stands before the first heading is the intro: the label of navigation cards, tabs and toc, the question of a choice. Since an item begins at its heading, a card's picture and eyebrow are written **after** its heading, and the design places them first.
- **A card that is a link as a whole** has a link as its whole heading, `### [Rooftop solar](/solutions/rooftop-solar/)`, and no other link.
- **The main action** is the link in bold, `- **[Book a site assessment](/go/site-assessment/)**`: the strong around the link, not inside it.
- **A value list** item is the label, its one sub-item the value; a description list the same with the term and its descriptions. **Key figures** begin each item with its value in bold, the label after it.
- **Headings under a tab or an answer** are written one level below the item's, `####` under `###`, and the design raises them.
- **Fences** are in the exact form: a container's fence is one colon longer than the longest inside it, three where none is.
- **Rule 2 of `../README.md`** (tabs, accordions and cards hold only text, lists and pictures) is read with a `:::list` as a list, so actions in cards and choices, a value list in a tab, and a list in a card are allowed. A `toc` and a `choice` are not named by the rule; the FAQ's `toc` holds accordions and a description list, and a choice's answers hold text and actions.

## What the site description must declare

- **Elements.** `page` and `industry`: paragraph, heading, list, quote, table, image, gallery, post-list, form and every directive above. `canvas`: paragraph, heading, list, image, form and the directives. The core's template leaves `quote` out of a page; the industry pages and Careers need it.
- **Addresses,** each below its language's prefix, the English first and the Swedish second where they differ (`../languages.md`). `page` at `/{path}/`, `canvas` at `/go/{slug}/` and `/kampanj/{slug}/`, `industry` at `/industries/{slug}/` and `/branscher/{slug}/`, `article` at `/insights/{slug}/` and `/insikter/{slug}/`, `case-study` at `/customers/{slug}/` and `/kunder/{slug}/`, `job` at `/about/careers/{slug}/` and `/om-oss/karriar/{slug}/`; categories at `/insights/category/{slug}/` and `/insikter/kategori/{slug}/`, topics at `/insights/topic/{slug}/` and `/insikter/amne/{slug}/` and authors at `/insights/author/{slug}/` and `/insikter/skribent/{slug}/`, and the case studies' solutions at none, since each solution is a page of its own under `/solutions/`; the article feed at `/insights/feed/` and `/insikter/flode/`; search at `/search/` and `/sok/`.
- **Presentations** `cards`, `featured`, `filtered` and `rows`; `filtered` with its option `filters`, the rows it shows above the list, `filters="category topics search"` and the like; `rows` with its options `pictures`, a toggle, and `group`, `year` alone.
- **Forms** as `site.json` and `sv-SE/site.json` declare them, each text by locale where the two differ; the confirmations go to `settings.json` under `forms`.

**Assumed of the other agent's types,** for the post lists here to find anything:

- `case-study` takes the taxonomy `topics` (`solar`, `storage`, `charging`, `financing`, `grid`, `reporting`), whose pages list the case studies beside the articles; the site's own taxonomy `solutions` (`rooftop-solar`, `battery-storage`, `fleet-charging`, `ampfield-pilot`), with no pages, by which Customers filters; a field `industry`, of the type `post`, which chooses one industry's page among the posts of the type `industry`, and which each industry's page lists by `where="industry=this"`; and a boolean field `featured`, `true` for Norrvik Logistics alone, which Home shows.
- `job` posts exist at `/about/careers/{slug}/`.

## What the legal pages assume

The privacy policy, the cookie policy and the forms' fine print state facts the build must make true:

- **No statistics:** no tag manager (`tagManager.manager` is `None`) and no departure in the site description's `consent.departures`. The site counts no visits, so the policies name no statistics service, no right to object to counting and nothing stored for measuring.
- **One embed:** the video in `articles/can-your-roof-carry-solar-panels.md`, on YouTube, the one embed service the posts use. The core puts YouTube under Marketing, since its provider advertises, so the registry holds two services, the consent's own storage and YouTube, and the categories Necessary and Marketing. The cookie policy shows the declaration the core makes of them, which `src/components/CookiePolicyDeclaration.astro` places.
- **Forms:** a retention of 90 days for `contact` and `assessment`, and 30 days for `newsletter`.
- **Hosting:** a server in Sweden, backups in the EU. The web server keeps no log of visits, as the core's Caddyfile writes none but its log of addresses not found (Konzilo's ADR 0040): the time and the path of each `404`, nothing of the visitor, which the service folds into counts it keeps 30 days. The privacy policy says so.
- **A record of each choice, and counts of the policy's violations:** the public site's pages send the record of each choice to `/_konzilo/consent`, which the core's service keeps 13 months with nothing of the visitor's address or browser, and each violation of the security policy to `/_konzilo/violations`, which it counts 30 days with nothing of the visitor (Konzilo's ADR 0049 and ADR 0051). The privacy policy says both, and that a record is found by the consent ID the cookie declaration shows.
- **The consent texts** are the core's defaults.
- **The text after the cookie declaration**, which the template places below it, is `cookieDeclaration.note` in `site.json`: "Your browser may also keep things the site does not ask it to, such as its cache. You can remove what a site has stored in your browser's settings; that also removes your choice, and the site will ask again. Questions about this policy: privacy@ampfield.example."

## Telephone numbers and addresses

Swedish numbers are from the series reserved for fiction: Gothenburg's 031-390 06 00 to 99, written `+46 31 390 06 xx`, with the switchboard `00` and the operations centre `99`, and Malmö's 040-628 04 00 to 99, of which the Malmö office has `+46 40 628 04 00`. No series reserved for fiction was found for the Netherlands, so the Rotterdam office shows no number of its own and points to the switchboard. Leeds has `+44 113 496 0420`, from Ofcom's range for drama. The street addresses are invented, each a street name that its town does not have; the organisation number `559214-3871` and VAT number `SE559214387101` are placeholders. All e-mail is at `ampfield.example`.
