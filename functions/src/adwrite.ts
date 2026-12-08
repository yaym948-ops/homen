import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { logger } from "firebase-functions/v2";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { z } from "zod";
import { col, db, FieldValue, requireMember } from "./admin";
import { adText, X_LIMIT, type Listing } from "./core/broker";
import { todayRiyadh } from "./core/dates";

/**
 * Rewrites a listing's ads (WhatsApp, Instagram, X) in a marketing tone with Claude Haiku 5.5.
 * The template texts go in as the facts; the model may reword but not add facts. Nothing is saved.
 */

const MODEL = "claude-haiku-5-5";
const DAILY_LIMIT = 100;
const AdsSchema = z.object({ whatsapp: z.string(), instagram: z.string(), x: z.string() });

export const improveAd = onCall({ timeoutSeconds: 60 }, async (req) => {
  const me = await requireMember(req, ["admin", "agent"]);
  const id = typeof req.data?.listingId === "string" ? req.data.listingId : "";
  if (!id) throw new HttpsError("invalid-argument", "اختر العرض");
  const snap = await col(me.companyId, "listings").doc(id).get();
  if (!snap.exists) throw new HttpsError("not-found", "العرض غير موجود");
  const listing = snap.data() as Listing;
  const company = (((await db.collection("companies").doc(me.companyId).get()).data() || {}).displayName as string) || "";

  const key = ((await db.collection("platform").doc("ai").get()).data() || {}).anthropicApiKey as string | undefined;
  if (!key) throw new HttpsError("failed-precondition", "تحسين الإعلانات غير مفعّل بعد؛ تواصل مع homeN");
  const usage = col(me.companyId, "aiUsage").doc(todayRiyadh());
  await db.runTransaction(async (tx) => {
    const n = ((await tx.get(usage)).data()?.ads as number) || 0;
    if (n >= DAILY_LIMIT) throw new HttpsError("resource-exhausted", "بلغت الحد اليومي لتحسين الإعلانات؛ حاول غداً");
    tx.set(usage, { ads: n + 1 }, { merge: true });
  });

  const facts = { whatsapp: adText(listing, "whatsapp", company), instagram: adText(listing, "instagram", company), x: adText(listing, "x", company) };
  const prompt =
    "حسّن إعلان عقار سعودي لثلاث منصات بأسلوب تسويقي جذاب ومهني باللهجة السعودية البيضاء المفهومة.\n" +
    "القواعد:\n- استخدم المعلومات الموجودة فقط: لا تضف ميزات أو أرقاماً أو أوصافاً غير موجودة، ولا تغيّر السعر أو المساحة أو الجوال أو رقم الترخيص.\n" +
    "- whatsapp: عنوان بالخط العريض بين نجمتين *هكذا*، أسطر قصيرة مع رموز تعبيرية مناسبة، وعبارة دعوة للتواصل في النهاية.\n" +
    "- instagram: افتتاحية جذابة، ثم التفاصيل، ثم دعوة للتواصل، ثم الوسوم نفسها في آخر سطر (يمكنك إضافة وسمين مناسبين كحد أقصى).\n" +
    `- x: منشور واحد لا يتجاوز ${X_LIMIT - 20} حرفاً يتضمن السعر والجوال.\n` +
    "- أبقِ رقم ترخيص الإعلان واسم الشركة إن وُجدا.\n\nالنصوص الحالية:\n" +
    JSON.stringify(facts, null, 1);

  let msg;
  try {
    msg = await new Anthropic({ apiKey: key }).messages.parse({
      model: MODEL,
      max_tokens: 3000,
      output_config: { effort: "low", format: zodOutputFormat(AdsSchema) },
      messages: [{ role: "user", content: prompt }],
    });
  } catch (e) {
    logger.warn("improveAd failed", { cid: me.companyId, error: String(e) });
    if (e instanceof Anthropic.AuthenticationError) throw new HttpsError("failed-precondition", "مفتاح الذكاء الاصطناعي غير صالح؛ تواصل مع homeN");
    if (e instanceof Anthropic.RateLimitError) throw new HttpsError("resource-exhausted", "الخدمة مشغولة الآن؛ حاول بعد دقيقة");
    throw new HttpsError("unavailable", "تعذّر التحسين الآن؛ حاول لاحقاً");
  }
  await usage.set({ inputTokens: FieldValue.increment(msg.usage.input_tokens), outputTokens: FieldValue.increment(msg.usage.output_tokens) }, { merge: true });
  const out = msg.parsed_output;
  if (msg.stop_reason === "refusal" || !out) throw new HttpsError("unavailable", "لم يكتمل التحسين؛ حاول مرة أخرى");
  // The X post must fit; fall back to the template if the model ran long.
  return { whatsapp: out.whatsapp.trim(), instagram: out.instagram.trim(), x: [...out.x.trim()].length <= X_LIMIT ? out.x.trim() : facts.x };
});
