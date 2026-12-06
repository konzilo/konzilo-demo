# Gaps

What the design phase wanted and could not have, and the faults it found on the way. Each entry ends as a fix in the repository it belongs to, and leaves this file once the fix is released and a page that wanted it uses it; until then it is recorded here, with the open issue that asks for it where one is filed.

## What a page wanted and the directives could not render

| Wish | Where | Used instead |
|---|---|---|
| A featured post on the first page of a paged list only | Insights | The featured list repeats on every page. Konzilo 0.11.0 gives `firstPage="true"`, which hides the list alone, so the section's heading "Latest" would stand over nothing on page 2 and on; not taken up until a section can go with its list |
| A vacancy marked up as a job posting for search engines | The vacancies | Nothing: a site's own type may offer only the structured data types the core knows; konzilo/konzilo#80 |

## Faults and shortcomings in Konzilo Design

| What | How it shows |
|---|---|
| A hero's logo cannot follow the Surface it stands on | `.kn-hero-logo` is one picture that the editor chooses, while the header's logo changes with the mode; the light logo on a dark picture is hard to read; konzilo/konzilo-design#2 |
| A symbol cannot take the accent colour or follow the mode | Konzilo writes it as an `<img>`; konzilo/konzilo-design#3 |
| The export for agents carries no stylesheet | `DESIGN.md` describes the look; no export bundles the real CSS of a site (the design's core, `konzilo.css`, the components, the font faces) as one file, so an agent can only rebuild it by hand; konzilo/konzilo-design#5 |
| The icon files of the export and the components' icon set use different names | `brand-linkedin` and `triangle-exclamation-point` in the export; `linkedin` and `triangle-alert` in the set; konzilo/konzilo-design#6 |
| A design resolved by an older generator passes `design-check` and `fromDesign` | A file resolved by 0.2.0 passes under 0.3.0, though 0.3.0 changed the dark-mode values; 0.11.0 says the same of its own warning colour; konzilo/konzilo-design#7 |
| The Logos list shows each logo as it is, in both modes | A one-colour logo must be a grey that holds on every ground, and is weak on `brand`, `accent` and `inverse`; konzilo/konzilo-design#9 |
| The client's own footer words cannot carry a link | `project.footer` holds words or lists of words, so the tool's preview and the presentation show "This site demonstrates Konzilo." without its link; konzilo/konzilo-design#11 |
| No output shows every component in the design's own colours and type | The presentation leaves out the directive components; the gallery shows them in the example design; konzilo/konzilo-design#14 |
| Nothing turns a new Konzilo site into a designed one | Wiring the design into a site that `new-site` made is hand work after `konzilo.md`; the core's site template stays plain on purpose, so the way is Konzilo Design's to offer; konzilo/konzilo-design#18 |

## Faults and shortcomings in Konzilo

| What | How it shows |
|---|---|
| Everything cannot run in one container | Since 0.5.0 each program finds its peers and its folders by settings, but the core offers no recipe for one container, so a site that wants one image writes its own Dockerfile and supervisor; konzilo/konzilo#84 |
| Only the hostname `localhost` is accepted | `origin()` in `src/astro/public-site.js` refuses `127.0.0.1` and `*.localhost`; konzilo/konzilo#94 |
| A component that draws its items from its tree loses nested components and the lightbox | Tabs, accordions, cards and a choice's answers hold only text, lists and pictures without their lightbox; Konzilo Design's checks refuse a form, a post list or a site's own component in them, and a section takes its body from its slot. Konzilo 0.10.0 gives each top-level block as a named slot (konzilo/konzilo#55); Konzilo Design takes it up in konzilo/konzilo-design#16 |
