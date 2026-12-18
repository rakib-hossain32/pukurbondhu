# PukurBondhu — Premium 3D Aquaculture Hero Experience

## 1. Art Direction & Cultural Authenticity

All four Home Dashboard (`S04`) heroes were custom-generated using Nano Banana (`image-generator`) following one cohesive art direction:

- **Visual Style:** Stylized Isometric 3D Aquaculture Diorama (`Clay-PBR` + physically believable translucent emerald-teal water, soft caustics, ambient occlusion, and warm gold rim highlights).
- **Bangladeshi Commercial Context:** Realistic rectangular earthen pond estates, solar pump/farm sheds, lush bank palm/banana foliage, paddlewheel aerators, handheld DO/pH water-test kits, adult Bangladeshi worker broadcasting feed pellets, and commercial fish harvest crates/baskets with freshly iced **Rui, Pangas, Tilapia, and Catla**.
- **Avoided Anti-Patterns:** Zero Japanese koi or garden bridges, zero lotus flowers, zero childish cartoon proportions, zero floating currency/coins, and zero baked text, numbers, UI cards, or logos inside the artwork.

---

## 2. Role-Specific Hero Artworks & Asset Optimization

Source `1344×756` JPEG renders were resized (`960×540` sharp 2× mobile resolution) and encoded into local offline-first `.webp` assets under `prototype/assets/illustrations/dashboard/`:

| Role | Asset Path | Encoded Size | Composition & Scrim Strategy |
|---|---|---|---|
| **Owner** | `assets/illustrations/dashboard/owner-aquaculture.webp` | `93.8 KB` | Full-bleed aerial aquaculture estate with directional `#174A3E` → `transparent` left scrim protecting estate stats (`৪ পুকুর`, `১৮০ শতাংশ`, `~৪,৭১০ কেজি`). |
| **Manager** | `assets/illustrations/dashboard/manager-operations.webp` | `83.1 KB` | Isometric active pond + aerator + test kit + bucket feathered cleanly with a radial/directional mask next to the radial task-readiness dial (`১/৩`). |
| **Worker** | `assets/illustrations/dashboard/worker-feeding.webp` | `50.4 KB` | Sunlit adult farmer feeding schooling Tilapia, blended directly into `#E8F3EE → #F3F8F5` (`mix-blend-mode: multiply`) beside clear Bengali status & task countdown. |
| **Accountant** | `assets/illustrations/dashboard/accountant-harvest.webp` | `32.3 KB` | Harvest landing jetty with iced Rui/Catla baskets, hanging scale, and green tally ledgers blended onto `#FAFBF9 → #F4F8F6` beside Cash Received (`৳১,৪৫,০০০`). |

- **Total Local Illustration Footprint:** `259.6 KB` (`4` assets, zero external runtime dependencies).
- **Offline / Missing Asset Fallback:** Every `<img>` binds `onerror="this.style.display='none'"`, preserving readable gradient/canvas hero framing and complete foreground contrast if an asset fails to load.
- **React Native + Expo Portability:** Assets reside in a static import-ready asset tree (`assets/illustrations/dashboard/*.webp`) matching `@/assets/...` bundling patterns for future native `<Image>` + `LinearGradient` scrim components.
