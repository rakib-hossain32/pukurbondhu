# PukurBondhu — Role-Based Home Dashboard Specification

All four personas share the same Quiet Luxury Agritech design tokens while receiving tailored **Information Architecture**, **Quick Actions**, **Alert Hierarchies**, **Data Visualizations**, and **Bottom Navigation**.

---

## 1. Persona A — Farm Owner (`মালিক`)

- **Primary Goal:** Strategic multi-pond & financial oversight at a glance without clutter.
- **Bottom Navigation:** `হোম (Home)` · `পুকুর (Ponds)` · `+ রেকর্ড (Record)` · `রিপোর্ট (Reports)` · `প্রোফাইল (Profile)`
- **Home Composition:**
  1. **Minimal Header:** Farm selector pill + compact Sync status chip + Notification bell.
  2. **Editorial Financial Ledger Hero (`#0B6657`):** Dominant Estimated Operating Profit (`৳৫০,০০০`), Revenue vs Expense proportional ratio bar, and clean split of Cash Received (`৳১,৪৫,০০০`) vs Due (`৳৪০,০০০`).
  3. **Borderless Operational Pulse Strip:** Divided 3-column summary (`৪টি পুকুর / ৩ চক্র` · `৪৮ কেজি আজকের খাদ্য` · `৪৬৭ কেজি স্টক`).
  4. **Contextual Quick Actions (4-up pill/tile bar):** `+ খামার`, `+ পুকুর`, `রিপোর্ট`, `টিম`.
  5. **7-Day Feed & Cashflow Sparkline:** Compact editorial SVG chart with clear unit & insight line.
  6. **Tiered Alert Rail:** Structured *What happened / Why it matters / Action* rows for Low Feed Stock & Pond 02 DO Review.
  7. **Recent Activity Timeline:** Vertical hairline timeline (not boxed cards).

---

## 2. Persona B — Farm Manager (`ম্যানেজার`)

- **Primary Goal:** Daily operational execution, pond supervision, and worker task tracking.
- **Privacy Guardrail:** Owner-level revenue, profit, and buyer dues are **hidden**.
- **Bottom Navigation:** `হোম (Home)` · `পুকুর (Ponds)` · `+ রেকর্ড (Record)` · `কাজ (Tasks)` · `প্রোফাইল (Profile)`
- **Home Composition:**
  1. **Assigned Farm Header + Daily Progress Bar:** Shows today's completion (`১ / ৩ দৈনিক কাজ সম্পন্ন`) and pond readiness.
  2. **Operational Readiness Band:** `৩টি সক্রিয় পুকুর` · `২টি পানির পরীক্ষা` · `১৮০ কেজি মেগা ফিড বাকি`.
  3. **Manager Quick Actions:** `খাদ্য এন্ট্রি`, `পানি পরীক্ষা`, `কাজ দিন`, `মৃত্যুহার`.
  4. **Actionable Pending Schedule:** Interactive checklist of pending pond operations (pond feeding & Pond 02 DO re-test) + worker completion status.
  5. **Operational Alerts:** Low feed inventory & Pond 02 water warning (with responsible non-diagnostic wording).

---

## 3. Persona C — Farm Worker (`কর্মী`)

- **Primary Goal:** Zero-confusion field logging for assigned ponds (`পুকুর ০১ ও ০৩`)—comfortable for low digital literacy.
- **Privacy Guardrail:** **Zero** financial figures, **zero** analytical charts, **zero** business reports.
- **Bottom Navigation:** `হোম (Home)` · `আমার পুকুর (Ponds)` · `+ খাদ্য দিন (Quick Feed)` · `কাজ (Tasks)` · `প্রোফাইল (Profile)`
- **Home Composition:**
  1. **Personal Greeting & Assigned Context:** `"সুপ্রভাত, রাশেদুল"` + `"রহমান ফিশ ফার্ম · পুকুর ০১ ও ০৩"`.
  2. **Primary Spotlight Task Card:** One dominant next action (`"বিকালের ১৮ কেজি ফ্লোটিং ফিড দিন · পুকুর ০১"`) with a large `52dp` primary CTA button (`খাদ্য এন্ট্রি দিন`) and one-tap completion toggle.
  3. **2×2 Large Field Action Grid (`≥56dp` touch height):** `খাদ্য এন্ট্রি`, `কাজ সম্পন্ন`, `সমস্যা জানান`, `পর্যবেক্ষণ`.
  4. **Supervisor Instructions Banner:** Clear, plain-language instruction from Manager/Owner.
  5. **Recent Submitted Records:** Simple list confirming local save / sync status.

---

## 4. Persona D — Farm Accountant (`হিসাবরক্ষক`)

- **Primary Goal:** Financial accuracy, ledger hygiene, cash collection, and unrecorded item tracking.
- **Operational Guardrail:** Focuses on financial flows; cannot alter farm/team ownership or trigger unapproved pond harvests.
- **Bottom Navigation:** `হোম (Home)` · `খাতা (Ledger)` · `+ হিসাব (Entry)` · `রিপোর্ট (Reports)` · `প্রোফাইল (Profile)`
- **Home Composition:**
  1. **Assigned Farm Header + Today's Transaction Summary.**
  2. **Cash vs Receivable Precision Card:** Explicitly separates **Sales Revenue (`৳১,৮৫,০০০`)**, **Cash Received (`৳১,৪৫,০০০`)**, **Outstanding Receivables (`৳৪০,০০০`)**, **Expenses (`৳১,৩৫,০০০`)**, and **Est. Profit (`৳৫০,০০০`)**—never conflating revenue with cash.
  3. **Pending Financial Queue:** Unrecorded/pending approvals (`২টি অনুমোদন অনুরোধ`) + overdue buyer follow-up (`হাজী ফিশ আড়ৎ · ৳৪০,০০০`).
  4. **Accountant Quick Actions:** `খরচ লিখুন`, `বিক্রি লিখুন`, `পেমেন্ট নিন`, `বকেয়া তালিকা`.
  5. **Monthly Expense vs Collection Bar Strip + Audit-Safe Ledger List.**
