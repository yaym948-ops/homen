import { doc, getDoc, updateDoc } from "firebase/firestore";
import { ShieldCheck } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ErrorNote } from "../components/ui";
import { Logo } from "../components/Logo";
import { db, errorText } from "../lib/firebase";
import { useSession } from "../lib/session";

/**
 * Privacy policy and terms of use. Bump LEGAL_VERSION when the text changes in substance:
 * every company admin is asked to accept again on their next visit.
 */
import { LEGAL_VERSION } from "../lib/legalVersion";
export { LEGAL_VERSION };
const UPDATED = "5 ديسمبر 2026";

export interface Entity { legalName?: string; crNumber?: string; email?: string; phone?: string }

/** Legal entity and contact, kept by the system admin in platform/public. */
export function useEntity(): Entity {
  const [e, setE] = useState<Entity>({});
  useEffect(() => { getDoc(doc(db, "platform", "public")).then((s) => s.exists() && setE(s.data() as Entity)).catch(() => {}); }, []);
  return e;
}

function entityLine(e: Entity) {
  const name = e.legalName || "[اسم المنشأة]";
  return `${name}${e.crNumber ? ` (سجل تجاري ${e.crNumber})` : ""}`;
}

function contactLine(e: Entity) {
  if (!e.email && !e.phone) return <>عبر بيانات التواصل في الصفحة الرئيسية</>;
  return (
    <>
      {e.email && <>البريد: <span className="num whitespace-nowrap">{e.email}</span></>}
      {e.email && e.phone && " — "}
      {e.phone && <>الجوال: <span className="num whitespace-nowrap">{e.phone}</span></>}
    </>
  );
}

function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-sand-50">
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4 sm:px-8">
          <Link to="/"><Logo size="text-2xl" /></Link>
          <nav className="flex gap-4 text-sm font-semibold text-slate-500">
            <Link to="/privacy" className="hover:text-brand-700">الخصوصية</Link>
            <Link to="/terms" className="hover:text-brand-700">الشروط</Link>
          </nav>
        </div>
      </div>
      <article className="legal mx-auto max-w-3xl px-4 py-10 sm:px-8">
        <h1 className="text-3xl font-bold text-ink-900">{title}</h1>
        <p className="mt-2 text-sm text-slate-500">آخر تحديث: {UPDATED} · الإصدار <span className="num">{LEGAL_VERSION}</span></p>
        <div className="mt-8 space-y-8 leading-8 text-slate-700">{children}</div>
      </article>
    </div>
  );
}

function S({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-xl font-bold text-ink-900"><span className="num">{n}</span>. {title}</h2>
      <div className="space-y-2 [&_li]:ms-5 [&_li]:list-disc">{children}</div>
    </section>
  );
}

