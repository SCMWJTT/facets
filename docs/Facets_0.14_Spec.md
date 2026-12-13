# Facets 0.14.0: each object chooses its sites; posters you can see and place

**Agreed with the owner 13 December 2026 · one build · installer `Facets-Setup-0.14.0.exe` · © Cynmark Systems Limited**

Read `docs/HANDOVER.md` first (sections 10.17 to 10.19 for 0.12 and 0.13). The site team's contract for the poster changes is **[IO Standard 0.3](IO_Standard_0.3.md)** with [io/v0.3.example.json](io/v0.3.example.json).

**Why.** Testing 0.13 on io.cynmark.app showed two problems:

1. **Unticking a site on a Collection made a Remove order.** The owner wanted the Mot Mot Story only on the IO site. He unticked Fotografia on the Collection, the only place sites are chosen today, and Fotografia's queue got an order to remove Mot Mot. Nothing should ever be removed as a side effect.
2. **A poster's words hid the keep-visible box, and a click replaced it.** The words were then placed away from a tiny box, not the bird. The owner also wants to place the words himself, in a box with a see-through panel.

**The owner's direction.** Every object carries the sites it publishes to. The Collection's site tick is only **permission**: a necessary condition, never an instruction to send or remove. Image Objects compete with the Story workflow and may become the **smallest unit of publication**. An Image Object can also be **kept with its Story** for a later workflow, sent nowhere.

**Ground rules (unchanged):** migrations only add; never change image files; owner words are **Collection**, **Story** and **Image Object**; another team builds the sites from these documents; one installer.

**Build order:** A → B → C → D. B and C are the biggest. D is small and can go first if that is easier.

---

## A. The Collection's site tick is permission only

1. **Words.** The site list on a Collection (Collection tab, Websites tab) is headed **"Allowed on"**, not "Publish to". Its help line: "A Collection must be allowed on a site before any of its Stories or Image Objects can go there. Allowing sends nothing by itself."
2. **Allowing a site** sends nothing. Its Stories and Image Objects only go when they choose that site (B).
3. **Withdrawing permission** sends nothing and removes nothing. What is on the site stays there, *held*. The Publish queue for that site shows one notice, not orders: "*Birds of Trinidad and Tobago* is no longer allowed on Fotografia, but 3 Stories and 2 Image Objects are still on it. **Leave them** · **Choose what to remove…**". *Choose what to remove* opens a list with ticks; only what is ticked becomes Remove orders, after a confirmation.
4. **A Collection's own page** goes to a site when it is allowed there and at least one of its Stories is set to Publish there. It is removed only when its last Story there is removed.
5. **Photos** follow the Stories and Image Objects that carry them, exactly as now. Photo and Set ticks keep working as they do.

## B. Each Story and each Image Object has its own sites

### B.1 Storage (library format 12)

New table `object_sites`: `id`, `obj_kind` (`story` | `io`), `obj_id`, `site_id`, `state` (`publish` | `hold` | `remove`), `updated_at`. One row per object and site where a choice was made. No row means *not sent*. Changes go through `Tx` (undo, redo).

- **publish:** send it, and send its changes.
- **hold:** keep what the site has; send nothing new. Choosing Hold on something never sent means "not sent".
- **remove:** take it off that site (a Remove order, as an explicit choice with a confirmation).

`series_sites.ticked` stays and now means *allowed*. `series_parts.published` stays readable for older code, but `object_sites` decides from 0.14.

### B.2 Upgrade from format 11

