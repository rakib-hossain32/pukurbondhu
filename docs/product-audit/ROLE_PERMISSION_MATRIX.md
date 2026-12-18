# Role & Permission Audit Matrix

| Capability | Owner (`মালিক`) | Manager (`ম্যানেজার`) | Worker (`কর্মী`) | Accountant (`হিসাবরক্ষক`) |
|---|---|---|---|---|
| View all farms & switch farms | Allowed | Assigned farms | Assigned pond(s) only | Assigned farm |
| Create / edit farm (`S05`) | Allowed | Denied | Denied | Denied |
| Create / edit / archive pond (`S06`) | Allowed | Allowed (no delete) | Denied (View assigned only) | Read-only (for cost allocation) |
| Culture cycle setup & close (`S07`) | Allowed | Allowed (setup/manage) | Denied | Denied |
| Stocking & Transfers (`S08`) | Allowed | Allowed | Denied | View cost only |
| Quick Feeding (`S09`) | Allowed | Allowed | **Allowed (Primary)** | Denied |
| Feed Inventory Purchase/Adjust (`S10`) | Allowed | View + Adjust | View stock only | Purchase & Cost Ledger |
| Water Quality & Mortality (`S11`, `S12`) | Allowed | **Allowed** | **Allowed (Assigned pond)** | Denied |
| Fish Growth Sampling (`S13`) | Allowed | Allowed | Observation assist | Denied |
| Expenses, Void/Correction (`S14`) | Allowed | Limited / Approval req | **STRICTLY HIDDEN** | **Allowed (Primary)** |
| Harvest, Sales, Payments (`S15`, `S16`) | Allowed | Partial harvest ops (no P&L) | **STRICTLY HIDDEN** | **Allowed (Primary)** |
| Financial Reports (`S17`) | Allowed | Operational reports only | **STRICTLY HIDDEN** | **Allowed (Primary)** |
| Team Invites, Roles, Approvals (`S18`–`S22`) | Allowed | Assign tasks & review ops | Complete own tasks only | Denied |
| Central Quick Record Sheet Actions | Add Farm, Add Pond, Add Expense, Add Harvest | Record Feed, Water Test, Report Mortality, Assign Task | Record Feed, Complete Task, Report Fish Issue, Submit Observation | Add Expense, Record Sale, Record Payment, View Outstanding |

### Audit Finding
- Previously, `openRecordSheet()` showed identical items for Owner & Accountant, and `S06A` showed all ponds regardless of Worker scope (`pond-1` and `pond-3`). Both are being fixed to enforce strict role scope.
