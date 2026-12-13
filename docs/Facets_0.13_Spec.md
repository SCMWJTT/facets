# Facets 0.13.0: publishing status, editorial loop with Image Objects, posters and drawing

**Agreed with the owner 13 December 2026 · one build · installer `Facets-Setup-0.13.0.exe` · © Cynmark Systems Limited**

Read `docs/HANDOVER.md` (section 10.17 for 0.12) first. The contracts are **[IO Standard 0.2](IO_Standard_0.2.md)** (with [io/v0.2.example.json](io/v0.2.example.json)) and **Editorial Exchange Standard 1.4**. 1.4 is written in this build from section C below, in `docs/Editorial_Exchange_Standard.md`; the same text goes to `SCMWJTT/photo` when that repository is next touched.

**Ground rules (unchanged from 0.12):**
- Everything is test data: no privacy, eligibility or lifecycle rules for Image Objects.
- Facets does not depend on any subject or place.
- Migrations only add. Prefer **no** new library format: IO data is JSON, and editorial proposals already have a table. Add format 12 only if something truly needs a new column.
- Owner words: **Collection**, **Story**, **Image Object**.
- Another team builds io.cynmark.app from these documents. Facets only *sends* IO 0.2. Keep the documents exact and the examples valid.
- Deliver **one installer**; the owner is away for some weeks after testing it.

**Build order:** A → B → D → C. D comes before C so the site team can start on IO 0.2 from the documents while C is built.

---

## A. Publish page: always show what a job is doing (small)

The owner could not tell what a job was doing or why it failed without opening Details.

1. **Every job row** in Publish › Jobs has a **one-line status** with a time:
   - `Sending · uploading images 12 of 45`
   - `Sending · committing to GitHub`
   - `Waiting for the website build`
   - `Live 09:41 · 6 orders`
   - `Failed (nothing sent) 09:12 · PUB-103: <first 120 characters of the reason>`
   - `Received, build not confirmed`
