# Facets 0.9.2: Species lists and the Location list

Version 1.0, 8 December 2026. Agreed with the owner (Wilmark). © Cynmark Systems Limited.

This is the brief for **0.9.2** (current release: 0.9.1). It wins over earlier documents where they differ. Read `HANDOVER.md` first for the current state of the code.

Templates the owner fills in Excel: `docs/templates/locations.csv` and `docs/templates/species_pack.csv`.

---

## 0. Session brief

1. Read `docs/HANDOVER.md`, this document, `docs/Web_Content_Standard.md` (1.5) and `docs/Editorial_Exchange_Standard.md` (1.2).
2. Build parts A and B below as **one installer**, `Facets-Setup-0.9.2.exe`, through the repository's build workflow. The owner does not test intermediate builds.
3. **Never break an existing library.** Library format 8 only adds (section 7). Existing Location entries, keywords and photo assignments come through unchanged.
4. Add automated tests for every rule marked **[test]**. Screenshot each new or changed screen.
5. Update `HANDOVER.md`, `README.md` and `CLAUDE.md` at the end.
6. Items discussed for 0.9.2 earlier (Story sources, a map position for Stories) are **not** in this brief unless the owner adds them.

---

## 1. What this version adds, in one paragraph

Trinidad and Tobago is a birding destination, and birds, animals, reptiles and butterflies are typical Story groups. The owner wants to **type a few letters and see the matching common names of the species recorded in Trinidad and Tobago**, pick one, and have it filed in his own short Subject tree with a link back to the official species entry. The big scientific lists **stay out of the Facet taxonomies**: they are reference lists in the background. Separately, the owner will build his own **list of places in Trinidad and Tobago** (areas, towns, villages, streets, addresses, natural features), every entry with a **type**, kept as a CSV or Excel file that Facets loads, and that grows every time a new place is added.

---

## Part A: Species lists

### A1. Reference lists stay out of the Facet taxonomies
- A **species list** (a "pack") is read-only reference data: every species of one group recorded in an area, with its names and scientific family. Facets never shows a whole pack as a Facet tree.
- Only the species **the owner actually uses** appear in his Facets, as his own terms, **linked** to the pack entry.
- The owner's tree stays as short as he likes. Examples:
  ```
  Subject › Living things › Animals › Birds › Hummingbirds › Copper-rumped Hummingbird   (linked to the species)
  Subject › Living things › Animals › Birds › Scarlet Ibis                               (linked to the species)
  Subject › Living things › Animals › Green Iguana                                       (linked to the species)
  ```
- A term can also be linked to a **family** (e.g. *Hummingbirds* ↔ family Trochilidae). Facets then knows which species belong under it (A4).

### A2. Packs in 0.9.2
| Pack | Group | Status in 0.9.2 |
|---|---|---|
| **Birds of Trinidad and Tobago** | Birds | **Built in** (ships with the app) |
| Mammals of Trinidad and Tobago | Mammals | Imported from a CSV when made |
| Reptiles and amphibians of Trinidad and Tobago | Reptiles, Amphibians | Imported from a CSV when made |
| Butterflies of Trinidad and Tobago | Butterflies | Imported from a CSV when made |

- **Any pack is a CSV (or Excel) file in the format of section A6.** The built-in bird pack is simply one such file inside the app. The owner (or a Claude chat working from a source list) can make more packs for any group: fish, plants, moths, aircraft types, coins.
- **Source for the bird pack:** names, order and family from the **IOC World Bird List** (free, credit required: Gill, Donsker & Rasmussen (Eds), IOC World Bird List, CC BY), cut to the species recorded in Trinidad and Tobago. The cut can come from GBIF records for Trinidad and Tobago (class Aves), or from the local official checklist if its terms allow. If the build session cannot download these sources, it asks the owner to download them and attach them. **[test]** that the shipped pack loads and has the credit set.
- Each pack keeps its **name, version, source, licence and credit line**, asked for at import if the file does not say. **[test]**

