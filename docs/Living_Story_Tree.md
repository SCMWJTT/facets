# The Living Story Tree

Version 0.2 (draft for discussion), 9 December 2026. © Cynmark Systems Limited.

This document defines what Facets is built around. **Part A** says what it is to the people who use it: creators and the readers they make Stories for. It is written in words we can use in training, on the website and in advertising. **Part B** says how Facets holds it. What Facets 0.9.1 already does, and what it still needs, is in `Living_Story_Tree_Gap_Assessment.md`.

It is a guide, not a rulebook. Facets should make it easy to work this way without forcing anyone to fill in everything. Where a point is still open, it is marked **Open**.

---

# Part A: What it is

## A1. The idea

Most photo tools are organised around images: folders, albums, ratings, edits. **Facets is organised around ideas.** You start with something you want to explore and share, for someone who wants or needs it, and you build Stories around it. Images are the tool you tell it with, not the thing you are organising.

Your body of work grows the way a tree does. It starts small, puts out branches, gets new leaves each season, and keeps the rings of every year it has lived. We call it **the Living Story Tree**.

## A2. The tree in plain words

| Part of the tree | In Facets | What it is |
|---|---|---|
| **Roots** | Your images and their facts | What feeds every Story: photos (and later other media), when and where they were taken, what is in them |
| **Trunk** | A **Collection** | The body of work and its context: why it was started, what it now covers |
| **Branches** | **Stories** | The ideas you explore |
| **Smaller branches** | **Child Stories** | Distinct parts of a bigger Story |
| **Leaves** | **Perspectives** | How a Story is told to a particular reader: what people actually see. Leaves change with the season; the branch stays |
| **Growth rings** | **Milestones** | The record of how the tree grew: you can always look back |
| **The forest** | Your library | All your Collections. **Facets** (Subject, Activity, Event, People, Theme, Place) are the paths that connect trees: readers follow them through the Albums |

## A3. What a Story is

> **A Story is an interest a creator wants to explore and share with someone who may want or need it.** It is the smallest editorial unit in Facets: the smallest thing with its own meaning, its own address and its own place in the tree.

- A Story is about **one identifiable interest**: a subject, an activity, an event, a person, a theme or a place. It can be knowledge, travel, food, learning, a place, something that exists or something that will be built.
- A Story can exist **before any images do**. It may start as an idea and a list of what it needs.
- A Story normally grows to **two or more images**, organised so that together they say something no single image says.
- A Story can hold other Stories. When the relationship matters we say **parent Story** and **child Story**; otherwise every one is simply a Story. A child Story explores one distinct part of its parent's interest and keeps its own identity: it can be moved, published on its own, or become a parent itself.

## A4. Creators, consumers and Perspectives

Every Story sits between a **creator** (who wants to tell it, and why) and a **consumer** (who reads it, and what they want from it). The same Story can serve different pairs: the pelicans of Crown Point told for birdwatchers, and told for visitors arriving at Tobago's airport.

> **A Story can have several Perspectives, each with its own narrative.**

A Perspective is one creator–consumer pairing. It keeps the Story's interest and images, but chooses its own words, its own selection and order of images, and its own reason for the reader to care. Perspectives let one body of work speak to several audiences without being copied or split.

## A5. The questions a Story answers

These guide a Story; they are not boxes that must all be filled before anything can happen.

| Question | Belongs to |
|---|---|
| **What is it about?** The interest that gives it identity | The Story |
| **Why does it exist?** The creator's intention: "This Story shows / explores / documents / reveals ___" | The Story |
| **What does it need?** Imagery, context, details and a narrative that joins them | The Story (and its Perspectives) |
| **Who is it for, and why would they care?** | Each Perspective |
| **What does the reader leave with?** Knowledge, appreciation, understanding, an experience, a discovery, a connection | Each Perspective |
| **What next for the reader?** A visit, an enquiry, a follow, another Story | Each Perspective |
| **Where does it sit?** Its Collection, its parent and children, its Facets | The Story |

