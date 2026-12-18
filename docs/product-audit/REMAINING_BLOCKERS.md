# Remaining Blockers & Production Scope Boundary

This repository is an **Interactive High-Fidelity Android UI/UX Prototype & Design System** (`prototype/`, `tokens/`, `design-system/`). Per project scope, the following production runtime items remain **BLOCKED BY MISSING DEPENDENCY** (external engineering/cloud infrastructure not present in this workspace) and are clearly separated from prototype capabilities:

| Blocker ID | Item | Reason / Missing Dependency | Prototype Handling |
|---|---|---|---|
| **B01** | **React Native + Expo Mobile App (`src/app/`)** | Expo project & native Android build toolchain (`expo-sqlite`, `expo-router`, EAS Build) are not initialized in this UI design repo. | Full RN + Expo design tokens (`tokens/theme.ts`, `pukurbondhu.tokens.json`) and exact screen/component specs delivered. |
| **B02** | **PostgreSQL + Prisma Backend & REST API (`/api/v1/*`)** | No Node.js/Express backend server or PostgreSQL instance exists in this workspace. | Prototype persists locally in browser `localStorage` and honestly marks records as `লোকালি সংরক্ষিত` / `সিঙ্কের অপেক্ষায়`—never claiming server sync. |
| **B03** | **Real SMS OTP & Cloud Storage (S3 / FCM)** | Requires external SMS gateway credentials, S3 bucket, and Firebase Cloud Messaging setup. | OTP demo (`482915`) and Local Mode onboarding implemented; photo attachments show honest offline cache feedback. |
| **B04** | **Google Play Billing & Production Publishing** | Requires Google Play Console developer account ($25 fee), Privacy Policy public HTTPS URL, and 14-day closed test cohort (12 testers). | Subscription tier UI (`S28`) and Account Deletion confirmation (`S29`) modeled without deceptive billing claims. |
| **B05** | **Fisheries Expert & Lawyer Sign-Off** | Requires formal review of water-quality reference profiles, FCR/survival formulas, and Bangladesh Personal Data Protection Act, 2026 compliance notice. | Water/health screens display explicit non-diagnostic disclaimers and expert-reviewed provenance tags. |
