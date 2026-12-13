# Facets 0.15.0: maps for Stories (Map Group, Story Icon, Story Bar) and the Comparison Pair

**Written 13 December 2026, for the owner's agreement · one build · installer `Facets-Setup-0.15.0.exe` · © Cynmark Systems Limited**

Read `docs/HANDOVER.md` first (sections 10.17 to 10.21 for 0.12 to 0.14). This spec assumes 0.14 works as built (the owner is still testing it). The site team's contract is **[IO Standard 0.4](IO_Standard_0.4.md)** with [io/v0.4.example.json](io/v0.4.example.json). The long-term shape of these types is in the [1.0 draft](Image_Object_Standard.md) §4; 0.4 is a working subset of it with the same field names.

**Why.** Image Objects work from Facets through the editorial loop to publishing for eight types, but the map side is still only a simple Map Inset (a dot per photo). The original plan ([Facets_Image_Objects_Spec.md](Facets_Image_Objects_Spec.md) §4) and every build since (0.12 §8, 0.13 §E, 0.14 §F) put the map types next: **Map Group**, **Story Icon** and **Story Bar**. They are how a Story shows on a map: a marker you can open, its photos where they were taken, in an order and with words the author chose.

**Agreed with the owner (13 Dec 2026):** 0.15 also brings the **Comparison Pair**, the last group type of the original set, so every type of the original plan can be tested together. With it Facets has all eleven types of the 1.0 draft register plus the Comparison Pair (twelve).

**Ground rules (unchanged):** migrations only add; never change image files; the owner sees **Collection**, **Story**, **Image Object**; positions come only from what the delivery already publishes (never from private data); another team builds the sites; one installer. Every new Image Object chooses its own sites, as in 0.14.

**Build order:** A → B → C → D → E → F. A is the biggest. No new library format is needed (everything fits the Image Object's own data).

---

## A. Map Group

### A.1 What it is

A Story told on a map in three levels:

1. **Cover**: one photo that stands for the Story on the map, with a short **title** and a **description**.
2. **Groups** (one or more, in order): each has a **Representative** photo with its own title and description.
3. **Members**: the photos under each group, in order (at least one per group).

On the site, the Cover marker opens the Representatives; a Representative opens its Members; a Member opens the photo. Markers are round thumbnails at each photo's published position.

Typical groups: the child Stories (Snowy Egret › Fishing, In flight), the visits to a place (each return visit a group), or the places along a route.

**Rules:**
- A photo is used once per Map Group (Cover, Representatives and Members are all different photos). A Member belongs to one group.
- Owner: a **Story** (its photos) or a **Collection** (photos from any of its Stories).
- Photos are chosen from the owner's photos, plus (for a Collection) its Stories' photos.
- **Guides, not limits:** 2 to 8 groups; up to 12 Members per group. Outside them Facets warns but allows it.
- **Words:** title up to 60 characters; description up to 300 characters (about 50 words). Cover and every Representative need both before the Map Group can be Ready. Members need no words (they use the Story's or the photo's own title and caption) but can have a title and caption for this use, as in other types.
- **Anchor** (where the map centres): the Story's position (default: its own map position, else its cover's, as Web Content Standard 1.6 §6.3), or a chosen photo.
- **Where it shows:** on the page, like other Image Objects (lead, in the write-up, or after the write-up), and, when **Use on the Atlas** is ticked (default on for a Story owner), as the Story's map on the site's Atlas.

### A.2 Making one in Facets

