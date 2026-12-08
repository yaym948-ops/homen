import Anthropic from "@anthropic-ai/sdk";
import { createHash } from "node:crypto";
import { logger } from "firebase-functions/v2";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { z } from "zod";
import { col, db, FieldValue, requireMember } from "./admin";
import { LISTING_CATEGORIES, marketKey, type ListingDeal, type MarketReport } from "./core/broker";
import { todayRiyadh } from "./core/dates";

/**
 * Broker price analysis: Claude researches the area on the web (listings sites, published deal
 * indices, news) and returns an estimate with its sources. It is an estimate, labelled as such in
 * the app. Answers are cached for all companies for a week, since the same area is asked often.
 */

const MODEL = "claude-sonnet-5-5";
const DAILY_LIMIT = 20;
const CACHE_DAYS = 7;

const Range = z.object({ low: z.number(), typical: z.number(), high: z.number() });
const ReportSchema = z.object({
  summary: z.string(),
  range: Range.nullable(),
  trend: z.enum(["up", "flat", "down", "unknown"]),
  trendNote: z.string(),
  topDistricts: z.array(z.object({ name: z.string(), note: z.string() })).max(8),
  tips: z.array(z.string()).max(5),
  confidence: z.enum(["low", "medium", "high"]),
});

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

function prompt(q: { city: string; district: string; category: string; deal: ListingDeal }) {
  const area = q.district ? `حي ${q.district.replace(/^حي\s+/, "")} في ${q.city}` : `مدينة ${q.city}`;
  const unit = q.deal === "sale" ? "سعر المتر المربع بالريال" : "الإيجار السنوي بالريال لوحدة نموذجية";
  return (
    `تحليل سوق عقاري لوسيط في السعودية. المطلوب: ${q.category} ${q.deal === "sale" ? "للبيع" : "للإيجار"} في ${area}.\n` +
    "ابحث في الويب عن أحدث البيانات المتاحة (مؤشرات وزارة العدل والهيئة العامة للعقار، منصات الإعلانات العقارية مثل عقار وبيوت وحراج، والأخبار العقارية خلال آخر 12 شهراً).\n" +
    `- range: ${unit} (أدنى، معتاد، أعلى) كأرقام صحيحة. اجعله null إن لم تجد بيانات كافية.\n` +
    "- trend: اتجاه الأسعار خلال آخر سنة (up / flat / down / unknown) وtrendNote جملة تشرح السبب.\n" +
    `- topDistricts: أكثر الأحياء في ${q.city} نشاطاً في الصفقات والمبيعات لهذا النوع من العقار مؤخراً (حتى 6)، لكل حي ملاحظة قصيرة.\n` +
    "- summary: فقرة قصيرة (3 جمل) للوسيط. tips: حتى 4 نصائح عملية للتسعير أو التسويق.\n" +
    "- confidence: low إن كانت البيانات قليلة أو قديمة، medium أو high حسب جودة المصادر.\n" +
    "اكتب بالعربية. لا تخترع أرقاماً لم تجد ما يدعمها.\n" +
    'في نهاية ردك ضع JSON فقط بين الوسمين <report> و</report> بهذه المفاتيح: {"summary","range":{"low","typical","high"}|null,"trend","trendNote","topDistricts":[{"name","note"}],"tips":[],"confidence"}'
  );
}

/** Pulls the <report> JSON out of the final text; null when missing or malformed. */
export function parseReport(text: string): z.infer<typeof ReportSchema> | null {
  const m = text.match(/<report>\s*([\s\S]*?)\s*<\/report>/);
  if (!m) return null;
  try {
    const r = ReportSchema.safeParse(JSON.parse(m[1].replace(/^```(?:json)?|```$/g, "").trim()));
    if (!r.success) return null;
    const range = r.data.range && r.data.range.low > 0 && r.data.range.low <= r.data.range.typical && r.data.range.typical <= r.data.range.high ? r.data.range : null;
    return { ...r.data, range };
  } catch {
    return null;
  }
}

