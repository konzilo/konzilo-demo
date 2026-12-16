# The site in two languages

The demo in British English, its main language, and Swedish, each under its prefix, with every post, term, menu and setting translated (`konzilo/konzilo-demo#6`), on Konzilo 0.28.0 (its `content-format.md`, *Several languages*; ADR 0042, ADR 0025, ADR 0033) and Konzilo Design 0.25.0. This file says where the Swedish is written, how, and in which words; what is the site's choice, which Thomas may veto, is under *Choices*, and what waits on Konzilo under *What waits on Konzilo*.

## The two languages

- **The site description** declares `"languages": ["en_GB", "sv_SE"]` in place of `"language": "en_GB"`, British English first, so it is the main language: the target of `/`, the language of `x-default`, and the language whose settings file holds the choices that are one for the site. The prefixes are `en` and `sv`, each language's subtag, since the site has one variant of each.
- **Every address moves under its prefix,** the main language's too (ADR 0042): `/solutions/` becomes `/en/solutions/`, and its Swedish translation is `/sv/losningar/`. `/` answers with a `301` to `/en/`. Each English post keeps its address without the prefix among its old addresses, so every link to the one-language site still leads to its page.
- **The types' and taxonomies' addresses** are one per language where Swedish words suit, as below, and so are the search page's and the article feed's, by locale, since Konzilo 0.27.0 (`search.address` and a type's `feed`).

| What | British English | Swedish |
|---|---|---|
| `page` | `/en/{path}/` | `/sv/{path}/`, each page's own Swedish slug |
| `canvas` | `/en/go/{slug}/` | `/sv/kampanj/{slug}/` |
| `article` | `/en/insights/{slug}/` | `/sv/insikter/{slug}/` |
| `case-study` | `/en/customers/{slug}/` | `/sv/kunder/{slug}/` |
| `job` | `/en/about/careers/{slug}/` | `/sv/om-oss/karriar/{slug}/` |
| `category` | `/en/insights/category/{path}/` | `/sv/insikter/kategori/{path}/` |
| `topics` | `/en/insights/topic/{slug}/` | `/sv/insikter/amne/{slug}/` |
| `authors` | `/en/insights/author/{slug}/` | `/sv/insikter/skribent/{slug}/` |
| `solutions` | none | none |
| the article feed | `/en/insights/feed/` | `/sv/insikter/flode/` |
| search | `/en/search/` | `/sv/sok/` |

The job's address follows the Swedish Careers page, `om-oss/karriar`, as the English one follows `about/careers`.

## Where the Swedish is written

`design/content/` stays the one place a text is written. The English stays where it is, at the folder's root, unchanged; each Swedish translation is in `design/content/sv-SE/`, at the same path as its original: `sv-SE/articles/can-your-roof-carry-solar-panels.md` is the translation of `articles/can-your-roof-carry-solar-panels.md`. The pair is made by the path alone, in the design; `scripts/demo-content.mjs` writes the `translationKey` the two content files share, made from the original's place. The main language at the root, with no folder, keeps every English file and link as it was, and keeps a one-language site's form for the language that is the site's first.

A Swedish file has the form of its original (`content/README.md`, `editorial.md`), with these differences:

- **Every text is Swedish:** the title, the breadcrumb, the teaser, the description, the eyebrow, the headline, the subheadline, the standfirst, the excerpt, a case study's `location` and `built`, a vacancy's `team`, an office's `locality` and `telephoneNote`, every alt text and caption, and the body.
- **Its own address.** A page and a canvas give theirs as `address`, as their originals do, without the language's prefix, the type's address in Swedish: `address: /losningar/solceller-pa-tak/`. An industry's page, an article, a case study and a vacancy give their slug as `slug`, after the title, since the file's name is its original's. The start page keeps `address: /`, its slug in each language made from its name in breadcrumbs, `home` and `startsida`. The 404 page, the offices and the bands have none.
- **Links lead to Swedish addresses,** without the prefix, as the table under *The addresses* gives them: `[kontakta oss](/kontakt/)`, the search page `/sok/` and the feed `/insikter/flode/`. A link to the document stays as it is, `/documents/sample-site-assessment-report.pdf`. `scripts/demo-content.mjs` reads every link of a Swedish file in Swedish addresses and every link of an English one in English addresses: a link to a post or a term by its ID, which leads to it in the linking file's language, and one to the search page or a feed below the language's prefix.
- **Values held the same in each language are copied as they are:** `date`, `modified`, `status`, a case study's `customer`, `industry`, `contract`, `solarCapacity`, `storageCapacity`, `chargePoints`, `inService` and `featured`, a vacancy's `office`, `employment` and `closingDate`, an office's `street`, `postalCode`, `country`, `telephone`, `email` and `position`, the pictures' ids and focal points, `noindex`, and `publishedWith`, which names the English files. A publishing set is one in the source, by the posts' IDs, which their translations share, so the demo content says it in the English file alone. A select holds its option's value, the same in each language, such as `contract: "bought-outright"`; the site description gives each option its label in each language, which the templates show (*The site description* below). A case study's `industry` names the English file of the industry's page, `industry: "industries/logistics.md"`, the same in each language, and the build saves it by the page's ID, which its translations share, so that each language's case study links to the page in its own.
- **Terms in a post** are named by their English slugs, `category: ["guides"]`, as the file names them in the design; the build names the Swedish files. A post list's `include` names the term's Swedish slug, `include="solutions:solceller-pa-tak"`, since it is written in the body; a post list's `where` on an industry's page names the page itself, `where="industry=this"`, the same in each language.
- **Directives** keep their names, their attributes and their values but three: `anchor` and a heading's `<a id>`, which are Swedish slugs (*Anchors* below); a post list's `empty`, a text; and a form's `button` where one is given.
- **A term** is `sv-SE/<collection>/<English slug>.json`, holding `name`, `slug`, its Swedish slug, and `description`, in Swedish, and for an author `image` with its `alt` alone, the portrait's alt text in Swedish: the picture and its focal point are its original's.
- **`sv-SE/site.json`** has the form of `site.json`, every text Swedish and every link Swedish: the title, the slogan, the description, the publisher, the header, the menu, the footer, the forms, the cookie declaration's note and the templates' words. It adds `words`, Konzilo Design's words in Swedish, which it writes in English where a site gives none: `design`, those of the page's parts, a filtered list's count a sentence with `{count}`, `{total}` and `{noun}`, and `header`, the header's that neither a setting nor the core gives.
- **`sv-SE/system/search.md`** is `system/search.md` in Swedish: the table of the search page's words in the core's keys, each the site's own or marked as the core's own Swedish text where that reads well, and the example query `batteri`.

`scripts/demo-content.mjs` stops at a Swedish file with no original, an original with no Swedish file, and a key the original has not got but `slug` and `address`, and holds the Swedish forms and settings to the site description.

### The addresses

Each page's and post's Swedish address, the start page's and the 404 page's beside them. Links in the Swedish texts use these.

| English | Swedish |
|---|---|
| `/` Home, slug `home` | `/` Startsida, slug `startsida` |
| `/solutions/` | `/losningar/` |
| `/solutions/rooftop-solar/` | `/losningar/solceller-pa-tak/` |
| `/solutions/battery-storage/` | `/losningar/batterilager/` |
| `/solutions/fleet-charging/` | `/losningar/laddning-for-fordonsflottor/` |
| `/solutions/ampfield-pilot/` | `/losningar/ampfield-pilot/` |
| `/industries/` | `/branscher/` |
| `/industries/logistics/` | `/branscher/logistik/` |
| `/industries/manufacturing/` | `/branscher/tillverkning/` |
| `/industries/retail/` | `/branscher/handel/` |
| `/customers/` | `/kunder/` |
| `/customers/norrvik-logistics/` and the other case studies | `/kunder/norrvik-logistics/`, the same slugs, the customers' names |
| `/insights/` | `/insikter/` |
| `/about/` | `/om-oss/` |
| `/about/team/` | `/om-oss/team/` |
| `/about/careers/` | `/om-oss/karriar/` |
| `/contact/` | `/kontakt/` |
| `/faq/` | `/fragor-och-svar/` |
| `/privacy-policy/` | `/integritetspolicy/` |
| `/cookie-policy/` | `/cookiepolicy/` |
| `/accessibility/` | `/tillganglighet/` |
| `/go/site-assessment/` | `/kampanj/platsbesok/` |
| the 404 page | the 404 page, `sv-SE/system/not-found.md` |

The articles, by their English files:

| English file | Swedish slug |
|---|---|
| `a-year-of-charging-at-norrviks-jonkoping-depot` | `ett-ar-med-laddning-pa-norrviks-depa-i-jonkoping` |
| `ampfield-pilot-now-steers-the-loads-that-can-wait` | `ampfield-pilot-styr-nu-lasterna-som-kan-vanta` |
| `can-your-roof-carry-solar-panels` | `klarar-ditt-tak-solpaneler` |
| `charging-a-fleet-on-a-limited-grid-connection` | `ladda-en-fordonsflotta-pa-en-begransad-natanslutning` |
| `depot-chargers-in-a-leased-warehouse` | `depaladdare-i-ett-hyrt-lager` |
| `does-solar-pay-in-a-northern-winter` | `lonar-sig-solel-en-nordisk-vinter` |
| `fast-chargers-are-outgrowing-their-connections` | `snabbladdarna-vaxer-ur-sina-natanslutningar` |
| `grid-capacity-is-now-the-scarce-resource` | `natkapaciteten-ar-nu-den-bristande-resursen` |
| `kessel-packaging-joins-our-case-studies` | `kessel-packaging-blir-ett-av-vara-referensprojekt` |
| `kessel-packagings-battery-after-its-first-year` | `kessel-packagings-batteri-efter-forsta-aret` |
| `on-site-solar-in-your-sustainability-report` | `egen-solel-i-hallbarhetsredovisningen` |
| `selling-a-building-with-solar-on-the-roof` | `att-salja-en-byggnad-med-solceller-pa-taket` |
| `the-last-westerport-roof-goes-live` | `det-sista-taket-hos-westerport-tas-i-drift` |
| `we-now-ask-the-grid-before-we-make-an-offer` | `vi-fragar-natagaren-innan-vi-lamnar-offert` |
| `what-a-battery-earns-beyond-peak-shaving` | `vad-ett-batteri-tjanar-utover-effekttoppskapning` |
| `what-a-solar-roof-costs-in-2026` | `vad-solceller-pa-taket-kostar-2026` |
| `what-a-solar-roof-needs-in-thirty-years` | `vad-solcellerna-pa-taket-behover-pa-trettio-ar` |
| `what-fire-safety-a-battery-needs` | `vilket-brandskydd-ett-batteri-behover` |
| `what-to-have-ready-for-a-site-assessment` | `vad-du-ska-ha-redo-infor-platsbesoket` |
| `when-the-power-price-goes-below-zero` | `nar-elpriset-gar-under-noll` |
| `which-meters-a-site-needs` | `vilka-matare-en-anlaggning-behover` |
| `who-carries-what-in-a-power-purchase-agreement` | `vem-bar-vad-i-ett-elkopsavtal` |
| `your-electric-fleet-in-your-emissions-report` | `elfordonen-i-klimatredovisningen` |

The vacancies: `electrical-design-engineer-gothenburg` is `elkonstruktor-goteborg`, `field-service-technician-leeds` is `servicetekniker-leeds`, `project-manager-rotterdam` is `projektledare-rotterdam`.

The terms, by their English slugs:

| Taxonomy | English | Swedish name | Swedish slug |
|---|---|---|---|
| category | Guides, `guides` | Guider | `guider` |
| category | Market and policy, `market-and-policy` | Marknad och politik | `marknad-och-politik` |
| category | Company news, `company-news` | Nyheter | `nyheter` |
| topics | Solar, `solar` | Solel | `solel` |
| topics | Storage, `storage` | Energilager | `energilager` |
| topics | Charging, `charging` | Laddning | `laddning` |
| topics | Financing, `financing` | Finansiering | `finansiering` |
| topics | Grid, `grid` | Elnät | `elnat` |
| topics | Reporting, `reporting` | Rapportering | `rapportering` |
| solutions | Rooftop solar, `rooftop-solar` | Solceller på tak | `solceller-pa-tak` |
| solutions | Battery storage, `battery-storage` | Batterilager | `batterilager` |
| solutions | Fleet charging, `fleet-charging` | Laddning för fordonsflottor | `laddning-for-fordonsflottor` |
| solutions | Ampfield Pilot, `ampfield-pilot` | Ampfield Pilot | `ampfield-pilot` |
| authors | each author | the same name | the same slug |

### Anchors

An anchor is a Swedish slug, in lowercase ASCII letters, digits and hyphens. Those linked from another file are these, and a translator chooses the others, the same in the file's own links to them:

| English | Swedish |
|---|---|
| `/about/careers/#how-we-hire` | `/om-oss/karriar/#sa-anstaller-vi` |
| `/about/careers/#open-positions` | `/om-oss/karriar/#lediga-tjanster` |
| `/faq/#buying-or-power-purchase` | `/fragor-och-svar/#kopa-eller-elkopsavtal` |
| `/privacy-policy/#video` | `/integritetspolicy/#video` |

## How the Swedish is written

As a Swedish editor at a Swedish energy company writes for the operations, property and finance managers who buy from it: Ampfield's own voice, plain and concrete, written by engineers, figures over adjectives, no hype (`README.md`, *The brand*). Not translated word for word: a Swedish sentence says what the English one says, in the order and the words a Swedish writer would choose.

- **Svenska skrivregler** (Språkrådet): sentence case in headings; ”…” for quotations, ’…’ inside them; the en dash in ranges and between places, `6–9 år`, `öst–väst`; compounds written together, `solcellsanläggning`, never split.
- **Numbers:** a decimal comma, `9,4 MWp`; a space between groups of three digits from 1 000, `3 800 laddpunkter`, `1 300 MWh`, but never in a year; per cent after a space, `38 %`; a unit after a space, `kWh`, `MWp`, `m²`; amounts in euros as the English has them, written `1,2 miljoner euro`, `0,08 euro per kWh`; ordinal numbers `1:a`, `2:a` only where a word will not do.
- **Dates and times:** `15 december 2027`, `den 3 november 2026` in running text, months and weekdays in lowercase; `kl. 07.00`.
- **Telephone numbers:** Swedish ones as a Swede writes them, `031-390 06 00`, `040-628 04 00`; the Leeds number as it is, `+44 113 496 0420`. E-mail addresses as they are.
- **Abbreviations** sparingly: `t.ex.`, `bl.a.`, `ca`, `inkl.`, `s.k.`; no `etc.`.
- **The reader is `du`,** the company `vi`: `din anläggning`, `ditt tak`, `ditt företag`.
- **Swedish words where Swedish has one:** `e-post`, `webbplats`, `referensprojekt`, `sista ansökningsdag`, `synpunkter`. No `case`, `deadline`, `feedback`, `adressera`, `i termer av`, `on-site`, `peak`.
- **A table** keeps its caption as its title above it, and its note under it: `Källa: …` for a source, `Anm.: …` for how to read the figures.
- **Names stay as they are:** the companies (Ampfield Energy AB, Norrvik Logistics, Brantevik Foods, Lindhagen Furniture, Westerport Retail Parks, Kessel Packaging), Ampfield Pilot, the people. A name ending in s, x or z takes no genitive s: `Norrvik Logistics anläggningar`, `Kessel Packagings batteri`.
- **Places in Swedish:** Göteborg, Malmö, Jönköping, Värnamo, Skåne, Rotterdam, Dordrecht, Leeds; Sverige, Danmark, Nederländerna, Storbritannien, norra England.
- **The sample report** is in English. A Swedish link to it says so: `ett exempel på en rapport (på engelska)`. Its title, which the editor's document library shows, is in both languages (`design/documents/sample-site-assessment-report.json`, by locale): `Site assessment report: a sample`, `Rapport från ett platsbesök: ett exempel`.

### Words

The words every Swedish file uses for Ampfield's own things, so that the pages agree.

| English | Swedish |
|---|---|
| On-site energy for industry (the slogan) | Energi på plats för industrin |
| site (a customer's) | anläggning; the building itself, byggnad or fastighet |
| on site, on-site | på plats, på anläggningen, egen (`egen solel`) |
| rooftop solar | solceller på tak |
| solar panels, a solar system | solpaneler, en solcellsanläggning |
| battery storage, a battery | batterilager, ett batteri |
| fleet charging | laddning för fordonsflottor |
| depot charging, a depot charger | depåladdning, en depåladdare |
| charge point, charger | laddpunkt, laddare (laddstation where it is the post) |
| fast charger | snabbladdare |
| peak shaving, a peak | effekttoppskapning, en effekttopp |
| grid connection | nätanslutning |
| the grid | elnätet, nätet |
| network operator, DSO | nätägaren, elnätsföretaget |
| grid fees, network charges, network tariffs | nätavgifter, nättariffer |
| grid capacity, congestion | nätkapacitet, kapacitetsbrist |
| power purchase agreement, PPA | elköpsavtal, with (PPA) the first time in a text |
| bought outright | köpt direkt, att köpa anläggningen |
| payback, pays for itself in | återbetalningstid, är återbetald på |
| self-consumption, used on site | egenanvändning, används på plats |
| yield, output | produktion, årsproduktion |
| east–west, south-facing | öst–väst, söderriktad |
| membrane roof, profiled sheet roof, standing seam | tak med tätskiktsduk, profilerad plåt, falsad plåt |
| ballast | ballast |
| structural check of the roof | hållfasthetskontroll av taket |
| switchboard, switchgear | elcentral, ställverk |
| inverter | växelriktare |
| operations centre | driftcentral |
| handover | överlämning |
| site assessment, book a site assessment | platsbesök, boka ett platsbesök |
| case study, case studies | referensprojekt |
| Measure only, or control too? / Measure only / Control too | Bara mäta, eller även styra? / Bara mäta / Även styra |
| flexible loads; cold stores, air compressors, water heaters | flexibla laster; kylrum, tryckluftskompressorer, varmvattenberedare |
| heat pump | värmepump |
| sustainability report, emissions report | hållbarhetsredovisning, klimatredovisning |
| Solutions, Industries, Insights, About, About us, Team, Careers, Contact | Lösningar, Branscher, Insikter, Om oss, Om oss, Team, Karriär, Kontakt |
| Customers | Kunder |
| Logistics and warehousing, Manufacturing, Retail and commercial property | Logistik och lager, Tillverkning, Handel och kommersiella fastigheter |
| Questions and answers | Frågor och svar |
| Privacy policy, Cookie policy, Accessibility statement | Integritetspolicy, Cookiepolicy, Tillgänglighetsredogörelse |
| Newsletter | Nyhetsbrev |
| Chief Executive Officer | vd |
| Chief Technology Officer | teknikchef |
| Head of Engineering and Delivery | chef för projektering och leverans |
| Head of Energy Services | chef för energitjänster |
| Chief Financial Officer | finanschef |
| Head of People and Safety | chef för personal och säkerhet |
| Country Manager, Netherlands; United Kingdom | landschef, Nederländerna; Storbritannien |
| Energy Market Analyst | energimarknadsanalytiker |
| the customers' speakers: Head of Property, Operations Director, Chief Executive, Head of Sustainability, Plant Manager | fastighetschef, driftchef, vd, hållbarhetschef, fabrikschef |
| Change privacy settings, Withdraw consent, Accept all, Reject optional, Customise; Necessary, Marketing | the core's Swedish words: Ändra integritetsinställningar, Återkalla samtycke, Acceptera alla, Neka valfria, Anpassa; Nödvändiga, Marknadsföring |
| By {authors} • Published {date} in {category} (the meta line) | Av {authors} • Publicerad {date} i {category} |
| retail park | handelsområde |
| landlord supply | fastighetsel |
| export, export limit; import | mata in, inmatning, inmatningsgräns; uttag |
| renewable certificates | ursprungsgarantier |
| location-based, market-based; scope 1, scope 2 | platsbaserad, marknadsbaserad metod; scope 1, scope 2 |
| day-ahead price, the day-ahead market | spotpris, dagen före-marknaden |
| grid services | stödtjänster |
| load management | lastbalansering |
| fire service isolation switch | brandmansbrytare |
| cold store, the building; the rooms | kyllager; kylrum |
| Registered office: Gothenburg | Styrelsens säte: Göteborg |
| Storage capacity, MWh (a case study's fact) | Batterikapacitet, MWh, since lager reads as a warehouse on a logistics customer's page |

## What of the site's own is per language

ADR 0042 holds a field of the site's own per language or the same in each as its `translated` says, else as its kind is. The site description says it on every field and setting of the site's own, so that nothing rests on the default:

- **`case-study`:** `customer` is `"translated": false`, a name the same in each; `location` and `built` are `true`; `industry`, `contract`, the numbers, `inService` and `featured` are `false`, as their kinds are.
- **`job`:** `team` is `true`; `office`, `employment` and `closingDate` are `false`.
- **`office`:** `locality` and `telephoneNote` are `true`; `street`, `postalCode`, `country`, `telephone`, `email` and `position` are `false`, the telephone held with its country code, which a Swedish card writes as a Swede does (*Telephone numbers*, above).
- **The settings of the site's own:** every text is `"translated": true`: `slogan`, `headerActionLabel`, `headerMenuWord`, `headerSearchWord`, `footerAbout`, `footerNote`, `cookieDeclarationNote`, `articleMoreLabel`, `caseStudyFactsHeading`, `caseStudyMoreHeading`, `caseStudyMoreLabel`, `vacancyApplyLabel`, `vacancyMenuLabel`, `vacancyOthersHeading`, `vacancyAllLabel` and `vacancyAllAnchor`, the anchor being the Swedish page's own. A choice of a post (`headerActionPage`, `articleMorePage`, `caseStudyMorePage`, `vacancyAllPage`) and of an insert (`caseStudyClosing`, `termNewsletter`) is one, and each language's settings file holds the chosen post's translation in it.
- **The core's settings:** the site's title, `search.description`, the publisher's place and trade register, the article's meta line, each form's confirmation and the consent texts are translated in the core; the demo gives all but the consent texts in each language, and leaves those to the core's own in each. The publisher's country is one in every language, its two-letter code, `SE`, the same in each language's `site.json`, which the footer names in the page's language, *Sweden* or *Sverige*. The legal pages, the 404 page and the start page are each one choice, of the English post, whose Swedish translation each Swedish page shows.
- **The fields' labels,** which a case study's and a vacancy's facts show to visitors, are given in both interface languages, `"label": { "en": "Customer", "sv": "Kund" }`, and the types' and the solutions' too (`Bransch`, `Referensprojekt`, `Ledig tjänst`, `Band`, `Lösning`).
- **A select's options,** a case study's `contract`, a vacancy's `employment` and an office's `country`, are each a value and its label by locale, `{ "value": "bought-outright", "label": { "en_GB": "Bought outright", "sv_SE": "Köpt direkt" } }`, the value a lowercase slug of the English label, but an office's country, ISO 3166-1's two letters, `SE`, which its `LocalBusiness` gives; the facts show the label the core gives in the page's language (`optionLabel()` of its helpers, in `src/lib/facts.js`).
- **A case study's `industry`** chooses the industry's page, and the facts show the page's name in breadcrumbs in the page's language, linked to it there, as the core's `chosenPosts()` gives it (`src/lib/facts.js`). A vacancy's `office` names the English file of the office, `office: "offices/gothenburg.md"`, the same in each language, and the facts show the office's title in the page's language, linked nowhere, since an office has no page.
- **The forms** give each label, help text, option and button by locale, `{ "en_GB": "Topic", "sv_SE": "Ämne" }`, one text where both languages' are the same, each acceptance line's link to its language's privacy policy, `/en/privacy-policy/` and `/sv/integritetspolicy/`.

## The start page and the 404 page

- **The start page** is Home in both: the English page `pages/index.md`, chosen in the main language's settings, at `/en/`, and its translation `sv-SE/pages/index.md` at `/sv/`, each the other's `hreflang` alternate, `x-default` the English one. The intake writes them as `start/en-GB.page.md` and `start/sv-SE.page.md`.
- **The 404 page** is `system/not-found.md`, chosen in the main language's settings, and its translation `sv-SE/system/not-found.md`, which the intake writes as `not-found/sv-SE.md` and the build as `sv/404.html`, which the web server shows at every address under `/sv/` it has nothing at.

## The release checks in both languages

As the triage settled (the issue's last comment), each a choice Thomas may veto:

- **`npm run check`** builds every address of `README.md`'s table in both languages, each under its prefix, every post and term of `design/content/` and of `design/content/sv-SE/` at its slug in its language, the 404 page under each prefix, each language's feed and start page, and the root's `301` to `/en/`; and holds each page to its other language as its `hreflang` alternate and the English as `x-default`, the search page and the landing page naming none.
- **`npm run check:seed`** reads the two languages' demo content as the seed will: one source file per language under one ID for each pair, the settings with each translated setting by locale, and the publishing set.
- **The visitor's check** (`image/checks/visitor.mjs`) finds each seeded post at its address in its language, the scheduled posts and the draft absent from their language's feed and Insights page; the landing page kept from search in both languages, each linking to the document; and pages of each kind, the start page, a solution, a case study, an article, a topic and the search page, saying their language, each language switcher leading to the page in the other, and the search page's example, `battery` and `batteri`, finding that language's posts alone.
- **The shots** (`scripts/shoot.mjs --all`) cover every page built, every kind in both languages, the 404 page under each prefix as `en-not-found` and `sv-not-found`; the header's menu open in Swedish, whose labels are the longest, by `npm run shoot -- /sv/ --state menu`.
- **A local copy in two languages** comes from the demo, so that #120's panes can be shown: `npm run dev` from `demo-content/`, and the image's Forgejo seeded with each pair as one post.

## Choices

Each settled by the agent who built the site in two languages, a choice Thomas may veto; a reader meets each, and each follows its craft's convention:

- **The Swedish search page and feed** at `/sv/sok/` and `/sv/insikter/flode/`, the words a Swedish visitor reads.
- **The slogan** is a setting of the site's own, `slogan`, in each language, which the header shows in place of the design file's; a language without one shows none (settled by a consultant for Thomas on 2026-12-04).
- **The Swedish vacancies' crosshead** on how to apply is "Så söker du", the action's words, where the translation had "Ansökan".
- **The portraits' alt texts** in Swedish are the people's names, as in English.
- **Konzilo Design's words in Swedish:** "Brödsmulor", "Innehåll", "Se även", "I den här artikeln", "Läs mer", "Sök", "Visa", "inlägg", "Kategori", "Ämne", "Skribent", "Visar {count} av {total} {noun}", "Hoppa till innehållet", "Stäng sökrutan", "Språk".
- **The start page's slug** in each language is made from its name in breadcrumbs, `home` and `startsida`, as the core makes one.
- **A publishing set** is said in the English demo content alone, since the source holds it by the posts' IDs, which their translations share.

## What waits on Konzilo

The faults found in Konzilo 0.27.0 as the site was built in two languages are fixed in 0.28.0: a post list's terms in each language (#218), the 404 page seeded in each language (#219), the core's services in the page's language (#220), and `searchPage()`, which `src/layouts/Site.astro` reads the search page's address through (#221).
