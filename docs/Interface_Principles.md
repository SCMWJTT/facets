# Facets: interface principles

Version 1.0, 7 December 2026. © Cynmark Systems Limited.

**A permanent document.** These rules describe how Facets behaves, in every module and every version. Each new brief is checked against them before it is built; a screen that breaks one is a bug. They come from the owner's notes of 7 December 2026 (`Facets_0.9_Overhaul_2_Interface.md`) and the earlier decisions in `HANDOVER.md`.

---

## 1. One frame

Every module has the same layout:

| Place | Job |
|---|---|
| **Left: Select** | Choose what to work on (a list or a tree). Only order and names are edited here |
| **Middle: Work** | The module's own work: photos, map, tree, request, publish lists |
| **Right: Inspector** | Edit whatever is selected, with the same Inspector tabs in every module |
| **Bottom: Status bar** | What is selected, what is being edited, what just happened, what is running |

A module never invents its own panel for editing something the Inspector can edit.

## 2. One selection

- There is one selection for the whole app. Changing module, view, source or window size never changes it.
- Only the owner clears it (Ctrl+D, Esc, clicking empty space), and a cleared selection can always be brought back (the selection buffer).
- Hidden selected photos stay selected; the status bar says how many are hidden.
- **Back** returns to places; the **selection buffer** returns selections. They are different things.

## 3. The Inspector

- Small, separate tabs, each doing one job (Describe, Keywords, Locate, Collection, …). Every field lives in exactly one tab.
- Tabs are neat text tabs sized to their words; unused space stays empty; **+** shows and hides tabs; each module remembers its own.
- No bars or banners above the tabs. What is being edited is said in the status bar.

## 4. Menus

- At most **eight** items at the top level; more goes into a submenu.
- Always the same order: heading › actions for this place › Add to › Describe and classify › Publishing › Editorial › Show › (separator) › Remove/Delete last.
- **The same object gets the same menu everywhere**, plus a short block for the current place. Nothing disappears because of where it is shown.
- An item that opens an Inspector tab names it ("Keywords…").

## 5. Thumbnails

- One tile design everywhere. What it shows is chosen per module in Settings (display profiles and presets); the icon legend and the icon bar are built from the same list.
- Everything not shown on the tile can be shown in the hover card.
- No option in Settings without something drawn behind it.

## 6. Changes, undo and messages

- Every change is **one Undo step**, however many photos it touches.
- The status bar reports the last change with **Undo** next to it; messages do not vanish before they can be read (the last ten are listed there).
- Nothing is deleted without a question that says what will be lost. Deleting is always the last, red item in a menu.
- Long jobs run in the background with progress in the status bar; the app stays usable.

## 7. Moving and copying

Windows conventions everywhere: drag moves, Ctrl+drag copies, Shift+drag forces a move, right-drag asks, Ctrl+X / Ctrl+C / Ctrl+V work on the focused target, Esc cancels. The drag badge says what will happen and how many.

## 8. Words

- The owner's words, not the program's: Collection, Story, Facet, Working group. No database names, no jargon.
- All visible text comes from one table of strings, so a word is changed in one place.
- Short messages that say what happened and what to do next.

## 9. Privacy and safety are visible

- Private items show a lock wherever they appear. GPS never goes into a published image.
- Publish says plainly what is Blocked (and why) and what is a Warning.

## 10. Remove before adding

Each new version leaves the interface simpler than it found it. A new feature first looks for an existing place (an Inspector tab, a menu, a module's left pane) before a new panel, button or bar is added.