export const analyzeMarket = onCall({ timeoutSeconds: 300, memory: "512MiB" }, async (req) => {
  const me = await requireMember(req, ["admin", "agent"]);
  const deal: ListingDeal = req.data?.deal === "rent" ? "rent" : "sale";
  const city = clean(req.data?.city, 40);
  const district = clean(req.data?.district, 60);
  const category = clean(req.data?.category, 30);
  if (!city) throw new HttpsError("invalid-argument", "اختر المدينة");
  if (!(LISTING_CATEGORIES as readonly string[]).includes(category)) throw new HttpsError("invalid-argument", "اختر نوع العقار");
  const q = { city, district, category, deal };
  const fresh = req.data?.fresh === true;

  const cacheRef = db.collection("marketCache").doc(createHash("sha1").update(marketKey(q)).digest("hex"));
  const cached = (await cacheRef.get()).data() as MarketReport | undefined;
  let report: MarketReport;
  if (cached && !fresh && cached.createdAt > Date.now() - CACHE_DAYS * 86_400_000) {
    report = cached;
  } else {
    report = await research(me.companyId, q);
    await cacheRef.set(report);
  }
  await col(me.companyId, "marketReports").add({ ...report, askedAt: Date.now(), askedBy: me.uid, cached: report === cached });
  return report;
});

async function research(cid: string, q: { city: string; district: string; category: string; deal: ListingDeal }): Promise<MarketReport> {
  const key = ((await db.collection("platform").doc("ai").get()).data() || {}).anthropicApiKey as string | undefined;
  if (!key) throw new HttpsError("failed-precondition", "تحليل الأسعار غير مفعّل بعد؛ تواصل مع homeN");

  const usage = col(cid, "aiUsage").doc(todayRiyadh());
  await db.runTransaction(async (tx) => {
    const n = ((await tx.get(usage)).data()?.market as number) || 0;
    if (n >= DAILY_LIMIT) throw new HttpsError("resource-exhausted", "بلغت الحد اليومي لتحليل الأسعار؛ حاول غداً");
    tx.set(usage, { market: n + 1 }, { merge: true });
  });

  const client = new Anthropic({ apiKey: key });
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: prompt(q) }];
  const sources = new Map<string, string>();
  let text = "";
  try {
    // A long search turn can pause; send it back unchanged so the server resumes (a few rounds at most).
    for (let round = 0; round < 4; round++) {
      const msg = await client.messages.create({
        model: MODEL,
        max_tokens: 8000,
        thinking: { type: "adaptive" },
        output_config: { effort: "medium" },
        tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 6, user_location: { type: "approximate", country: "SA", city: q.city, timezone: "Asia/Riyadh" } }],
        messages,
      });
      await usage.set({ inputTokens: FieldValue.increment(msg.usage.input_tokens), outputTokens: FieldValue.increment(msg.usage.output_tokens) }, { merge: true });
      for (const b of msg.content) {
        if (b.type === "web_search_tool_result" && Array.isArray(b.content)) {
          for (const r of b.content) if (r.type === "web_search_result" && !sources.has(r.url)) sources.set(r.url, r.title);
        }
        if (b.type === "text") text += b.text;
      }
      if (msg.stop_reason === "refusal") throw new HttpsError("failed-precondition", "تعذّر التحليل لهذا الطلب");
      if (msg.stop_reason !== "pause_turn") break;
      messages.push({ role: "assistant", content: msg.content });
    }
  } catch (e) {
    if (e instanceof HttpsError) throw e;
    logger.warn("analyzeMarket failed", { cid, error: String(e) });
    if (e instanceof Anthropic.AuthenticationError) throw new HttpsError("failed-precondition", "مفتاح الذكاء الاصطناعي غير صالح؛ تواصل مع homeN");
    if (e instanceof Anthropic.RateLimitError) throw new HttpsError("resource-exhausted", "الخدمة مشغولة الآن؛ حاول بعد دقيقة");
    throw new HttpsError("unavailable", "تعذّر التحليل الآن؛ حاول لاحقاً");
  }
  const r = parseReport(text);
  if (!r) throw new HttpsError("unavailable", "لم يكتمل التحليل؛ حاول مرة أخرى");
  return {
    ...q,
    ...r,
    priceUnit: q.deal === "sale" ? "sqm" : "annual",
    sources: [...sources].slice(0, 8).map(([url, title]) => ({ url, title: title || url })),
    createdAt: Date.now(),
  };
}
