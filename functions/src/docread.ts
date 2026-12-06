import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { logger } from "firebase-functions/v2";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { z } from "zod";
import { col, db, FieldValue, requireMember, requirePlatformAdmin } from "./admin";
import { todayRiyadh } from "./core/dates";
import { contractDraft, invoiceDraft, receiptDraft, type ContractRead, type InvoiceRead, type ReceiptDraft, type ReceiptRead } from "./core/docread";
import { EXPENSE_CATEGORIES } from "./core/statement";

/**
 * Reads a lease or an expense invoice (photo or PDF) with Claude and returns form values for the
 * agent to check before saving. Nothing is saved here. The Anthropic key is homeN's own, entered by
 * the system admin (platform/ai, server only). Claude Haiku 5.5 at low effort keeps a read under
 * one halala.
 */

const MODEL = "claude-haiku-5-5";
/** Per company per day, to keep a runaway script from running up the bill. */
const DAILY_LIMIT = 300;
const MEDIA = ["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"] as const;
export type Media = (typeof MEDIA)[number];
export const isMedia = (m: string): m is Media => (MEDIA as readonly string[]).includes(m);

const aiRef = () => db.collection("platform").doc("ai");

const DateSchema = z
  .object({ calendar: z.enum(["gregorian", "hijri"]), year: z.number().int(), month: z.number().int(), day: z.number().int() })
  .nullable();

const ContractSchema = z.object({
  tenantName: z.string().nullable(),
  tenantPhone: z.string().nullable(),
  nationalId: z.string().nullable(),
  ejarNumber: z.string().nullable(),
  startDate: DateSchema,
  endDate: DateSchema,
  totalAmount: z.number().nullable(),
  annualRent: z.number().nullable(),
  paymentsPerYear: z.number().int().nullable(),
  propertyName: z.string().nullable(),
  unitName: z.string().nullable(),
});

const InvoiceSchema = z.object({
  vendor: z.string().nullable(),
  invoiceNumber: z.string().nullable(),
  date: DateSchema,
  total: z.number().nullable(),
  vat: z.number().nullable(),
  category: z.enum(EXPENSE_CATEGORIES).nullable(),
  description: z.string().nullable(),
});

const ReceiptSchema = z.object({
  isReceipt: z.boolean(),
  amount: z.number().nullable(),
  date: DateSchema,
  payerName: z.string().nullable(),
  bank: z.string().nullable(),
  reference: z.string().nullable(),
  note: z.string().nullable(),
});

const SCHEMAS = { contract: ContractSchema, invoice: InvoiceSchema, receipt: ReceiptSchema };
type Kind = keyof typeof SCHEMAS;

const PROMPTS: Record<Kind, string> = {
  contract:
    "هذا عقد إيجار سعودي (قد يكون عقد منصة إيجار). استخرج الحقول المطلوبة كما هي مكتوبة في المستند فقط.\n" +
    "- المستأجر هو الطرف الثاني (وليس المؤجر أو الوسيط). tenantName اسمه الكامل، tenantPhone جواله، nationalId رقم هويته أو إقامته.\n" +
    "- ejarNumber رقم العقد الموحد/رقم توثيق إيجار إن وُجد.\n" +
    "- التواريخ: انقل اليوم والشهر والسنة كما كُتبت، وحدد calendar: hijri إن كان التاريخ هجرياً (هـ) وgregorian إن كان ميلادياً (م). لا تحوّل بين التقويمين.\n" +
    "- totalAmount إجمالي قيمة الإيجار لكامل مدة العقد بالريال دون رسوم السعي أو التأمين أو الخدمات إن كانت منفصلة. إن لم يُكتب الإجمالي واكتُفي بالإيجار السنوي فضعه في annualRent.\n" +
    "- paymentsPerYear عدد الدفعات في السنة (12 شهري، 4 ربع سنوي، 2 نصف سنوي، 1 سنوي).\n" +
    "- propertyName اسم العقار أو المبنى، unitName رقم أو اسم الوحدة (مثل «شقة 12»).\n" +
    "- إن لم يظهر حقل بوضوح فاجعله null ولا تخمّن. حوّل الأرقام العربية الهندية إلى أرقام لاتينية.",
  invoice:
    "هذه فاتورة أو إيصال مصروف على عقار. استخرج الحقول كما هي مكتوبة فقط.\n" +
    "- total المبلغ الإجمالي المدفوع بالريال شاملاً الضريبة، vat مبلغ ضريبة القيمة المضافة إن ظهر.\n" +
    "- date تاريخ الفاتورة، مع calendar: hijri أو gregorian كما كُتب، دون تحويل.\n" +
    `- category أنسب بند من: ${EXPENSE_CATEGORIES.join("، ")}.\n` +
    "- description وصف قصير بالعربية لما دُفع مقابله (أقل من 12 كلمة). vendor اسم المورّد، invoiceNumber رقم الفاتورة.\n" +
    "- إن لم يظهر حقل بوضوح فاجعله null ولا تخمّن. حوّل الأرقام العربية الهندية إلى أرقام لاتينية.",
  receipt:
    "أرسل مستأجر هذه الصورة على أنها إثبات سداد إيجار (إيصال تحويل بنكي، أو سداد عبر منصة إيجار أو سداد، أو إيداع). استخرج الحقول كما هي مكتوبة فقط.\n" +
    "- isReceipt: true فقط إن كانت إيصال تحويل أو دفع أو إيداع فعلي؛ false لأي صورة أخرى.\n" +
    "- amount المبلغ المحوَّل بالريال (دون رسوم التحويل). date تاريخ العملية مع calendar كما كُتب دون تحويل.\n" +
    "- payerName اسم المحوِّل، bank البنك أو المنصة، reference الرقم المرجعي للعملية، note ما كتبه المحوِّل في الغرض أو الملاحظة.\n" +
    "- إن لم يظهر حقل بوضوح فاجعله null ولا تخمّن. حوّل الأرقام العربية الهندية إلى أرقام لاتينية.",
};