A simple test of a real Story: if its images could move into any other Story with nothing lost, it is not a Story yet; it is a group of photos waiting for an idea.

## A6. Liveness

> **Liveness** is the capacity of the Living Story Tree to grow, branch, evolve, take on new Perspectives, take in new material and reinterpret existing material, **without losing the identity or history of its Stories.** It is more than updating content: the structure itself can change.

What Liveness promises:

| Promise | Meaning |
|---|---|
| **Grow** | Add Stories and images anywhere, at any time |
| **Branch** | Start a new Perspective, or a new Story from an existing one |
| **Evolve** | Rewrite narratives; a Collection's and a parent Story's scope widens as children are added |
| **Reinterpret** | Give the same images new meaning through new Perspectives |
| **Restructure** | Move, split and merge Stories; a child can become a parent |
| **Keep identity** | A Story keeps its permanent ID and its published address, wherever it moves |
| **Keep history** | Milestones let you see, compare and return to any earlier state |

Two balances keep Liveness friendly:
- **Alive for the creator, steady for the reader.** Published addresses never break, and readers can see when and how a Story was updated.
- **Alive does not mean always changing.** A Story moves through natural stages, **Seed** (an idea), **Growing**, **Mature**, and can be **Resting** (settled or archived). A resting Story stays in the tree and can grow again.

## A7. What is not a Story

| Thing | What it is |
|---|---|
| A single image | Material. It has a title and caption, not a narrative |
| A Working group | A temporary pile for sorting |
| A Set | A saved working scope |
| A Shoot | Where and when images were taken |
| An Album | A page Facets builds from a Facet keyword, so readers can follow a path across trees |

## A8. Words we use

**Living Story Tree** · **Liveness** · **Collection** · **Story** (parent, child) · **Perspective** · **Milestone** · **Facets** · **Seed, Growing, Mature, Resting**. These are the words for the interface, the documentation, training and advertising. Internal names in the code do not matter to users and are never shown.

---

# Part B: How it works in Facets

## B1. Two owners: the image and the Story

Everything Facets holds belongs either to an **image** or to a **Story**. Stories live in **Collections**.

### The image: layers 1 to 3 (go with the image everywhere)
| Layer | Holds |
|---|---|
| **1. File** | The image itself. Never changed by Facets |
| **2. Facts** | Capture time, camera, position and elevation, Photo ID, raw name, identities ("What's in it"), factual keywords, people, privacy |
| **3. Default description** | Its own title, caption and alt text |

Correct a fact or the default description once and every Story using the image sees it. **Referencing an image into a Story** brings layers 1 to 3, live; it never copies the file or these layers.

