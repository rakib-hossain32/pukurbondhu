# PukurBondhu — Existing Home Dashboard UX Audit

**Audited Artifact:** Initial `S04 — Farm Dashboard` implementation (`prototype/js/screens-foundation.js`, `styles.css`, and reference screenshot)  
**Target Platform:** Android Native (`360×800`, `393×852`, `412×915` dp) · React Native + Expo

---

## 1. Visual & Structural Weaknesses Identified

| # | Audit Finding | Evidence in Existing Screenshot / Code | Impact on Farmer & Brand |
|---|---|---|---|
| 1 | **Weak Visual Hierarchy** | Two 2-column white cards, one dark teal card, four square action cards, and two alert cards all share thick rounded borders and equal vertical spacing. | Everything competes for attention simultaneously; the eye has no natural entry point. |
| 2 | **Repetitive Card-Based Layout ("Card-itis")** | Every section—metrics, quick actions, alerts, and recent activity—is wrapped in a standalone `1px solid #E3EAE5` `18px`-radius card. | Feels like a generic template rather than an editorial, quiet-luxury Agritech product. |
| 3 | **Poor Information Prioritization** | Location metadata (`ত্রিশাল, ময়মনসিংহ · খামার মালিক`) sits above a redundant `"নমুনা ও আনুমানিক তথ্য"` pill, pushing primary insight down. | Wastes prime above-the-fold mobile viewport height (`~64dp` lost before key data). |
| 4 | **Mixed Bengali Font Rendering & Numeral Mixing** | `button` and `select` elements did not inherit `font-family`; `.num` placed `Inter` ahead of `Noto Sans Bengali`, causing `৳` and Bengali glyphs to fall back inconsistently to Windows `Nirmala UI` / `Kalpurush` while mixing `4`, `48`, `180`, `50,000` with `৪৬৭`, `০২`, `৩.৯`. | Breaks typographic trust and makes financial/operational numbers look stitched together. |
| 5 | **Repetitive Quick-Action Mini Cards** | Four identical bordered square boxes with miniature icon squares inside; `"আহরণ/বিক্রি"` wraps awkwardly onto two cramped lines. | Looks generic, wastes horizontal rhythm, and does not adapt to the active user's role. |
| 6 | **Missing Role-Specific Architectures** | Owner, Manager, and Accountant shared nearly the exact same `renderS04` output (Accountant saw Owner farm counts; Manager saw Owner quick actions). | Managers lack task progression; Accountants lack cash-vs-receivables clarity; Owners lack trend visualization. |
| 7 | **Unclear Financial Distinction** | Owner card showed Profit, Revenue, and Expenses without distinguishing **Cash Received (`নগদ আদায়`)** vs **Outstanding Receivables (`বকেয়া পাওনা`)** or showing a trend. | Farmers can mistake booked sales revenue for actual cash in hand. |
| 8 | **Flat Alert Hierarchy** | Low stock (`#FBF4E6`) and Water DO warning (`#FFFFFF`) looked visually similar without structured *What happened → Why it matters → Next action* cues. | Critical vs routine items are harder to scan under outdoor sunlight. |
| 9 | **Scrollbar & Viewport Polish** | Thin vertical browser scrollbar appeared inside the mobile frame (`overflow-y: auto`), slightly squeezing right-side card margins. | Breaks native Android viewport immersion. |

---

## 2. Redesign Objectives

1. **Global Typography Reconstruction:** Load local `Noto Sans Bengali` (400/500/600/700) and `Inter` (400/500/600/700) via explicit `unicode-range` `@font-face` rules, enforce `font-family: inherit` on all form/button elements, and unify Bangla vs English numerals (`৳১,৮৫,০০০` in Bangla mode, `৳185,000` in English mode).
2. **Four Distinct Role Dashboards:** Separate layouts, metrics, visualizations, quick actions, alerts, and bottom navigation tabs for **Owner**, **Manager**, **Worker**, and **Accountant**.
3. **Editorial Minimalism Over Boxed Cards:** Replace repeated white boxes with tonal bands, subtle `1px` hairline dividers, structured operational timelines, inline SVG sparklines, and purposeful whitespace.
