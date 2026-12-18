# PukurBondhu — Pre-Implementation Readiness & Risk Assessment

**Overall Verdict:** **READY FOR VISUAL-REFERENCE CAPTURE PHASE** (Approved `prototype/` passes `15 / 15` automated test suites across `31` screens × `4` personas = `124` renders; offline design assets and domain formulas are complete).

**Native Production Release Status:** **NOT STARTED / BLOCKED BY EXTERNAL BACKEND & SIGN-OFF DEPENDENCIES** (No Expo mobile code, Node/Postgres API, or clinical/legal sign-off exists yet).

---

## 1. Readiness Scorecard by Stream

| Stream | Readiness State | Notes |
|---|---|---|
| **Visual Reference & Approved UI (`prototype/`)** | **READY** | All `31` screens (`S01`–`S29`, `S06A/B/C`), `4` role experiences, floating negative-space nav, and `4` bespoke `.webp` 3D hero dioramas are implemented and tested (`15 / 15` suites). |
| **Visual-Reference Screenshot Capture Phase** | **READY NOW** | Prototype supports URL query state parameters (`?persona=...&device=...&screen=...&lang=...&farm=...`) cleanly via local HTTP server + headless Chrome for automated multi-device/multi-role screenshot capture. |
| **Domain Calculation Logic (`prototype/js/domain.js`)** | **READY TO PORT** | Pure JS functions for area conversion, FCR (`ESTIMATED` vs `INSUFFICIENT_DATA`), biomass gain, survival count, inventory ledger balance, feed double-count avoidance, Cash-vs-Revenue split, and Pond List scoping are verified by unit tests. |
| **Offline Native Mobile App (`Stage 1: Expo + SQLite`)** | **READY TO SCAFFOLD (Next Phase)** | Can begin as soon as native directory structure is approved (using `npx --yes @expo/agent-cli@latest new`), while resolving two native styling adaptations identified below. |
| **Cloud Sync, OTP & Multi-Device Backend (`Stage 2`)** | **BLOCKED (Missing Repo/Infra)** | Requires separate Node.js + Express + Prisma + PostgreSQL repository, `/api/v1/*` + `/sync/push|pull` endpoints, SMS OTP gateway, S3 signed uploads, and FCM credentials. |
| **Commercial Launch & Google Play (`Stage 3`)** | **BLOCKED (External Sign-Offs)** | Requires Fisheries Expert threshold sign-off, Bangladesh PDPA 2026 privacy legal review, Play Console developer account, public HTTPS Privacy/Deletion URLs, API `36` verification, and `14`-day closed test (`12` testers). |

---

## 2. Specific Technical & Design Pre-Implementation Risks to Handle Carefully

1. **CSS Blend/Mask Parity in React Native (Important for 3D Heroes):**
   - `worker-feeding.webp` and `accountant-harvest.webp` rely on CSS `mix-blend-mode: multiply` over `#E8F3EE` / `#FAFBF9`, and `manager-operations.webp` relies on CSS `radial-gradient` `mask-image`. Plain React Native `<Image>` does not natively composite `mix-blend-mode: multiply` cleanly across Android hardware.
   - **Pre-build Action:** During asset preparation (or using transparent PNG alpha cutouts / `expo-linear-gradient` + `@shopify/react-native-skia`), ensure the Worker, Accountant, and Manager cutouts blend seamlessly onto React Native Android surfaces without gray or sharp rectangular edges.
2. **Android Curved Negative-Space Bottom Nav Parity:**
   - The approved central **Record** button (`50×50` green squircle inside curved SVG cutout exposing `#FAFBF9`) requires a custom Expo Router `tabBar` component using `react-native-svg` `<Path>` + absolute positioned floating `<Pressable>` hit target (`>= 48dp`) plus `useSafeAreaInsets().bottom`.
3. **Numeral & Font Inheritance (`TYPOGRAPHY_AUDIT.md`):**
   - Ensure the RN `<AppText>` wrapper maps exact `NotoSansBengali_*` / `Inter_*` families per weight and routes **100%** of secondary numbers (`S05`–`S29`) through unified `fNum` / `fMoney` formatters so Bengali and Latin digits never mix inside Bangla mode.
4. **Source-of-Truth Conflicts to Keep Aligned:**
   - Update or treat `design-system/pukurbondhu/MASTER.md`, `NAVIGATION_SYSTEM.md`, `ROLE_DASHBOARD_GUIDELINES.md`, and `TEST_RESULTS.md` as historical unless synced with the approved floating negative-space nav, `31`-screen count, and 3D diorama `S04` design.
   - Confirm product scope on PRD's 5th persona (*Fisheries Expert* external read-only reviewer) before finalizing SQLite/API RBAC tables.

---

## 3. Recommended Immediate Next Step (Waiting for User Instruction)

The codebase is **100% ready to enter the Visual-Reference Capture Phase** (capturing baseline reference screenshots across all `31` screens × `4` personas × target Android viewports from the untouched `prototype/` workbench) prior to initializing the React Native + Expo application.
