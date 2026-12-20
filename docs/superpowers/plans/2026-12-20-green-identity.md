# Green glass identity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move homeN from turquoise/ink to the mixed green-glass identity.
**Architecture:** Change tokens first (Tailwind `brand` scale, CSS variables, component classes) so existing usages follow; then the
shell, the dashboard banner, the logo/icons, and remaining hard-coded turquoise hexes.
**Tech Stack:** React 18, Tailwind 3, Vite; Playwright e2e scripts (scratchpad) for checks.
**Spec:** docs/superpowers/specs/2026-12-20-green-identity-design.md

## Global Constraints
- Forest #07130D / #0B1A12 / #10241A; accent #3DDC6B on dark; #16A34A / #15803D for green text on light.
- Saudi flag green #006C35 stays for "paid" and the wordmark N. Fonts unchanged. No reference name/logo/photo.
- Working pages keep light surfaces.

## Review Focus
- Green text on white must stay readable (brand-600/700 ≥ 4.5:1 on white).
- Night mode: every page still readable (cards, inputs, tables) with the green-tinted neutrals.
- Sidebar dark in light mode: nav labels, group titles, "قريباً" badge, account box all legible.
- Dashboard banner without a listing photo, and with one (photo must not hurt text contrast).
- Phone width 390px: banner cards stack, no horizontal scroll.

---

### Task 1: Tokens
**Files:** Modify `web/tailwind.config.js`, `web/src/index.css`
- [ ] `brand` scale → green (50 #EFFDF3 … 400 #3DDC6B, 500 #22C55E, 600 #16A34A, 700 #15803D, 800 #166534, 900 #14532D); add `forest` {800 #10241A, 900 #0B1A12, 950 #07130D}.
- [ ] index.css: focus ring, `.dark` neutrals tinted green, dark card #0F1F16, dark brand overrides to the new rgb, `[data-hero]` forest gradient, `.tab-active` green pill, `.nav-active`, `.glass` utility, series colours, `.sadu`/`.najdi` stroke colours.
- [ ] Build passes (`npx vite build`).

### Task 2: Shell
**Files:** Modify `web/src/components/Layout.tsx`, `web/src/index.css`
- [ ] Sidebar forest glass in both modes with light text; active item green pill; mobile drawer and bottom tab bar active colour green.
- [ ] menu-e2e passes; screenshot light + dark.

### Task 3: Dashboard banner
**Files:** Modify `web/src/pages/Dashboard.tsx`
- [ ] Hero becomes a forest panel: background = first published listing photo of the office (darkened) else gradient + drawn house SVG; greeting; glass stat chips; white `CollectionMeter` card; glass quick actions.
- [ ] Existing data-* hooks kept (`data-hero="today"`, `data-collection-ring`, `data-hero-actions`, `data-hijri`); dashboard e2e suites pass; 390px no overflow.

### Task 4: Logo and icons
**Files:** Modify `web/src/components/Logo.tsx`, `web/public/favicon.svg`, `web/public/brand/*.svg`, `web/index.html`, `web/public/manifest.webmanifest`; regenerate PNG icons and splash.
- [ ] Mark: green square #22C55E→#16A34A, white roof, forest door; wordmark "home" green-500, N Saudi green.
- [ ] theme-color / manifest colours forest.

### Task 5: Hard-coded turquoise
**Files:** the files listed by `grep -rn "#19B3AE\|#3CC6C1\|#0F9A96\|#6DD6D1\|rgb(25 179 174" web/src`
- [ ] Replace with the green equivalents (except card themes that are deliberately turquoise templates — keep those).
- [ ] Full regression: pub, card, office, clientlink, broker, menu, mapicon, pricedrop, themes; commit; deploy web.
