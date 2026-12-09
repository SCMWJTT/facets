# The Living Story Tree: where Facets 0.9.1 stands

Version 0.1 (draft for discussion), 9 December 2026. © Cynmark Systems Limited.

Compares Facets **0.9.1** (8 Dec 2026) with `Living_Story_Tree.md` and lists what has to be built to close the gaps: fields, screens, rules and standards. Nothing here is agreed for a build yet. Open points in the Living Story Tree document must be settled first where marked.

---

## 1. Summary

Facets 0.9.1 already has the **skeleton** of the Living Story Tree: Collections, Stories nested three deep with their own identity and Facets, shared images, permanent IDs and redirects, publish history, and an editorial exchange. What it lacks is the **life**: Perspectives, milestones, Stories that start before their images, a Collection whose scope is shown to grow, and the restructuring and branching tools that let the tree change shape.

| Area | 0.9.1 | Gap |
|---|---|---|
| Story identity, nesting, own Facets | Built | Small: wording (parent/child), intention field |
| Image layers 1 to 3 | Built | None in principle; layer 2/3 boundary to confirm |
| Story base layer | Mostly built | Intention, needs, stage, sources, map position |
| Child pool drawn from parent | Partly | Rule to enforce (adding to a child adds to the parent) |
| Perspectives | Not built | **The largest change** |
| Story captions per Perspective | Not built | Part of Perspectives |
| Collection growth (origin, scope, coverage, wanted, stage) | Partly (summary, narrative, sources) | New fields and a coverage panel |
| Review prompts | Not built | New |
| Milestones | Not built (only undo history and publish history) | New |
| Branching | Not built | New |
| Restructure: split, merge, promote | Move only | New |
| Stages (Seed, Growing, Mature, Resting) | Not built (status is a publishing status) | New |
| Websites and editorial standards | Built for one telling per Story | Must carry Perspectives and update notes |

## 2. Element by element

### 2.1 Images (layers 1 to 3)
**Today:** files never changed; facts, identities, keywords, privacy and the image's own title, caption and alt text are held once per image and shared by every Collection and Story. A photo can be in several Collections and Stories.
**Gap:** none structural. Two points to confirm:
- Keywords on an image are facts (layer 2). Story keywords already live on the Story. Keep it that way.
- Feature notes on photos are already per Story (0.9). They move to the Perspective with the Feature.