1. **Create:** from the Image Objects tab (New › Map Group), or from a Story's menu › **Make the map set…** (section D).
2. **The Map Group editor** uses the usual three panes:
   - **Left:** the owner's photos as tiles. Photos without a published position carry a small "no position" mark.
   - **Middle:** an outline with **Cover** at the top, the groups under it, each group with its Representative and Members. Drag tiles in from the left. Drag rows to reorder and between groups. Right-click a photo › **Make Representative**, **Make Cover**, **Remove**. Under the outline is a real map (the Map module's map) showing the markers, with the level you are on picked out.
   - **Right:** the words for what is selected (title, description, caption, alt), the anchor, **Use on the Atlas**, the place on the page, and Sites (as 0.14).
3. **Quick fill** (button at the top of the outline, each one previewed before it replaces anything):
   - **From the child Stories:** one group per child Story; Representative = that Story's cover; Members = its other photos (up to 12, its key photos first); titles from the Story names; descriptions from the Stories' summaries when they have them.
   - **By visit:** groups split where photos are more than 3 hours apart or on different days (the Propose Shoots rule). Representative = the visit's first key photo, else its first photo. Titles are dates.
   - **By place:** one group per Place (Facet) the photos carry; photos without one go to "Other".
   - Cover = the Story's cover in every case.
4. **Rough preview:** the map with the markers as round thumbnails, then click-through of the three levels as the site will do it, and the plain list a reader without a map gets.

### A.3 Checks

- **Missing words** on the Cover or a Representative: PUB-072 (Warn, as for other incomplete Image Objects; Mark Ready asks for them first).
- **A photo with no published position:** **PUB-076** (Warn). It stays in the list but has no marker. If the Cover and every Representative lack a position, the site shows the list only, and the warning says so.
- **A photo that is not in the delivery** (its Story is not on that site): PUB-071 as now; the photo is left out, and a group left without a Representative is left out with it.

## B. Story Icon

A small square marker that stands for a Story: on the Atlas and in lists of Stories.

- Owner and destination: one **Story**. One photo (its cover by default), cut to a **square** crop in the canvas (crop tool locked to 1:1).
- Option: **Show the number of photos** (`showCount`, off by default). The site counts the Story's photos it holds.
- No words of its own (the site uses the Story's title).
- Place: **On the Atlas** (a new place, `atlas`): not on the page. One per Story per site; if there are several, the lowest order wins.

## C. Story Bar

A strip that introduces a Story beside a large map: a lead photo, a headline, a short summary, and a row of thumbnails.

- Owner and destination: one **Story**. One lead photo (its cover by default).
- Thumbnails: **from a Map Group** (choose one of the Story's Map Groups; the site takes Cover, then each Representative followed by its Members) **or** **its own list** (pick and order photos, as for a Photo Sequence).
- Words: **headline** (default: the Story's headline or name, up to 60) and **summary** (optional, up to 200).
- Place: **On the Atlas** (beside the map when the Story is opened there) or **after the write-up** on the page.
- A Map Group can name its Story Bar (**Story Bar to show with it**), so the site shows them together.

## D. Map Inset and "Make the map set"

1. **Map Inset** gains an optional **Map Group to use**: the small map starts as the Story's marker and opens into that Map Group's levels. Without one it works exactly as now.
2. **Make the map set…** (Story menu, and a button in the Image Objects tab): one step that makes a **Map Group** (quick fill from the child Stories if the Story has any, else by visit), a **Story Icon** and a **Story Bar** (thumbnails from that Map Group), all linked, all Draft, Cover from the Story. Undo removes all three. Each starts with the sites the setting in Settings › Sites gives new Image Objects (0.14).
3. **Links between Image Objects** (Map Group ↔ Story Bar, Map Inset → Map Group) are by Image Object. If the linked one does not go to that site, the link is left out of what is sent and **PUB-077** (Warn) says so; both still go.

## E. Comparison Pair

Two photos side by side, in a set order, each with a short label, and one caption that says what the pair shows: before and after, male and female, dry season and wet season, then and now.

- Owner: a **Story**, a **Collection** or the **site** (home page), like a Photo Sequence. Place: **in the write-up** or **after the write-up**.
- **Photos:** exactly **two different** photos, in order (first = left, or top when stacked). Each can have its own crop and keep-visible area (canvas tools as for a Full-width image).
- **Words:** **caption** (required, up to 220: what the comparison shows); **headline** (optional, up to 60); each photo's **label** (required, up to 32, e.g. "Before", "Male"); each photo may have its own caption and alt text.
- **View** (option): **Side by side** (default) or **Slider** (one photo over the other with a handle to drag across; best when both photos have the same framing). The site may fall back to side by side.
- **Check:** with Slider, if the two crops differ in shape by more than 10%, **PUB-078** (Warn): "The two photos have different shapes; the slider works best with the same crop."
- **Editor:** the Photo Sequence list with two places, a **Swap** button, and the label above each photo; the rough preview shows both views.
- Missing caption or labels: PUB-072 as for other incomplete Image Objects; the same photo twice is not allowed.

## F. Words through the editorial loop (Editorial Exchange 1.5)

1. A Story or Collection request with Image Objects (1.4) now also carries its **Map Groups** and **Story Bars**:
   - **Map Group:** the Cover and each group, with one image per group (the Representative large, its Members as a strip) and the place names the photos carry (Place and Location names only, never coordinates). The writer returns the Cover's and each Representative's **title** and **description**, and may return Members' captions.
   - **Story Bar:** **headline** and **summary**.
   - **Comparison Pair:** both photos (each cut to its crop), the caption, the headline and each photo's **label**.
   - **Story Icon** and **Map Inset**: no words; not sent.
2. Fields: `io.map` (Map Group titles and descriptions) is added to `io.text`, `io.items` and `io.marks`. The Comparison Pair's words use the existing `io.text` (caption, headline) and `io.items` (label = the item's `title`, caption). The writer's limits are those of A.1, C and E.
3. Review and **Approve and queue** work as in 1.4: field by field, then the Image Objects are marked Ready and queued.
4. Request folders carry `standards/IO_Standard_0.4.md`. **Editorial Exchange Standard 1.5** is written in this build (only additions), and the identical copy goes into `SCMWJTT/photo` (which is still at 1.3: bring it to 1.5 in the same change).

## G. Publishing (IO Standard 0.4)

- `IO_STANDARD = '0.4'`. Export as IO Standard 0.4 §2 to §5 and §8 (Comparison Pair); records of the eight older types are unchanged.
- New place `atlas` for Story Icon and Story Bar; Map Group's `atlas: true` when **Use on the Atlas** is ticked.
- Rules PUB-076, PUB-077 and PUB-078 (Warn) in `rules.ts` and `docs/Error_Codes.md`.
- Orders, sites, Kept, Hold and Remove work exactly as in 0.14.

## H. Small items in this build

1. **Map tiles in the editor** come from the same tile source as the Map module; when offline, the outline and the list still work and the map says "Map not available offline".
2. **The Image Objects tab** lists the four new types with icons, and shows for a Map Group "3 groups · 18 photos · 2 without a position".

## I. Not in this build (next, in this order)

1. **An Image Object without its page** (0.14 §F.1; needs the Web Content Standard and the site team).
2. **Previews per site** (each site's own look in the rough preview).
3. Perspectives on Image Objects; VIP images; the IO 1.0 rules (privacy, accuracy, revision history); Fotografia taking Image Objects.

## J. Acceptance (the owner, on io.cynmark.app with the Birds of Trinidad and Tobago sample)

1. On **Snowy Egret**, choose **Make the map set…**: a Map Group with two groups (**Fishing**, **In flight**), a Story Icon and a Story Bar appear as Draft, linked. Undo removes all three; Redo brings them back.
2. In the Map Group editor, move one photo from *Fishing* to *In flight*, make another photo the Representative of *Fishing*, and check the map and the rough preview follow.
3. Make an editorial request for the Collection with Image Objects "Only those missing words". ChatGPT returns titles and descriptions for the Cover and both Representatives and a Story Bar headline and summary. Review, accept, **Approve and queue**.
4. Set the three to Publish on the IO site and publish. The queue shows three Image Object orders; the job goes Live. The site shows the Story Icon on its Atlas, the Map Group opening Cover › groups › photos, and the Story Bar beside it (once the site team has 0.4).
5. Remove the position from one Member (Locate › clear): Publish shows PUB-076 for it, and it still appears in the list.
6. Set the Story Bar to Hold on the IO site and change the Map Group: only the Map Group is queued; its link to the bar is still sent because the bar is on the site. Set the Story Bar to Remove: PUB-077 appears on the Map Group order, and the link is left out.
7. On **Snowy Egret** (or any Story with two related photos) make a **Comparison Pair** (e.g. a *Fishing* and an *In flight* photo), Swap them, give the labels, set View to Slider with different crops: PUB-078 shows. Include it in the editorial request: the writer returns the caption and both labels. Publish: the site shows the pair with its labels and caption.

---

## For the developer

- **Type register** (`src/shared/io-types.ts`): add `map-group`, `story-icon`, `story-bar`, `comparison-pair` to `IOType` and `IO_TYPES` (owners, slots, photo counts, text fields, tools: Story Icon `crop` with a fixed 1:1 aspect; Map Group and Story Bar no canvas tools beyond crop per photo). Add slot `atlas` (Story Icon, Story Bar). Add to `IOData`: `groups?: { representative: IOItem; members: IOItem[] }[]`, `cover` stays `items[0]`, `mapAnchor?: { kind: 'story-position' } | { kind: 'photo'; photo: number }`, `atlas?: boolean`, `links?: { storyBar?: number; mapGroup?: number }` (Image Object row ids), `showCount?: boolean`, `thumbs?: number[]` (Story Bar's own list). `IO_LIMITS`: `description: 300`. `cleanData` keeps them; the "a photo once per Map Group" rule is enforced there.
- **Editor:** a new middle pane for Map Group (outline + Leaflet map, reusing the Map module's map component); Story Bar and Comparison Pair use the Photo Sequence list (Comparison Pair: two places, Swap, label per photo); Story Icon uses the canvas with the crop locked square.
- **Quick fill** in `services/imageobjects.ts` (`fillMapGroup(lib, ioId, how)`), returning a preview before it is applied; **Make the map set** as one `Tx` (`makeMapSet`).
- **Export** (`publish/io.ts`): §2 to §5 of IO Standard 0.4. Photos map to Photo IDs as now; groups whose Representative is not in the delivery are left out; `mapGroupId` / `storyBarId` written only when the linked Image Object goes to that site (PUB-077 otherwise); PUB-076 per photo without a position in the delivery.
- **Editorial** (`services/editorial`): request › `imageObjects` entries for `map-group` (with `groups`, place names, one image per group) and `story-bar`; response paths `map.cover.title`, `map.cover.description`, `map.groups[g].title`, `map.groups[g].description`, `items[n].caption`; review rows as for 1.4.
- **Tests** (`tests/v015.test.ts`): export equals `io/v0.4.example.json` field for field; quick fill from child Stories and by visit; a photo once per Map Group; Make the map set and its undo; links left out with PUB-077; PUB-076; Comparison Pair export, required labels and PUB-078; editorial request and import for a Map Group; words still pass `tests/words.ts`.
