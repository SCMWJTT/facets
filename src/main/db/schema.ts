// Facets library database structure. Each entry upgrades the library by one version.
// Rules: never edit a released migration; only append new ones. Migrations only ADD
// tables, columns or indexes, so the owner's earlier work is always carried forward.
//
// Version 1 creates the complete data model for every planned stage (requirements Appendix B),
// so later stages only add to it.
//
// Naming notes:
//  - Every table's internal key is `id` (the permanent hidden record ID).
//  - Public identities live in `public_id`: Photo ID (ASHW-00001) on photos,
//    Series ID (SER-000014) on series, node IDs (subj-0142) on nodes.

export const MIGRATIONS: string[] = [
  // ---- version 1 ----
  `
  CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

  -- ---------------------------------------------------------------- photos
  CREATE TABLE photos (
    id INTEGER PRIMARY KEY,
    raw_key TEXT NOT NULL COLLATE NOCASE,
    variant_no INTEGER NOT NULL DEFAULT 0,
    public_id TEXT UNIQUE,                       -- Photo ID, e.g. ASHW-00001
    published_name TEXT,
    status TEXT NOT NULL DEFAULT 'draft',        -- draft | ready | published | withdrawn
    title TEXT NOT NULL DEFAULT '',
    caption TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    alt TEXT NOT NULL DEFAULT '',
    rating INTEGER NOT NULL DEFAULT 0,
    creator TEXT NOT NULL DEFAULT '',
    copyright TEXT NOT NULL DEFAULT '',
    licence TEXT NOT NULL DEFAULT '',
    credit TEXT NOT NULL DEFAULT '',
    shoot_id INTEGER,
    shoot_provenance TEXT NOT NULL DEFAULT '',   -- user | embedded | heuristic | ai | verified
    lat REAL, lon REAL, elevation REAL,          -- current position
    cam_lat REAL, cam_lon REAL, cam_ele REAL,    -- camera position, never altered
    pos_source TEXT NOT NULL DEFAULT 'none',     -- camera | hand | node | none
    show_elevation INTEGER NOT NULL DEFAULT 0,
    precision TEXT NOT NULL DEFAULT 'rounded',   -- exact | rounded | approximate | hidden
    location_state TEXT NOT NULL DEFAULT 'missing_gps',
      -- known | approximate | unknown | missing_gps | hidden | not_retained | not_applicable
    private_place INTEGER NOT NULL DEFAULT 0,
    people INTEGER NOT NULL DEFAULT 0,
    privacy TEXT NOT NULL DEFAULT 'inherit',     -- inherit | public | private | internal
    captured TEXT,
    width INTEGER NOT NULL DEFAULT 0,
    height INTEGER NOT NULL DEFAULT 0,
    camera_body TEXT NOT NULL DEFAULT '',
    lens TEXT NOT NULL DEFAULT '',
    focal REAL, aperture REAL,
    shutter TEXT NOT NULL DEFAULT '',
    iso INTEGER,
    file_path TEXT NOT NULL,
    file_size INTEGER NOT NULL DEFAULT 0,
    file_mtime REAL NOT NULL DEFAULT 0,
    file_hash TEXT NOT NULL DEFAULT '',
    file_offline INTEGER NOT NULL DEFAULT 0,
    filter_batch TEXT NOT NULL DEFAULT '',       -- from a Filter manifest
    thumb_ver INTEGER NOT NULL DEFAULT 0,
    imported_at TEXT NOT NULL,
    modified_at TEXT NOT NULL,
    exported_at TEXT,
    retired INTEGER NOT NULL DEFAULT 0,
    UNIQUE (raw_key, variant_no)
  );
  CREATE INDEX photos_shoot ON photos(shoot_id);
  CREATE INDEX photos_captured ON photos(captured);

  -- Full-text search over photo text (kept in step by triggers).
  CREATE VIRTUAL TABLE photo_fts USING fts5(
    title, caption, note, alt, raw_key, public_id,
    content='photos', content_rowid='id', tokenize='unicode61 remove_diacritics 2'
  );
  CREATE TRIGGER photos_fts_ai AFTER INSERT ON photos BEGIN
    INSERT INTO photo_fts(rowid, title, caption, note, alt, raw_key, public_id)
    VALUES (new.id, new.title, new.caption, new.note, new.alt, new.raw_key, new.public_id);
  END;
  CREATE TRIGGER photos_fts_ad AFTER DELETE ON photos BEGIN
    INSERT INTO photo_fts(photo_fts, rowid, title, caption, note, alt, raw_key, public_id)
    VALUES ('delete', old.id, old.title, old.caption, old.note, old.alt, old.raw_key, old.public_id);
  END;
  CREATE TRIGGER photos_fts_au AFTER UPDATE OF title, caption, note, alt, raw_key, public_id ON photos BEGIN
    INSERT INTO photo_fts(photo_fts, rowid, title, caption, note, alt, raw_key, public_id)
    VALUES ('delete', old.id, old.title, old.caption, old.note, old.alt, old.raw_key, old.public_id);
    INSERT INTO photo_fts(rowid, title, caption, note, alt, raw_key, public_id)
    VALUES (new.id, new.title, new.caption, new.note, new.alt, new.raw_key, new.public_id);
  END;

  -- Spatial index over current positions (kept in step by triggers).
  CREATE VIRTUAL TABLE photo_rtree USING rtree(id, min_lat, max_lat, min_lon, max_lon);
  CREATE TRIGGER photos_rt_ai AFTER INSERT ON photos WHEN new.lat IS NOT NULL AND new.lon IS NOT NULL BEGIN
    INSERT OR REPLACE INTO photo_rtree VALUES (new.id, new.lat, new.lat, new.lon, new.lon);
  END;
  CREATE TRIGGER photos_rt_au AFTER UPDATE OF lat, lon ON photos BEGIN
    DELETE FROM photo_rtree WHERE id = old.id;
    INSERT INTO photo_rtree SELECT new.id, new.lat, new.lat, new.lon, new.lon
      WHERE new.lat IS NOT NULL AND new.lon IS NOT NULL;
  END;
  CREATE TRIGGER photos_rt_ad AFTER DELETE ON photos BEGIN
    DELETE FROM photo_rtree WHERE id = old.id;
  END;

  -- ---------------------------------------------------------------- shoots
  CREATE TABLE shoots (
    id INTEGER PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    time_zone TEXT NOT NULL DEFAULT '',
    clock_offset_min INTEGER NOT NULL DEFAULT 0,
    privacy TEXT NOT NULL DEFAULT 'private',
    cover_photo_id INTEGER,
    places TEXT NOT NULL DEFAULT '[]',
    archived INTEGER NOT NULL DEFAULT 0,
    next_number INTEGER NOT NULL DEFAULT 1,
    retired INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  -- ---------------------------------------------------------------- series
  CREATE TABLE series (
    id INTEGER PRIMARY KEY,
    public_id TEXT NOT NULL UNIQUE,              -- Series ID, e.g. SER-000014
    title TEXT NOT NULL,
    slug TEXT NOT NULL DEFAULT '',
    slug_frozen INTEGER NOT NULL DEFAULT 0,
    summary TEXT NOT NULL DEFAULT '',
    narrative TEXT NOT NULL DEFAULT '',
    primary_node_id INTEGER,
    theme_rationale TEXT NOT NULL DEFAULT '',
    privacy TEXT NOT NULL DEFAULT 'private',
    cover_photo_id INTEGER,
    member_order TEXT NOT NULL DEFAULT 'capture', -- capture | manual
    anchor_lat REAL, anchor_lon REAL,
    anchor_set INTEGER NOT NULL DEFAULT 0,
    anchor_mode TEXT NOT NULL DEFAULT 'exact',   -- exact | approximate | hidden
    date_label TEXT NOT NULL DEFAULT '',
    writeup TEXT NOT NULL DEFAULT '',
    sources TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft',
    verified INTEGER NOT NULL DEFAULT 0,
    provenance TEXT NOT NULL DEFAULT 'user',
    created_at TEXT NOT NULL,
    retired INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE series_members (
    id INTEGER PRIMARY KEY,
    series_id INTEGER NOT NULL,
    photo_id INTEGER NOT NULL,
    position INTEGER NOT NULL DEFAULT 0,
    UNIQUE (series_id, photo_id)
  );
  CREATE INDEX series_members_photo ON series_members(photo_id);
  CREATE TABLE series_featured (
    id INTEGER PRIMARY KEY,
    series_id INTEGER NOT NULL,
    photo_id INTEGER NOT NULL,
    position INTEGER NOT NULL DEFAULT 0,
    UNIQUE (series_id, photo_id)
  );
  CREATE TABLE series_nodes (
    id INTEGER PRIMARY KEY,
    series_id INTEGER NOT NULL,
    node_id INTEGER NOT NULL,
    role TEXT NOT NULL DEFAULT 'supporting',
    domain TEXT NOT NULL DEFAULT 'public',
    UNIQUE (series_id, node_id)
  );
  CREATE TABLE series_places (
    id INTEGER PRIMARY KEY,
    series_id INTEGER NOT NULL,
    node_id INTEGER NOT NULL,
    UNIQUE (series_id, node_id)
  );
  CREATE VIRTUAL TABLE series_fts USING fts5(
    title, summary, narrative, public_id, content='series', content_rowid='id', tokenize='unicode61 remove_diacritics 2'
  );
  CREATE TRIGGER series_fts_ai AFTER INSERT ON series BEGIN
    INSERT INTO series_fts(rowid, title, summary, narrative, public_id) VALUES (new.id, new.title, new.summary, new.narrative, new.public_id);
  END;
  CREATE TRIGGER series_fts_ad AFTER DELETE ON series BEGIN
    INSERT INTO series_fts(series_fts, rowid, title, summary, narrative, public_id) VALUES ('delete', old.id, old.title, old.summary, old.narrative, old.public_id);
  END;
  CREATE TRIGGER series_fts_au AFTER UPDATE OF title, summary, narrative ON series BEGIN
    INSERT INTO series_fts(series_fts, rowid, title, summary, narrative, public_id) VALUES ('delete', old.id, old.title, old.summary, old.narrative, old.public_id);
    INSERT INTO series_fts(rowid, title, summary, narrative, public_id) VALUES (new.id, new.title, new.summary, new.narrative, new.public_id);
  END;

  -- ---------------------------------------------------------------- trees and nodes
  -- One engine serves the five Facet trees, the Location tree and legacy trees.
  CREATE TABLE trees (
    id INTEGER PRIMARY KEY,
    key TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'facet',          -- facet | location | legacy
    icon TEXT NOT NULL DEFAULT '',
    definition TEXT NOT NULL DEFAULT '',
    guidance TEXT NOT NULL DEFAULT '',
    multi INTEGER NOT NULL DEFAULT 1,
    levels TEXT NOT NULL DEFAULT '[]',
    has_position INTEGER NOT NULL DEFAULT 0,
    domain_default TEXT NOT NULL DEFAULT 'public',
    sort_order INTEGER NOT NULL DEFAULT 0,
    archived INTEGER NOT NULL DEFAULT 0,
    hidden INTEGER NOT NULL DEFAULT 0,           -- hidden from pickers (legacy trees)
    id_prefix TEXT NOT NULL,
    next_public INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE nodes (
    id INTEGER PRIMARY KEY,
    tree_id INTEGER NOT NULL,
    parent_id INTEGER,
    public_id TEXT NOT NULL UNIQUE,
    label TEXT NOT NULL,
    aliases TEXT NOT NULL DEFAULT '[]',
    short_code TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    cover_photo_id INTEGER,
    sort_order INTEGER NOT NULL DEFAULT 0,
    refs TEXT NOT NULL DEFAULT '{}',
    lat REAL, lon REAL, zoom INTEGER,
    domain TEXT NOT NULL DEFAULT '',             -- '' = use the tree's default; public | private | internal
    hidden INTEGER NOT NULL DEFAULT 0,           -- hidden from navigation (display only)
    retired INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX nodes_parent ON nodes(parent_id);
  CREATE INDEX nodes_tree ON nodes(tree_id);

  -- Derived ancestor table: rebuilt from nodes.parent_id whenever a tree changes.
  CREATE TABLE node_closure (
    ancestor INTEGER NOT NULL,
    descendant INTEGER NOT NULL,
    depth INTEGER NOT NULL,
    PRIMARY KEY (ancestor, descendant)
  );
  CREATE INDEX closure_desc ON node_closure(descendant);

  CREATE TABLE node_xrefs (
    id INTEGER PRIMARY KEY,
    node_id INTEGER NOT NULL,
    other_node_id INTEGER NOT NULL,
    kind TEXT NOT NULL DEFAULT 'related',
    UNIQUE (node_id, other_node_id)
  );

  CREATE TABLE photo_nodes (
    id INTEGER PRIMARY KEY,
    photo_id INTEGER NOT NULL,
    node_id INTEGER NOT NULL,
    domain TEXT NOT NULL DEFAULT 'public',       -- public | private | internal
    provenance TEXT NOT NULL DEFAULT 'user',     -- user | embedded | palette | ai | migration
    confidence REAL,
    UNIQUE (photo_id, node_id)
  );
  CREATE INDEX photo_nodes_node ON photo_nodes(node_id);

  -- ---------------------------------------------------------------- sets and views
  CREATE TABLE sets (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'manual',         -- import | manual
    state TEXT NOT NULL DEFAULT '{}',            -- remembered view state for reopening
    created_at TEXT NOT NULL,
    archived INTEGER NOT NULL DEFAULT 0,
    retired INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE set_members (
    id INTEGER PRIMARY KEY,
    set_id INTEGER NOT NULL,
    photo_id INTEGER NOT NULL,
    UNIQUE (set_id, photo_id)
  );
  CREATE INDEX set_members_photo ON set_members(photo_id);

  CREATE TABLE saved_views (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    definition TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    retired INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE palettes (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    pinned INTEGER NOT NULL DEFAULT 0,
    retired INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE palette_buttons (
    id INTEGER PRIMARY KEY,
    palette_id INTEGER NOT NULL,
    node_id INTEGER NOT NULL,
    position INTEGER NOT NULL DEFAULT 0
  );

  -- ---------------------------------------------------------------- sites and publishing
  CREATE TABLE sites (
    id INTEGER PRIMARY KEY,
    key TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    export_folder TEXT NOT NULL DEFAULT '',
    decimals INTEGER NOT NULL DEFAULT 3,
    trees TEXT NOT NULL DEFAULT '[]',
    fields TEXT NOT NULL DEFAULT '[]',
    config TEXT NOT NULL DEFAULT '{}',
    retired INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE photo_sites (
    id INTEGER PRIMARY KEY,
    photo_id INTEGER NOT NULL,
    site_id INTEGER NOT NULL,
    state TEXT NOT NULL DEFAULT 'selected',      -- selected | published | withdrawn
    published_at TEXT,
    private_series_ok INTEGER NOT NULL DEFAULT 0,
    UNIQUE (photo_id, site_id)
  );
  CREATE TABLE series_sites (
    id INTEGER PRIMARY KEY,
    series_id INTEGER NOT NULL,
    site_id INTEGER NOT NULL,
    state TEXT NOT NULL DEFAULT 'selected',
    published_at TEXT,
    UNIQUE (series_id, site_id)
  );

  -- ---------------------------------------------------------------- permanent identity records
  -- Every Photo ID ever issued. Rows are never deleted.
  CREATE TABLE id_registry (
    public_id TEXT PRIMARY KEY,
    shoot_code TEXT NOT NULL,
    number INTEGER NOT NULL,
    photo_id INTEGER,
    raw_key TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'active',        -- active | retired
    issued_at TEXT NOT NULL,
    retired_at TEXT
  );
  -- Every Series ID ever issued. Rows are never deleted.
  CREATE TABLE series_registry (
    public_id TEXT PRIMARY KEY,
    number INTEGER NOT NULL,
    series_row_id INTEGER,
    title TEXT NOT NULL DEFAULT '',
    state TEXT NOT NULL DEFAULT 'active',
    issued_at TEXT NOT NULL,
    retired_at TEXT
  );
  CREATE TABLE name_history (
    id INTEGER PRIMARY KEY,
    kind TEXT NOT NULL DEFAULT 'photo',          -- photo (published name) | series_title | series_slug
    row_id INTEGER NOT NULL,
    old_name TEXT NOT NULL,
    new_name TEXT NOT NULL,
    at TEXT NOT NULL
  );
  CREATE TABLE aliases (
    id INTEGER PRIMARY KEY,
    alias TEXT NOT NULL,                         -- e.g. MALM-s02, a Legend node ID
    target_kind TEXT NOT NULL,                   -- series | node | photo | shoot
    target_id INTEGER NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    at TEXT NOT NULL
  );
  CREATE INDEX aliases_alias ON aliases(alias);

  -- ---------------------------------------------------------------- history of imports and exports
  CREATE TABLE imports (
    id INTEGER PRIMARY KEY,
    at TEXT NOT NULL,
    folder TEXT NOT NULL,
    scanned INTEGER NOT NULL, added INTEGER NOT NULL, known INTEGER NOT NULL,
    changed INTEGER NOT NULL, variants INTEGER NOT NULL, skipped INTEGER NOT NULL,
    set_id INTEGER,
    options TEXT NOT NULL DEFAULT '{}',
    report TEXT NOT NULL
  );
  CREATE TABLE exports (
    id INTEGER PRIMARY KEY,
    at TEXT NOT NULL,
    site_id INTEGER,
    kind TEXT NOT NULL DEFAULT 'snapshot',       -- snapshot | sidecar | legend | ai_package | backup
    folder TEXT NOT NULL DEFAULT '',
    report TEXT NOT NULL
  );

  -- ---------------------------------------------------------------- operation history
  -- One row per user, AI or system action (one undo step).
  CREATE TABLE operations (
    id INTEGER PRIMARY KEY,
    at TEXT NOT NULL,
    label TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'manual',       -- manual | palette | bulk | ai_patch | migration | import | publish | system
    scope TEXT NOT NULL DEFAULT '',
    targets TEXT NOT NULL DEFAULT '[]',          -- concrete photo record IDs touched
    params TEXT NOT NULL DEFAULT '{}',
    result TEXT NOT NULL DEFAULT '{}',
    undone INTEGER NOT NULL DEFAULT 0,
    reverted_by INTEGER,
    external INTEGER NOT NULL DEFAULT 0          -- exports: logged, never undone
  );
  -- Every row-level change made by an operation. Used for undo, redo, revert and field history.
  CREATE TABLE changes (
    id INTEGER PRIMARY KEY,
    op_id INTEGER NOT NULL,
    op TEXT NOT NULL,                            -- set | insert | delete
    tbl TEXT NOT NULL,
    row_id INTEGER NOT NULL,
    photo_id INTEGER,
    field TEXT,
    old_value TEXT,
    new_value TEXT
  );
  CREATE INDEX changes_row ON changes(tbl, row_id);
  CREATE INDEX changes_photo ON changes(photo_id);
  CREATE INDEX changes_op ON changes(op_id);

  -- ---------------------------------------------------------------- AI exchange
  CREATE TABLE ai_batches (
    id INTEGER PRIMARY KEY,
    batch_id TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL,
    scope TEXT NOT NULL DEFAULT '',
    privacy TEXT NOT NULL DEFAULT '{}',
    manifest TEXT NOT NULL DEFAULT '{}',
    state TEXT NOT NULL DEFAULT 'issued'
  );
  CREATE TABLE ai_proposals (
    id INTEGER PRIMARY KEY,
    batch_id TEXT NOT NULL,
    kind TEXT NOT NULL,                          -- photo | node | shoot | series | note
    ref TEXT NOT NULL DEFAULT '',
    payload TEXT NOT NULL DEFAULT '{}',
    state TEXT NOT NULL DEFAULT 'pending',       -- pending | accepted | rejected
    op_id INTEGER
  );
  CREATE INDEX ai_proposals_batch ON ai_proposals(batch_id);

  -- ---------------------------------------------------------------- workflow progress
  CREATE TABLE progress (
    id INTEGER PRIMARY KEY,
    photo_id INTEGER NOT NULL,
    step TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'done',
    at TEXT NOT NULL,
    UNIQUE (photo_id, step)
  );
  `,
  // ---- 2 (0.3.0): Series short names. Adds a column only; existing data is untouched.
  `
  ALTER TABLE series ADD COLUMN short_name TEXT NOT NULL DEFAULT '';
  `,
  // ---- 3 (0.4.0): Series parts (return visits). Every member starts in part 1. Adds only.
  `
  CREATE TABLE series_parts (
    id INTEGER PRIMARY KEY,
    series_id INTEGER NOT NULL,
    part_no INTEGER NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    cover_photo_id INTEGER,
    notes TEXT NOT NULL DEFAULT '',
    UNIQUE (series_id, part_no)
  );
  ALTER TABLE series_members ADD COLUMN part_no INTEGER NOT NULL DEFAULT 1;
  `,
  // ---- 4 (0.6.0): publishing to websites. Adds columns and tables only.
  //   photo_sites / series_sites: a row exists while a photo or Series is ticked for a site or is live there.
  //   ticked = chosen directly; state = selected (never live) | published (live) | withdrawn.
  `
  ALTER TABLE photo_sites ADD COLUMN ticked INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE photo_sites ADD COLUMN live_hash TEXT;
  ALTER TABLE photo_sites ADD COLUMN live_image_hash TEXT;
  ALTER TABLE photo_sites ADD COLUMN live_publish TEXT;
  ALTER TABLE series_sites ADD COLUMN ticked INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE series_sites ADD COLUMN live_hash TEXT;
  ALTER TABLE series_sites ADD COLUMN live_publish TEXT;
  CREATE INDEX IF NOT EXISTS photo_sites_site ON photo_sites(site_id);
  CREATE INDEX IF NOT EXISTS series_sites_site ON series_sites(site_id);
  CREATE TABLE publishes (
    id INTEGER PRIMARY KEY,
    site_id INTEGER NOT NULL,
    publish_id TEXT NOT NULL,                    -- P-0007, per site
    created_at TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'building',      -- building | uploading | sending | processing | live | failed | rolled_back | rollback | by_hand
    counts TEXT NOT NULL DEFAULT '{}',
    note TEXT NOT NULL DEFAULT '',
    commit_sha TEXT,
    site_commit_sha TEXT,
    report_url TEXT,
    error TEXT,
    rollback_of TEXT,
    delivery_folder TEXT,
    UNIQUE (site_id, publish_id)
  );
  CREATE TABLE publish_items (
    id INTEGER PRIMARY KEY,
    publish_id INTEGER NOT NULL,                 -- publishes.id
    kind TEXT NOT NULL,                          -- photo | series
    public_id TEXT NOT NULL,
    change TEXT NOT NULL,                        -- new | changed | removed
    hash TEXT
  );
  CREATE INDEX publish_items_publish ON publish_items(publish_id);
  -- Feature tags: which photos are used in a long-form Feature written in the site repository.
  CREATE TABLE features (
    id INTEGER PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    retired INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE photo_features (
    id INTEGER PRIMARY KEY,
    photo_id INTEGER NOT NULL,
    feature_id INTEGER NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    UNIQUE (photo_id, feature_id)
  );
  `,
  // ---- 5 (0.7.0): Series Part tree, photos in several Parts, permanent Series delete, Working groups in the library,
  //   merged-keyword redirects. Adds only; existing parts are converted once by Library.migrate (migratePartsV5).
  `
  ALTER TABLE series_parts ADD COLUMN parent_id INTEGER;          -- series_parts.id of the parent Part (NULL = top level)
  ALTER TABLE series_parts ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE series_parts ADD COLUMN summary TEXT NOT NULL DEFAULT '';
  ALTER TABLE series_parts ADD COLUMN writeup TEXT NOT NULL DEFAULT '';
  ALTER TABLE series_parts ADD COLUMN date_label TEXT NOT NULL DEFAULT '';
  ALTER TABLE series_parts ADD COLUMN primary_node_id INTEGER;
  ALTER TABLE series_parts ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0;  -- kept so its number is never reused
  CREATE TABLE series_part_members (
    id INTEGER PRIMARY KEY,
    part_id INTEGER NOT NULL,
    photo_id INTEGER NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    UNIQUE (part_id, photo_id)
  );
  CREATE INDEX series_part_members_photo ON series_part_members(photo_id);
  ALTER TABLE series ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0;
  CREATE TABLE working_groups (
    id INTEGER PRIMARY KEY,
    code TEXT NOT NULL,
    name TEXT NOT NULL DEFAULT '',
    color INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE working_group_members (
    id INTEGER PRIMARY KEY,
    group_id INTEGER NOT NULL,
    photo_id INTEGER NOT NULL,
    UNIQUE (group_id, photo_id)
  );
  CREATE INDEX working_group_members_photo ON working_group_members(photo_id);
  ALTER TABLE nodes ADD COLUMN merged_into INTEGER;
  ALTER TABLE nodes ADD COLUMN merged_at TEXT;
  `,
  // ---- 6 (0.8.0): editorial exchange (Editorial Exchange Standard 1.1): what is in each photo (identity, marked areas) and
  //   private briefs for writers; Feature Parts and key photos; editorial requests, proposals under review and provenance.
  `
  CREATE TABLE photo_editorial (
    id INTEGER PRIMARY KEY,
    photo_id INTEGER NOT NULL UNIQUE,
    brief TEXT NOT NULL DEFAULT '',
    identity TEXT NOT NULL DEFAULT '[]'
  );
  ALTER TABLE series ADD COLUMN brief TEXT NOT NULL DEFAULT '';
  ALTER TABLE series_parts ADD COLUMN brief TEXT NOT NULL DEFAULT '';
  ALTER TABLE series_parts ADD COLUMN kind TEXT NOT NULL DEFAULT 'part';
  ALTER TABLE series_parts ADD COLUMN slug TEXT NOT NULL DEFAULT '';
  ALTER TABLE series_part_members ADD COLUMN is_key INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE nodes ADD COLUMN brief TEXT NOT NULL DEFAULT '';
  CREATE TABLE editorial_requests (
    id INTEGER PRIMARY KEY,
    request_id TEXT NOT NULL UNIQUE,
    type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    folder TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    spec TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    answered_at TEXT,
    closed_at TEXT,
    report TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE editorial_items (
    id INTEGER PRIMARY KEY,
    request_row INTEGER NOT NULL,
    obj_kind TEXT NOT NULL,
    obj_id INTEGER NOT NULL,
    field TEXT NOT NULL,
    proposed TEXT NOT NULL DEFAULT '',
    previous TEXT,
    extra TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'pending',
    final TEXT,
    decided_at TEXT,
    sort INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX editorial_items_req ON editorial_items(request_row);
  CREATE TABLE editorial_provenance (
    id INTEGER PRIMARY KEY,
    obj_kind TEXT NOT NULL,
    obj_id INTEGER NOT NULL,
    field TEXT NOT NULL,
    source TEXT NOT NULL,
    request_id TEXT,
    at TEXT NOT NULL,
    UNIQUE (obj_kind, obj_id, field)
  );
  `,
  // ---- 7 (0.9.0): Collections and Stories (Facets_0.9_Spec.md). Words only change in the interface: a Series row is a
  //   Collection, a series_parts row is a Story. Stories gain their own publish status, frozen slug, Secondary Facets and
  //   supporting keywords; photo roles per Story (key / supporting; the cover stays series_parts.cover_photo_id) with a
  //   Feature note; Feature articles stored in the library. Adds only; Library.migrate runs migrateV7 once.
  `
  ALTER TABLE series_parts ADD COLUMN published INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE series_parts ADD COLUMN slug_frozen INTEGER NOT NULL DEFAULT 0;
  CREATE TABLE story_nodes (
    id INTEGER PRIMARY KEY,
    story_id INTEGER NOT NULL,                   -- series_parts.id
    node_id INTEGER NOT NULL,
    role TEXT NOT NULL DEFAULT 'supporting',     -- secondary | supporting
    domain TEXT NOT NULL DEFAULT 'public',
    UNIQUE (story_id, node_id)
  );
  CREATE TABLE story_photo_roles (
    id INTEGER PRIMARY KEY,
    story_id INTEGER NOT NULL,                   -- series_parts.id
    photo_id INTEGER NOT NULL,
    role TEXT NOT NULL DEFAULT 'supporting',     -- key | supporting (the Cover role is series_parts.cover_photo_id)
    feature_note TEXT NOT NULL DEFAULT '',
    UNIQUE (story_id, photo_id)
  );
  CREATE INDEX story_photo_roles_photo ON story_photo_roles(photo_id);
  CREATE TABLE feature_articles (
    id INTEGER PRIMARY KEY,
    story_id INTEGER NOT NULL UNIQUE,            -- series_parts.id of the Feature Story
    slug TEXT NOT NULL,
    imported_at TEXT NOT NULL,
    request_id TEXT,
    words INTEGER NOT NULL DEFAULT 0,
    problems TEXT NOT NULL DEFAULT '[]'          -- JSON list of plain-language problems found by the import checks
  );
  `,
  // ---- 8 (0.10.0): the Living Story Tree (Facets_0.10_Spec.md §4). Story base layer, the General Perspective with the
  //   Story's own titles and captions for its photos, needs, pins, stages, milestones, review prompts, Collection origin
  //   and wanted. Adds only. The Story's summary and narrative stay in series_parts (they are the General Perspective's
  //   summary and narrative until a second Perspective exists, 0.11); its brief is shown as Points.
  `
  ALTER TABLE series_parts ADD COLUMN intention TEXT NOT NULL DEFAULT '';
  ALTER TABLE series_parts ADD COLUMN stage TEXT NOT NULL DEFAULT 'growing';     -- seed | growing | mature | resting
  ALTER TABLE series_parts ADD COLUMN sources TEXT NOT NULL DEFAULT '[]';        -- JSON [{ text, url }]
  ALTER TABLE series_parts ADD COLUMN lat REAL;                                  -- own map position (NULL = worked out)
  ALTER TABLE series_parts ADD COLUMN lon REAL;
  ALTER TABLE series_parts ADD COLUMN origin_story INTEGER;                      -- branching (0.11); set nowhere yet
  ALTER TABLE series_parts ADD COLUMN origin_milestone INTEGER;
  ALTER TABLE series_parts ADD COLUMN review_changes INTEGER NOT NULL DEFAULT 0; -- changes below since its narrative was written
  ALTER TABLE series ADD COLUMN origin TEXT NOT NULL DEFAULT '';
  ALTER TABLE series ADD COLUMN wanted TEXT NOT NULL DEFAULT '';
  ALTER TABLE series ADD COLUMN stage TEXT NOT NULL DEFAULT 'growing';
  ALTER TABLE series ADD COLUMN review_changes INTEGER NOT NULL DEFAULT 0;
  CREATE TABLE story_needs (
    id INTEGER PRIMARY KEY,
    part_id INTEGER NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    text TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'imagery',        -- imagery | context | detail | narrative
    met INTEGER NOT NULL DEFAULT 0,
    created TEXT NOT NULL
  );
  CREATE INDEX story_needs_part ON story_needs(part_id);
  CREATE TABLE story_pins (
    id INTEGER PRIMARY KEY,
    part_id INTEGER NOT NULL,
    photo_id INTEGER NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    created TEXT NOT NULL,
    UNIQUE (part_id, photo_id)
  );
  CREATE TABLE perspectives (
    id INTEGER PRIMARY KEY,
    key TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    reader TEXT NOT NULL DEFAULT '',
    purpose TEXT NOT NULL DEFAULT '',
    voice TEXT NOT NULL DEFAULT '',
    takeaway TEXT NOT NULL DEFAULT '',
    what_next TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0
  );
  INSERT INTO perspectives (key, name, reader, purpose, takeaway, what_next, sort_order)
    VALUES ('general', 'General', 'Visitors and nature lovers who may know little about the subject or the place', 'Show what is there and why it matters', 'knowledge', 'See more in the Albums and on the Atlas', 1);
  CREATE TABLE story_perspectives (
    id INTEGER PRIMARY KEY,
    part_id INTEGER NOT NULL,
    perspective_id INTEGER NOT NULL,
    headline TEXT NOT NULL DEFAULT '',
    reader_note TEXT NOT NULL DEFAULT '',
    takeaway TEXT NOT NULL DEFAULT '',
    what_next TEXT NOT NULL DEFAULT '',
    updated TEXT,
    UNIQUE (part_id, perspective_id)
  );
  CREATE TABLE story_perspective_photos (
    id INTEGER PRIMARY KEY,
    part_id INTEGER NOT NULL,
    perspective_id INTEGER NOT NULL,
    photo_id INTEGER NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    caption TEXT NOT NULL DEFAULT '',
    UNIQUE (part_id, perspective_id, photo_id)
  );
  CREATE INDEX story_perspective_photos_photo ON story_perspective_photos(photo_id);
  CREATE TABLE milestones (
    id INTEGER PRIMARY KEY,
    owner_kind TEXT NOT NULL,                    -- story | collection
    owner_id INTEGER NOT NULL,
    name TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    public_note TEXT NOT NULL DEFAULT '',
    made TEXT NOT NULL DEFAULT 'manual',         -- manual | request | publish
    request_id TEXT,
    at TEXT NOT NULL,
    data TEXT NOT NULL DEFAULT '{}'              -- the snapshot (base layer, General texts, image texts, members, children)
  );
  CREATE INDEX milestones_owner ON milestones(owner_kind, owner_id);
  `,
  // ---- 9 (0.10.3): the publish job queue. Ticking "Publish this Story" (or a Collection for a site) adds a job; the
  //   next publish takes every waiting job; each job points at the publish that took it and keeps its notes.
  `
  CREATE TABLE publish_jobs (
    id INTEGER PRIMARY KEY,
    site_id INTEGER NOT NULL,
    series_id INTEGER NOT NULL,
    part_id INTEGER,                             -- NULL = the whole Collection
    kind TEXT NOT NULL,                          -- story | feature | collection | remove
    label TEXT NOT NULL,
    created TEXT NOT NULL,
    publish_row INTEGER,                         -- publishes.id that took it (NULL = waiting)
    notes TEXT NOT NULL DEFAULT '[]',            -- JSON list of plain-language notes from the publish that took it
    held TEXT NOT NULL DEFAULT ''                -- why the last publish could not take it (it stays waiting)
  );
  CREATE INDEX publish_jobs_site ON publish_jobs(site_id, publish_row);
  `,
  // ---- 10 (0.11): publishing rebuilt around orders and jobs. An order is one request for one site (publish, update or
  //   remove one Collection, Story, photo or Album); Publish sends the site's Ready orders as one numbered job (a row of
  //   publishes). Facets keeps the last record it published of every item, so only ordered changes go.
  `
  CREATE TABLE publish_orders (
    id INTEGER PRIMARY KEY,
    site_id INTEGER NOT NULL,
    kind TEXT NOT NULL,                          -- story | feature | collection | photo | album
    action TEXT NOT NULL,                        -- publish | update | remove
    item_key TEXT NOT NULL,                      -- series:SER-… | story:SER-…/p3 | photo:ABCD-00001 | node:K-…
    series_id INTEGER,
    part_id INTEGER,
    photo_id INTEGER,
    node_id INTEGER,
    label TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT 'auto',         -- story | collection | editorial | library | hierarchies | auto
    changes TEXT NOT NULL DEFAULT '[]',          -- JSON list of plain words: what changed
    affects TEXT NOT NULL DEFAULT '[]',          -- JSON list: the pages it affects
    photos INTEGER NOT NULL DEFAULT 0,           -- photos it affects
    status TEXT NOT NULL DEFAULT 'ready',        -- ready | warn | blocked | review | cancelled | sent
    checks TEXT NOT NULL DEFAULT '[]',           -- JSON list of { code, level, text, target }
    fingerprint TEXT NOT NULL DEFAULT '',        -- what the order would send; a cancelled order comes back only when this changes
    reviewed INTEGER NOT NULL DEFAULT 0,
    urgent INTEGER NOT NULL DEFAULT 0,
    created TEXT NOT NULL,
    updated TEXT NOT NULL,
    job_id INTEGER,                              -- publishes.id of the job that carried it (NULL = in the queue)
    result TEXT NOT NULL DEFAULT '',             -- what happened to it in its job, or why the last try failed
    result_code TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX publish_orders_site ON publish_orders(site_id, job_id, status);
  CREATE TABLE published_records (
    site_id INTEGER NOT NULL,
    kind TEXT NOT NULL,                          -- photo | series | feature | node | location | shoot | article
    public_id TEXT NOT NULL,
    record TEXT NOT NULL,                        -- the record exactly as delivered (JSON)
    hash TEXT NOT NULL,
    publish_id TEXT NOT NULL,
    PRIMARY KEY (site_id, kind, public_id)
  );
  CREATE TABLE site_rules (
    site_id INTEGER NOT NULL,
    code TEXT NOT NULL,
    setting TEXT NOT NULL,                       -- block | warn | off
    PRIMARY KEY (site_id, code)
  );
  ALTER TABLE publishes ADD COLUMN job_no INTEGER;
  ALTER TABLE publishes ADD COLUMN result TEXT;
  ALTER TABLE publishes ADD COLUMN result_code TEXT;
  ALTER TABLE publishes ADD COLUMN build_url TEXT;
  ALTER TABLE publishes ADD COLUMN info TEXT NOT NULL DEFAULT '{}';
  `,
  // ---- 11 (0.12): Image Objects (docs/IO_Standard_0.1.md). One row per editorial use of photos on a page: its type,
  //   owner (Story, Collection or a site's home page), place on the page, status and its data (photos with crops and
  //   marks, words, link, options) as JSON in library row ids. Public IDs are worked out only when it is sent.
  `
  CREATE TABLE image_objects (
    id INTEGER PRIMARY KEY,
    io_id TEXT NOT NULL UNIQUE,                  -- IO-<uuid>, never reused
    type TEXT NOT NULL,
    owner_kind TEXT NOT NULL,                    -- story | collection | site
    series_id INTEGER,
    part_id INTEGER,
    site_id INTEGER,
    slot TEXT NOT NULL DEFAULT 'end',            -- lead | body | end
    ord INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'draft',        -- draft | ready
    revision INTEGER NOT NULL DEFAULT 0,
    data TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX image_objects_owner ON image_objects(owner_kind, series_id, part_id, site_id);
  `,
  // ---- 12 (0.14): each Story and Image Object chooses its own sites (docs/Facets_0.14_Spec.md §B). One row per object
  //   and site where a choice was made; no row = not sent. series_sites.ticked now means "allowed on" (permission only).
  `
  CREATE TABLE object_sites (
    id INTEGER PRIMARY KEY,
    obj_kind TEXT NOT NULL,                      -- story | io
    obj_id INTEGER NOT NULL,                     -- series_parts.id or image_objects.id
    site_id INTEGER NOT NULL,
    state TEXT NOT NULL,                         -- publish | hold | remove
    updated_at TEXT NOT NULL,
    UNIQUE (obj_kind, obj_id, site_id)
  );
  CREATE INDEX object_sites_site ON object_sites(site_id, obj_kind);
  `
]

export const SCHEMA_VERSION = MIGRATIONS.length