### A3. Type and narrow (the most important part)
Wherever a keyword is typed, i.e. quick keywords in the Keywords tab, the Story and Collection Facet pickers and the "What's in it" identity box, the suggestions include **species from the loaded packs**:
- Matching starts at the **first letter** and narrows with every letter. It matches the **start of any word** in the common name, other names and scientific name: "cop", "rumped", "copper r", "saucer" and "tobaci" all find *Copper-rumped Hummingbird*. Case and hyphens are ignored. **[test]**
- Each suggestion shows: a small group icon (bird, butterfly…), the **common name** in full, the scientific name in small italics, and the family (*Hummingbirds*). Species the owner has already used show a tick and are listed first. **[test]** for ordering
- Results appear at once (target: under 50 ms for a pack of several thousand species). The keyboard works throughout: arrows to move, Enter to choose, Esc to close.
- Packs can be filtered by group with small chips above the list (All · Birds · Mammals · Reptiles · Butterflies…). The last choice is remembered per place.
- Only the **Trinidad and Tobago** packs are searched. No world lists in 0.9.2.

### A4. What happens when a species is chosen
1. If one of the owner's terms is **already linked** to that species, it is reused. **[test]**
2. Otherwise Facets **creates a term** named with the common name and links it, under a suggested parent, chosen in this order: **[test]**
   - the owner's term linked to the species' **family** (e.g. *Hummingbirds*), if there is one;
   - else the **group's default parent**, set once per group (Birds → *Subject › Living things › Animals › Birds*; Butterflies → *Subject › Living things › Animals › Butterflies*…). The first time a group is used, Facets asks for it, offering these as suggestions; it is changeable later in Settings › Species lists.
3. The suggested parent is shown in the dropdown line (*will go under Birds › Hummingbirds*) with a small "change" link. The new term is **Public** and placed in a Facet straight away (it does not go to Subject › Unsorted).
4. The term is assigned to the selected photos (or set as the Primary/Secondary Facet, or the identity) as the box normally does. One undo step.

### A5. What the link gives
- **Keyword tab:** a species card on a linked term: common name, other names, scientific name, family and order, status and islands (when the pack has them), source and credit, and a link to the official entry. "Show photos of this family" when a family is known.
- **Hierarchies:** a new **Species** view (beside Facets / Keywords / Places), read-only. Choose a pack and see its species grouped by family, each with the owner's photo count (0 = not photographed yet). Right-click a species: *Add to my Subject tree*, *Show photos*. This is the owner's **checklist** of what he has and hasn't photographed. **[test]** for the counts
- **Make a Story from…** (0.9) gains *Make a Story from this species* and *… from this family*.
- **Editorial requests** (Exchange Standard 1.3, additive): photos, Stories and identities carry, for linked terms, `scientific`, `family`, `otherNames`, `status`, `source`. The writer gets the accurate facts without the owner typing them. Identification answers may name a species by its pack id; on review Facets links it. **[test]**
- **Publishing** (Web Content Standard 1.6, additive): a linked node gains `species: { scientific, family, order, otherNames, status, source, sourceId, url }`, and `credits.json` lists every pack credit used in the delivery. The website session later adds a species panel on Story and Feature pages, a family grouping of the Birds album and a checklist page. Leave a note in `SCMWJTT/photo/docs/HANDOVER.md`.
- **Name changes:** loading a newer version of a pack updates entries by `ref_id`. Facets shows a short report (*3 names changed, 2 species added*) and **offers** to rename the owner's linked terms. It never renames them by itself; old names stay searchable. **[test]**

### A6. Species pack file (CSV UTF-8 or Excel, first sheet)
Template: `docs/templates/species_pack.csv`. One row per species. Columns (header names exact, order free):

| Column | Required | Meaning |
|---|---|---|
| `ref_id` | yes | Permanent id within the pack, never reused (e.g. `TT-BIRD-0231`) |
| `group` | yes | Bird, Mammal, Reptile, Amphibian, Butterfly, Moth, Fish, Plant… |
| `common_name` | yes | The name shown (*Copper-rumped Hummingbird*) |
| `other_names` | | Other common names, separated by `;` |
| `scientific_name` | yes | *Saucerottia tobaci* |
| `old_scientific_names` | | Earlier scientific names, `;` separated (*Amazilia tobaci*) |
| `order` | | Scientific order (Apodiformes) |
| `family` | yes | Scientific family (Trochilidae) |
| `family_common` | | Family in plain words (Hummingbirds) |
| `status` | | resident, migrant, vagrant, introduced, endemic, extinct… |
| `islands` | | Trinidad, Tobago, or both |
| `source` | | Source of this row (IOC World Bird List v15.1) |
| `source_id` | | The id in that source, if any |
| `url` | | Link to the official entry |
| `notes` | | Anything else (never published) |

