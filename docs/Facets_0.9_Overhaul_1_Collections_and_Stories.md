# Facets 0.9, Overhaul 1: Collections, Stories and Facets

> **IMPORTANT: this is the first brief for the next update (0.9).**
> 0.9 is not one feature. It is a **series of overhauls** that clean up and restructure Facets. This document is **Overhaul 1 of that series**: the new names and the structure behind them. Later overhauls (section 13) build on it, starting with simplifying the interface, which has become too busy and complicated.

Version 1.0, 7 December 2026. Agreed with the owner (Wilmark). © Cynmark Systems Limited.

This document wins over `Facets_Requirements.md`, `Facets_0.7_Spec.md` and `HANDOVER.md` where they differ. Read `HANDOVER.md` first for the current state of the code.

---

## 0. Session brief (what the build session does)

1. Read, in this order: `docs/HANDOVER.md`, this document, `docs/Web_Content_Standard.md` (1.4), `docs/Editorial_Exchange_Standard.md` (1.1), `docs/Feature_Standard.md` (1.1), then `docs/Facets_0.7_Spec.md` §2 (Series and Parts as built).
2. Do **not** start building Overhaul 1 alone unless the owner says so. 0.9 is planned as a set of overhauls. The owner prefers **one complete installer** covering the whole workflow over intermediate test builds. Check with him which overhauls go into the installer before building.
3. **Never break an existing library**: migrations only add (section 10). Every Series, Part, Feature Part, keyword, Working group and publishing record must come through intact.
4. **Permanent identities never change** (Photo IDs, `SER-` IDs, Part ids, node IDs). Only the words the owner sees change, plus new fields.
5. Add automated tests for every rule marked **[test]**. Screenshot every changed screen before release.
6. Update `docs/HANDOVER.md`, `README.md` and `CLAUDE.md` at the end.

---

## 1. Why this overhaul

Facets grew along a photographer's workflow: Filter › Lightroom › Facets › website. That workflow used to stop at Lightroom. Facets carries it all the way to publishing. Two things now need fixing.

1. **The names are photographer's jargon.** "Series" and "Parts" mean little to a travel blogger, an estate agent or a restaurant owner. The longer goal is wider than photographers: anyone whose business depends on photos with written context, updated often (travel, real estate, food, beauty, construction, tourism, heritage). The owner sees Facets as a step above content platforms like Wix or Substack. You go from photos and writing to your own published site, which you fully control, at almost no cost (a domain plus free GitHub and Cloudflare).
2. **The real strength of the structure was hidden.** Facets does more than put photos into groups. It builds a **structured visual knowledge base**, where every narrative unit can be classified on its own terms. That needs to be clear in the names, the interface and the data.

---

## 2. What Facets is (the definition)

> **Facets turns photographs into a structured, classified and written body of content, and publishes it to your own website.**
> **Collections** provide context. **Stories** establish narratives. **Nested Stories** develop those narratives. **Facets** connect the whole body of content across several dimensions.

There are two independent ways of organising the same content:

| Dimension | What it is | What it gives |
|---|---|---|
| **Hierarchy** | Collection › Story › Story › Story | Context and narrative: where a Story sits, what it belongs to |
| **Cross-Facet classification** | Each Collection and each Story has its own Primary Facet and Secondary Facets | Discovery: everything about birds, every Carnival, every heritage site, across the whole archive |

The hierarchy never limits the classification. **This is the core idea of Facets.** See section 6.

---

## 3. The renaming (global)

Every word the owner sees changes everywhere: menus, module names, tabs, context menus, buttons, messages, help text, the status bar, exports, request files, Settings and the README. **[test]**: no visible "Series" or "Part" text remains in the interface (a check over the language strings).

| Was (0.8) | Now (0.9) | Notes |
|---|---|---|
| Series | **Collection** | The context: a trip, a place, an event, a listing, a menu |
| Part | **Story** | A narrative inside a Collection |
| Sub-part, sub-sub-part | **Story** (nested) | Every level is called Story. The path shows the nesting: *The Zoo › Birds* |
| Feature Part | **Feature Story** | A Story marked as long-form (section 7) |
| "Not in a part" | **Not in a Story** | Collection members in no Story |
| Series module | **Collections** module | |
| Series tab (inspector) | **Collection** tab, showing Collection or Story fields depending on focus | |
| `SER-12: Short` (displayed) | **`COL-12: Short`** (displayed) | The stored ID `SER-000012` **does not change** (permanent identity). Only the displayed prefix changes |
| Facet trees / keyword hierarchies | **Facets** and their **Facet Taxonomies** | |
| Working group | **Working group** (unchanged) | Temporary sorting, never published |
| Set, Shoot | unchanged | |
| Place, Location | unchanged (section 5) | |

