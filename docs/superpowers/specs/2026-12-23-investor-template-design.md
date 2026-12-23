# Investor template («المستثمر») — short design

## Intent
The approved mockup has an investor template: a sale listing shown by its return, occupancy and income.
The office should be able to show these numbers on the ad pictures, the story video and the public page,
typed by hand or filled from its own records when it manages the building in homeN.

## Approaches
1. **Typed figures, with «املأ من سجلاتي» for managed buildings (chosen by the user).**
2. Typed figures only: simpler, but ignores the records homeN already keeps.
3. Records only: exact, but useless for buildings the office does not manage.

## Design
- Listing gains `invest?: { income, expenses?, occupancyPct?, units? }` (amounts in halalas a year),
  for sale listings only. The form shows «أرقام الاستثمار» when the deal is sale: annual income,
  annual expenses, occupancy %, units, with live gross and net yield computed from the price.
- «املأ من سجلاتي»: pick a managed property; homeN fills income (active contracts covering today,
  annualised), occupancy (rented units / units) and units. The office reviews before saving.
  No tenant names or contract details leave the records; only the totals.
- Core helpers (tested): `investSummary(price, invest)` → gross %, net income, net %;
  `investFromRecords(units, contracts, today)`.
- Ninth template «المستثمر» (group «استثماري»): light, the identity green; the photo, title, price,
  then three large figures (العائد، الإشغال، الدخل السنوي) in place of the specs, in the post, story and
  video. Without figures (or on a rental) it draws like «هادئ».
- Public page: a «ملخص الاستثمار» block (figures + a short table: price, income, expenses, net income,
  net yield, units) whenever a sale listing has figures, whatever its template.
- Templates gallery previews the investor template with example figures when the office's listing has none,
  and says so.
- Rules: `invest` must be a map of non-negative ints, occupancy 0–100; «investor» joins the theme lists.

## Non-goals
Floor-plan template; maps embedded in pictures; financing calculators.
