# The search page

Not a post: the core builds the search page at `/sv/sok/` itself, and writes its words from its catalogue (`site.search.*` in `src/catalogues/sv.json`). These are Ampfield's Swedish words for each, in the core's keys, for the build to give where the core takes a site's own texts. Where a text is the core's own Swedish and reads well, it is kept and marked so.

## The words

| Key | Text |
| --- | --- |
| `site.search.title` | Sök (The core's own text.) |
| `site.search.label` | Sök på webbplatsen |
| `site.search.submit` | Sök (The core's own text.) |
| `site.search.result` | 1 träff för ”{query}” (The core's own text.) |
| `site.search.results` | {count} träffar för ”{query}” (The core's own text.) |
| `site.search.page` | , sida {page} av {pages} (The core's own text.) |
| `site.search.pages` | Sidor med träffar (The core's own text.) |
| `site.search.previous` | Föregående (The core's own text.) |
| `site.search.next` | Nästa (The core's own text.) |
| `site.search.nothingFound` | Inget på webbplatsen stämmer med din sökning. Prova ett kortare eller mer allmänt ord, som ”solceller” eller ”batteri”, eller fråga oss. |
| `site.search.notAnswering` | Sökningen svarar inte just nu. Försök igen om en minut, eller hitta rätt via menyn. |
| `site.search.needsJavaScript` | Sökningen behöver JavaScript, som din webbläsare inte kör. Hitta rätt via menyn, eller skriv till hello@ampfield.example. |
| `site.search.notInPreview` | Sökningen finns inte i förhandsvisningen. (The core's own text.) |

A row marked as the core's own is the core's Swedish text word for word, so the build need not give it, as the English file marks the core's English it keeps.

The header's search box: the field's label is *Sök på webbplatsen*, which its empty field shows too, as `site.search.label` gives it.

## An example query

**Query:** `batteri`

**What it should find**, the Swedish pages whose text holds the word most, roughly in this order. The pages are named by their Swedish addresses, without the `/sv` prefix, since their Swedish titles are their translators':

1. The Battery storage page, `/losningar/batterilager/`, where the word is in the title, the headings and most paragraphs.
2. Questions and answers, `/fragor-och-svar/`, with three questions on batteries.
3. The Manufacturing page, `/branscher/tillverkning/`, with Kessel Packaging's words on its 5 MWh battery.
4. The Solutions page, `/losningar/`.
5. The case study of Brantevik Foods, `/kunder/brantevik-foods/`, whose two sites have a 4 MWh battery, and every article in the topic Energilager, `/insikter/amne/energilager/`.
6. The Fleet charging page, `/losningar/laddning-for-fordonsflottor/`, where a battery covers trucks' noon charging.

The result line reads: *{count} träffar för ”batteri”*, with *, sida 1 av 2* where more than ten published Swedish posts hold the word, as nineteen English ones hold *battery*, and the core shows ten a page. Each result shows what the core's search shows: the post's title, an article's main headline in its place, its type and its date, and a snippet of eight words on each side of the first match in its text, the matched word marked.

**A query that finds nothing:** `vätgas` finds no page, and the page shows the text of `site.search.nothingFound` above.
