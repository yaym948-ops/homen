import Anthropic from "@anthropic-ai/sdk";
import { logger } from "firebase-functions/v2";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { z } from "zod";
import { col, db, FieldValue, requireMember } from "./admin";
import { parseAdText } from "./core/adparse";
import { LISTING_CATEGORIES, type ListingDeal } from "./core/broker";
import { todayRiyadh } from "./core/dates";
import { adKey, cleanUrl, MAX_TEXT, sourceOf } from "./core/marketads";

/**
 * «ابحث في السوق»: Claude looks through public search results (listing sites such as عقار وحراج
 * وبيوت) for ads that fit what the broker set, and returns their links and text. It reads search
 * results only; it does not crawl the sites. The broker reviews each one before saving it.
 */

const MODEL = "claude-sonnet-5-5";
const DAILY_LIMIT = 10;

const Found = z.object({
  ads: z.array(z.object({
    title: z.string().max(200),
    url: z.string().max(500),
    text: z.string().max(1500),
  })).max(15),
});

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

function prompt(q: { city: string; district: string; zone: string; category: string; deal: ListingDeal; budgetMax: number }) {
  const where = [q.district && `حي ${q.district.replace(/^حي\s+/, "")}`, q.zone && `${q.zone} ${q.city}`, q.city].filter(Boolean).join("، ");
  return (
    `ابحث عن إعلانات عقارية منشورة حديثاً: ${q.category} ${q.deal === "sale" ? "للبيع" : "للإيجار"} في ${where}` +
    (q.budgetMax ? ` بسعر حتى ${q.budgetMax.toLocaleString("en-US")} ريال${q.deal === "rent" ? " سنوياً" : ""}` : "") + ".\n" +
    "ابحث في مواقع الإعلانات العقارية السعودية مثل عقار (sa.aqar.fm) وحراج وبيوت ووصلت وديل.\n" +
    "أريد إعلانات فردية حقيقية (صفحة إعلان واحد)، لا صفحات بحث أو تصنيفات أو مقالات. تجاهل ما يبدو قديماً أو مكرراً.\n" +
    "لكل إعلان: title عنوانه، url رابط صفحة الإعلان كما ظهر في نتائج البحث، text وصف مختصر من نتيجة البحث فيه النوع والحي والمدينة والسعر والمساحة إن وُجدت.\n" +
    "لا تخترع إعلاناً أو رابطاً أو سعراً لم يظهر في النتائج. حتى 10 إعلانات.\n" +
    'في نهاية ردك ضع JSON فقط بين الوسمين <ads> و</ads> بهذا الشكل: {"ads":[{"title","url","text"}]}'
  );
}

/** Pulls the <ads> JSON out of the final text; [] when missing or malformed. */
export function parseFound(text: string): z.infer<typeof Found>["ads"] {
  const m = text.match(/<ads>\s*([\s\S]*?)\s*<\/ads>/);
  if (!m) return [];
  try {
    const r = Found.safeParse(JSON.parse(m[1].replace(/^```(?:json)?|```$/g, "").trim()));
    return r.success ? r.data.ads : [];
  } catch {
    return [];
  }
}

export const searchMarketAds = onCall({ timeoutSeconds: 300, memory: "512MiB" }, async (req) => {
  const me = await requireMember(req, ["admin", "agent"]);
  const deal: ListingDeal = req.data?.deal === "sale" ? "sale" : "rent";
  const city = clean(req.data?.city, 40);
  const district = clean(req.data?.district, 60);
  const zone = clean(req.data?.zone, 10);
  const category = clean(req.data?.category, 30);
  const budgetMax = Math.max(0, Math.round(Number(req.data?.budgetMax) || 0));
  if (!city) throw new HttpsError("invalid-argument", "اختر المدينة");
  if (!(LISTING_CATEGORIES as readonly string[]).includes(category)) throw new HttpsError("invalid-argument", "اختر نوع العقار");

  const key = ((await db.collection("platform").doc("ai").get()).data() || {}).anthropicApiKey as string | undefined;
  if (!key) throw new HttpsError("failed-precondition", "البحث في السوق غير مفعّل بعد؛ تواصل مع homeN");
  const usage = col(me.companyId, "aiUsage").doc(todayRiyadh());
  await db.runTransaction(async (tx) => {
    const n = ((await tx.get(usage)).data()?.marketSearch as number) || 0;
    if (n >= DAILY_LIMIT) throw new HttpsError("resource-exhausted", "بلغت الحد اليومي للبحث في السوق؛ حاول غداً");
    tx.set(usage, { marketSearch: n + 1 }, { merge: true });
  });

  const client = new Anthropic({ apiKey: key });
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: prompt({ city, district, zone, category, deal, budgetMax }) }];
  const seen = new Set<string>();
  let text = "";
  try {
    for (let round = 0; round < 4; round++) {
      const msg = await client.messages.create({
        model: MODEL,
        max_tokens: 8000,
        thinking: { type: "adaptive" },
        output_config: { effort: "medium" },
        tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 6, user_location: { type: "approximate", country: "SA", city, timezone: "Asia/Riyadh" } }],
        messages,
      });
      await usage.set({ inputTokens: FieldValue.increment(msg.usage.input_tokens), outputTokens: FieldValue.increment(msg.usage.output_tokens) }, { merge: true });
      for (const b of msg.content) {
        if (b.type === "web_search_tool_result" && Array.isArray(b.content)) for (const r of b.content) if (r.type === "web_search_result") seen.add(cleanUrl(r.url) ?? r.url);
        if (b.type === "text") text += b.text;
      }
      if (msg.stop_reason === "refusal") throw new HttpsError("failed-precondition", "تعذّر البحث لهذا الطلب");
      if (msg.stop_reason !== "pause_turn") break;
      messages.push({ role: "assistant", content: msg.content });
    }
  } catch (e) {
    if (e instanceof HttpsError) throw e;
    logger.warn("searchMarketAds failed", { cid: me.companyId, error: String(e) });
    if (e instanceof Anthropic.AuthenticationError) throw new HttpsError("failed-precondition", "مفتاح الذكاء الاصطناعي غير صالح؛ تواصل مع homeN");
    if (e instanceof Anthropic.RateLimitError) throw new HttpsError("resource-exhausted", "الخدمة مشغولة الآن؛ حاول بعد دقيقة");
    throw new HttpsError("unavailable", "تعذّر البحث الآن؛ حاول لاحقاً");
  }

  // Only links that really came back from the search, so nothing invented reaches the broker.
  return {
    ads: parseFound(text).flatMap((a) => {
      const url = cleanUrl(a.url);
      if (!url || !url.startsWith("https://") || !seen.has(url)) return [];
      const body = `${a.title}\n${a.text}`.trim().slice(0, MAX_TEXT);
      const parsed = parseAdText(body);
      const ad = { ...parsed, deal: parsed.deal ?? deal, category: parsed.category ?? category, city: parsed.city ?? city, text: body, url, source: sourceOf(url, body), key: "" };
      ad.key = adKey(ad);
      return [JSON.parse(JSON.stringify(ad))];
    }),
  };
});
