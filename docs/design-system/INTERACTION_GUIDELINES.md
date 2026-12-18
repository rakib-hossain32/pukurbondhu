# PukurBondhu Motion & Interaction Guidelines

## 1. Motion Principles
- **Purposeful & Restrained:** Motion confirms state transitions without bounce, spin loops, or GPU-heavy blur on low-end Android devices.
- **Tokens (`tokens/pukurbondhu.tokens.json`):**
  - `pressMs`: `140ms` (`scale(0.985)` on standard buttons, `scale(0.94)` on squircle/icon buttons)
  - `sheetEnterMs`: `200ms` (`cubic-bezier(0.22, 1, 0.36, 1)`)
  - `fadeMs`: `150ms` (`ease-out`)
- **Reduced Motion:** Global `@media (prefers-reduced-motion: reduce)` rule reduces transitions/animations to `0.01ms` (`AccessibilityInfo.isReduceMotionEnabled` in React Native).

## 2. Key Interactive Patterns
- **Quick Feeding (`S09`):** 1-tap `Repeat Last Feed` + quick kg chips (`5, 10, 15, 20, 25, 40`) + instant local save + `Undo` snackbar (`4.2s`).
- **Financial Safety (`S14`):** No silent overwrite/delete; voiding requires an explicit reason modal (`AuditEvent`).
- **Dismissal:** Bottom sheets and dialogs support close button, backdrop tap, and explicit cancel actions.