Internal names in the code and database (`series`, `series_parts`, …) may stay as they are. Only what the owner sees must change. The build session decides; renaming tables is **not** required and must not risk the library.

---

## 4. What is fixed and what users define

### 4.1 Fixed (built into Facets; users cannot change it)
- The **six Facets** and their names (section 5), plus Location as geo data.
- The structure **Collection › Story › Story › Story**: at most **three Story levels** below a Collection.
- **One Primary Facet** per Collection and per Story (needed to publish), and up to **two Secondary Facets**.
- The core photo fields: title, caption, alt text, date, GPS, elevation, camera details, copyright, creator, rating.
- Identity: the code registry, IDs never reused.
- The publishing standard (`Web_Content_Standard.md`) and the editorial exchange.

Keeping these fixed is deliberate. Website templates, search engine labels (later overhaul) and AI editorial requests all depend on them. If a user could rename "Subject" to "Services", every connection to the website would break.

### 4.2 Defined by the user
- **Every term inside each Facet**, as a Facet Taxonomy (Subject › Living things › Birds › Hummingbirds › Copper-rumped). Depth and words are the user's own. One photographer builds birds and mammals; another builds pumps, pipelines and plant.
- Collection and Story names, write-ups, covers, key photos.
- Later: **starter taxonomies** for each kind of business (travel, real estate, food…) offered as presets at setup, then edited freely. They supply terms, never new Facets.

The Facets stay few and broad. New distinctions are made **inside** a Facet, never by adding Facets.

---

## 5. The six Facets, and Location

| Facet | Question | Example |
|---|---|---|
| **Subject** | What is shown? | Birds, lighthouses, cocoa pods |
| **Activity** | What is being done? | Fishing, harvesting, feeding animals |
| **Event** | Which occasion? | Carnival 2026, a regatta |
| **People** | Who is the focus? (names Private by default) | Fishermen, a band, a named person |
| **Theme** | What bigger idea? | Heritage, change, abandonment |
| **Place** | Which named place of interest is this about? | Queen's Park Savannah, Maracas Bay, Pitch Lake |

**Location is not a Facet.** It is geo data: GPS, elevation, country › region › area, the map pin. It feeds the Atlas, is stripped from published images and kept in sidecars, and can *suggest* Place terms. It never classifies anything.