export function Privacy() {
  const e = useEntity();
  return (
    <Page title="سياسة الخصوصية">
      <p>تشرح هذه السياسة كيف تجمع منصة homeN — بما فيها خدمة «homeN استضافة» — البيانات الشخصية وتستخدمها وتحميها، وفق نظام حماية البيانات الشخصية في المملكة العربية السعودية ولوائحه. الجهة المسؤولة عن المنصة: {entityLine(e)}.</p>

      <S n={1} title="أدوارنا">
        <p>بالنسبة لبيانات المستأجرين والملاك التي تُدخلها شركات إدارة الأملاك، تكون الشركة هي <b>جهة التحكم</b> بالبيانات، وتعمل homeN <b>جهةَ معالجة</b> نيابةً عنها ووفق تعليماتها. أما بيانات حسابات الشركات والمضيفين وفرق التشغيل فنحن جهة التحكم بها.</p>
      </S>

      <S n={2} title="البيانات التي نجمعها">
        <ul>
          <li>بيانات الحساب: الاسم والجوال والبريد والمدينة والدور داخل الشركة.</li>
          <li>بيانات إدارة الأملاك: العقارات والوحدات والعقود والدفعات، وبيانات المستأجرين (الاسم والجوال) والملاك (الاسم والجوال والآيبان ونسبة العمولة)، والمصاريف ومرفقاتها.</li>
          <li>بيانات الاستضافة: الوحدات وعناوينها ورموز الدخول، وروابط تقويمات الحجز، ومواعيد التنظيف، وصور الوحدة قبل التنظيف وبعده، وملاحظات الفريق.</li>
          <li>سجل الرسائل: نص رسائل الواتساب المرسلة وحالتها وردود المستأجر عليها (مثل طلب المهلة).</li>
          <li>بيانات الدفع: رقم العملية ومبلغها وحالتها فقط. لا نستلم أرقام البطاقات ولا نخزنها؛ تُعالج لدى بوابة الدفع مباشرة.</li>
          <li>بيانات تقنية لازمة للتشغيل والأمان، مثل سجلات الدخول.</li>
        </ul>
      </S>

      <S n={3} title="لماذا نستخدمها">
        <ul>
          <li>تقديم الخدمة: التذكير بالدفعات، وطلبات المهلة والإنذارات، وكشوف الملاك، وجدولة التنظيف وإرسال صوره.</li>
          <li>تحصيل قيمة الخدمات والتحقق من عمليات الدفع.</li>
          <li>الأمان ومنع إساءة الاستخدام، والوفاء بالالتزامات النظامية.</li>
        </ul>
        <p>لا نبيع البيانات الشخصية، ولا نستخدمها للإعلانات.</p>
      </S>

      <S n={4} title="أين تُحفظ البيانات">
        <p>تُحفظ قاعدة البيانات والملفات على خوادم Google Cloud في منطقة الدمام داخل المملكة. وكل شركة معزولة عن غيرها: لا يطّلع أحد على بيانات شركة أخرى، ولا مضيف على بيانات مضيف آخر.</p>
      </S>

      <S n={5} title="مع من نشاركها">
        <p>نشارك ما يلزم فقط مع مقدمي خدمات يعملون لصالحنا:</p>
        <ul>
          <li><b>Meta (واتساب للأعمال)</b> لإيصال الرسائل؛ وقد تُعالج الرسائل على خوادمها خارج المملكة وفق شروطها.</li>
          <li><b>ميسّر</b> لمعالجة المدفوعات.</li>
          <li><b>Google Cloud</b> للاستضافة والتخزين.</li>
          <li>فريق التنظيف المكلّف بالوحدة: يرى العنوان ورمز الدخول ورقم المضيف لموعد التنظيف فقط.</li>
        </ul>
        <p>وقد نفصح عن البيانات إذا طلبتها جهة رسمية مختصة وفق الأنظمة.</p>
      </S>

      <S n={6} title="مدة الاحتفاظ والحذف">
        <ul>
          <li>نحتفظ بالبيانات طوال مدة الاشتراك أو بقاء الحساب نشطاً.</li>
          <li>عند إنهاء الاشتراك أو طلب الحذف نحذف البيانات أو نجعلها غير معرّفة خلال <span className="num">30</span> يوماً، عدا ما تُلزمنا الأنظمة بالاحتفاظ به (كسجلات المدفوعات والفواتير) للمدة النظامية.</li>
          <li>تحذف الشركة بيانات مستأجريها وملاكها بنفسها من لوحتها، أو تطلب منا ذلك.</li>
        </ul>
      </S>

      <S n={7} title="حقوقك">
        <p>لك أن تعرف كيف تُعالج بياناتك، وأن تطلب نسخة منها، وتصحيحها، وحذفها، وأن تسحب موافقتك متى كانت أساس المعالجة. إن كنت مستأجراً أو مالكاً فوجّه طلبك أولاً إلى شركة إدارة الأملاك التي تتعامل معها، ونحن نساعدها في تنفيذه. نرد على الطلبات خلال <span className="num">30</span> يوماً.</p>
      </S>

      <S n={8} title="الأمان">
        <p>نستخدم اتصالاً مشفراً، وصلاحيات دخول حسب الدور، وقواعد وصول تمنع قراءة بيانات غير المصرّح له. مفاتيح الواتساب والدفع محفوظة في الخادم ولا تصل إلى المتصفح. وإن وقع تسرب يمس بياناتك أبلغنا الجهات المختصة وأبلغناك وفق النظام.</p>
      </S>

      <S n={9} title="التواصل والتعديلات">
        <p>للاستفسار أو تقديم طلب: {contactLine(e)}. وقد نحدّث هذه السياسة، ونُعلم مديري الشركات بأي تغيير جوهري قبل سريانه.</p>
      </S>
    </Page>
  );
}

