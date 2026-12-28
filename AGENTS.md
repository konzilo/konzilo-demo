# Konzilo Demo — agent guide

## Ground rules (authoritative)

Precedence over any conflicting skill, README, or other doc unless the user overrides in the moment.

- `docs/brief.md` says what the project is for and how it runs. Read it first.
- Every file in English. Thomas is answered in Swedish.
- All content is fictional. No real company, customer or person is named as part of Ampfield Energy, and nothing is copied from a live site.
- Every picture taken from outside is recorded in `design/images/credits.json` with its source, author and licence, in the same change that adds it.
- The site's files hold nothing of Konzilo's: no core, no Astro, no design, no typeface and no component of its. `package.json` names the major, `engines.konzilo`, and Konzilo's command brings the rest.
- A fault found in Konzilo (`~/Projects/konzilo`) is fixed there, under that repository's own `AGENTS.md`, never worked around here without a note of the fault.
- Docker: remove only your own containers, images and volumes, by name. Never any `docker … prune`.

## Non-obvious

- Thomas dictates: `/[ck]on[csz]ilo/i` means Konzilo.
- The site runs Konzilo's default design. A change of how every page looks is made in Konzilo, or by a design an Admin imports, never by a stylesheet here, of which there is none: the site's own components are drawn by Konzilo's page parts, as the offices on *Contact* are by its cards.
- `demo-content/` is made from `design/` by `konzilo run demo-content`, in the same commit as the change. Never edit it by hand.
- A script that imports `@konzilo/core` runs by `konzilo run <script>`, in Konzilo's image, which has no browser and does not see `dist/`. One that needs a browser or Docker runs on the computer, by `npm run`.
- A class of the site's own never begins with `kz-`, and a component of its own that a page's body places is named `site-…`.
- No real person stands for an invented one: a picture in which a face can be recognised is generated, and `design/images/credits.json` says so.

## References

- `docs/agents/status.md` — read first when starting or resuming work
- `docs/agents/orchestration.md` — read when planning work, briefing a subagent, or judging what one delivered
- `docs/agents/releasing.md` — read when taking up a release of Konzilo, or building and publishing the image
- `design/README.md` — read when a page, a text or a picture is touched
- `design/gaps.md` — read when a page wants what Konzilo cannot give, or when choosing what to put right in it
