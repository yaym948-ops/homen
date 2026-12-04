import { defineSecret, defineString } from "firebase-functions/params";
import { logger } from "firebase-functions/v2";
import { col } from "./admin";
import { TEMPLATES, render } from "./core/messages";
import type { MessageKind, MessageLog } from "./core/types";

/**
 * Placeholder used until WhatsApp is connected, so the first deploy works without Meta keys.
 * Any setting or secret holding it counts as empty everywhere (sending, signatures, verification).
 */
export const NOT_SET = "not-set";

/** Reads a param or secret, treating missing values and the placeholder as "". */
export function setting(p: { value(): string }): string {
  try {
    const v = p.value();
    return v && v !== NOT_SET ? v : "";
  } catch {
    return "";
  }
}

// One WhatsApp Business number for the whole platform (homen). Messages carry each company's name.
export const WHATSAPP_TOKEN = defineSecret("WHATSAPP_TOKEN");
export const WHATSAPP_APP_SECRET = defineSecret("WHATSAPP_APP_SECRET");
export const WHATSAPP_PHONE_NUMBER_ID = defineString("WHATSAPP_PHONE_NUMBER_ID", { default: NOT_SET });
export const WHATSAPP_VERIFY_TOKEN = defineString("WHATSAPP_VERIFY_TOKEN", { default: NOT_SET });
export const WHATSAPP_LANG = defineString("WHATSAPP_LANG", { default: "ar" });

/** Graph API base. Overridable only to point local tests at a mock server. */
export const WHATSAPP_API_BASE = defineString("WHATSAPP_API_BASE", { default: "https://graph.facebook.com/v21.0" });

interface SendResult {
  status: MessageLog["status"];
  providerId?: string;
  error?: string;
}

function configured(): boolean {
  return !!setting(WHATSAPP_PHONE_NUMBER_ID) && !!setting(WHATSAPP_TOKEN);
}

async function post(body: unknown): Promise<SendResult> {
  if (!configured()) return { status: "skipped", error: "WhatsApp is not configured" };
  const res = await fetch(`${WHATSAPP_API_BASE.value()}/${WHATSAPP_PHONE_NUMBER_ID.value()}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${WHATSAPP_TOKEN.value()}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string } };
  if (!res.ok) return { status: "failed", error: json.error?.message || `HTTP ${res.status}` };
  return { status: "sent", providerId: json.messages?.[0]?.id };
}

export interface TemplateMessage {
  companyId: string;
  to: string;
  kind: Exclude<MessageKind, "other">;
  params: string[];
  /** Payloads for the template's quick-reply buttons, in order. */
  buttonPayloads?: string[];
  installmentId?: string;
}

/** Sends an approved template and records it in the company's message log. */
export async function sendTemplate(m: TemplateMessage): Promise<SendResult> {
  const t = TEMPLATES[m.kind];
  const components: unknown[] = [{ type: "body", parameters: m.params.map((text) => ({ type: "text", text: text || "-" })) }];
  (m.buttonPayloads || []).forEach((payload, i) =>
    components.push({ type: "button", sub_type: "quick_reply", index: String(i), parameters: [{ type: "payload", payload }] }),
  );
  let result: SendResult;
  try {
    result = await post({
      messaging_product: "whatsapp",
      to: m.to,
      type: "template",
      template: { name: t.name, language: { code: WHATSAPP_LANG.value() }, components },
    });
  } catch (e) {
    result = { status: "failed", error: String(e) };
  }
  await log(m.companyId, { to: m.to, kind: m.kind, installmentId: m.installmentId, body: render(m.kind, m.params), ...result });
  if (result.status === "failed") logger.warn("WhatsApp template failed", { kind: m.kind, error: result.error });
  return result;
}

/** Free text: only allowed within 24 hours of the tenant's last message to us. */
export async function sendText(companyId: string, to: string, body: string, kind: MessageKind = "other"): Promise<SendResult> {
  let result: SendResult;
  try {
    result = await post({ messaging_product: "whatsapp", to, type: "text", text: { body } });
  } catch (e) {
    result = { status: "failed", error: String(e) };
  }
  await log(companyId, { to, kind, body, ...result });
  return result;
}

async function log(companyId: string, entry: Omit<MessageLog, "createdAt">) {
  const clean = Object.fromEntries(Object.entries(entry).filter(([, v]) => v !== undefined));
  await col(companyId, "messages").add({ ...clean, createdAt: Date.now() });
}