### The Story: layers 4 to 6 (what we edit)
| Layer | Holds |
|---|---|
| **4. Base layer** | The Story's own record: name, interest (Primary and Secondary Facets, keywords), intention, needs, cover, sources, date, map position, stage, notes, and its **pool of images** |
| **5. Perspectives** | One or more tellings, each drawing from the base layer: reader, purpose, takeaway, what next, narrative (summary and narrative text, or a long-form article), which images it uses, their order and roles, and titles and captions written for this reader (where none is written, the image's default description shows) |
| **6. History** | Milestones of the whole Story (base layer and Perspectives) and where it came from |

Rules:
- A Story can be created with an empty pool. Its needs say what imagery is still wanted.
- **A child Story's pool is drawn from its parent's pool.** Adding an image to a child also adds it to the parent, so a parent's pool is always the whole of its branch. (Agreed 9 Dec 2026.)
- A child Story takes only its position from its parent. The parent's Facets are offered, never copied.
- **Branching** ("start from this Story" or "start from this Perspective") copies layers 4 and 5 as a starting draft, records where it came from, and is independent from then on. History is never copied.

## B2. Perspectives

- **A Perspective is defined once for the library** (for example *General*, *Birders*, *Visitors*, *Guesthouse guests*) with its reader, purpose and house voice, and then used on any Story. *(Proposed.)*
- Every Story has at least one Perspective. A library with a single Perspective looks and works exactly as Facets does today; Perspectives only appear when a second one is added.
- A website publishes **one or more Perspectives**. *(Open: one or several per site.)*
- **Open:** whether Theme (an interpretation rather than a fact) belongs to the Perspective rather than the Story.
- **Open:** whether a Feature (long-form article) is a kind of Story, as now, or the long form of a Perspective's narrative.

## B3. The Collection: a trunk that grows

A Collection holds Stories and has its own baseline properties, offered to its Stories and never copied into them. Its scope widens as its tree grows, so its description is meant to be revisited.

| Property | Meaning |
|---|---|
| Title, short name, cover, Primary and Secondary Facets | As now |
| **Origin** | Why it was started. Written once, rarely changed |
| **Scope** | What it covers now. Rewritten as it grows (today's summary and narrative) |
| **Coverage** | Worked out by Facets, never typed: number of Stories, Facets spanned, places, date range, Perspectives in use |
| **Wanted** | Stories planned, needs not yet met |
| **Stage** | Seed, Growing, Mature, Resting |
| Sources, privacy, sites | As now |
| **Milestones** | As for Stories |

**Open:** whether Collections also have Perspectives (a scope written for each reader), or stay neutral context.

**Proposed:** today's "Not in a Story" becomes the **Collection's pool**: images gathered for the Collection but not yet given to a Story. It never publishes.

## B4. Liveness in Facets

| Promise | How Facets keeps it |
|---|---|
| Grow | Add images and Stories anywhere; empty Stories allowed |
| Branch | "New Perspective", "New Story from this one", "Start from this milestone" |
| Evolve | **Review prompts**: when children are added or changed, the parent's or Collection's scope is flagged ("3 new Stories since this was last written"). Never an automatic rewrite. A prompt can become an editorial request |
| Reinterpret | Perspectives |
| Restructure | Move (built), split, merge, promote a child to parent |
| Keep identity | Permanent IDs; slugs frozen once published; redirects for every change of address (built) |
| Keep history | **Milestones**: marked by hand, and automatically at each publish and each accepted editorial import; compare two; go back (one undoable step); branch from one. Restoring a milestone never changes images (layers 1 to 3), because images are shared |

## B5. What stays as it is

- Only Stories publish; "Not in a Story" (the Collection's pool) never does.
- Files are never changed; library upgrades only add.
- Permanent IDs are never reused.
- Every screen follows `Interface_Principles.md`: one frame, one selection, the Inspector, plain words.

## B6. Decisions so far, and open points

| Decided (9 Dec 2026) | Open |
|---|---|
| Facets is organised around ideas and content; images are the tool | One or several Perspectives per website |
| The Living Story Tree, with Liveness as a defining principle | Theme on the Story or the Perspective |
| "Story" everywhere; parent and child when needed | Feature as a kind of Story or a form of a Perspective's narrative |
| A Story can exist before its images | Collections with Perspectives or neutral |
| Perspectives: each with its own narrative | Image roles: cover on the base layer, key and supporting per Perspective (proposed) |
| Image layers 1 to 3, Story layers 4 to 6 | "Not in a Story" becomes the Collection's pool (proposed) |
| A child's pool is drawn from its parent's | |
| Collections' scope grows; their properties must show it | |
| Milestones to track a Story's evolution | |

---

**Built in Facets 0.10.0 (9 Dec 2026):** the Story base layer (intention, needs, stage, sources, map position), one Perspective (*General*: headline, summary, narrative, reader note, takeaway, what next, and the Story's own photo titles and captions), Collection origin / Scope / Coverage / Wanted / stage and the Collection pool, milestones (automatic at request close and publish, by hand; compare; go back) and review prompts. Still open as listed in B6; branching, split, merge, promote and a second Perspective are 0.11.