/** The system admin saves homeN's Anthropic key (never readable from the browser afterwards). */
export const adminSaveAiKey = onCall(async (req) => {
  const { uid } = await requirePlatformAdmin(req);
  const key = typeof req.data?.anthropicApiKey === "string" ? req.data.anthropicApiKey.trim() : "";
  if (key && !/^sk-ant-[\w-]{20,}$/.test(key)) throw new HttpsError("invalid-argument", "صيغة المفتاح غير صحيحة");
  await aiRef().set(key ? { anthropicApiKey: key, updatedAt: Date.now(), updatedBy: uid } : { anthropicApiKey: FieldValue.delete(), updatedAt: Date.now(), updatedBy: uid }, { merge: true });
  await db.collection("platform").doc("aiStatus").set({ configured: !!key, last4: key ? key.slice(-4) : null, updatedAt: Date.now() });
  return { ok: true };
});

export const readDocument = onCall({ memory: "512MiB", timeoutSeconds: 120 }, async (req) => {
  const me = await requireMember(req, ["admin", "agent"]);
  const kind: "contract" | "invoice" = req.data?.kind === "invoice" ? "invoice" : "contract";
  const mediaType = req.data?.mediaType as Media;
  const data = typeof req.data?.data === "string" ? req.data.data : "";
  if (!MEDIA.includes(mediaType)) throw new HttpsError("invalid-argument", "الملف يجب أن يكون صورة أو PDF");
  if (!data || data.length > 9_500_000 || !/^[A-Za-z0-9+/=]+$/.test(data.slice(0, 2000))) throw new HttpsError("invalid-argument", "الملف كبير أو غير صالح (الحد 7 ميجابايت)");
  const today = todayRiyadh();
  const out = await readWithAi(me.companyId, kind, data, mediaType);
  if (kind === "contract") return { kind, draft: contractDraft(out as ContractRead) };
  return { kind, draft: invoiceDraft(out as InvoiceRead, EXPENSE_CATEGORIES, today) };
});

/**
 * One read with Claude, counted against the company's daily cap. Throws HttpsError with an Arabic
 * message the caller may show; returns the parsed output.
 */
export async function readWithAi(cid: string, kind: Kind, data: string, mediaType: Media): Promise<unknown> {
  const key = ((await aiRef().get()).data() || {}).anthropicApiKey as string | undefined;
  if (!key) throw new HttpsError("failed-precondition", "قراءة المستندات غير مفعّلة بعد؛ تواصل مع homeN");

  // Daily cap per company, counted before the call so parallel requests can't slip past it.
  const usage = col(cid, "aiUsage").doc(todayRiyadh());
  await db.runTransaction(async (tx) => {
    const n = ((await tx.get(usage)).data()?.reads as number) || 0;
    if (n >= DAILY_LIMIT) throw new HttpsError("resource-exhausted", "بلغت الحد اليومي لقراءة المستندات؛ حاول غداً");
    tx.set(usage, { reads: n + 1, [kind]: FieldValue.increment(1) }, { merge: true });
  });

  const client = new Anthropic({ apiKey: key });
  const file: Anthropic.ContentBlockParam =
    mediaType === "application/pdf"
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data } }
      : { type: "image", source: { type: "base64", media_type: mediaType, data } };
  let msg;
  try {
    msg = await client.messages.parse({
      model: MODEL,
      max_tokens: 4000,
      output_config: { effort: "low", format: zodOutputFormat(SCHEMAS[kind]) },
      messages: [{ role: "user", content: [file, { type: "text", text: PROMPTS[kind] }] }],
    });
  } catch (e) {
    logger.warn("readWithAi failed", { cid: cid, kind, error: String(e) });
    if (e instanceof Anthropic.BadRequestError) throw new HttpsError("invalid-argument", "تعذّرت قراءة الملف؛ جرّب صورة أوضح أو PDF أصغر");
    if (e instanceof Anthropic.AuthenticationError) throw new HttpsError("failed-precondition", "مفتاح القراءة غير صالح؛ تواصل مع homeN");
    if (e instanceof Anthropic.RateLimitError) throw new HttpsError("resource-exhausted", "الخدمة مشغولة الآن؛ حاول بعد دقيقة");
    throw new HttpsError("unavailable", "تعذّرت قراءة المستند الآن؛ حاول لاحقاً");
  }
  await usage.set({ inputTokens: FieldValue.increment(msg.usage.input_tokens), outputTokens: FieldValue.increment(msg.usage.output_tokens) }, { merge: true });
  if (msg.stop_reason === "refusal" || !msg.parsed_output) throw new HttpsError("failed-precondition", "لم نتمكن من قراءة هذا المستند؛ أدخل البيانات يدوياً");
  return msg.parsed_output;
}

/** Reads a tenant's transfer receipt; null when reading is not set up or failed (the agent still sees the image). */
export async function readReceipt(cid: string, data: string, mediaType: Media): Promise<ReceiptDraft | null> {
  try {
    return receiptDraft((await readWithAi(cid, "receipt", data, mediaType)) as ReceiptRead);
  } catch (e) {
    logger.info("receipt not read", { cid, error: String(e) });
    return null;
  }
}