export function Terms() {
  const e = useEntity();
  return (
    <Page title="الشروط والأحكام">
      <p>هذه الشروط اتفاق بين {entityLine(e)} («homeN» أو «نحن») وبين من يستخدم المنصة: شركات إدارة الأملاك وموظفوها، والمضيفون في خدمة «homeN استضافة». باستخدام المنصة أو بالموافقة عند تفعيل الحساب فإنك تقبل هذه الشروط و<Link to="/privacy" className="font-semibold text-brand-700">سياسة الخصوصية</Link>.</p>

      <S n={1} title="الحساب">
        <ul>
          <li>تلتزم بصحة البيانات التي تسجلها، وبحفظ بيانات الدخول وعدم مشاركتها.</li>
          <li>مدير الشركة مسؤول عن إضافة موظفيه وتحديد أدوارهم وإزالة من يغادر.</li>
          <li>يحق لنا تعليق الحساب عند مخالفة هذه الشروط أو عدم السداد، بعد إشعارك ما أمكن.</li>
        </ul>
      </S>

      <S n={2} title="رسائل المستأجرين والملاك">
        <ul>
          <li>شركة إدارة الأملاك هي المرسِل الفعلي للرسائل، وهي المسؤولة عن صحة أرقام المستأجرين والملاك وبياناتهم، وعن وجود أساس نظامي أو موافقة لمراسلتهم على الواتساب.</li>
          <li>الشركة مسؤولة عن مضمون ما تعتمده من إنذارات ومُهل وعن صحة مبالغ العقود والدفعات المسجلة.</li>
          <li>نُرسل الرسائل عبر قوالب معتمدة من Meta، ولا نضمن وصول كل رسالة؛ فقد يتعذر الإيصال لأسباب خارجة عنا (رقم غير صحيح، أو حظر من المستلم، أو توقف الخدمة لدى Meta). لا تُغني الرسائل عن الإجراءات النظامية الرسمية كالإشعار عبر منصة إيجار.</li>
          <li>كشوف الملاك تُحسب من البيانات التي تسجلها الشركة؛ والشركة مسؤولة عن مراجعتها.</li>
        </ul>
      </S>

      <S n={3} title="خدمة الاستضافة والتنظيف">
        <ul>
          <li>تُنشأ مواعيد التنظيف من تقويم الحجز الذي يربطه المضيف؛ والمضيف مسؤول عن صحة الرابط وعن دقة العنوان ورمز الدخول.</li>
          <li>ينفّذ التنظيفَ فريقُ تشغيل معتمد في مدينة الوحدة، ويرفع صوراً قبل التنظيف وبعده توثيقاً لحالة الوحدة.</li>
          <li>إن تعذّر الدخول إلى الوحدة في الموعد بسبب يعود إلى المضيف (رمز خاطئ، أو ضيف لم يغادر) يُحتسب الموعد منفّذاً.</li>
        </ul>
      </S>

      <S n={4} title="الأسعار والدفع والاسترجاع">
        <ul>
          <li>تظهر الأسعار في صفحة الباقات والدفع قبل الدفع، وتُدفع مقدماً عبر ميسّر (مدى، Apple Pay، البطاقات).</li>
          <li><b>الإلغاء قبل الموعد بـ <span className="num">24</span> ساعة أو أكثر مجاني</b>: يُعاد التنظيف إلى رصيد الباقة، أو يُسترجع مبلغ التنظيف لمرة واحدة إلى وسيلة الدفع نفسها.</li>
          <li>يُعدّ موعد التنظيف الساعة <span className="num">12</span> ظهراً من يومه بتوقيت الرياض؛ فالإلغاء المجاني متاح حتى <span className="num">12</span> ظهراً من اليوم السابق، ويُلغى من صفحة التنظيفات في حسابك.</li>
          <li>الإلغاء خلال أقل من <span className="num">24</span> ساعة من الموعد، أو بعد وصول الفريق، يُحتسب من الباقة ولا يُسترجع مبلغه.</li>
          <li>إلغاء الحجز في التقويم يلغي التنظيف المرتبط به تلقائياً، وتنطبق عليه المهلة نفسها بحسب وقت الإلغاء.</li>
          <li>الباقة الشهرية لا يُسترجع منها ما لم يُستخدم بعد بدء دورتها، ولا يُرحّل رصيدها إلى الدورة التالية.</li>
          <li>إن لم نتمكن نحن من تنفيذ تنظيف مدفوع، يُعاد إلى الرصيد أو يُسترجع مبلغه كاملاً.</li>
          <li>تصل المبالغ المسترجعة خلال <span className="num">5</span> إلى <span className="num">14</span> يوم عمل بحسب البنك.</li>
        </ul>
      </S>

      <S n={5} title="عقود النظافة والصيانة لشركات الأملاك">
        <ul>
          <li>تحجز الشركة عقداً شهرياً لكل وحدة بعدد زيارات تنظيف محدد، وتختار إن كان يشمل الصيانة. يُدفع كل شهر مقدماً عبر ميسّر، ولا يُسترجع بعد بدء الشهر.</li>
          <li>تجدول homeN الزيارات خلال الشهر المدفوع مع فرق التشغيل، والزيارة التي لا تُجدول في شهرها لا تُرحَّل إلى الشهر التالي.</li>
          <li>العقد الشامل للصيانة يغطي بلاغات غير محدودة خلال الشهر المدفوع: الزيارة والفحص وأجرة اليد. أما قطع الغيار فيقترح الفني سعرها، ولا تُركَّب إلا بعد موافقة الشركة ودفعها.</li>
          <li>تغيير خيار الصيانة أو إيقاف التجديد يسري من الشهر التالي، ويستمر الشهر المدفوع كما هو.</li>
          <li>تنطبق أحكام الأضرار في البند السابع على زيارات هذه العقود.</li>
        </ul>
      </S>

      <S n={6} title="اشتراك شركات إدارة الأملاك">
        <ul>
          <li>تبدأ كل شركة جديدة بتجربة مجانية مدتها <span className="num">14</span> يوماً بكل المزايا، دون بطاقة دفع.</li>
          <li>الباقات حسب عدد الوحدات، وتُدفع مقدماً شهرياً أو سنوياً عبر ميسّر بالأسعار المعلنة وقت الدفع، ولا تتجدد تلقائياً.</li>
          <li>يحق للشركة استرداد أول دفعة اشتراك كاملةً خلال <span className="num">7</span> أيام من دفعها، من صفحة «الاشتراك»، وينتهي الاشتراك بالاسترداد. ولا تُسترد الدفعات اللاحقة.</li>
          <li>الترقية لباقة أكبر تسري فوراً ويُخصم منها ما تبقى من الفترة المدفوعة؛ والتجديد أو الانتقال لباقة أصغر يسري بعد نهاية الفترة الحالية.</li>
          <li>عند انتهاء الاشتراك تُمنح مهلة <span className="num">7</span> أيام، ثم يصبح الحساب للقراءة فقط: تبقى البيانات محفوظة ويمكن الاطلاع عليها وتصديرها، وتتوقف التذكيرات وإضافة السجلات وتعديلها حتى التجديد.</li>
        </ul>
      </S>

      <S n={7} title="الأضرار أثناء التنظيف">
        <ul>
          <li>يُبلَّغ عن أي تلف أو فقد يُنسب إلى فريق التنظيف خلال <span className="num">48</span> ساعة من إنجاز الموعد، مع الصور أو ما يثبته.</li>
          <li>نراجع البلاغ مقارنةً بصور «قبل» و«بعد» المرفوعة، ونرد خلال <span className="num">7</span> أيام عمل.</li>
          <li>إذا ثبت أن الضرر وقع بسبب الفريق نتحمّل تكلفة الإصلاح أو القيمة الفعلية للمفقود، بحد أقصى يساوي <b>عشرة أضعاف</b> قيمة ذلك التنظيف، ما لم يُتفق كتابةً على غير ذلك.</li>
          <li>لا نتحمّل ما كان قائماً قبل الموعد وظاهراً في صور «قبل»، ولا الاستهلاك العادي، ولا المقتنيات الثمينة والنقود التي تُترك في الوحدة، ولا ما يسببه الضيوف.</li>
        </ul>
      </S>

      <S n={8} title="البيانات والملكية">
        <p>بياناتك ملك لك، ويحق لك طلب نسخة منها أو حذفها وفق سياسة الخصوصية. والمنصة وبرمجياتها وعلامتها ملك <span className="whitespace-nowrap">لـ homeN</span>، ولا يجوز نسخها أو إعادة بيعها أو محاولة الوصول إلى بيانات غيرك.</p>
      </S>

      <S n={9} title="توفر الخدمة وحدود المسؤولية">
        <p>نعمل على أن تكون المنصة متاحة دائماً، لكنها تُقدَّم «كما هي» وقد تتوقف للصيانة أو لأعطال لدى مزودين خارجيين. وفي حدود ما تسمح به الأنظمة، لا تتجاوز مسؤوليتنا الإجمالية عن أي مطالبة ما دفعته لنا خلال الأشهر الثلاثة السابقة لها، ولا نتحمّل الأضرار غير المباشرة أو فوات الربح. ولا يحدّ هذا البند من التزام التعويض الوارد في البند السابع.</p>
      </S>

      <S n={10} title="التعديل والنظام الحاكم">
        <p>قد نعدّل هذه الشروط، ونُعلم مديري الشركات بأي تغيير جوهري ونطلب موافقتهم عليه داخل المنصة. تخضع الشروط لأنظمة المملكة العربية السعودية، وتختص محاكمها بأي نزاع. للتواصل: {contactLine(e)}.</p>
      </S>
    </Page>
  );
}

