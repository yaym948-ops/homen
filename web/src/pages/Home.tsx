import { doc, getDoc } from "firebase/firestore";
import { BarChart3, Bell, Building2, Camera, CalendarClock, Check, CheckCheck, ChevronDown, FilePlus2, FileText, Hourglass, Landmark, Mail, MessageCircle, ReceiptText, Repeat, ShieldCheck, Sparkles, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Logo } from "../components/Logo";
import { Ring, ThemeToggle } from "../components/ui";
import { Building } from "../components/Building";
import { db } from "../lib/firebase";
import { LegalLinks } from "./Legal";
import { PeriodToggle, PlanCard, useCompanyPlans, useSubPricing } from "./Subscription";
import { TRIAL_DAYS, type BillingPeriod } from "../lib/format";

/** Public homepage at the domain root for visitors who are not signed in. */

interface Contact { phone?: string; email?: string }

const PM = [
  { icon: Bell, title: "تحصيل يعمل وحده", text: "تذكير المستأجر على الواتساب قبل الاستحقاق ويومه وبعد التأخر، بلا اتصال من موظف." },
  { icon: Hourglass, title: "طلب المهلة بضغطة", text: "يطلب المستأجر مهلة من زر في الرسالة، ويوافق الوكيل أو يرفض من لوحته." },
  { icon: FileText, title: "إنذار نهائي منظّم", text: "إنذار يُعتمد من الوكيل قبل إرساله، مع موعد واضح قبل التنفيذ." },
  { icon: Landmark, title: "كشف حساب المالك", text: "المحصّل والعمولة والمصاريف بفواتيرها والتحويلات، مع رصيد يُرحّل كل شهر." },
  { icon: BarChart3, title: "لوحة مؤشرات تنفيذية", text: "نسبة التحصيل والمتأخرات والإشغال، بفلتر للعقار والفترة وتصدير Excel وPDF." },
  { icon: ReceiptText, title: "مطابقة تلقائية للدفعات", text: "يرسل المستأجر إيصال التحويل على الواتساب، ويُطابَق كشف البنك مع الدفعات تلقائياً." },
  { icon: Repeat, title: "تجديد العقود في وقته", text: "قبل انتهاء العقد بشهر يُسأل المستأجر عن رغبته في التجديد، وتجدّد العقد بضغطة." },
  { icon: Wallet, title: "فواتير وإيصالات", text: "فاتورة لكل دفعة، وفواتير ضريبية مبسطة للعقود التجارية، بشعار شركتك." },
  { icon: Building2, title: "عقارات وملاك بلا حدود", text: "كل الوحدات تحت حساب واحد، مع ربط كل عقار بمالكه ونسبة إشغاله." },
];

const STEPS = [
  { icon: Building2, title: "أضف عقاراتك ووحداتك", text: "سجّل العقارات والوحدات وملاكها في دقائق." },
  { icon: FilePlus2, title: "أنشئ العقد", text: "أدخل بيانات المستأجر والمبلغ والتكرار، فيُولد جدول الدفعات تلقائياً." },
  { icon: MessageCircle, title: "homeN يتابع عنك", text: "تذكير وتحصيل وإيصالات على الواتساب، وكشوف للملاك كل شهر." },
];

const HOST = [
  { icon: CalendarClock, title: "اربط التقويم", text: "Airbnb وجاذر إن وBooking: كل خروج ضيف يصبح موعد تنظيف تلقائياً." },
  { icon: Camera, title: "صور قبل وبعد", text: "يرفعها فريق التنظيف من الوحدة، وتصلك على الواتساب وفي حسابك." },
  { icon: Sparkles, title: "باقة أو مرة واحدة", text: "عدد تنظيفات شهرياً لكل وحدة، أو ادفع للتنظيف حين تحتاجه." },
];

