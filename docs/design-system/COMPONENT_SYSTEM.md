# PukurBondhu Component System

All components are built on shared tokens (`tokens/pukurbondhu.tokens.json`) and implemented in `prototype/js/components.js` + `prototype/styles.css`.

## 1. Surface & Card Differentiation
- **Editorial Hero Band (`.dash-hero-ledger`, `.worker-spotlight`, `.acct-split-band`):** Dominant above-the-fold surface (`22px` radius) reserved strictly for the primary role insight.
- **Divided Metric Pulse Strip (`.dash-pulse-strip`):** Borderless `#F4F8F6` band separated by `1px` vertical `#E3EAE5` hairlines—eliminates "card-itis".
- **Standard Content Card (`.pb-card`):** `18px` radius, `#FFFFFF`, `1px solid #E3EAE5`, `16dp` padding.
- **Tiered Alert Row (`.dash-alert-row`):** `12px` radius with `3.5px` left semantic bar (`tier-critical`, `tier-warning`, `tier-routine`) structured strictly as *What happened → Why it matters → Next action*.
- **Vertical Activity Timeline (`.dash-timeline`):** `1.5px` vertical rail with `9px` `#0B6657` / `#D99C2B` nodes.

## 2. Form & Selector Components
- **Text, Select & Numeric Inputs (`.pb-input`, `.pb-select`):** `50–52dp` min-height, `14px` radius, `16sp` font size, `#0B6657` focus halo (`0 0 0 3px rgba(11,102,87,0.12)`), inline `#A33D36` validation state.
- **Context Lock Bar (`.context-lock-bar`):** Pinned `Farm · Pond · Cycle` banner with `Switch` bottom-sheet trigger.
- **Filter Chips (`.chip-row` + `.pb-chip`):** Full-bleed horizontal scroll (`38dp` pill) with `#E8F3EE` active fill (`#0B6657` border & text) — never clipped on `360dp`.
- **Toggle Switch (`.pb-toggle`):** `48×28dp` accessible track with `20dp` thumb and `160ms` spring ease.
- **Progressive Disclosure (`.pb-disclosure-btn`):** Collapses optional metadata under `"আরও তথ্য যোগ করুন (ঐচ্ছিক)"`.

## 3. Brand Artwork & Data Visualization
- **Custom Pond-Ripple SVG Artwork (`stateArtworkSvg` in `icons.js`):** Used for Onboarding, Empty States, Offline, Warning, Danger, and Success screens (zero emojis).
- **Data Charts (`renderChartCard`):** Every chart enforces Title, Period, Units, Legend, Plain-Text Insight, and a 1-tap Chart/Table toggle for non-technical farmers.
