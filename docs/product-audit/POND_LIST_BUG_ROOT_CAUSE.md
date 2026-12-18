# Pond List (`S06A`) Blank Screen Bug — Root Cause Analysis

**Observed Symptom (User Screenshot `media_1797485744191_ce65db57.png`):**
- Header showed: `পুকুর তালিকা` / `ব্রহ্মপুত্র হ্যাচারি ও প্রজেক্ট · 0টি পুকুর`
- Filter chips showed: `সকল (৪)` | `সক্রিয় চাষ (৩)` | `সতর্কতা (১)` | `প্রস্তুতি (১` (clipped on right)
- Entire pond list region below chips was completely blank.

## Root Causes Identified in Codebase

1. **Orphan Farm Metadata vs Pond Array (`prototype/js/data.js`):**
   - `farm-2` (`ব্রহ্মপুত্র হ্যাচারি ও প্রজেক্ট`) declared `totalPonds: 2, activeCycles: 2`, yet `state.ponds` only contained `pond-1` through `pond-4`, all with `farmId: 'farm-1'`.
   - Selecting `farm-2` yielded `ponds = state.ponds.filter(p => p.farmId === 'farm-2')` → `[]` (0 items).
2. **Hardcoded Filter Chip Counts (`prototype/js/screens-foundation.js`):**
   - Lines 290–293 hardcoded `সকল (৪)`, `সক্রিয় চাষ (৩)`, `সতর্কতা (১)`, `প্রস্তুতি (১)` directly as static HTML strings instead of deriving counts from the active farm's `ponds` array.
3. **Missing Filter & Search Event Bindings (`prototype/js/screens-foundation.js` & `app.js`):**
   - Filter chips had no `data-action` handlers and the search `<input>` had no `input` listener or `pondSearchQuery` state property.
4. **Missing Empty State Rendering (`renderS06A`):**
   - When `ponds.length === 0`, `ponds.map(...).join('')` rendered an empty string `""`, producing a blank white void instead of a contextual empty state with a `+ নতুন পুকুর যোগ করুন` CTA.
5. **Chip Clipping on Mobile Widths (`styles.css`):**
   - `.chip-row` lacked right-edge breathing padding and compact mobile padding, clipping the 4th chip on `393px` viewports.

## Verified Fix Implemented
- Added realistic demo ponds for `farm-2` (and ensured `farm.totalPonds` & `farm.activeCycles` are always dynamically computed from `state.ponds`, never hardcoded).
- Implemented unified `getFilteredPonds(state)` selector enforcing:
  1. Farm isolation (`p.farmId === state.selectedFarmId`)
  2. Role scope (Worker only sees assigned ponds `['pond-1', 'pond-3']`)
  3. Status filter (`all`, `active`, `alert`, `idle`)
  4. Bilingual search (`pondNameBn`, `pondNameEn`, `speciesBn`, `speciesEn`, `cycleNameBn`)
- Derived all chip counts dynamically from the same farm-scoped source list.
- Added contextual empty states (for both 0-pond farms and 0-search-match queries) and a working **Add / Edit / Archive Pond** flow.
