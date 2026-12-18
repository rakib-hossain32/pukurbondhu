# PukurBondhu Admin Console — Efferd Dashboard-3 Installation Report

**Phase:** 12A — Admin Frontend Foundation  
**Target Directory:** `admin/`  
**Status:** INSTALLED, ORGANIZED, BUILT & VERIFIED

---

## 1. Repository Pre-Check & App Initialization

- Inspected workspace root (`e:\Rakib Hossain\python\ui-design`); confirmed no `admin/` Next.js application existed yet (`Test-Path "admin"` -> `False`).
- Preserved existing `mobile/`, `prototype/`, `tokens/`, `tests/`, and `docs/` files unchanged.
- Created a dedicated Next.js App Router project inside `admin/` using:
  - `npx -y create-next-app@latest admin --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm --disable-git --yes`
  - **Resolved Stack Versions (`admin/package.json`):**
    - `next`: `16.5.3` (App Router, Turbopack, Cache Components)
    - `react` / `react-dom`: `19.3.1`
    - `tailwindcss` / `@tailwindcss/turbopack`: `4.3.3`
    - `typescript`: `^5`
    - `eslint` / `eslint-config-next`: `^10` / `16.5.3`

---

## 2. `shadcn/ui` & `@efferd/dashboard-3` Registry Setup

1. Initialized `shadcn` in `admin/`:
   - `npx -y shadcn@latest init -t next -b radix -p nova -y -c admin`
   - Generated `admin/components.json` (`style: "radix-nova"`, `rsc: true`, `tsx: true`, `iconLibrary: "lucide"`, `tailwind.css: "src/app/globals.css"`, aliases `@/*`).
2. Merged the approved Efferd registry into `admin/components.json` without overwriting existing config:
   ```json
   "registries": {
     "@efferd": "https://efferd.com/r/{style}/{name}.json"
   }
   ```
3. Installed the approved dashboard block:
   - `npx -y shadcn@latest add @efferd/dashboard-3 -y -c admin`
   - **Installed NPM runtime dependencies (`admin/package.json`):** `class-variance-authority`, `cn`, `lucide-react` (`^1.94.0`), `radix-ui` (`^1.9.1`), `recharts` (`^3.8.0`), `shadcn` (`^4.24.1`), `tw-animate-css` (`^1.5.0`).
   - **Generated files count:** `40` files created across `src/components/ui/`, `src/components/`, `src/hooks/`, plus `1` skipped identical file (`src/components/ui/button.tsx`).

---

## 3. Issues Discovered During Installation Inspection & Resolutions

1. **Misplaced Trigger Component:**
   - The upstream Efferd registry wrote `custom-sidebar-trigger.tsx` to `admin/components/custom-sidebar-trigger.tsx` (outside `src/`), while `@/components/...` resolves to `admin/src/components/`.
   - **Resolution:** Moved `custom-sidebar-trigger.tsx` cleanly into `admin/src/components/layout/custom-sidebar-trigger.tsx` and removed the empty stray `admin/components/` directory.
2. **React 19 ESLint Compliance in `use-mobile.ts`:**
   - Upstream `use-mobile.ts` triggered `react-hooks/set-state-in-effect` due to synchronous `setIsMobile(...)` inside `useEffect`.
   - **Resolution:** Replaced with `React.useSyncExternalStore` subscribing to `window.matchMedia` with SSR snapshot `false`.
3. **TooltipProvider & Semantic Landmarks:**
   - Wrapped the application root (`admin/src/app/layout.tsx`) with `<TooltipProvider>` as instructed by the `shadcn` tooltip post-install notice.
   - Added a `<main>` landmark inside `<SidebarInset>` (`admin/src/components/layout/app-shell.tsx`).
4. **Offline Font Bundling & Preload Warning Cleanup:**
   - Copied verified `.woff2` font files (`Inter` `400–700`, `Noto Sans Bengali` `400–700`) from `prototype/assets/fonts/` into `admin/src/assets/fonts/` (leaving `prototype/` untouched) and loaded them via `next/font/local` with `preload: false` to ensure zero build-time network reliance and zero unused font preload console warnings.
5. **Recharts v3 Generic Type Alignment:**
   - Normalized reusable chart wrapper props (`MetricTrendLineCard`, `StackedCapsuleBarCard`) cleanly onto `Record<string, string | number>` rows so `TypedDataKey` checks cleanly under strict TypeScript without unsafe casts.
6. **External Demo Avatars & Accessibility:**
   - Replaced third-party external `github.com` / `avatar.vercel.sh` avatar image URLs in `nav-user.tsx` and `team-on-duty.tsx` with clean initial avatars styled via semantic tokens, and added explicit `aria-label` attributes on all icon-only buttons and interactive triggers.
