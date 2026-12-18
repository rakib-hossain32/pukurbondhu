# Complete 31-Screen Visual & DOM Specification Atlas

Measured directly from rendered Chromium DOM (`dom-metrics.json`) and `prototype/styles.css` at Primary `393x852`, Compact `360x800`, and Large `412x915`. Zero horizontal overflow (`0px`) across all `47` measured viewport runs.

## S01 — Splash Screen (স্প্ল্যাশ স্ক্রিন)
- **Screen ID:** `S01` | **Group:** A. Foundation & Onboarding
- **Screen Name:** স্প্ল্যাশ স্ক্রিন / Splash Screen
- **Applicable User Roles:** All (Owner, Manager, Worker, Accountant)
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S01.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Full-bleed Dark Teal (#0B6657) splash column, centered brand emblem & tagline, bottom-anchored CTA + warm-gold progress bar
- **Header Dimensions:** StatusBar `30px`, App Header `0px` (`none`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `26px display`, measured body/control size `15px`, line-height `23.25px`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `Hidden`
- **Button Sizes:** Visible interactive buttons `1`, measured height range `52px - 52px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** No bottom nav · Primary CTA -> S02
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Fits within single viewport height (`scrollHeight: 822px`), scrollable container ready; `horizontalOverflowPx = 0`

## S02 — Onboarding (অনবোর্ডিং)
- **Screen ID:** `S02` | **Group:** A. Foundation & Onboarding
- **Screen Name:** অনবোর্ডিং / Onboarding
- **Applicable User Roles:** All (First-run Language & Tour)
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S02.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Full-height #FAFBF9 canvas, skip link top-right, stateArtworkSvg illustration, pagination dots, 52px primary CTA
- **Header Dimensions:** StatusBar `30px`, App Header `0px` (`none`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `22px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `Hidden`
- **Button Sizes:** Visible interactive buttons `9`, measured height range `8px - 52px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** No bottom nav · Language toggle bn/en · Skip/Continue -> S03
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Fits within single viewport height (`scrollHeight: 822px`), scrollable container ready; `horizontalOverflowPx = 0`

## S03 — Auth & Local Mode (লগইন / ওটিপি / লোকাল মোড)
- **Screen ID:** `S03` | **Group:** A. Foundation & Onboarding
- **Screen Name:** লগইন / ওটিপি / লোকাল মোড / Auth & Local Mode
- **Applicable User Roles:** All (OTP & Local Mode Auth)
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S03.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `65px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `Hidden`
- **Button Sizes:** Visible interactive buttons `4`, measured height range `36px - 52px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** No bottom nav · Back -> S02 · Verify / Local Mode -> S04
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Fits within single viewport height (`scrollHeight: 822px`), scrollable container ready; `horizontalOverflowPx = 0`

## S04 — Farm Dashboard (খামার ড্যাশবোর্ড)
- **Screen ID:** `S04` | **Group:** B. Home & Farms
- **Screen Name:** খামার ড্যাশবোর্ড / Farm Dashboard
- **Applicable User Roles:** All (4 Distinct Role Dashboards)
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S04.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Full-bleed role-adapted 3D Diorama Aquatic Canopy (.aq-canopy) + open editorial canvas (.aq-canvas) + negative-space bottom nav
- **Header Dimensions:** StatusBar `30px`, App Header `183px` (`aq-canopy`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `34px`, measured body/control size `12px`, line-height `17.4px`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `20`, measured height range `30px - 148px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** `assets/illustrations/dashboard/owner-aquaculture.webp` (960x540)
- **Navigation:** Bottom Nav active: home · Central Record -> Bottom Sheet · Cards/Links -> S05/S06A/S06B/S09-S24
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Vertical scroll required (`scrollHeight: 1451px` > `clientHeight: 822px`, bottom padding `92px` clearing bottom nav); `horizontalOverflowPx = 0`

## S05 — Create / Edit Farm (খামার তৈরি ও সম্পাদনা)
- **Screen ID:** `S05` | **Group:** B. Home & Farms
- **Screen Name:** খামার তৈরি ও সম্পাদনা / Create / Edit Farm
- **Applicable User Roles:** Owner (Manager/Worker/Accountant read/restricted)
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S05.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `65px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `10`, measured height range `32px - 52px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: home · Back -> S04 · Save -> S04
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Fits within single viewport height (`scrollHeight: 822px`), scrollable container ready; `horizontalOverflowPx = 0`

## S06A — Pond List (পুকুর তালিকা)
- **Screen ID:** `S06A` | **Group:** B. Home & Farms
- **Screen Name:** পুকুর তালিকা / Pond List
- **Applicable User Roles:** All (Worker scoped to pond-1, pond-3; Accountant read-only)
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S06A.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `65px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `11`, measured height range `32px - 51px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: ponds · +New Pond -> S06C · Pond Row -> S06B
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Vertical scroll required (`scrollHeight: 913px` > `clientHeight: 822px`, bottom padding `92px` clearing bottom nav); `horizontalOverflowPx = 0`

## S06B — Pond Detail (পুকুর বিস্তারিত)
- **Screen ID:** `S06B` | **Group:** B. Home & Farms
- **Screen Name:** পুকুর বিস্তারিত / Pond Detail
- **Applicable User Roles:** All (Worker scoped; financial tab hidden for Worker)
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S06B.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `76px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `21`, measured height range `32px - 51px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: ponds · Back -> S06A · 6 inner tabs · Quick links -> S07/S08/S09/S11/S12/S13/S15
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Fits within single viewport height (`scrollHeight: 822px`), scrollable container ready; `horizontalOverflowPx = 0`

## S06C — Create / Edit Pond (পুকুর যোগ ও সম্পাদনা)
- **Screen ID:** `S06C` | **Group:** B. Home & Farms
- **Screen Name:** পুকুর যোগ ও সম্পাদনা / Create / Edit Pond
- **Applicable User Roles:** Owner, Manager
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S06C.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `65px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `9`, measured height range `32px - 52px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: ponds · Back -> S06A · Save -> S06A
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Fits within single viewport height (`scrollHeight: 822px`), scrollable container ready; `horizontalOverflowPx = 0`

## S07 — Culture Cycle Setup (চাষ চক্র সেটআপ)
- **Screen ID:** `S07` | **Group:** C. Culture & Stock
- **Screen Name:** চাষ চক্র সেটআপ / Culture Cycle Setup
- **Applicable User Roles:** Owner, Manager
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S07.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `65px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `12`, measured height range `32px - 52px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: ponds · Back -> S06B · 3 steps · Save -> S06B
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Fits within single viewport height (`scrollHeight: 822px`), scrollable container ready; `horizontalOverflowPx = 0`

## S08 — Fish Stocking Entry (পোনা মজুদ এন্ট্রি)
- **Screen ID:** `S08` | **Group:** C. Culture & Stock
- **Screen Name:** পোনা মজুদ এন্ট্রি / Fish Stocking Entry
- **Applicable User Roles:** Owner, Manager
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S08.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `65px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `10`, measured height range `32px - 52px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: ponds · Back -> S06B · Save -> S06B
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Vertical scroll required (`scrollHeight: 1070px` > `clientHeight: 822px`, bottom padding `92px` clearing bottom nav); `horizontalOverflowPx = 0`

## S09 — Quick Feeding Entry (দ্রুত খাদ্য এন্ট্রি)
- **Screen ID:** `S09` | **Group:** D. Daily Operations
- **Screen Name:** দ্রুত খাদ্য এন্ট্রি / Quick Feeding Entry
- **Applicable User Roles:** Owner, Manager, Worker
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S09.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `65px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `18`, measured height range `32px - 54px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: record · Back -> S04 · Context Switcher · Save + Undo Toast
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Vertical scroll required (`scrollHeight: 835px` > `clientHeight: 822px`, bottom padding `92px` clearing bottom nav); `horizontalOverflowPx = 0`

## S10 — Feed Inventory (খাদ্য মজুদ (ইনভেন্টরি))
- **Screen ID:** `S10` | **Group:** D. Daily Operations
- **Screen Name:** খাদ্য মজুদ (ইনভেন্টরি) / Feed Inventory
- **Applicable User Roles:** Owner, Manager, Worker (view), Accountant (purchase)
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S10.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `65px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `14`, measured height range `32px - 51px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: record · Back -> S04 · Modals: Feed Purchase / Stock Adjust
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Vertical scroll required (`scrollHeight: 1160px` > `clientHeight: 822px`, bottom padding `92px` clearing bottom nav); `horizontalOverflowPx = 0`

## S11 — Water Quality Monitoring (পানির গুণমান পরীক্ষা)
- **Screen ID:** `S11` | **Group:** D. Daily Operations
- **Screen Name:** পানির গুণমান পরীক্ষা / Water Quality Monitoring
- **Applicable User Roles:** Owner, Manager, Worker
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S11.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `65px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `11`, measured height range `32px - 52px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: record · Back -> S04 · Save -> Pond Water Log
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Vertical scroll required (`scrollHeight: 1088px` > `clientHeight: 822px`, bottom padding `92px` clearing bottom nav); `horizontalOverflowPx = 0`

## S12 — Fish Health & Mortality (মাছের স্বাস্থ্য ও মৃত্যুহার)
- **Screen ID:** `S12` | **Group:** D. Daily Operations
- **Screen Name:** মাছের স্বাস্থ্য ও মৃত্যুহার / Fish Health & Mortality
- **Applicable User Roles:** Owner, Manager, Worker
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S12.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `65px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `10`, measured height range `32px - 52px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: record · Back -> S04 · Save -> Mortality Log
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Fits within single viewport height (`scrollHeight: 822px`), scrollable container ready; `horizontalOverflowPx = 0`

## S13 — Fish Growth Tracking (মাছের বৃদ্ধি পরিমাপ)
- **Screen ID:** `S13` | **Group:** D. Daily Operations
- **Screen Name:** মাছের বৃদ্ধি পরিমাপ / Fish Growth Tracking
- **Applicable User Roles:** Owner, Manager, Worker (assist)
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S13.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `65px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `10`, measured height range `32px - 52px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: record · Back -> S04 · Save -> Growth Sample & FCR
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Fits within single viewport height (`scrollHeight: 822px`), scrollable container ready; `horizontalOverflowPx = 0`

## S14 — Expense Management (খরচ ব্যবস্থাপনা)
- **Screen ID:** `S14` | **Group:** E. Business & Finance
- **Screen Name:** খরচ ব্যবস্থাপনা / Expense Management
- **Applicable User Roles:** Owner, Accountant (Manager limited; Worker RESTRICTED)
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S14.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `65px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `14`, measured height range `32px - 52px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: record · Back -> S04 · Void Expense Modal
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Vertical scroll required (`scrollHeight: 1123px` > `clientHeight: 822px`, bottom padding `92px` clearing bottom nav); `horizontalOverflowPx = 0`

## S15 — Harvest & Sales (মাছ আহরণ ও বিক্রি)
- **Screen ID:** `S15` | **Group:** E. Business & Finance
- **Screen Name:** মাছ আহরণ ও বিক্রি / Harvest & Sales
- **Applicable User Roles:** Owner, Accountant (Manager partial ops; Worker RESTRICTED)
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S15.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `65px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `13`, measured height range `32px - 52px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: record · Back -> S04 · Save -> Creates Sale/Harvest
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Fits within single viewport height (`scrollHeight: 822px`), scrollable container ready; `horizontalOverflowPx = 0`

## S16 — Payment & Receivables (পেমেন্ট ও বকেয়া হিসাব)
- **Screen ID:** `S16` | **Group:** E. Business & Finance
- **Screen Name:** পেমেন্ট ও বকেয়া হিসাব / Payment & Receivables
- **Applicable User Roles:** Owner, Accountant (Worker RESTRICTED)
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S16.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `65px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `8`, measured height range `32px - 52px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: reports · Back -> S04 · Partial Payment modal -> updates Receivable
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Fits within single viewport height (`scrollHeight: 822px`), scrollable container ready; `horizontalOverflowPx = 0`

## S17 — Reports & Analytics (রিপোর্ট ও বিশ্লেষণ)
- **Screen ID:** `S17` | **Group:** E. Business & Finance
- **Screen Name:** রিপোর্ট ও বিশ্লেষণ / Reports & Analytics
- **Applicable User Roles:** Owner, Accountant (Manager ops; Worker RESTRICTED)
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S17.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `65px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `13`, measured height range `32px - 51px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: reports · Back -> S04 · Period chips · Chart/Table toggle
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Vertical scroll required (`scrollHeight: 953px` > `clientHeight: 822px`, bottom padding `92px` clearing bottom nav); `horizontalOverflowPx = 0`

## S18 — Farm Members (খামার সদস্য তালিকা)
- **Screen ID:** `S18` | **Group:** F. Team & Supporting
- **Screen Name:** খামার সদস্য তালিকা / Farm Members
- **Applicable User Roles:** Owner, Manager, Worker, Accountant
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S18.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `65px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `10`, measured height range `32px - 51px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: profile · Back -> S26 · Invite -> S19 · Roles -> S20
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Fits within single viewport height (`scrollHeight: 822px`), scrollable container ready; `horizontalOverflowPx = 0`

## S19 — Worker Invitations (কর্মী আমন্ত্রণ)
- **Screen ID:** `S19` | **Group:** F. Team & Supporting
- **Screen Name:** কর্মী আমন্ত্রণ / Worker Invitations
- **Applicable User Roles:** Owner
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S19.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `65px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `15`, measured height range `32px - 52px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: profile · Back -> S18 · Send invite
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Fits within single viewport height (`scrollHeight: 822px`), scrollable container ready; `horizontalOverflowPx = 0`

## S20 — Roles & Permissions (পদ ও অনুমতি ব্যবস্থাপনা)
- **Screen ID:** `S20` | **Group:** F. Team & Supporting
- **Screen Name:** পদ ও অনুমতি ব্যবস্থাপনা / Roles & Permissions
- **Applicable User Roles:** Owner (All view matrix)
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S20.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `65px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `7`, measured height range `32px - 51px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: profile · Back -> S18
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Fits within single viewport height (`scrollHeight: 822px`), scrollable container ready; `horizontalOverflowPx = 0`

## S21 — Tasks & Completion (দৈনিক কাজ ও সম্পন্নকরণ)
- **Screen ID:** `S21` | **Group:** F. Team & Supporting
- **Screen Name:** দৈনিক কাজ ও সম্পন্নকরণ / Tasks & Completion
- **Applicable User Roles:** Owner, Manager, Worker (own tasks)
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S21.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `65px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `14`, measured height range `32px - 51px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: home · Back -> S04 · Task toggle checkbox
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Fits within single viewport height (`scrollHeight: 822px`), scrollable container ready; `horizontalOverflowPx = 0`

## S22 — Approval Requests (অনুমোদন অনুরোধ)
- **Screen ID:** `S22` | **Group:** F. Team & Supporting
- **Screen Name:** অনুমোদন অনুরোধ / Approval Requests
- **Applicable User Roles:** Owner, Manager (Accountant bill status)
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S22.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `65px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `11`, measured height range `32px - 51px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: profile · Back -> S04 · Approve/Decline buttons
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Fits within single viewport height (`scrollHeight: 822px`), scrollable container ready; `horizontalOverflowPx = 0`

## S23 — Activity History (কার্যক্রমের ইতিহাস)
- **Screen ID:** `S23` | **Group:** F. Team & Supporting
- **Screen Name:** কার্যক্রমের ইতিহাস / Activity History
- **Applicable User Roles:** Owner, Manager, Accountant, Worker
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S23.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `65px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `7`, measured height range `32px - 51px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: home · Back -> S04 · Chronological list
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Fits within single viewport height (`scrollHeight: 822px`), scrollable container ready; `horizontalOverflowPx = 0`

## S24 — Notification Center (বিজ্ঞপ্তি কেন্দ্র)
- **Screen ID:** `S24` | **Group:** F. Team & Supporting
- **Screen Name:** বিজ্ঞপ্তি কেন্দ্র / Notification Center
- **Applicable User Roles:** Owner, Manager, Worker, Accountant
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S24.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `65px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `12px`, line-height `17.4px`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `7`, measured height range `32px - 51px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: home · Back -> S04 · Alert navigation
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Fits within single viewport height (`scrollHeight: 822px`), scrollable container ready; `horizontalOverflowPx = 0`

## S25 — Sync Center (সিঙ্ক ও অফলাইন কেন্দ্র)
- **Screen ID:** `S25` | **Group:** F. Team & Supporting
- **Screen Name:** সিঙ্ক ও অফলাইন কেন্দ্র / Sync Center
- **Applicable User Roles:** Owner, Manager, Worker, Accountant
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S25.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `65px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `17`, measured height range `26px - 52px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: profile · Back -> S26 · 7 Sync state chips + Conflict resolution + Reset Demo
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Fits within single viewport height (`scrollHeight: 822px`), scrollable container ready; `horizontalOverflowPx = 0`

## S26 — Profile & Settings (প্রোফাইল ও সেটিংস)
- **Screen ID:** `S26` | **Group:** F. Team & Supporting
- **Screen Name:** প্রোফাইল ও সেটিংস / Profile & Settings
- **Applicable User Roles:** All
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S26.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `53px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `6`, measured height range `32px - 51px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: profile · Settings list -> S18/S22/S25/S27/S28/S29
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Fits within single viewport height (`scrollHeight: 822px`), scrollable container ready; `horizontalOverflowPx = 0`

## S27 — Language & Units (ভাষা ও পরিমাপ একক)
- **Screen ID:** `S27` | **Group:** F. Team & Supporting
- **Screen Name:** ভাষা ও পরিমাপ একক / Language & Units
- **Applicable User Roles:** All
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S27.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `65px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `15`, measured height range `28px - 51px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: profile · Back -> S26 · Language bn/en + Unit chips
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Fits within single viewport height (`scrollHeight: 822px`), scrollable container ready; `horizontalOverflowPx = 0`

## S28 — Backup & Subscription (ক্লাউড ব্যাকআপ ও সাবস্ক্রিপশন)
- **Screen ID:** `S28` | **Group:** F. Team & Supporting
- **Screen Name:** ক্লাউড ব্যাকআপ ও সাবস্ক্রিপশন / Backup & Subscription
- **Applicable User Roles:** Owner (Accountant view)
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S28.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `65px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `8`, measured height range `32px - 52px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: profile · Back -> S26 · Plan tiers
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Fits within single viewport height (`scrollHeight: 822px`), scrollable container ready; `horizontalOverflowPx = 0`

## S29 — Help, Privacy & Delete (সহায়তা, গোপনীয়তা ও অ্যাকাউন্ট মুছুন)
- **Screen ID:** `S29` | **Group:** F. Team & Supporting
- **Screen Name:** সহায়তা, গোপনীয়তা ও অ্যাকাউন্ট মুছুন / Help, Privacy & Delete
- **Applicable User Roles:** All
- **Reference Viewports:** Primary `393x852` (`screenshots/393x852/S29.png`), Compact `360x800`, Large `412x915`
- **Layout Structure:** Pinned app-topbar + scrollable 16dp padded column (.screen-pad) with pb-card sections / context-lock-bar + floating negative-space bottom nav (where nav active)
- **Header Dimensions:** StatusBar `30px`, App Header `65px` (`app-topbar`), Horizontal Padding `16px` (`14px` at `360x800`)
- **Section Spacing:** Vertical section gap `14-18px`, Card padding `16px`, Element gap `8-12px`
- **Typography:** Global `Noto Sans Bengali` (BN) + `Inter` (EN/Num); Primary heading computed size `18px`, measured body/control size `16px`, line-height `normal`
- **Colours:** Canvas `#FAFBF9`, Surfaces `#FFFFFF` / `#F4F8F6`, Brand `#0B6657` / `#174A3E`, Pale Tint `#E8F3EE`, Hairline `#E3EAE5`, Accent `#D99C2B`, Error `#A33D36`
- **Component Dimensions:** Card radius `18px`, Input height `50-52px` (`14px` radius), Bottom Nav `68px + 18px gesture bar`
- **Button Sizes:** Visible interactive buttons `9`, measured height range `32px - 52px` (Primary CTA `52px`; compact link/sync/dot controls require RN `hitSlop >= 48dp`)
- **Image Assets:** Vector SVG icons / empty-state SVG only
- **Navigation:** Bottom Nav active: profile · Back -> S26 · Delete Account Confirmation Modal
- **Interaction States:** Default, Pressed (`scale 0.985`), Focused (`#0B6657` outline), Loading (`.is-loading`), Disabled, Offline/Sync badges, Role Restriction (`renderPermissionRestricted` where gated)
- **Scroll Behaviour:** Fits within single viewport height (`scrollHeight: 822px`), scrollable container ready; `horizontalOverflowPx = 0`
