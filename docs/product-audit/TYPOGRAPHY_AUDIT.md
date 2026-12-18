# Typography Audit (Phase 7)

## 1. Current Audit Status Across All Files
- **Local Official Fonts Bundled:** `prototype/assets/fonts/` contains official `@fontsource/noto-sans-bengali` (`400`, `500`, `600`, `700`) and `@fontsource/inter` (`400`, `500`, `600`, `700`).
- **Centralized Registration (`prototype/assets/fonts.css`):** Bengali Unicode (`U+0964–0965, U+0980–09FF`) mapped exclusively to `Noto Sans Bengali`; Latin (`U+0000–00FF`, symbols) mapped exclusively to `Inter`.
- **Remaining Inconsistencies Found in `S05`–`S29`:**
  1. Several secondary screens (`S06B`, `S08`, `S10`, `S13`, `S15`, `S16`, `S17`) still mixed ASCII digits (`20 কেজি`, `180 kg`, `30টি`, `৳১৮,৭৫০` vs `980 কেজি`) in Bangla mode instead of consistently using `fNum(state, ...)` and `fMoney(state, ...)`.
  2. `prototype/js/components.js` SVG chart `<text>` elements used `font-family="Noto Sans Bengali, Inter, sans-serif"`, which is good, and we must verify no stray `system-ui` or `Arial` remains in `styles.css`.
  3. All newly added modals, tabs, pond cards, and Quick Record bottom sheets must use `var(--font-sans)` and `line-height >= 1.45` for Bangla labels so no vowel marks clip on `360×800`.
