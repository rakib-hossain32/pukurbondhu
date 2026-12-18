# PukurBondhu — Global Typography System & Reconstruction

## 1. Root Cause of Previous Font Inconsistency

Inspection of the previous build revealed four technical causes for mixed Bengali rendering:
1. **External CDN dependency:** Relying solely on `fonts.googleapis.com` failed in offline/sandboxed previews, causing fallback to Windows `Nirmala.ttc` or `kalpurush.ttf`.
2. **Missing control inheritance:** Native `<button>`, `<select>`, `<input>`, and `<textarea>` elements in Chromium did not inherit `font-family` globally when styled individually.
3. **Reverse `.num` stack:** `.num` set `font-family: 'Inter', 'Noto Sans Bengali', sans-serif`. When `.num` wrapped `৳৫০,০০০` or mixed strings, `Inter` lacked `৳` (`U+09F3`) and Bengali digits (`U+09E6–U+09EF`), causing glyph-by-glyph fallback to system fonts.
4. **Mixed numeral systems:** Sentences mixed ASCII digits (`48 কেজি`, `180 কেজি`) with Bengali digits (`৪৬৭ কেজি`, `পুকুর ০২`).

---

## 2. Centralized Dual-Script Font Architecture

### Bundled Official Font Assets (`prototype/assets/fonts/`)
- **Bengali (`Noto Sans Bengali`):** `400`, `500`, `600`, `700` (`@fontsource/noto-sans-bengali`, `unicode-range: U+0964-0965, U+0980-09FF, U+200C-200D, U+25CC`)
- **Latin & Numerals (`Inter`):** `400`, `500`, `600`, `700` (`@fontsource/inter`, `unicode-range: U+0000-00FF, U+2000-206F, ...`)

### Single Global Font Stack
```css
--font-primary: 'Noto Sans Bengali', 'Inter', sans-serif;
```
- **Why this works cleanly:** Because `Noto Sans Bengali` is scoped strictly to the Bengali Unicode block (`U+0980–09FF` including `৳` and `০–৯`) and `Inter` is scoped to the Latin Unicode block, every Bengali character renders in `Noto Sans Bengali` and every English word, unit (`mg/L`, `pH`, `°C`), or Latin digit renders in `Inter`—with **zero** fallback to `Nirmala UI`, `Kalpurush`, or `Arial`.
- **Global inheritance:** Applied on `html, body` and explicitly enforced with `button, input, select, textarea, optgroup { font-family: inherit; }`.

---

## 3. Consistent Numeric & Currency Formatting

| Context | Bangla Mode (`bn`) | English Mode (`en`) |
|---|---|---|
| Currency (BDT) | `৳১,৮৫,০০০` (South Asian comma grouping + Bengali digits) | `৳185,000` (South Asian comma grouping + Latin digits) |
| Operational Quantities | `৪৮ কেজি`, `৫০ শতাংশ`, `৪ / ৩ চক্র` | `48 kg`, `50 dec`, `4 / 3 cycles` |
| Scientific Units | `pH ৭.৪`, `DO ৩.৯ mg/L`, `২৮.৫°C` | `pH 7.4`, `DO 3.9 mg/L`, `28.5°C` |

---

## 4. React Native + Expo Implementation Mapping

```ts
// Expo Font Loading (App root)
import {
  useFonts,
  NotoSansBengali_400Regular,
  NotoSansBengali_500Medium,
  NotoSansBengali_600SemiBold,
  NotoSansBengali_700Bold,
} from '@expo-google-fonts/noto-sans-bengali';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
```
- Wrap app text in a centralized `<AppText weight="400|500|600|700">` component that selects the exact `NotoSansBengali_*` family for Bengali strings and `Inter_*` for Latin/numeric strings (avoiding synthetic `fontWeight` on Android).
- Set `lineHeight >= fontSize * 1.48` for all Bengali text styles so vowel signs (`া`, `ি`, `ী`, `ু`, `ৃ`, `ে`, `ো`) and conjuncts never clip vertically.
