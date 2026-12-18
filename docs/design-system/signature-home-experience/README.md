# PukurBondhu — Flagship Home Dashboard: Aquatic Intelligence Signature Experience

## 1. Current Design Diagnosis

Audit of the prior `S04` Home screen (`prototype/js/dashboard-roles.js` & `prototype/styles.css`) revealed five structural causes behind its conventional appearance:

1. **Flat First Fold:** All roles shared the exact same unframed white/ivory top header (`dash-top-header`), making the first impression indistinguishable from a generic CRUD mobile app.
2. **Container Fragmentation:** Pond items rendered inside repetitive `144px` bordered white rounded rectangles (`aq-pond-node`), truncating key pond labels and burying biomass and water oxygen data.
3. **Static Decorative Graphics:** Both the financial bezier lines and the "7-day feed wave" used hardcoded SVG paths unrelated to actual farm state, while Cash Received (`৳1,45,000`) was relegated to gray subtitle copy.
4. **Filter-Like Quick Actions:** Operational actions used pill chips (`aq-pill-action`) that visually mimicked filter tabs rather than role-specific operational triggers.
5. **Uniform Role Rhythm:** Owner, Manager, Worker, and Accountant shared nearly identical header and spacing cadences instead of role-native information architectures.

---

## 2. Exploration of Three Distinct Home Design Concepts

### Concept A — Aquatic Intelligence Signature Experience (Selected)
- **Visual Philosophy:** Establishes a bespoke deep forest-to-teal architectural canopy etched with subtle concentric water-contour rings (`stroke-opacity: 0.10`) that flows across the Android status bar and transitions cleanly into `#FAFBF9` via a subtle concave basin curve. Below the hero, open editorial sections combine proportional data bars, concentric oxygen-depth pond habitat rings, and hairline ledger lists without nested boxes.
- **Role Specialization:** Uses distinct hero atmospheres and spatial hierarchies for all four personas — Deep Canopy Executive Intelligence (Owner), Operations Command Deck (Manager), Sunlit Field Workspace (Worker), and Editorial Treasury Reconciliation (Accountant).
- **Android Feasibility & Comprehension:** High first-glance contrast under outdoor pond lighting, minimal scroll depth to reach ponds and urgent signals, and lightweight native SVG/View shapes transferable to React Native + Expo.

### Concept B — Editorial Quiet Luxury (Monograph Hairline Grid)
- **Visual Philosophy:** Pure `#FAFBF9` monochrome canvas with `1px` `#E3EAE5` hairline dividers and large `38sp` serif-like sans numerals.
- **Evaluation:** Crisp typography, but under bright rural sunlight in Bangladesh the absence of a high-contrast colored structural anchor reduces visual scannability and makes it harder to distinguish Owner vs Manager vs Worker states at a glance.

### Concept C — Future Agritech Command Deck (High-Density Telemetry)
- **Visual Philosophy:** Dark slate multi-gauge layout packing sparklines, multi-axis progress rings, and live status chips into every row.
- **Evaluation:** Visually busy on `360×800` viewports, risks cognitive overload for limited-digital-literacy workers, and introduces visual noise that conflicts with Quiet Luxury principles.

### Selection Rationale
**Concept A — Aquatic Intelligence** was selected because it gives PukurBondhu an original visual signature immediately recognizable in frame 1, eliminates repetitive box-in-box clutter using open proportional visuals, keeps all metrics 100% traced to live domain calculations (`domain.js`), and pairs naturally with the floating negative-space **Signature Record Button**.

---

## 3. Centralized Design Tokens & Typography

| Token | Value | Application |
|---|---|---|
| `--pb-deep-teal` | `#0B6657` | Canopy accent, collected cash track, healthy oxygen rings, signature Record button |
| `--pb-forest-text` | `#174A3E` | Canopy origin, primary headings, high-contrast numerical ink |
| `--pb-pale-green` | `#E8F3EE` | Sunlit Worker canopy tint, active habitat focus, positive status pills |
| `--pb-bg-main` | `#FAFBF9` | Open editorial canvas seamlessly exposed through nav negative-space cutout |
| `--pb-soft-surface` | `#F4F8F6` | Subordinate recessed telemetry horizon strips |
| `--pb-warm-accent` | `#D99C2B` | Pending receivables, oxygen threshold alert, restrained focal point |
| `--pb-error` | `#A33D36` | Mortality / critical audit indicators only |
| Primary Font (BN) | `'Noto Sans Bengali'` (`400–700`) | All Bengali UI copy, farm/pond titles, status tags, Bengali digits |
| Secondary Font (EN/Num) | `'Inter'` (`400–700`) | English copy, Latin numerals, chemical symbols (`mg/L`, `pH`), financial amounts (`tabular-nums`) |

---

## 4. Interaction & Navigation Preservation

- **Approved Signature Quick Record Button:** Preserved intact (`50×50px` sculpted squircle, `17px` radius, `quickRecord` ripple-stylus SVG, role-filtered `getQuickRecordActions` modal bottom sheet).
- **Floating Negative-Space Navigation:** Curved SVG cut-out background (`renderBottomNavBackdrop`) preserved across all bottom-nav destinations without adding any card or panel beneath the Record button.
- **Accessible Touch Targets:** Every interactive farm selector, pond row, alert strip, task toggle, and action control enforces `>= 48dp` target sizing or clear mobile tap rows.
