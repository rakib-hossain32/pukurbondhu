# PukurBondhu Four-Role Home Dashboard Guidelines

One unified Quiet Luxury design system powers four distinct role experiences (`prototype/js/dashboard-roles.js`):

1. **Owner (`renderOwnerHome`):**
   - Hero Financial Ledger (`৳৫০,০০০` est. profit, Revenue vs Expense bar, Cash Received vs Receivables), divided operational pulse strip (`পুকুর/চক্র`, `আজকের খাদ্য`, `মজুদ খাদ্য`), 2×2 strategic quick actions, 7-day feed sparkline, tiered alert rail, and vertical timeline.
2. **Manager (`renderManagerHome`):**
   - Operational Progress Hero (`১ / ৩ সম্পন্ন` progress bar), pond/feed/stock readiness strip, manager quick actions (`খাদ্য এন্ট্রি`, `পানি পরীক্ষা`, `কাজ নির্ধারণ`, `মৃত্যুহার`), interactive pending task checklist, and operational alerts. **Confidential owner profit/revenue hidden.**
3. **Worker (`renderWorkerHome`):**
   - Warm personal greeting + assigned ponds (`পুকুর ০১ ও ০৩`), single Next-Task Spotlight (`52dp` primary CTA + quick mark complete), large `2×2` field buttons, supervisor instruction row, and submitted record timeline. **Zero financial figures, zero analytical charts.**
4. **Accountant (`renderAccountantHome`):**
   - Cash vs Receivable Precision Card explicitly separating **Cash Received (`৳১,৪৫,০০০`)** from **Booked Revenue (`৳১,৮৫,০০০`)**, alongside `বকেয়া পাওনা`, `মোট খরচ`, `আনুমানিক মুনাফা`, and `অমীমাংসিত হিসাব`, plus financial quick actions, due alert, and audit-safe expense ledger.
