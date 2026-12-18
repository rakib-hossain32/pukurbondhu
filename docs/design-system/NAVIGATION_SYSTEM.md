# PukurBondhu Navigation & Signature Quick Record System

## 1. Bottom Navigation Architecture
Height `68dp` + Android gesture bar clearance (`18dp`), `1px solid #E3EAE5` top hairline, `#FFFFFF` surface. Five primary slots tailored by persona:

| Role | Tab 1 | Tab 2 | Center Signature Action | Tab 4 | Tab 5 |
|---|---|---|---|---|---|
| **Owner** | হোম (`S04`) | পুকুর (`S06A`) | **রেকর্ড** (Sheet) | রিপোর্ট (`S17`) | প্রোফাইল (`S26`) |
| **Manager** | হোম (`S04`) | পুকুর (`S06A`) | **রেকর্ড** (Sheet) | কাজ (`S21`) | প্রোফাইল (`S26`) |
| **Worker** | হোম (`S04`) | আমার পুকুর (`S06A`) | **দ্রুত কাজ** (Sheet) | কাজ (`S21`) | প্রোফাইল (`S26`) |
| **Accountant** | হোম (`S04`) | খাতা (`S14`) | **হিসাব** (Sheet) | রিপোর্ট (`S17`) | প্রোফাইল (`S26`) |

## 2. Active & Unselected States (Zero Underlines)
- **Active Tab:** `44×28dp` Pale Green (`#E8F3EE`) rounded pill behind `#0B6657` icon + `#0B6657` `600`-weight Bengali label. **No underline or top bar lines.**
- **Unselected Tab:** `#66746E` stroke icon + `11sp` label.

## 3. Signature Quick Record Object (Concept A — Sculpted Squircle)
- **Shape:** `50×50dp` (`46×46dp` on `360dp`) sculpted superellipse (`17px` radius) floating `-22dp` above the label baseline inside a `3px` `#FAFBF9` cutout halo.
- **Iconography:** Original Pond-Ripple + Recording Stylus + `#D99C2B` Gold Focal Pearl (`quickRecord` in `icons.js`) — communicates recording farm data without resembling a generic `+` or download icon.
- **Bottom Sheet Actions (`getQuickRecordActions`):** Strictly scoped to the active role's permissions.