### 2.2 The Story base layer (layer 4)
| Field | 0.9.1 | Action |
|---|---|---|
| Name, permanent ID, slug, frozen slug, previous slugs | Built | Keep |
| Primary Facet, up to two Secondary, supporting keywords | Built | Keep (Theme placement **Open**) |
| Cover | Built | Keep on the base layer (proposed) |
| Pool of images | Built as members (own photos plus children's) | Keep; enforce "adding to a child adds to the parent" |
| Date label, private notes, brief for writers | Built | Keep |
| Publish switch | Built | Moves to Perspective × site (see 2.3) |
| **Intention** ("This Story shows ___") | Missing | **Add** (text) |
| **Needs** (imagery, context, details still wanted; a shot list) | Missing | **Add** (short list of items, each open or met) |
| **Stage** (Seed, Growing, Mature, Resting) | Missing | **Add** (choice; Seed when empty) |
| **Sources** | Missing (Collections have it) | **Add** (discussed in 0.9.1, needs format 8) |
| **Map position** (optional) | Missing (taken from the cover or centre of photos) | **Add** (discussed in 0.9.1) |
| **Origin** (branched from which Story and milestone) | Missing | **Add** (set by Facets) |
| Empty Story (no images) | Possible (a Story can be created empty) | Allow publishing rules to treat it as Seed (never publishes empty) |

### 2.3 Perspectives (layer 5): the largest gap
**Today:** each Story has exactly one telling: one summary, one narrative (write-up), key photos, one publish switch, and the photos' own captions.

**To build:**
- **Library Perspectives** (new list in Settings or a left-pane section): name, reader, purpose, house voice, default takeaway.
- **Story Perspective** (one row per Story per Perspective it uses):

| Field | Meaning |
|---|---|
| Perspective | Which library Perspective |
| Headline | Optional; falls back to the Story name |
| Summary | Today's Story summary moves here |
| Narrative | Today's Story write-up moves here |
| Reader note | Who it is for in this Story, if more specific than the library Perspective |
| Takeaway | Knowledge, appreciation, understanding, experience, discovery, connection |
| What next | The reader's next step (link, enquiry, another Story) |
| Selection and order | Which images of the pool it uses, in which order (default: all, in the Story's order) |
| Image roles | Key, Supporting (and Feature roles) |
| Image texts | Title and caption per image for this Perspective; empty = the image's default description |
| Feature article | If the Feature becomes a form of a Perspective (**Open**) |
| Editorial state | Today's state, per Perspective |
| Published to | Which sites carry this Perspective |

- **Interface:** a Perspective switch at the top of the Story section in the Collections module and in the Story Inspector tab; a single-Perspective library shows no switch at all (Interface principle 10).
- **Migration (format 8):** every library gets one Perspective named *General*; every Story's summary, write-up, key photos, Feature notes, editorial state and publish switch move into its *General* Perspective. Image captions stay where they are (layer 3). Nothing published changes.

### 2.4 Collections
| Field | 0.9.1 | Action |
|---|---|---|
| Title, short name, cover, Primary, Secondary, privacy, sites, sources | Built | Keep |
| Summary and narrative | Built | Become **Scope** (relabel; same fields) |
| **Origin** | Missing (the brief is private writer notes) | **Add** |
| **Coverage** | Missing | **Add** as a worked-out panel: Stories, child Stories, images, Facets spanned, places, date range, Perspectives in use, last grown |
| **Wanted** | Missing | **Add** (planned Stories and open needs, collected from its Stories) |
| **Stage** | Missing (status is draft/ready/published/withdrawn) | **Add**; publishing status stays separate |
| Collection pool ("Not in a Story") | Built as a holding area | Rename in the interface (proposed) |
| Perspectives on Collections | Missing | **Open** |

### 2.5 Liveness tools
| Promise | 0.9.1 | To build |
|---|---|---|
| Grow | Built | — |
| Branch | Missing ("Make a Story from these photos / a keyword / a Working group" exists, but copies nothing editorial) | New Perspective; New Story from this one; Start from milestone; origin recorded |
| Evolve: review prompts | Missing | A "needs review" mark on a Collection or parent Story when children are added, removed or rewritten since its scope was last edited; shown as a dot in the left pane and in Publish › Warnings; "Ask a writer" turns it into an editorial request |
| Restructure | Move works (drag in the tree); delete keeps IDs | **Split** a Story (selected images and children become a new sibling), **Merge** two Stories (one keeps its identity, the other redirects), **Promote** a child to parent or to its own Collection |
| Keep identity | Built (IDs, frozen slugs, redirects, retired records) | Extend redirects to merge and promote |
| Keep history | Undo history (persistent), publish history with rollback, editorial provenance, previous Feature article | **Milestones** (below) |

**Milestones (new):** a named, dated snapshot of one Story and its children: base layer, Perspectives, pool and order. Made by hand ("Mark milestone…") and automatically at each publish and each accepted editorial import. Actions: list, compare two ("+12 images, narrative changed, new child Story"), go back (one undoable step that never changes images), branch from. Collections get milestones for their own fields and tree shape. Optional reader-facing update note per milestone ("Updated March 2026: the return visit"), published with the Story.

### 2.6 Stages
New on Stories and Collections: **Seed** (idea or empty), **Growing**, **Mature**, **Resting**. Set by the owner; Facets suggests Seed for empty Stories. A filter in the left pane and an option on tiles and rows. Separate from the publishing status, which stays as it is.

## 3. Standards affected

| Standard | Now | Change |
|---|---|---|
| Web Content Standard | 1.5 | **1.6**: Perspectives in deliveries (a site declares which it carries), image texts per Perspective, Story sources and map position, update notes, merge and promote redirects. Identical copy in `SCMWJTT/photo` |
| Editorial Exchange Standard | 1.2 | **1.3**: requests name the Perspective and carry intention, reader, takeaway and what next; responses return Perspective texts and image texts per Perspective; a "review scope" request type for Collections and parents |
| Feature Standard | 1.2 | Depends on the Feature decision (**Open**) |

## 4. Library format 8 (additions only)

New tables or columns, indicative:
- `perspectives` (library list); `story_perspectives` (per Story and Perspective: headline, summary, narrative, reader note, takeaway, what next, editorial state); `story_perspective_photos` (selection, order, role, title, caption); `story_perspective_sites` (published to).
- `series_parts` gains `intention`, `stage`, `sources`, `lat`, `lon`, `origin_story`, `origin_milestone`; new `story_needs`.
- `series` gains `origin`, `stage`; scope reuses `summary` and `narrative`.
- `milestones` (owner: Collection or Story, name, note, public note, date, automatic or manual) and `milestone_data` (the snapshot).
- Upgrade: one *General* Perspective; existing Story text, roles, states and publish switches moved into it; every existing Story starts **Growing** (Seed if empty, Mature if live on a site). The old columns stay, unused.

## 5. Keeping it easy

The risk is a tool that is too much to learn. The rule for every item above: **it is invisible until it is needed.**
- One Perspective: no Perspective switch anywhere.
- Intention, needs, takeaway: optional fields with prompts, never blockers (at most a Warning in Publish).
- Stages: one small choice, suggested by Facets.
- Milestones: made automatically; the owner only meets them when he wants to look back.
- A short **New Story** window asks three things only: what is it about, why does it exist, who is it for. Everything else can come later.

## 6. Suggested order of work

| Step | Content | Why first |
|---|---|---|
| 1 | Settle the open points (Living Story Tree B6) | They shape the data |
| 2 | Words and small fields: parent/child wording, Intention, Needs, Stage, Story sources and map position, Collection Origin/Scope/Coverage/Wanted, New Story window | Small; makes the tree visible at once |
| 3 | Milestones and review prompts | Liveness becomes real; no change to publishing |
| 4 | Perspectives (format 8, Web Content 1.6, Editorial 1.3, Fotografia update) | Largest; touches the websites |
| 5 | Branch, split, merge, promote | Builds on milestones and Perspectives |
| 6 | Documentation site pages for each concept (facets.cynmark.app) | Alongside each step |

---

**Status after Facets 0.10.0 (9 Dec 2026):** steps 2 and 3 of section 6 are built, and step 4 with one Perspective (*General*) only (Web Content 1.6, Editorial 1.3; Fotografia's update is `docs/10` in `SCMWJTT/photo`). Remaining: a second Perspective and the switch, selection, order and roles per Perspective (0.11), and step 5 (branch, split, merge, promote). Small loose end: a stage filter in the Collections left tree.
