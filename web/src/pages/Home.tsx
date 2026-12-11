import { doc, getDoc } from "firebase/firestore";
import { BarChart3, Bell, Camera, CalendarClock, FileText, Hourglass, Landmark, Mail, MessageCircle, ReceiptText, ShieldCheck, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Logo, Mark } from "../components/Logo";
import { ThemeToggle } from "../components/ui";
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
];

const HOST = [
  { icon: CalendarClock, title: "اربط التقويم", text: "Airbnb وجاذر إن وBooking: كل خروج ضيف يصبح موعد تنظيف تلقائياً." },
  { icon: Camera, title: "صور قبل وبعد", text: "يرفعها فريق التنظيف من الوحدة، وتصلك على الواتساب وفي حسابك." },
  { icon: Sparkles, title: "باقة أو مرة واحدة", text: "عدد تنظيفات شهرياً لكل وحدة، أو ادفع للتنظيف حين تحتاجه." },
];

export function Home() {
  const [contact, setContact] = useState<Contact>({});
  useEffect(() => { getDoc(doc(db, "platform", "public")).then((s) => s.exists() && setContact(s.data() as Contact)).catch(() => undefined); }, []);
  const wa = contact.phone ? `https://wa.me/${contact.phone.replace(/\D/g, "")}?text=${encodeURIComponent("السلام عليكم، أرغب في عرض لنظام homeN")}` : "";
  const demoHref = wa || (contact.email ? `mailto:${contact.email}?subject=${encodeURIComponent("طلب عرض homeN")}` : "#contact");

  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-8">
          <Logo size="text-2xl" ar />
          <nav className="flex items-center gap-2 text-sm">
            <a href="#pm" className="hidden rounded-lg px-3 py-2 text-slate-600 hover:text-ink-900 sm:block">إدارة الأملاك</a>
            <a href="#pricing" className="hidden rounded-lg px-3 py-2 text-slate-600 hover:text-ink-900 sm:block">الأسعار</a>
            <a href="#hosting" className="hidden rounded-lg px-3 py-2 text-slate-600 hover:text-ink-900 sm:block">الاستضافة</a>
            <ThemeToggle className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-ink-900" />
            <Link to="/login" className="btn-primary">تسجيل الدخول</Link>
          </nav>
        </div>
      </header>

      <section className="najdi relative overflow-hidden bg-ink-900">
        <div className="pointer-events-none absolute -bottom-32 -left-24 opacity-[0.06]"><Mark className="h-[560px] w-[560px]" tone="light" variant="line" /></div>
        <div className="relative mx-auto max-w-6xl px-4 py-20 sm:px-8 sm:py-28">
          <span className="text-sm font-semibold text-saudi-300">منصة سعودية لإدارة الأملاك والإيجار القصير</span>
          <h1 className="mt-4 max-w-3xl text-4xl font-bold leading-[1.3] text-white sm:text-5xl">
            أملاكك تُدار <span className="text-brand-300">بهدوء</span>،<br />والتحصيل يجري <span className="text-saudi-300">في وقته</span>.
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-300">
            homeN يتابع دفعات الإيجار عنك على الواتساب، ويعطيك ولمُلّاكك صورة واضحة عن كل ريال، ويشغّل تنظيف وحدات الإيجار القصير بعد خروج كل ضيف.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <a href={demoHref} target={wa ? "_blank" : undefined} rel="noreferrer" className="btn-brand px-6 py-3 text-base"><MessageCircle className="h-5 w-5" /> اطلب عرضاً تجريبياً</a>
            <Link to="/host" className="btn px-6 py-3 text-base text-white ring-1 ring-white/20 hover:bg-white/10">أنا مضيف إيجار قصير</Link>
          </div>
        </div>
      </section>

      <section id="pm" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 sm:px-8">
        <span className="eyebrow">لشركات إدارة الأملاك</span>
        <h2 className="mt-2 text-3xl font-bold">من العقد إلى كشف المالك، في مكان واحد</h2>
        <p className="mt-3 max-w-2xl text-slate-500">أنشئ العقد فيُولد جدول دفعاته، ويتولى homeN التذكير والمتابعة، وتبقى أنت على اطلاع من لوحة واحدة.</p>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {PM.map(({ icon: Icon, title, text }) => (
            <div key={title} className="card">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Icon className="h-5 w-5" strokeWidth={1.8} /></span>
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
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-saudi-50 text-saudi-600"><Icon className="h-5 w-5" strokeWidth={1.8} /></span>
                <span><span className="block font-bold">{title}</span><span className="mt-1 block text-sm leading-6 text-slate-500">{text}</span></span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-8">
        <div className="flex flex-wrap items-center gap-4 rounded-3xl bg-white p-6 ring-1 ring-slate-200">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-ink-900 text-brand-300"><ShieldCheck className="h-6 w-6" /></span>
          <div className="min-w-0 flex-1">
            <div className="font-bold">بياناتك داخل المملكة</div>
            <div className="text-sm text-slate-500">الخوادم في منطقة الدمام، وكل شركة معزولة عن غيرها، والدفع عبر بوابة ميسّر المرخّصة.</div>
          </div>
        </div>
      </section>

      <section id="contact" className="najdi bg-ink-900">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-4 py-14 sm:px-8">
          <div>
            <h2 className="text-2xl font-bold text-white">جاهز تشوف homeN على أملاكك؟</h2>
            <p className="mt-1 text-slate-400">نجهّز لك حساب الشركة ونساعدك في إدخال أول عقودك.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            {wa && <a href={wa} target="_blank" rel="noreferrer" className="btn-saudi px-5 py-3"><MessageCircle className="h-5 w-5" /> واتساب</a>}
            {contact.email && <a href={`mailto:${contact.email}`} className="btn px-5 py-3 text-white ring-1 ring-white/20 hover:bg-white/10"><Mail className="h-5 w-5" /> <span className="num">{contact.email}</span></a>}
            {!wa && !contact.email && <Link to="/login" className="btn-brand px-5 py-3">تسجيل الدخول</Link>}
          </div>
        </div>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-8 text-sm text-slate-400 sm:px-8">
        <Logo size="text-lg" />
        <LegalLinks />
        <span>© <span className="num">{new Date().getFullYear()}</span> homeN</span>
      </footer>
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
