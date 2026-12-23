# Templates page ("قوالب التسويق") — short design

## Intent
The user sent a mockup of a marketing-templates gallery and approved: "make the templates like this".
Today the eight templates are only small swatches inside Settings and the listing form. The office
should be able to see each template large, as it really looks with its own listing, preview the
post, story and video, and pick its default in one place.

## Approaches
1. **A «القوالب» tab inside الوسيط العقاري (chosen).** It reuses the broker page, the real drawing
   code (drawShareCard / makeStoryVideo) and the office-look fields already saved on the company.
2. A separate top-level menu page. Rejected: the menu order was just settled by the user, and the
   templates belong to the broker's work.
3. Static preview pictures. Rejected: they drift from what is really drawn.

## Design
- New tab «القوالب» in the broker tabs, after «الإعلانات».
- Header: «قوالب التسويق — اختر قالب العرض», with a line saying the template starts every new listing.
- Office colour on the top-left card: a few swatches, a colour picker, «من الشعار»; previews update
  live; «حفظ اللون» appears when it changed (admins only).
- Filter chips: الكل · أنيق (هادئ، تحريري) · فاخر (فاخر ليلي، صورة كاملة) · تسويقي (السعر أولاً،
  كولاج، لون المكتب) · تراثي (نجدي).
- Cards, two per row on wide screens, one on phones: a large preview drawn from the office's latest
  active listing with a photo (or its details on the plain panel when there is none), name, one-line
  description, «معاينة» and «استخدم القالب». The current one shows «قالبك الحالي».
- «معاينة» opens a sheet with the post picture, the story picture and «شاهد الفيديو», which records
  the story video and plays it.
- «استخدم القالب» saves the office template (company and office page, as Settings does). Then a
  line offers «طبّقه على العروض الحالية» (N listings).
- Only admins can save (the rules allow only admins); others can preview.

## Non-goals
- Investor-report and floor-plan templates (need data the listing does not hold): a later project.
- No new template drawings; the eight stay as they are.

## Left to the builder
Exact spacing, chip styling and empty states, following the identity tokens (lavender edges, #005535).
