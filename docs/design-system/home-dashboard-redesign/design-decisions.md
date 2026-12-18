# PukurBondhu — Home Dashboard Design Decisions

## 1. Breaking "Card-itis" with Editorial Hierarchy
- **Before:** Every module sat inside an identical white card with `18px` corners and `1px` borders, giving equal visual weight to metadata, KPIs, buttons, and alerts.
- **After:**
  - **One dominant hero surface per role** (Financial Ledger Hero for Owner, Daily Ops Progress Band for Manager, Primary Next-Task Spotlight for Worker, Cash-vs-Receivable Precision Card for Accountant).
  - **Divided metric strips** using crisp `1px` vertical hairlines (`#E3EAE5`) instead of multiple small boxes.
  - **Vertical activity timelines** with subtle `8px` status nodes instead of stacked list cards.
  - **Clean horizontal action rails** with `48dp+` tap targets and non-wrapping concise Bengali labels.

## 2. Tiered Alert Taxonomy (Explain → Contextualize → Act)
Every alert follows a 3-part micro-copy pattern:
1. **What happened:** Clear headline (e.g., `"পুকুর ০২: অক্সিজেন ৩.৯ mg/L"`).
2. **Why it matters:** Plain-language impact (`"বিশেষজ্ঞ নির্দেশিত স্বাভাবিক সীমার (≥৫.০) নিচে"` — never claiming an unverified diagnosis or prescribing antibiotics).
3. **Action to take:** Direct tappable trigger (`"পরিমাপ ও পরামর্শ দেখুন →"`).

Alert tiers are visually separated via left accent rules (`3px` solid semantic bar) and subtle surface tones (`Critical`, `Warning`, `Routine`, `Info`, `Success`) rather than loud full-width neon banners.

## 3. Quiet Offline & Sync Presence
- Top bar uses a restrained pill (`সিঙ্ক সম্পন্ন` / `লোকালি সংরক্ষিত` / `অফলাইন` / `কনফ্লিক্ট`) that opens `S25 Sync Center` on tap.
- Offline or pending sync states show a calm single-line status strip only when user attention is needed—never shouting when already synced.

## 4. Hidden Scrollbars & Edge-to-Edge Android Polish
- Scroll containers hide desktop-style scrollbars (`scrollbar-width: none`) inside the Android frame so spacing at `360×800`, `393×852`, and `412×915` matches real Android `ScrollView` edge-to-edge behavior.
