# Green glass identity (mixed) — design

## Intent
The owner wants homeN to look richer and more current, inspired by a reference image of a dark forest-green
dashboard: frosted glass cards floating over a property photo, a vivid green accent, pill tabs, one white card
for the key figure. Inspiration only: no name, logo or photo from the reference.

## Approaches
- A. Dark green for the whole app: closest to the reference; long tables and forms are tiring on dark by day.
- **B. Mixed (chosen by the owner):** dark green glass for the home dashboard, the side menu and page banners;
  working pages (tables, forms) stay light with green accents; night mode becomes green-tinted dark.

## Decisions
- Palette: forest surfaces #07130D / #0B1A12 / #10241A; accent green #3DDC6B on dark, #16A34A/#15803D on light
  (the `brand` scale moves from turquoise to green, so existing usages follow). Saudi flag green stays for
  "paid" and the N of the wordmark. Amber/red stay for late/overdue.
- Glass: white 6–10% fill, white 10–12% hairline, 18px blur, 24px radius.
- Logo: green rounded square, white roof, forest doorway; "home" in green, N in Saudi green. Favicon, app icons
  and splash regenerated.
- Shell: side menu becomes forest glass in both modes; active item is a green pill. Tabs: green pill.
- Home dashboard: one forest banner holding the greeting, glass stat cards, the white collection ring card and a
  glass quick-actions row. Background is the office's own listing photo when one exists, otherwise a green
  gradient with a simple drawn house. No stock photo.
- Page banners ([data-hero]): forest gradient instead of ink.
- Night mode: neutrals tinted green, cards #0F1F16.
- Fonts unchanged. Public pages (listing, office, client) follow the new palette through the tokens only.

## Non-goals
No layout changes to working pages; no new features; no copying of the reference's name or marks.

## Left to the builder
Exact shades within the scale, glass details, chart colours (must stay distinguishable), contrast checks.