2. **While a job runs**, a progress line with a bar sits at the top of the Publish page, with the same text. It is also shown in the status bar, as today.
3. **Job Details:** the **log is open by default**, newest line at the bottom, scrolled to the end. Add a **Copy log** button.
4. **The Queue tab** shows the last job's one-liner under the Publish button ("Last job J-0004 failed: …").
5. Every step that can fail writes its step name to the job log: `images` (check or upload, with R2's code and message, as in 0.12.1), `commit`, `build`.

## B. Key checks when site settings are saved (small)

1. Pasted keys are **trimmed** (spaces and line breaks at either end are removed).
2. **Checks shown beside the field:**
   - R2 **Access Key ID**: 32 letters and numbers; otherwise "should be 32 characters, this one has 53".
   - **Secret Access Key**: 64 characters.
   - GitHub token: starts `github_pat_` or `ghp_`.
3. **Saving still works** with a warning. Test connection says the same in its first lines.
4. Test connection's GitHub "Permission to write files: no" line adds the fix in plain words: "On github.com › Settings › Developer settings › Fine-grained tokens, open this token, add the repository under Repository access, and set Contents to Read and write."

## D. Posters and drawing (IO Standard 0.2)

### D.1 Words on photos

- **Register (`io-types.ts`):** Gallery Poster gets options for `overlay.kind`, `overlay.from`, `overlay.strength` (slider 0–100%), `overlay.colour`, `textPosition`, `textTone` and `buttonStyle`. Full-width gets `captionOn` (`below` / `image`) and, when it is `image`, the same overlay, position and tone options.
- **Editor:** a **Style** section on the right with these controls (a slider for strength). **Option values can be nested**, so `IOData.options` takes `overlay` as an object; `cleanData` keeps only known values.
- **The canvas shows the overlay live** over the crop: the gradient or tint and the words in place. It is a guide, drawn the way the rough preview draws it.
- **The rough preview** draws the overlay, the text position, the tone and the button style.
- **Export** writes the fields exactly as IO Standard 0.2 §2.1. Defaults are left out so records stay short, except `overlay`, which is written whenever a style was chosen. Change `IO_STANDARD` to `'0.2'`.

### D.2 More marks

- **New canvas tools** for Annotated Detail: **Arrow** (drag from tail to head), **Circle** (drag a box), **Freehand** (draw while the button is held; simplify to at most 200 points, for example Ramer–Douglas–Peucker at about 0.003).
- **Select** moves any mark. Arrows have end handles, circles have corner handles, and a freehand line moves as a whole.
- **Every mark** gets a **colour** (accent, white, black, red, yellow, as small swatches in the Marks list) and a **Label on photo** tick.
- **The canvas and rough preview** draw arrows with heads, ellipses and polylines in the mark's colour, with numbers in IO Standard 0.2 positions and tags where Label on photo is ticked.
- **`cleanData`, `fitIO` and the export** handle the three new shapes: `from`/`to` points, `box`, and `points` with 2 to 200 entries, all clamped to 0–1.

### D.3 Tests

- **Export:** the shapes and style fields in the export match `io/v0.2.example.json` field for field.
- **Old IOs:** 0.1 IOs come out unchanged apart from `standard: "0.2"`.
- **Simplifying:** freehand simplification keeps the first and last points and never goes over 200.

## C. The editorial loop with Image Objects (Editorial Exchange Standard 1.4)

**The aim:** the owner makes Image Objects with photos and crops, asks ChatGPT (or Claude) for the words, and imports, reviews and publishes them, using the same request, Answer ready, review and Approve and queue steps as Story text. The owner now uses the **ChatGPT app**: the request zip next to the folder (1.1) is what he uploads, and he saves the answer's `response.json` (or a zip) into `response/`.

### C.1 The request

- **Request dialog** (Editorial › New request, types `story` and `collection`): a new choice, **Image Objects: words for** *All of them*, *Only those missing words* (default) or *None*.
  - **Only those missing words** includes an Image Object when any word its type needs (register `text`, `itemText`, mark labels and notes) is empty.
  - **Draft and Ready** Image Objects are both included.
- **New field names** in `fields`:
  - `io.text`: the Image Object's own words (headline, deck, summary, caption, button words)
  - `io.items`: each photo's caption, title and alt for this use
  - `io.marks`: mark labels and notes
- **`request.json` › `imageObjects`** (new, one entry per Image Object):

```json
{
  "id": "IO-3f2a…",
  "type": "gallery-poster",
  "typeName": "Gallery poster",
  "purpose": "A large photo with big words that opens a Story or Collection.",
  "owner": { "collection": "SER-000003", "story": "p1" },
  "slot": "lead",
  "anchor": "By seven the fish vendors have laid out the morning catch on",
  "opens": { "collection": "SER-000003", "story": "p2", "title": "The spice sellers" },
  "items": [
    { "ref": "20121227-GZ3A6486", "image": "images/io/IO-3f2a-1.jpg", "title": "", "caption": "", "alt": "",
      "marks": [ { "n": 1, "shape": "arrow", "label": "", "note": "" } ] }
  ],
  "text": { "headline": "", "deck": "", "actionLabel": "" },
  "wants": ["text.headline", "text.deck", "text.actionLabel", "items.alt"],
  "limits": { "headline": 60, "deck": 160, "summary": 200, "caption": 220, "actionLabel": 28, "label": 32, "note": 180 }
}
```

  - `ref` is the photo's raw name, as everywhere in the exchange.
  - `owner`, `opens` and `anchor` use the request's Collection and Story ids. `anchor` is the paragraph's opening words.
  - `wants` lists exactly the words asked for: the empty ones when the choice is *Only those missing words*, or all of them.
  - `limits` are the register's guide lengths. They go into the register as `maxLength` on each text field.
- **Images:** for each item, **`images/io/<IO id>-<n>.jpg`** is the photo **cut to the Image Object's crop**, at the request's size, with the **marks drawn and numbered** on it. The writer sees exactly what the reader will see. The whole photo is in `images/` as usual.
- **`REQUEST.md`** gains a short section "Image Objects", one line per Image Object: type, page, place on the page, what to write.
- **`standards/`** also carries `IO_Standard_0.2.md`.

### C.2 The response

`response.json` › **`imageObjects`** (new):

```json
"imageObjects": [
  { "id": "IO-3f2a…",
    "text": { "headline": "Saturday at the market", "deck": "A morning among the stalls.", "actionLabel": "See the photographs" },
    "items": [ { "ref": "20121227-GZ3A6486", "alt": "Stalls of fruit under blue tarpaulins.", "caption": "" } ],
    "marks": [ { "ref": "20121227-GZ3A6486", "n": 1, "label": "Racket tail", "note": "Two bare shafts ending in paddles." } ] }
]
```

**Rules:**
- The writer fills only what `wants` lists.
- The writer never changes the type, photos, crops, marks' places or order. Facets ignores those if sent and lists them.
- `n` is the mark's number in the request.
- Lengths over `limits` are allowed but flagged on review.
- **CSV fallback:** `image_objects.csv` with the columns `id, ref, n, field, value` (`field` is for example `text.headline`, `items.alt`, `marks.note`).

### C.3 Import and review

- **Answer ready, checks, provenance, Undo this import and `[VERIFY` blocking** work as for other fields (Editorial Exchange 9.1–9.14).
- **The review screen** gets an **Image Objects** group after the Stories. Each Image Object shows:
  - its cut image with the marks
  - its type, page and place on the page
  - current versus proposed words, field by field, with Accept, Edit then accept and Reject
- **Accept all remaining** fills only empty words and never replaces words the owner already had (rule 9.8).
- **Accepted words go into the Image Object's data:**
  - `text.*` goes to the Image Object's `text`
  - item captions, titles and alt go to that item's own words
  - marks are matched by `n` and get their label and note
- Each accepted field records its provenance, as for other fields.
- **A Ready Image Object whose words change stays Ready**, and the next queue sync makes its Update order, as for any edit.
- **Approve and queue** (Editorial) also **marks the request's Image Objects Ready** once all their proposals are dealt with. It lists them in its confirmation ("3 Stories and 5 Image Objects go to the queue").

### C.4 Tests

- **A request** with Image Objects writes `imageObjects`, `images/io/…` (cut to the crop, marks drawn) and `wants` for the missing-words choice.
- **A response:**
  - it fills text, items and marks
  - unknown ids and changed crops are listed and ignored
  - Accept all leaves the owner's own words alone
- **Approve and queue** makes an Image Object Ready and queues it.
- **The CSV fallback** reads `image_objects.csv`.

## E. Not in this build

Map Group, Story Icon and Story Bar; Comparison Pair; per-site preview profiles; the IO 1.0 rules; changing Fotografia. These are next, in that order, after the owner's test.

## F. Acceptance (the owner, on io.cynmark.app)

1. **Publish status:** publish one Story. Its job row reads Sending… then Live with a time. Break a key on purpose: the job reads Failed with the reason in one line, and the settings page warns about the key's length.
2. **Poster:** make a poster with a left gradient at 60%, words bottom-left, light text and an outline button, then publish. The site shows it once the site team has 0.2. Until then it shows as 0.1, which is fine.
3. **Annotated detail:** add an arrow, a circle and a freehand line in three colours, one with its label on the photo, and publish.
4. **Editorial loop:**
   - make a `collection` request with Image Objects "Only those missing words" and give the zip to ChatGPT
   - put its answer in `response/`
   - review: accept the poster headline, edit one alt text, reject one mark note
   - Approve and queue: the Image Objects are queued as Ready, then publish
5. **Undo this import** puts the Image Objects' words back as they were.
