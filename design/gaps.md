# Gaps

What a page of the demo wants and Konzilo cannot give, and what is used instead. Each entry ends as a change in Konzilo, and leaves this file once that is released and the page that wanted it uses it; until then it is recorded here, with the open issue that asks for it where one is filed.

| Wish | Where | Used instead |
|---|---|---|
| A featured post on the first page of a paged list only | Insights | The featured list repeats on every page. Konzilo's `firstPage="true"` hides the list alone, so the section's heading "Latest" would stand over nothing on page 2 and on; not taken up until a section can go with its list |
| Cards drawn from a template's own fields: a heading, lines of text, a telephone number and an e-mail address, over a list the template makes | The offices on *Contact*, posts of a type with no page | `src/components/OfficeCards.astro`, a list of the site's own with a stylesheet of its own, `src/styles/offices.css`. It takes its colours, type, corners and spaces from the design's custom properties, so another design changes those; it does not follow what a design sets for cards alone, their surface, frame, shadow and grid, since no custom property that Konzilo's `docs/site-design.md` documents holds them |
