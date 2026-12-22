# Identity pass: brand #005535, floating sidebar, calm home

Approved by the user on the mockup (https://claude.ai/artifact/GbrZZERvtUb2VMiRz3GStT) with «طبّق النموذج».

## Why
The user wants the app to feel calmer and more professional. They asked for:
- softer rounded corners throughout;
- one brand colour, #005535, with lavender edges;
- a simpler side menu;
- a home page that reads at a glance.

## Approaches
1. **Change the design tokens, then rebuild only the shell and the home page (chosen).** The colours live in
   `tailwind.config.js` and `index.css`, so every page follows. The sidebar and the dashboard are rebuilt to match the mockup.
2. Restyle every page by hand. This is slower, and drift between pages is likely.
3. Tokens only. This is cheap, but it leaves the dark sidebar and the dark banner on the home page that the mockup removes.

## Design
- **Tokens.**
  - The `brand` and `saudi` scales are rebuilt around #005535 (step 700).
  - A `lavender` scale is added: 50 #F6F3FC, 100 #EEEAF9, 200 #D9CFF2, 300 #C4B6EA.
  - Cards, inputs and ghost buttons get a lavender 1px edge.
  - `btn-primary` is #005535.
  - Dark mode keeps its own night palette, with lavender edges at low opacity.
- **Sidebar (desktop).**
  - A floating white panel, 16px from the edges, with a 28px radius, a lavender edge and a soft shadow.
  - No group headings, and the «قريباً» item is hidden.
  - Items, with short labels: الرئيسية، العقود، الدفعات، العقارات، الملاك، الأرشيف، الوسيط العقاري، المؤشرات.
  - The active item is a soft green pill. Icons are in the brand colour.
  - On hover, the label grows from 15 to 16.5px and turns brand green.
  - The account card at the bottom holds the name and a 2×2 grid: الإعدادات، الاشتراك، سجل الرسائل، خروج.
    «الاستيراد والتصدير» moves into the same grid, which makes a 2×3 grid with «الاشتراك» for admins only.
- **Phone drawer.** The same panel, floating inside the screen, with the same items and the same account grid.
  The tab bar keeps its layout and takes the new green.
- **Home.**
  - The dark hero banner goes. Instead: the date line, «صباح الخير، {name}», and the «تسجيل سداد» and «جديد» pills.
  - One white card shows «تحصيل {month}»: the collected amount large, «من {due} مستحقة هذا الشهر», a bar with the % collected
    and the days left, and three tinted tiles: متأخر، مستحق خلال 7 أيام، جاهز لطلب التنفيذ.
  - «تابع» keeps today's inbox logic, as a clean list with one pill button per row.
  - «هذا الأسبوع» shows 7 day chips, with the payments due in the week below them, in place of the month strip.
  - Widgets that exist today and are not in the mockup stay below, unchanged.

## Out of scope
The ad templates, which come next as their own step, and the admin, host and ops shells beyond the colour change.