- **Stories:** a Story with *Publish this Story* on gets `publish` on every site its Collection is ticked for. A Story that is live on a site whose Collection tick is off gets `hold` there (this is the owner's Mot Mot on Fotografia).
- **Image Objects:** a Ready one gets `publish` on every site that has *Send Image Objects* on and allows its Collection (a home-page one: its own site). A Draft one gets no rows.
- **Waiting Remove orders** that came from unticking a Collection (not from the owner's own Remove or Withdraw) are cancelled. Each gets the note "Not removed: from 0.14 a Collection tick is permission only. Choose Remove on the Story if you want it off this site."
- The upgrade writes a one-time report of what it set, like `meta.v7_report`, shown once and under Publish › Warnings.

### B.3 Choosing sites

- **Story tab:** a **Sites** section with one row per site that is not retired. Each row has the site name, a three-way switch (**Publish · Hold · Remove**) and the state on the site (*On site*, *Waiting*, *Held*, *Not sent*). A site where the Collection is not allowed shows its row greyed: "Not allowed: allow it on the Collection first" (with a link).
- **Image Object editor (right panel)** and **Image Objects tab:** the same **Sites** section. A site without *Send Image Objects* is greyed: "This site does not take Image Objects (Settings › Sites)".
- **New Story or Image Object:** it starts with no sites. A setting (Settings › Sites › *New Stories and Image Objects*) chooses **"No sites"** (default) or **"The sites their Collection is allowed on"**.
- **Many at once:** selecting several Stories (Collections module) or Image Objects (Image Objects tab) and choosing **Sites…** sets one site's state for all of them as one step.
- **"Publish this Story"** stays as a shortcut. Ticking it sets `publish` on every allowed site; unticking sets `hold`. Its label changes to "Publish on all allowed sites".

### B.4 Image Objects as their own unit

- An Image Object's orders come from **its own** site rows, independent of its Story's. A Story can be on Hold on a site while one of its Image Objects is updated there, and the other way round.
- **Ready / Draft keep their meaning:** only Ready Image Objects go. Draft on a site set to Publish means "the site keeps the last version it got".
- **Its page must be on the site** for now. When it is not, the order is Held with PUB-070, as in 0.12, and the check offers **"Publish its Story on <site> too"** (sets the Story's row to Publish). An Image Object that goes without its page is the direction for a later build (section F), not this one.
- **Kept with the Story:** the editor's status choice gains **Kept** beside Draft and Ready. A Kept Image Object stays with its Story, is sent nowhere, is listed under the Story in a separate "Kept" group, and can be turned back into a Draft at any time. Turning a published one to Kept asks whether to remove it from its sites (Remove orders) or leave the published version there (Hold). Stored as `status = 'kept'` (no new column).

### B.5 Orders (publish/orders.ts)

- `candidates()` takes each Story's and Image Object's site rows. **publish** with permission → new or update order. **hold** or no row → nothing. **remove** → a Remove order. No permission → nothing (A.3).
- A Collection record is a candidate when the Collection is allowed and one of its Stories is `publish` there.
- The order's `source` is `story sites` or `image object sites` (shown as "Story tab" / "Image Objects").

### B.6 "Where is it"

A small panel (Inspector tab **Sites**, available in the Collections module and the Image Objects editor). For the Collection, each Story and each Image Object, one line per site: the choice (Publish / Hold / Remove / —), the state (*On site since J-0007*, *Waiting in the queue*, *Held*, *Not sent*, *Not allowed*), and **Go to the order** / **Go to the job**.

## C. Posters you can see and place

### C.1 See what you are doing (Facets only)

1. **Words view** switch above the canvas for posters and for full-width images with the caption on the photo: **Show · Faint · Hide** (Faint = words and shade at 40%). It is remembered per computer.
2. The **crop and keep-visible boxes are always drawn above** the words and shade, with their tags.
3. **A click never replaces a box.** A box (crop, keep visible, text box, rectangle or circle mark) is only made by a drag of at least 1% of the photo. A click with a box tool on an existing box selects it.
4. **After drawing a box, the tool goes back to Select**, so the next click moves the box. Marks tools (Point, Arrow, Freehand) stay on, so several can be placed one after another; Esc returns to Select.
5. **Length warnings** beside every word box with a guide length (`maxLength`): "212 of 160". Also in the rough preview: words past the guide are shown faded.

### C.2 The Text box (IO Standard 0.3)

1. **New canvas tool Text box** (posters; full-width when *Caption* is *On the photo*). Drag to draw where the words go, then move and resize it with Select like the crop. It is drawn with a dashed outline and the tag "words". Its place is in fractions of the **crop** (not of the photo), so it moves with the crop.
2. **Style section additions** (only when a text box is drawn):
   - **Panel behind the words:** None · Dark · Light; **See-through** slider 0–100% (stored as opacity 0–1, default 0.6); **Corners:** Square · Rounded.
   - **Align:** Left · Centre · Right.
   - **Headline size:** Small · Medium · Large (default Medium). Full-width captions use the same sizes.
   - **Supporting line:** **Show all** · **Let the site shorten it** (to fit the box).
   - **Remove the text box** returns to the *Words go* setting.
3. **While a text box is drawn**, *Words go* is greyed with "The text box decides". The overall shade (gradient or tint) still works and can be combined with the panel.
4. **Canvas and rough preview** draw the box, the panel at its see-through value, the alignment and the sizes.
5. **Export** writes `textBox` exactly as IO Standard 0.3 §2. Change `IO_STANDARD` to `'0.3'`. A record without a text box is the same as in 0.2.

### C.3 Checks

- PUB-072 (Warn) also when the headline or supporting line is longer than its guide and *Show all* is chosen.
- New **PUB-075** (Warn): a text box smaller than 15% of the crop's width or height ("the site may not fit the words").

## D. Small fixes found in the 0.13 test

1. A poster created on a Story opens with its headline from the Story and **no supporting line**, never the Story's whole summary. (Check where the owner's 330-character supporting line came from and stop it, if Facets put it there.)
2. Publish › Jobs: the one-line status column must never push the numbers off the table on a narrow window (the line shortens with "…", the full text is in the tooltip and Details).

## E. Tests

- **Upgrade 11 → 12:** Stories with *Publish this Story* get `publish` on allowed sites; a live Story on a site no longer allowed gets `hold`; a waiting Remove order from an untick is cancelled with its note; the report lists them.
- **Permission:** withdrawing it makes no order; the notice counts what is still on the site; *Choose what to remove* makes Remove orders only for what is ticked.
- **Per object:** a Story on Publish for site A and Hold for site B gets an order only for A. An Image Object on Publish for B goes while its Story is Hold on B, provided its page is on B; otherwise PUB-070 with the *Publish its Story there too* action.
- **Kept:** a Kept Image Object makes no order; Kept from published asks, and Remove or Hold follows the answer.
- **Text box:** export matches `io/v0.3.example.json` field for field; a 0.2 record with no text box comes out unchanged apart from `standard: "0.3"`; a click never replaces a box; the tool returns to Select after a drag.
- **Words:** `tests/words.ts` passes with "Allowed on", "Kept", "Text box".

## F. Not in this build (next, in this order)

1. **An Image Object without its page:** an Image Object can go to a site where its Story is not published (the smallest unit of publication). This needs the Web Content Standard and the site to accept an Image Object whose owner page is absent, with its photos delivered for it alone. To be agreed with the site team.
2. Map Group, Story Icon and Story Bar; Comparison Pair; per-site preview profiles (0.13 spec §E).
3. The Editorial Exchange copy in `SCMWJTT/photo` brought to 1.4.

## G. Acceptance (the owner)

1. After installing, Mot Mot shows **Held** on Fotografia and nothing is queued to remove it. On the IO site it shows **On site**.
2. Allow a second site on the Collection: nothing is queued. Set one Story to Publish there: only that Story (and the Collection page) is queued.
3. Set one Image Object to Publish on the IO site and its Story to Hold: only the Image Object is queued.
4. Make an Image Object **Kept**: it shows under its Story as Kept, and no order appears.
5. On a poster, draw the keep-visible box around the bird, set Words view to Faint, then draw a **Text box** on the left with a dark panel at 60%, Left aligned, Large headline. Click inside the keep box: it is selected, not replaced. Publish; the site shows it once the site team has 0.3.