Pack details (name, version, licence, credit) are asked for at import and stored. A file `name.pack.txt` beside the CSV may give them as `name=`, `version=`, `licence=`, `credit=` lines. Import rules: **[test]**
- Rows without the required columns are listed and skipped, never half-loaded.
- Re-importing a pack with the same name updates it by `ref_id`. Species missing from the new file are kept but marked *not in the current list*, never deleted while linked.
- Packs are stored in the library (`<library>\reference\`), so they travel with backups.

---

## Part B: The Location list

### B1. The idea
Location is geography: where a photo was taken, on the map. The owner will build the master list of places in Trinidad and Tobago himself, starting with the areas and working down. GeoNames (Trinidad and Tobago) was checked: it is uneven, so it is at most a seed (B6). The list lives in a **CSV or Excel file** the owner edits, and Facets loads it into the Location tree. Every place created inside Facets is added to the list, so the file grows and never goes out of step (B4).

### B2. Every place has a type
Each Location entry gets a **type**. Types are defined (fixed list below, extendable by the owner, B3). The type tells Facets and the website what kind of place it is. The tree's level names (Country › Island or Region › Area › Locality › Site) become hints only: depth follows the places, up to seven levels.

| Group | Types (code: label) |
|---|---|
| Administrative | `country`: Country · `island`: Island · `region`: Region / corporation / borough · `ward`: Ward or district |
| Settlement | `city`: City · `town`: Town · `village`: Village · `community`: Community / settlement · `neighbourhood`: Neighbourhood |
| Streets and addresses | `street`: Street, road or avenue (Ariapita Avenue) · `address`: Address, a particular premises (a house, shop, office) |
| Coast and water | `beach`: Beach · `bay`: Bay · `point`: Point or headland · `islet`: Islet or rock · `river`: River · `waterfall`: Waterfall · `pool`: Pool or spring · `lake`: Lake, pond or reservoir · `wetland`: Swamp, wetland or mangrove · `reef`: Reef |
| Land | `hill`: Hill · `mountain`: Mountain or peak · `valley`: Valley · `plain`: Plain or savannah · `forest`: Forest or reserve · `cave`: Cave · `mud_volcano`: Mud volcano · `lookout`: Lookout or viewpoint · `trail`: Trail |
| Built | `building`: Building · `worship`: Church, temple, mosque · `heritage`: Heritage site or fort · `park`: Park or garden · `estate`: Estate or farm · `market`: Market · `port`: Port, jetty or marina · `lighthouse`: Lighthouse · `sports`: Sports ground · `industrial`: Industrial site |
| Other | `area`: General area with no better type (*North Coast*) · `other`: Other |

- **Attractions are not a type.** An attraction is a **Place** (the named place of interest, a Facet). A Location entry links to a Place entry when there is one (*Maracas Bay* the beach on the map ↔ *Maracas Bay* the Place). That link already exists; the file carries it (`place` column). **[test]**
- Types show as small icons in the Location tree, the Locate tab and on the map, and can be filtered (*show all waterfalls*).

### B3. Types file
The type list above is built in. The owner can add types (e.g. `cricket_ground`) in Settings › Location types or by a type in the import file that Facets does not know: the import then asks **"Add new type 'cricket_ground'?"** rather than failing. Types are never deleted while used. **[test]**

### B4. The Location file (CSV UTF-8 or Excel, first sheet)
Template: `docs/templates/locations.csv`. One row per place. Columns (header names exact, order free):

| Column | Required | Meaning |
|---|---|---|
| `id` | | Facets' permanent id (`loc-0123`). **Leave blank for new places**; Facets fills it in on export |
| `name` | yes | The place's name (*Ariapita Avenue*) |
| `parent` | yes, except the country | The parent's **path**, with ` > ` between names: `Trinidad and Tobago > Trinidad > Port of Spain > Woodbrook`. Parents must already exist in the file or the library (rows may come in any order) |
| `type` | yes | A type code from B2/B3 |
| `lat`, `lon` | | Position in decimal degrees (10.6658, -61.5280). Paste from Google Maps works |
| `elevation_m` | | Metres above sea level |
| `radius_m` | | Rough size of the place, used to suggest it for nearby photos (B5). Defaults by type: village 800, beach 400, street 300, address 30… |
| `other_names` | | Other names and spellings, `;` separated (*The Avenue*) |
| `address` | | Street address, for type `address` (and optional for others) |
| `place` | | The linked Place entry, by path: `Beaches and coast > Maracas Bay` |
| `geonames_id` | | If the row came from GeoNames |
| `status` | | `active` (default) or `retired` (kept for old photos, not suggested) |
| `notes` | | Private notes (never published) |

**Loading and saving: the file and Facets stay in step.**
- **Hierarchies › Places › Load locations file…**: reads the CSV or .xlsx and shows a check before anything changes: *12 new, 3 changed, 0 problems*. Problems (unknown parent, unknown type, missing name, two rows with the same path) are listed by row number and must be fixed or skipped. One undo step. **[test]**
- Rows with an `id` update that entry (a changed name keeps the old one in `other_names`). Rows without an `id` are matched by path. If no match exists, they are **new**. **[test]**
- A place is **never deleted** by loading a file. Deleting is done in Facets, and only for places no photo uses; otherwise set `retired`. **[test]**
- **Save locations file…** writes the whole list back in the same format, with every `id` filled in, sorted by path. The owner keeps editing that file in Excel. **[test]** that a save followed by a load changes nothing.
- **New places made inside Facets** (New place in the Location tree, map paste, map search) go into the list straight away, with a type (asked when made, default `other`). They are marked **new since the last save** until the file is saved again. The status bar notes *4 new places not yet in your locations file*. Settings › Files can name the owner's master file, so **Save** writes straight to it (a copy of the previous version is kept beside it as `.bak`).

### B5. Using the list: suggest places from GPS
- In the **Locate** tab, for photos with GPS, Facets suggests the **nearest named places** whose radius covers the photo: smallest first, e.g. *Ariapita Avenue (street) › Woodbrook (neighbourhood) › Port of Spain (city)*. One click assigns. It is never automatic. **[test]**
- Photos with no GPS: the same type-and-narrow box as A3, over the Location list (all names and other names, with the type shown).
- The Map shows Location entries by type icon when zoomed in, and *Find on map* centres a chosen place.

### B6. Seeding from GeoNames (optional, one time)
Facets offers **Start from GeoNames…** for a library with an almost empty Location tree. It reads the GeoNames Trinidad and Tobago file (`TT.txt`, which the owner downloads from geonames.org if Facets cannot), keeps the administrative areas and populated places, maps GeoNames feature codes to the types of B2, and writes a **locations file for the owner to edit** rather than loading it directly. The credit "GeoNames (CC BY)" is kept on those rows.

### B7. Publishing
Web Content Standard 1.6 (additive): each Location entry gains `type` and `otherNames`. Retired places are still published for old photos. Positions and elevation follow the site's accuracy settings as now.

---

## 7. Library format 8 (only adds)
- `reference_packs` (name, group, version, licence, credit, source, loaded date), `reference_species` (pack, ref_id, names, scientific, old names, order, family, family_common, status, islands, source_id, url, notes, `current` flag), `node_refs` (node ↔ species or family link).
- Location: `nodes` gain `loc_type`, `radius_m`, `other_names`, `address`, `geonames_id`, `loc_status`, `created_since_save`. Existing Location entries get type `area` (country, islands and their first level get `country` / `island` / `region`). **[test]** that a 0.9.1 library upgrades with nothing lost.
- `location_types` (code, label, group, icon, default radius, built_in).
- Settings: group default parents, chosen master locations file.

## 8. Tests (summary)
Type-and-narrow matching and ordering; choosing a species (reuse, new term, family parent, group default); pack import (good, bad rows, re-import, name changes, credit); Species view counts; editorial 1.3 fields; standard 1.6 fields and credits; Location file load (new, changed, problems, matching by id and path, no deletes), save-then-load round trip, new places flagged, unknown type added; GPS suggestions by radius; format 8 upgrade.

## 9. Decisions (8 December 2026)
| Decision |
|---|
| Species lists (packs) stay **out of the Facet taxonomies**; only species the owner uses become his own terms, linked to the pack entry; his tree stays as shallow as he wants |
| **Type-and-narrow** over the Trinidad and Tobago species names (common, other and scientific names) wherever keywords are typed, the most important feature of 0.9.2 |
| **Birds of Trinidad and Tobago** is built in (IOC names, credit kept); mammals, reptiles and amphibians, and butterflies come as CSV packs in the same format |
| The owner builds the **Location list** himself, starting with the areas, in a CSV/Excel file Facets loads and saves back; every place has a **type**; new places made in Facets are added and flagged until saved |
| Streets and addresses are Location types; **attractions are Places** (Facet), linked from Location entries |
| GeoNames is only an optional seed that produces a file to edit |