**Place vs Location (owner's decision of 24 Nov 2026, confirmed 7 Dec 2026):** Place is a place of interest with a real name. Location is where it is on the earth. An earlier summary made "Location" the sixth Facet. **That was an error**; the 24 November decision stands. A Place entry may be cross-referenced to a Location entry, as now.

Photography technique (macro, aerial…) is still not a Facet.

---

## 6. Stories have their own identity (the core of this overhaul)

### 6.1 The rule
**A Story is classified on its own terms, not by its parent.** The Collection gives context. It does not decide what its Stories are about. Each Story, at every level, can have a different Primary Facet from its Collection and from its parent Story. This gives the archive a versatility rarely seen in photo software: the same body of work can be read as places, as wildlife, as events or as themes, and every route lands on real narrative pages, not just piles of tagged photos.

Example:

```
Queen's Park Savannah ............ Collection   Primary: Place
├─ The Zoo ....................... Story        Primary: Subject   (Zoos)
│  ├─ Birds ...................... Story        Primary: Subject   (Birds)      Secondary: Place
│  └─ Feeding time ............... Story        Primary: Activity  (Feeding animals)
├─ Carnival on the Savannah ...... Story        Primary: Event     (Carnival 2026)  Secondary: People, Theme
├─ President's House ............. Story        Primary: Place     (President's House)  Secondary: Theme (Heritage)
└─ Chancellor Hill ............... Story        Primary: Place     (Chancellor Hill)
```

### 6.2 What "own identity" means. Every Story, at every level, has its own:
| Field | Notes |
|---|---|
| Name | Required |
| Permanent id | Kept from the Part id; never reused |
| **Web address (slug)** | Its own page: `/collections/<collection>/<story>/<story>/`. Follows the name until first published, then frozen; old slugs kept for redirects **[test]** |
| **Primary Facet** | **Any** keyword in **any** Facet. The 0.7 rule that a Part's Primary must sit under the Series' Primary is **removed** **[test]** |
| **Secondary Facets** | Up to two, any Facet (new for Stories) **[test]** |
| Supporting keywords | As Collections have |
| Summary and write-up | As now |
| Cover and key photos | As now |
| **Publish status** | Its own: a Story can be published while its sibling is not. An unpublished Story's photos still publish through the Collection. Its own page and text do not **[test]** |
| Feature flag | Section 7 |
| Date label, private notes | As now |

A photo can be in several Stories (unchanged).

### 6.3 What a Story takes from its parent: position only
- Its place in the path (*Queen's Park Savannah › The Zoo › Birds*) and the shared context on the website (breadcrumbs, links up and down).
- **Nothing is copied automatically.** When a new Story is made, Facets may **offer** the parent's Facets as a starting point (one click to accept). The default is empty. **[test]**: changing a parent's Primary Facet changes no Story's Facets.
- Publishing a Story requires its Collection to be published (a page needs its context). **[test]**

### 6.4 Collections
- Unchanged from Series in what they hold (title, short name, slug, summary, narrative, cover, featured photos, members, dates, privacy, status), plus the renaming.
- One Primary Facet (needed to publish) and up to two Secondary Facets, as now.
- A Collection does not have to be uniform. It sets context. Its Stories can be about quite different things.

### 6.5 Rules kept from 0.7
Three Story levels at most (a fourth is refused with a plain message). New Stories go to the top of their level. Deleting a Story: its photos go to the parent, its child Stories move up. Removing a photo from the Collection removes it from every Story. Permanent Collection deletion, as now.

---

## 7. Feature Stories

A **Feature Story** is a Story marked as long-form: a fuller write-up with media, editorial hooks and key photos (Feature Standard 1.1, renamed). More than one per Collection is allowed. It is a Story in every other way: own Facets, own address, own publish status. The existing Feature Parts and Feature tags migrate to Feature Stories with their slugs unchanged. **[test]**

---

## 8. How Stories emerge from classification

Stories can be made in two directions.

1. **Top-down (0.9):** the user creates Stories and puts photos in them, as now. 0.9 adds quicker ways to make a Story from what is already classified:
   - **Make a Story from these photos** (selection in a Collection).
   - **Make a Story from a keyword**: in a Collection, right-click a Facet keyword that some of its photos carry › *Make a Story "Birds" (38 photos)*. The new Story's Primary Facet is set to that keyword (the owner may change it). **[test]**
   - **Make a Story from a Working group**, when the group's photos are already in the Collection.
2. **Bottom-up (later overhaul, not 0.9):** Facets **suggests** Stories from patterns in a Collection's classification: a keyword shared by many photos, a cluster of GPS points, a gap in time (a return visit), a group of People tags.

**The rule for both:** classification proposes, the owner decides. A Story becomes real only when confirmed. A Story is a published page with an address and a write-up, so it is never a live search that changes when tags change.

---

## 9. Standards and the website

### 9.1 Web Content Standard 1.5 (both repositories, identical copies)
All additive. A 1.4 site keeps working.
- **Words:** the standard is rewritten with Collection and Story. File and field names used by 1.4 sites **stay** (`series.json`, `parts`). New readers may use the new names where the standard adds them.
- **Story identity:** each Story entry gains `slug`, `previousSlugs`, `primary` (node id), `secondary` (node ids), `keywords`, `published` (true/false), `kind` (`story` or `feature`; `part` still accepted).
- **Addresses:** Collections at `/collections/<slug>/`, Stories at `/collections/<slug>/<story slug>/…`. The old `/series/<slug>/` addresses **redirect** to the new ones, so search engines and old links keep working. **[test]** for the redirect list in a delivery.
- **Albums** gain Stories as well as photos: a Story whose Primary or Secondary Facet is a node appears in that node's Album. This is how cross-Facet discovery reaches the site.
- The Fotografia website session updates its pages (Collection page, Story pages, Album listing of Stories) after 0.9. That is the website session's job. Leave a note in `SCMWJTT/photo/docs/HANDOVER.md`.

### 9.2 Editorial Exchange Standard 1.2 and Feature Standard 1.2
- Request types become `collection` and `story`; `series` and `part` are still accepted on import. **[test]**
- The writer's brief and house style use the new words.
- A `story` request includes the Story's own Facets, not its parent's.

---

## 10. Library migration (format 7; only adds)

Backup first, as always. **[test]** with a copy of a 0.8 library.
- Every Series becomes a Collection (same row, same ID). Every Part becomes a Story with the same id, members, order, cover, write-up and key photos.
- A Part's optional Primary Facet becomes the Story's Primary Facet. Parts without one get none (the owner sets them; Publish lists them under Warnings, not Blocked, because unpublished Stories do not block a Collection).
- New columns or tables for Story Secondary Facets, supporting keywords, slug, previous slugs and publish status. **Existing published Parts start as published Stories** so the next publish changes nothing visible except addresses.
- Feature Parts become Feature Stories (section 7).
- A 0.8 Facets refuses to open a format 7 library with a plain message (as before).

---

## 11. Interface changes in Overhaul 1

Keep it small. Overhaul 2 simplifies the whole interface, so Overhaul 1 adds as little as possible.
- The renaming everywhere (section 3).
- **Collections module:** the Structure tree shows each Story with a small coloured Facet mark for its Primary Facet, so the different classifications are visible at a glance. Hover shows the full Facets.
- The Collection tab, with a Story in focus, shows the Story's own Facets block (Primary, Secondary, supporting), the same control as for a Collection, with an **"Offer parent's Facets"** link (section 6.3), plus slug and publish status.
- **Hierarchies › Website view** counts Stories as well as photos per node.
- The three "Make a Story from…" actions of section 8, in the context menus where they belong, within the 0.7 context-menu rule (at most about eight items).

---

## 12. Principles that guide all 0.9 overhauls

Agreed in the 7 December 2026 discussion about the longer goal:
1. **Lightroom is one way in, not the only one.** The structure of Facets must never depend on how photos arrived. A phone user with no Lightroom must be able to use it (phone file names repeat, so identity always comes from Facets).
2. **Fixed framework, user vocabulary** (section 4).
3. **Ownership and near-zero cost** are the selling points: the content is plain files on the user's own GitHub and Cloudflare. Setup must become simple enough for non-technical users.
4. **Privacy by default:** GPS never in published images; warn about faces, children and number plates.
5. **Remove before adding.** Each overhaul should leave the interface simpler than it found it.

---

## 13. The 0.9 overhaul series (planned; each gets its own brief)

| # | Overhaul | Status |
|---|---|---|
| **1** | **Collections, Stories and Facets**: names, Story identity, standards 1.5 / 1.2 (this document) | **Agreed, 7 Dec 2026** |
| 2 | **Interface clean-up**: the interface has become too busy and complicated; simplify modules, panels, menus and tabs | Owner's notes to come |
| later | Candidates from the 7 Dec discussion, not yet scheduled: bottom-up Story suggestions (section 8); a phone path without Lightroom (basic crop/rotate, phone import); starter taxonomies per business type; SEO built into publishing (titles, descriptions, structured data by Primary Facet, sitemaps, sharing previews, an SEO check before publishing); Microsoft Store release (MSIX); Mac version | Discussion only |

---

## 14. Decisions (7 December 2026)

| Decision |
|---|
| 0.9 is a series of overhauls; this is Overhaul 1, marked important for the next update |
| Series → **Collection**, Part → **Story** (every level), Feature Part → **Feature Story**; Working groups unchanged |
| Six Facets: Subject, Activity, Event, People, Theme, **Place**. **Location stays geo data, not a Facet** (the summary that said otherwise was an error) |
| **Stories have their own identity**: own Primary and Secondary Facets from any Facet, own address, own write-up, own publish status. They take only their position from the parent; the parent's Facets are offered, never copied |
| Fixed: the six Facets, the three-level structure, Primary/Secondary rules, core fields, identity, standards. User-defined: everything inside the Facet Taxonomies |
| Stories from classification: "Make a Story from…" actions in 0.9; automatic suggestions later; always confirmed by the owner |
| Stored IDs never change; displayed `SER-12` becomes `COL-12` |
| Website addresses move to `/collections/`, with redirects from `/series/` |
