# PukurBondhu Signature Button System

Every button in PukurBondhu follows a disciplined functional hierarchy (`prototype/styles.css` & `tokens/theme.ts`) with ≥48dp minimum touch targets (`52dp` primary, `50dp` secondary, `44dp` compact/icon with `hitSlop`).

## 1. Button Taxonomy

| Variant | Class / Token | Visual Surface | Use Cases |
|---|---|---|---|
| **A. Primary Signature** | `.pb-btn-primary` | `15px` radius, `#0D7262 → #0B6657 → #174A3E`, top inner specular hairline (`rgba(255,255,255,0.18)`), ambient teal shadow | Save, Create Farm, Add Pond, Confirm, Complete Task, Submit Record |
| **B. Secondary** | `.pb-btn-secondary` | `15px` radius, `#FFFFFF` fill, `1px solid #C7D5CD`, subtle inset bottom edge | Cancel, Back, View Details, Export, Local Mode |
| **C. Soft / Tertiary** | `.pb-btn-soft` | `15px` radius, `#E8F3EE` fill, `#0B6657` text, `#CFE3D8` border | Optional actions, Progressive Disclosure, Repeat Last Feed |
| **C2. Text Action** | `.pb-link-btn` | Transparent, `#0B6657` SemiBold, `10px` radius tint on hover/press | View All, Edit, See History, Skip |
| **D. Icon-Only Squircle** | `.pb-icon-btn` | `44×44dp` (`13px` squircle), `#FFFFFF` or ghost, `1px solid #E3EAE5` | Notifications, Search, Edit, Back, Close, Task check |
| **E. Destructive** | `.pb-btn-danger` | `#F9ECEB` soft terracotta fill, `#A33D36` text, `1px solid #E7C0BD` | Delete Account, Archive Pond, Void Transaction, Decline |
| **F. Operational Tile** | `.dash-action-btn` / `.worker-big-btn` | `#FFFFFF` surface, `14–16px` radius, `32–36dp` `#E8F3EE` icon squircle | Quick Feed, Water Test, Mortality, Expense, Harvest, Payment |

## 2. Mandatory 7 Interaction States
1. **Default:** Resting token surface and elevation.
2. **Pressed:** `scale(0.985)` (or `scale(0.94)` for squircle/icon buttons) + `#084E42` darkened surface within `140ms`.
3. **Focused:** `2px solid #0B6657` outline with `2px` offset (`:focus-visible`).
4. **Disabled:** `opacity: 0.44`, shadow removed, `pointer-events: none`.
5. **Loading:** `.is-loading` (`opacity: 0.88`) with `14px` smooth border-spinner.
6. **Success:** `.is-success` solid `#0B6657` confirmation state.
7. **Error:** `.is-error` `#F9ECEB` surface + `#A33D36` border & label.
