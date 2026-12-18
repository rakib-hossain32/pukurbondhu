# PukurBondhu Global Typography System

## 1. Centralized Dual-Script Architecture
- **Bengali Font:** `Noto Sans Bengali` (`400`, `500`, `600`, `700`) — scoped strictly to Bengali Unicode (`U+0964–0965`, `U+0980–09FF`, including `৳` `U+09F3` and Bengali numerals `০–৯`).
- **English / Latin Font:** `Inter` (`400`, `500`, `600`, `700`) — scoped to Latin Unicode (`U+0000–00FF`, symbols, `tabular-nums`).
- **Bundled Local Assets:** `prototype/assets/fonts/` + `prototype/assets/fonts.css` guarantee deterministic rendering offline without Windows fallback (`Nirmala UI` / `Kalpurush`).
- **Inheritance:** `html, body` use `--font-sans: 'Noto Sans Bengali', 'Inter', sans-serif;` and `button, input, select, textarea, optgroup { font-family: inherit; }`.

## 2. Type Scale & Line-Height Rules
Bengali conjuncts & vowel marks require `>= 1.45x` line-height so ascenders/descenders never clip:

| Token | Size (`sp`) | Line Height (`sp`) | Weight | Role |
|---|---|---|---|---|
| `metricLg` | `30` | `36` | `700` | Hero Profit / Cash Received |
| `display` | `26` | `36` | `700` | Onboarding & Primary Display |
| `h1` | `22` | `32` | `700` | Screen Titles |
| `metricMd` | `20` | `26` | `700` | KPI & Metric Card Values |
| `h2` | `18` | `26` | `600` | Section Headers |
| `h3` | `16` | `24` | `600` | Card / List Titles |
| `body` | `16` | `25` | `400` | Primary Readable Body & Inputs |
| `bodySm` | `14` | `21` | `400` | Descriptions & Alerts |
| `label` | `14` | `20` | `600` | Form Labels, Chips, Buttons |
| `caption` | `12` | `18` | `500` | Subtitles, Timestamps, Nav Labels |

## 3. Numeral Consistency
In Bangla UI (`lang === 'bn'`), all numbers and currency values use `fNum` / `fMoney` (`৳১,৮৫,০০০`, `৪৮ কেজি`, `৫০ শতাংশ`), while scientific/technical identifiers (`pH`, `DO`, `mg/L`, `#SALE-001`) render cleanly in `Inter`.