/** Shown to a company admin until they accept the current terms; their acceptance covers the company. */
export function AcceptTerms() {
  const { company, cid, user, logout } = useSession();
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const again = !!company?.termsVersion;

  async function accept() {
    setBusy(true);
    setErr(null);
    try {
      await updateDoc(doc(db, "companies", cid), { termsVersion: LEGAL_VERSION, termsAcceptedAt: Date.now(), termsAcceptedBy: user!.uid });
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-sand-50 px-4 py-10">
      <div className="card w-full max-w-lg">
        <Logo size="text-3xl" />
        <div className="mt-6 flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-md bg-transparent ring-1 ring-inset ring-slate-200 dark:ring-white/15"><ShieldCheck className="h-6 w-6 text-brand-700" /></span>
          <h1 className="text-xl font-bold">{again ? "حدّثنا الشروط وسياسة الخصوصية" : `مرحباً بـ ${company?.displayName || company?.name || "شركتك"} في homeN`}</h1>
        </div>
        <p className="mt-4 leading-7 text-slate-600">
          قبل البدء، نحتاج موافقتك بصفتك مدير الشركة على الشروط وسياسة الخصوصية. أهم ما فيها: الشركة مسؤولة عن صحة أرقام المستأجرين والملاك وموافقتهم على المراسلة بالواتساب، وبياناتكم محفوظة داخل المملكة ومعزولة عن غيركم.
        </p>
        <div className="mt-4 flex gap-4 text-sm font-semibold">
          <a href="/terms" target="_blank" rel="noreferrer" className="text-brand-700">قراءة الشروط والأحكام ↗</a>
          <a href="/privacy" target="_blank" rel="noreferrer" className="text-brand-700">قراءة سياسة الخصوصية ↗</a>
        </div>
        <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-4">
          <input type="checkbox" className="mt-1 h-4 w-4 accent-brand-600" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span className="text-sm leading-6">قرأت الشروط والأحكام وسياسة الخصوصية، وأوافق عليها نيابةً عن الشركة.</span>
        </label>
        <ErrorNote text={err} />
        <div className="mt-6 flex items-center justify-between">
          <button className="btn-primary" disabled={!agree || busy} onClick={accept}>موافقة والمتابعة</button>
          <button className="text-sm text-slate-500" onClick={logout}>تسجيل الخروج</button>
        </div>
      </div>
    </div>
  );
}

/** Small "privacy · terms" links for public footers. */
export function LegalLinks({ className = "" }: { className?: string }) {
  return (
    <span className={`flex gap-4 ${className}`}>
      <Link to="/privacy" className="hover:text-brand-700">سياسة الخصوصية</Link>
      <Link to="/terms" className="hover:text-brand-700">الشروط والأحكام</Link>
    </span>
  );
}