const FAQ = [
  { q: "هل أحتاج بطاقة لبدء التجربة؟", a: `لا. سجّل شركتك وجرّب كل المزايا ${TRIAL_DAYS} يوماً مجاناً، ثم اختر الباقة المناسبة لعدد وحداتك.` },
  { q: "كيف تصل الرسائل إلى المستأجر؟", a: "عبر واتساب للأعمال الرسمي، بقوالب معتمدة من Meta، ويرد المستأجر بالأزرار أو بإرسال صورة الإيصال." },
  { q: "هل أستطيع إدارة عقارات أكثر من مالك؟", a: "نعم. يُربط كل عقار بمالكه، ويحصل كل مالك على كشف حساب شهري بالمحصّل والعمولة والمصاريف والتحويلات." },
  { q: "أين تُحفظ بياناتي؟", a: "على خوادم داخل المملكة في منطقة الدمام، وبيانات كل شركة معزولة عن غيرها." },
  { q: "هل يدعم العقود التجارية والضريبة؟", a: "نعم. فعّل ضريبة القيمة المضافة للعقد التجاري فتصدر فواتيره ضريبية مبسطة، والمبالغ شاملة الضريبة." },
];

export function Home() {
  const [contact, setContact] = useState<Contact>({});
  useEffect(() => { getDoc(doc(db, "platform", "public")).then((s) => s.exists() && setContact(s.data() as Contact)).catch(() => undefined); }, []);
  const wa = contact.phone ? `https://wa.me/${contact.phone.replace(/\D/g, "")}?text=${encodeURIComponent("السلام عليكم، أرغب في عرض لنظام homeN")}` : "";
  const demoHref = wa || (contact.email ? `mailto:${contact.email}?subject=${encodeURIComponent("طلب عرض homeN")}` : "#contact");

  return (
    <div className="min-h-screen overflow-x-clip bg-white">
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:px-8">
          <Logo size="text-2xl" ar />
          <nav className="flex items-center gap-1.5 text-sm">
            <a href="#pm" className="hidden rounded-lg px-3 py-2 text-slate-600 hover:text-ink-900 md:block">المزايا</a>
            <a href="#pricing" className="hidden rounded-lg px-3 py-2 text-slate-600 hover:text-ink-900 md:block">الأسعار</a>
            <a href="#hosting" className="hidden rounded-lg px-3 py-2 text-slate-600 hover:text-ink-900 md:block">الاستضافة</a>
            <a href="#faq" className="hidden rounded-lg px-3 py-2 text-slate-600 hover:text-ink-900 md:block">الأسئلة</a>
            <ThemeToggle className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-ink-900" />
            <Link to="/login" className="btn-ghost max-sm:px-3">دخول</Link>
            <Link to="/login?signup=1" className="btn-primary max-sm:hidden">ابدأ مجاناً</Link>
          </nav>
        </div>
      </header>

      <section className="building-scene relative overflow-hidden text-white" data-home-hero>
        <HeroNight />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-44 pt-16 sm:px-8 sm:pb-56 sm:pt-24 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold ring-1 ring-white/25"><Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> منصة سعودية لإدارة الأملاك والإيجار القصير</span>
            <h1 className="mt-5 text-4xl !text-white font-bold leading-[1.3] sm:text-5xl sm:leading-[1.25]">
              أملاكك تُدار بهدوء،<br />والتحصيل يجري <span className="relative whitespace-nowrap text-amber-200">في وقته<span className="sadu absolute inset-x-0 -bottom-3 h-2" aria-hidden="true" /></span>.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-white/85">
              homeN يتابع دفعات الإيجار عنك على الواتساب، ويعطيك ولمُلّاكك صورة واضحة عن كل ريال، ويشغّل تنظيف وحدات الإيجار القصير بعد خروج كل ضيف.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link to="/login?signup=1" className="btn bg-amber-300 px-6 py-3 text-base text-[#3b2410] shadow-lg shadow-amber-500/30 hover:bg-amber-200" data-home-signup>ابدأ التجربة المجانية</Link>
              <a href={demoHref} target={wa ? "_blank" : undefined} rel="noreferrer" className="btn px-6 py-3 text-base text-white ring-1 ring-white/40 hover:bg-white/10"><MessageCircle className="h-5 w-5" /> اطلب عرضاً</a>
            </div>
            <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-sm text-white/85">
              {[<><span className="num">{TRIAL_DAYS}</span> يوماً مجاناً</>, "بلا بطاقة", "عربي بالكامل", "بياناتك داخل المملكة"].map((t, i) => (
                <li key={i} className="flex items-center gap-1.5"><Check className="h-4 w-4 text-white" aria-hidden="true" />{t}</li>
              ))}
            </ul>
          </div>
          <HeroMock />
        </div>
      </section>

      <section className="border-b border-slate-200/70" data-home-trust>
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-px px-4 sm:px-8 lg:grid-cols-4">
          {[
            [MessageCircle, "واتساب للأعمال الرسمي", "قوالب معتمدة من Meta"],
            [ShieldCheck, "خوادم داخل المملكة", "منطقة الدمام، وكل شركة معزولة"],
            [Wallet, "دفع عبر ميسّر", "بوابة دفع مرخّصة"],
            [ReceiptText, "فواتير ضريبية مبسطة", "للعقود التجارية"],
          ].map(([Icon, t, d]) => {
            const I = Icon as typeof Check;
            return (
              <div key={t as string} className="flex items-center gap-3 py-6">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><I className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" /></span>
                <span className="min-w-0"><span className="block text-sm font-bold">{t as string}</span><span className="block text-xs text-slate-500">{d as string}</span></span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-8" data-home-steps>
        <div className="text-center">
          <span className="eyebrow">كيف يعمل</span>
          <h2 className="mt-2 text-3xl font-bold">ثلاث خطوات وتبدأ المتابعة</h2>
        </div>
        <ol className="relative mt-12 grid gap-8 md:grid-cols-3">
          <div className="absolute inset-x-[16%] top-7 hidden h-px bg-gradient-to-l from-brand-200 via-brand-300 to-brand-200 md:block" aria-hidden="true" />
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="relative text-center">
              <span className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-400 to-brand-600 text-white shadow-lg shadow-brand-600/25">
                <Icon className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
                <span className="num absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-ink-900 text-xs font-bold text-white ring-2 ring-white">{i + 1}</span>
              </span>
              <h3 className="mt-5 font-bold">{title}</h3>
              <p className="mx-auto mt-1.5 max-w-xs text-sm leading-6 text-slate-500">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <SaduRule />
      <OccupancyDemo />
      <SaduRule />

      <section className="bg-sand-50" data-home-wa>
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-20 sm:px-8 lg:grid-cols-2">
          <div>
            <span className="eyebrow">الواتساب يعمل عنك</span>
            <h2 className="mt-2 text-3xl font-bold">المستأجر يرد بزر، وأنت ترى النتيجة في لوحتك</h2>
            <p className="mt-3 max-w-xl text-slate-500">رسائل في وقتها بلا متابعة يدوية، وكل رد يصل إلى المكان الصحيح في النظام.</p>
            <ul className="mt-8 space-y-4">
              {[
                ["تذكير قبل الاستحقاق ويومه وبعد التأخر", "بالمبلغ ورقم الدفعة واسم الوحدة."],
                ["طلب مهلة من زر في الرسالة", "يصلك الطلب فتوافق أو ترفض، ويُبلَّغ المستأجر تلقائياً."],
                ["إيصال التحويل بصورة", "يقرؤه النظام ويقترح الدفعة المطابقة لتعتمدها."],
                ["سؤال التجديد قبل الانتهاء بشهر", "«أرغب بالتجديد» أو «لا أرغب»، ويظهر الرد في صفحة العقد."],
              ].map(([t, d]) => (
                <li key={t} className="flex gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-saudi-500 text-white"><Check className="h-3.5 w-3.5" aria-hidden="true" /></span>
                  <span><span className="block font-bold">{t}</span><span className="block text-sm text-slate-500">{d}</span></span>
                </li>
              ))}
            </ul>
          </div>
          <ChatMock />
        </div>
      </section>

      <section id="pm" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 sm:px-8">
        <span className="eyebrow">لشركات إدارة الأملاك</span>
        <h2 className="mt-2 text-3xl font-bold">من العقد إلى كشف المالك، في مكان واحد</h2>
        <p className="mt-3 max-w-2xl text-slate-500">أنشئ العقد فيُولد جدول دفعاته، ويتولى homeN التذكير والمتابعة، وتبقى أنت على اطلاع من لوحة واحدة.</p>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {PM.map(({ icon: Icon, title, text }) => (
            <div key={title} className="card card-hover group" data-home-feature>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700 transition group-hover:bg-gradient-to-br group-hover:from-brand-400 group-hover:to-brand-600 group-hover:text-white"><Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" /></span>
              <h3 className="mt-4 font-bold">{title}</h3>
              <p className="mt-1.5 text-sm leading-6 text-slate-500">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <Pricing />

      <section id="hosting" className="scroll-mt-20 bg-sand-50">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-8 lg:grid-cols-[1fr_1.2fr] lg:items-center">
          <div>
            <span className="eyebrow normal-case">homeN استضافة</span>
            <h2 className="mt-2 text-3xl font-bold">ضيفك يخرج، ووحدتك تجهز قبل الضيف التالي</h2>
            <p className="mt-3 text-slate-500">للمضيفين على Airbnb وجاذر إن وBooking: سجّل بنفسك، واربط تقويم وحدتك، ونحن ننظّف بعد كل خروج.</p>
            <Link to="/host" className="btn-primary mt-8 px-6 py-3">ابدأ كمضيف</Link>
          </div>
          <div className="grid gap-4">
            {HOST.map(({ icon: Icon, title, text }) => (
              <div key={title} className="flex gap-4 rounded-2xl bg-white p-5 shadow-soft ring-1 ring-slate-100">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-saudi-50 text-saudi-600"><Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" /></span>
                <span><span className="block font-bold">{title}</span><span className="mt-1 block text-sm leading-6 text-slate-500">{text}</span></span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-4 py-20 sm:px-8" data-home-faq>
        <div className="text-center">
          <span className="eyebrow">أسئلة شائعة</span>
          <h2 className="mt-2 text-3xl font-bold">قبل أن تبدأ</h2>
        </div>
        <div className="mt-10 space-y-3">
          {FAQ.map(({ q, a }) => (
            <details key={q} className="group card p-0" data-faq>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 font-bold [&::-webkit-details-marker]:hidden">
                {q}
                <ChevronDown className="h-5 w-5 shrink-0 text-slate-400 transition group-open:rotate-180" aria-hidden="true" />
              </summary>
              <p className="-mt-1 px-5 pb-5 text-sm leading-7 text-slate-500">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section id="contact" className="mx-auto max-w-6xl scroll-mt-20 px-4 pb-16 sm:px-8">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-500 via-brand-600 to-brand-800 p-8 text-white shadow-[0_20px_40px_-24px_rgba(15,154,150,0.8)] sm:p-12" data-hero data-home-cta>
          <div className="najdi-light pointer-events-none absolute inset-0" />
          <div className="relative flex flex-wrap items-center justify-between gap-6">
            <div>
              <h2 className="text-2xl font-bold text-white sm:text-3xl">جاهز تشوف homeN على أملاكك؟</h2>
              <p className="mt-2 text-white/80">ابدأ التجربة الآن، أو تواصل معنا ونساعدك في إدخال أول عقودك.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to="/login?signup=1" className="btn bg-white px-5 py-3 text-brand-800 hover:bg-brand-50">ابدأ مجاناً</Link>
              {wa && <a href={wa} target="_blank" rel="noreferrer" className="btn px-5 py-3 text-white ring-1 ring-white/40 hover:bg-white/10"><MessageCircle className="h-5 w-5" /> واتساب</a>}
              {contact.email && <a href={`mailto:${contact.email}`} className="btn px-5 py-3 text-white ring-1 ring-white/40 hover:bg-white/10"><Mail className="h-5 w-5" /> <span className="num">{contact.email}</span></a>}
            </div>
          </div>
        </div>
      </section>

      <footer className="relative mt-6 border-t-0 bg-sand-50">
        <div className="najdi-parapet absolute inset-x-0 -top-4 h-4 opacity-90" aria-hidden="true" />
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-8 text-sm text-slate-400 sm:px-8">
          <Logo size="text-lg" />
          <LegalLinks />
          <span>© <span className="num">{new Date().getFullYear()}</span> homeN</span>
        </div>
      </footer>
    </div>
  );
}

/** A woven Sadu stripe between sections. */
function SaduRule() {
  return <div className="mx-auto max-w-6xl px-4 sm:px-8" aria-hidden="true"><div className="sadu h-2 opacity-80" /></div>;
}

/** Riyadh at night behind the hero: crescent, stars, and Najdi buildings whose windows light up. */
function HeroNight() {
  const towers = [
    { x: "2%", w: 92, cols: 3, rows: 4 }, { x: "12%", w: 120, cols: 4, rows: 6 }, { x: "25%", w: 80, cols: 2, rows: 3 },
    { x: "62%", w: 104, cols: 3, rows: 5 }, { x: "74%", w: 140, cols: 4, rows: 8 }, { x: "89%", w: 96, cols: 3, rows: 4 },
  ];
  let k = 0;
  const lit = (i: number) => (i * 7 + 3) % 10 < 7;
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      {Array.from({ length: 40 }, (_, i) => <span key={i} className="sky-star" style={{ insetInlineStart: `${(i * 37) % 100}%`, top: `${(i * 53) % 55}%`, animationDelay: `${(i % 7) * 0.6}s`, opacity: 0.25 + ((i * 13) % 10) / 14 }} />)}
      <svg className="absolute end-[6%] top-[8%] hidden h-14 w-14 sm:block text-amber-100 drop-shadow-[0_0_20px_rgba(255,230,170,.5)]" viewBox="0 0 24 24"><path fill="currentColor" d="M15.5 2.5a9.5 9.5 0 1 0 6 16.9A8 8 0 0 1 15.5 2.5Z" /></svg>
      <div className="absolute inset-x-0 bottom-0 h-40 sm:h-52">
        {towers.map((t, ti) => (
          <div key={ti} className="absolute bottom-6 opacity-95 max-sm:[&:nth-child(n+4)]:hidden" style={{ insetInlineStart: t.x, width: t.w }}>
            <div className="najdi-parapet h-3" />
            <div className="facade px-2.5 pt-2" style={{ filter: "brightness(.72) saturate(.9)" }}>
              <div className="grid gap-x-2 gap-y-2.5 pb-2" style={{ gridTemplateColumns: `repeat(${t.cols}, 1fr)` }}>
                {Array.from({ length: t.cols * t.rows }, () => { const i = k++; return <span key={i} className={`mx-auto block h-5 w-[70%] rounded-[2px] ${lit(i) ? "win-lit win-mini" : "win-dark win-mini"}`} style={{ animationDelay: `${0.3 + (i % 17) * 0.18}s` }} />; })}
              </div>
            </div>
          </div>
        ))}
        <svg className="absolute bottom-0 h-16 w-full text-[#c99a62]" viewBox="0 0 1200 80" preserveAspectRatio="none"><path fill="currentColor" d="M0 50C150 20 260 40 380 34s230-30 360-12 260 30 460 0v58H0z" /><path fill="#a8773f" opacity=".7" d="M0 66c180-18 320-4 480-10s300-26 460-8 200 14 260 6v26H0z" /></svg>
      </div>
    </div>
  );
}

/** Try it: click a window to rent or vacate a unit and watch the occupancy change. */
function OccupancyDemo() {
  const names = ["شقة 1", "شقة 2", "شقة 3", "شقة 4", "شقة 5", "شقة 6", "شقة 7", "شقة 8", "شقة 9", "محل 1", "محل 2", "محل 3"];
  const start = [1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1];
  const [st, setSt] = useState(start);
  const units = names.map((name, i) => ({ id: `d${i}`, name, propertyId: "demo", code: "", mode: "long" as const, status: st[i] ? ("rented" as const) : ("vacant" as const) }));
  const occ = Math.round((st.filter(Boolean).length / st.length) * 100);
  const tenants = ["سالم", "نورة", "", "فهد", "ريم", "خالد", "", "منيرة", "عبدالله", "مقهى الديرة", "", "صيدلية النخيل"];
  return (
    <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-20 sm:px-8 lg:grid-cols-[1fr_1.15fr]" data-home-demo>
      <div>
        <span className="eyebrow">جرّبها الآن</span>
        <h2 className="mt-2 text-3xl font-bold">كل عقار مبنى، وكل وحدة نافذة</h2>
        <p className="mt-3 max-w-xl leading-7 text-slate-500">النوافذ المضاءة وحدات مؤجرة، والمطفأة شاغرة تنتظر مستأجراً. هكذا ترى أملاكك في homeN كل ليلة. اضغط أي نافذة لتؤجرها أو تخليها.</p>
        <div className="mt-8 flex items-center gap-5">
          <div className="relative">
            <Ring pct={occ} className="h-24 w-24" track="rgb(var(--slate-200))" color="#0F9A96" width={9} label={`${occ}%`} />
            <span className="num absolute inset-0 flex items-center justify-center text-xl font-bold" data-demo-occ>{occ}%</span>
          </div>
          <div className="text-sm text-slate-500">
            <div><span className="num font-bold text-ink-900">{st.filter(Boolean).length}</span> مؤجرة · <span className="num font-bold text-amber-700">{st.filter((x) => !x).length}</span> شاغرة</div>
            <div className="mt-1">والوحدات الشاغرة تُقترح عليك لتعرضها للإيجار مباشرة.</div>
          </div>
        </div>
      </div>
      <Building id="demo" name="عمارة الديرة" units={units} tenantOf={(id) => tenants[Number(id.slice(1))] || undefined} onPick={(u) => setSt((s) => s.map((v, i) => (`d${i}` === u.id ? (v ? 0 : 1) : v)))} />
    </section>
  );
}

/** Illustrative dashboard card in the hero (static sample figures, not live data). */
function HeroMock() {
  const rows = [
    { n: "شقة 101", t: "سالم", s: "مسددة", c: "bg-white/25" },
    { n: "شقة 204", t: "نورة", s: "تذكير اليوم", c: "bg-amber-300/30" },
    { n: "محل 3", t: "فهد", s: "مهلة 7 أيام", c: "bg-white/15" },
  ];
  return (
    <div className="relative mx-auto w-full max-w-md max-lg:mt-2" aria-hidden="true" data-home-mock>
      <div className="rounded-3xl p-5 ring-1 ring-white/25 backdrop-blur-md [background-color:rgb(255_255_255/0.12)]">
        <div className="flex items-center justify-between text-sm">
          <span className="font-bold">تحصيل هذا الشهر</span>
          <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs">{new Date().toLocaleDateString("ar-SA-u-ca-gregory-nu-latn", { month: "long" })}</span>
        </div>
        <div className="mt-4 flex items-center gap-5">
          <div className="relative">
            <Ring pct={86} className="h-24 w-24" track="rgba(255,255,255,.2)" color="#fff" width={9} label="86%" />
            <span className="num absolute inset-0 flex items-center justify-center text-xl font-bold">86%</span>
          </div>
          <div className="grid flex-1 grid-cols-2 gap-3 text-sm">
            <div className="rounded-2xl bg-white/10 p-3"><div className="text-xs text-white/70">المحصّل</div><div className="num mt-1 font-bold">184,500</div></div>
            <div className="rounded-2xl bg-white/10 p-3"><div className="text-xs text-white/70">المتأخر</div><div className="num mt-1 font-bold">12,000</div></div>
            <div className="col-span-2 rounded-2xl bg-white/10 p-3"><div className="text-xs text-white/70">الإشغال</div><div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/20"><div className="h-full w-[92%] rounded-full bg-white" /></div></div>
          </div>
        </div>
        <ul className="mt-4 space-y-2">
          {rows.map((r) => (
            <li key={r.n} className="flex items-center justify-between rounded-xl bg-white/10 px-3 py-2 text-sm">
              <span className="flex items-center gap-2"><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/20 text-xs font-bold">{r.t.charAt(0)}</span>{r.n} · {r.t}</span>
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${r.c}`}>{r.s}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="absolute -bottom-6 -left-3 w-56 rounded-2xl rounded-bl-md bg-[#fff] p-3 text-[13px] leading-6 text-[#111b21] shadow-2xl sm:-left-8">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#008069]"><MessageCircle className="h-3.5 w-3.5" /> واتساب</div>
        تم استلام إيصالكم للدفعة 2، شكراً لكم.
        <div className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-[#667781]"><span className="num">9:41</span><CheckCheck className="h-3.5 w-3.5 text-[#53bdeb]" /></div>
      </div>
    </div>
  );
}

/** Illustrative WhatsApp conversation (the renewal question and the tenant's button answer). */
function ChatMock() {
  return (
    <div className="mx-auto w-full max-w-sm overflow-hidden rounded-[2rem] bg-[#fff] shadow-2xl ring-8 ring-ink-900" aria-hidden="true" data-home-chat>
      <div className="flex items-center gap-3 bg-[#008069] px-4 py-3 text-white">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-sm font-bold">ع</span>
        <span className="text-sm"><span className="block font-bold">عقارات الدار</span><span className="block text-[11px] text-white/80">حساب أعمال</span></span>
      </div>
      <div className="space-y-3 bg-[#efeae2] p-4 text-[13px] leading-6 text-[#111b21]">
        <div className="max-w-[85%] rounded-xl rounded-tr-sm bg-[#fff] p-3 shadow-sm">
          مرحباً سالم، ينتهي عقد إيجار الوحدة شقة 101 بتاريخ <span className="num">2027-01-31</span>. هل ترغبون في تجديد العقد؟
          <div className="mt-1 text-end text-[10px] text-[#667781]"><span className="num">9:00</span></div>
          <div className="-mx-3 -mb-3 mt-2 grid border-t border-[#e9edef] text-center text-[13px] font-semibold text-[#008069]">
            <span className="py-2">أرغب بالتجديد</span>
            <span className="border-t border-[#e9edef] py-2">لا أرغب بالتجديد</span>
          </div>
        </div>
        <div className="mr-auto max-w-[70%] rounded-xl rounded-tl-sm bg-[#d9fdd3] p-3 shadow-sm">
          أرغب بالتجديد
          <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-[#667781]"><span className="num">9:12</span><CheckCheck className="h-3.5 w-3.5 text-[#53bdeb]" /></div>
        </div>
        <div className="max-w-[85%] rounded-xl rounded-tr-sm bg-[#fff] p-3 shadow-sm">
          شكراً لكم، سجّلنا رغبتكم في تجديد عقد الوحدة شقة 101، وسنتواصل معكم لإتمام التجديد.
          <div className="mt-1 text-end text-[10px] text-[#667781]"><span className="num">9:12</span></div>
        </div>
      </div>
    </div>
  );
}

/** Public prices from companyPlans; hidden until the system admin publishes plans. */
function Pricing() {
  const plans = useCompanyPlans();
  const pricing = useSubPricing();
  const [period, setPeriod] = useState<BillingPeriod>("yearly");
  if (!plans?.length) return null;
  return (
    <section id="pricing" className="mx-auto max-w-6xl scroll-mt-20 px-4 pb-20 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="eyebrow">الأسعار</span>
          <h2 className="mt-2 text-3xl font-bold">باقة حسب عدد وحداتك</h2>
          <p className="mt-3 max-w-2xl text-slate-500">كل المزايا في كل الباقات. جرّب <span className="num">{TRIAL_DAYS}</span> يوماً مجاناً بلا بطاقة.</p>
        </div>
        <PeriodToggle period={period} setPeriod={setPeriod} freeMonths={pricing.yearlyFreeMonths} />
      </div>
      <div className={`mt-10 grid gap-5 sm:grid-cols-2 ${plans.length >= 3 ? "lg:grid-cols-3" : ""}`}>
        {plans.map((p, i) => (
          <PlanCard key={p.id} plan={p} period={period} pricing={pricing} index={i} highlight={plans.length >= 3 && i === 1 ? "الأكثر طلباً" : undefined}>
            <Link to="/login?signup=1" className={i === 1 ? "btn-primary w-full" : "btn-ghost w-full border border-slate-200"}>ابدأ التجربة المجانية</Link>
          </PlanCard>
        ))}
      </div>
    </section>
  );
}
