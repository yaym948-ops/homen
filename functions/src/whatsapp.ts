import { logger } from "firebase-functions/v2";
import { col, db } from "./admin";
import { TEMPLATES, render } from "./core/messages";
import type { MessageKind, MessageLog } from "./core/types";

/**
 * One WhatsApp Business number for the whole platform (homen); messages carry each company's name.
 * The system admin enters the connection in the app (System admin → WhatsApp). The keys live in
 * platform/whatsapp, which no browser can read; platform/whatsappStatus holds what the admin page shows.
 */
export interface WhatsAppConfig {
  phoneNumberId: string;
  token: string;
  appSecret: string;
  verifyToken: string;
  lang: string;
}

export interface WhatsAppStatus {
  phoneNumberId: string;
  hasToken: boolean;
  hasAppSecret: boolean;
  verifyToken: string;
  lang: string;
  updatedAt: number;
  /** Result of the last connection test. */
  connected?: boolean;
  displayPhone?: string;
  verifiedName?: string;
  quality?: string;
  checkedAt?: number;
  error?: string;
}

export const configRef = () => db.collection("platform").doc("whatsapp");
export const statusRef = () => db.collection("platform").doc("whatsappStatus");

/** Graph API base. Overridable only so local tests can point at a mock server. */
export const apiBase = () => process.env.WHATSAPP_API_BASE || "https://graph.facebook.com/v21.0";

const EMPTY: WhatsAppConfig = { phoneNumberId: "", token: "", appSecret: "", verifyToken: "", lang: "ar" };
let cache: { at: number; value: WhatsAppConfig } | null = null;

/** Reads the connection, cached for a minute per instance so a burst of messages costs one read. */
export async function getConfig(fresh = false): Promise<WhatsAppConfig> {
  if (!fresh && cache && Date.now() - cache.at < 60_000) return cache.value;
  const snap = await configRef().get();
  const value = { ...EMPTY, ...((snap.data() as Partial<WhatsAppConfig>) || {}) };
  cache = { at: Date.now(), value };
  return value;
}

export function clearConfigCache() {
  cache = null;
}

interface SendResult {
  status: MessageLog["status"];
  providerId?: string;
  error?: string;
}

export async function graph(cfg: WhatsAppConfig, path: string, init?: { method?: string; body?: unknown }) {
  const res = await fetch(`${apiBase()}/${path}`, {
    method: init?.method || "GET",
    headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown> & { error?: { message?: string } };
  return { ok: res.ok, status: res.status, json };
}

async function post(body: Record<string, unknown>): Promise<SendResult> {
  const cfg = await getConfig();
  if (!cfg.phoneNumberId || !cfg.token) return { status: "skipped", error: "WhatsApp is not configured" };
  const r = await graph(cfg, `${cfg.phoneNumberId}/messages`, { method: "POST", body: { messaging_product: "whatsapp", ...body } });
  if (!r.ok) return { status: "failed", error: r.json.error?.message || `HTTP ${r.status}` };
  return { status: "sent", providerId: (r.json.messages as { id: string }[] | undefined)?.[0]?.id };
}

export interface TemplateMessage {
  companyId: string;
  to: string;
  kind: Exclude<MessageKind, "other">;
  params: string[];
  /** Payloads for the template's quick-reply buttons, in order. */
  buttonPayloads?: string[];
  installmentId?: string;
  /** Where to record the message; defaults to the company's message log. */
  log?: FirebaseFirestore.CollectionReference;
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
    const lang = (await getConfig()).lang || "ar";
    result = await post({ to: m.to, type: "template", template: { name: t.name, language: { code: lang }, components } });
  } catch (e) {
    result = { status: "failed", error: String(e) };
  }
  await log(m.log || m.companyId, { to: m.to, kind: m.kind, installmentId: m.installmentId, body: render(m.kind, m.params), ...result });
  if (result.status === "failed") logger.warn("WhatsApp template failed", { kind: m.kind, error: result.error });
  return result;
}

/** Free text: only allowed within 24 hours of the tenant's last message to us. */
export async function sendText(companyId: string, to: string, body: string, kind: MessageKind = "other", opts: { auto?: boolean } = {}): Promise<SendResult> {
  let result: SendResult;
  try {
    result = await post({ to, type: "text", text: { body } });
  } catch (e) {
    result = { status: "failed", error: String(e) };
  }
  await log(companyId, { to, kind, body, ...(opts.auto ? { auto: true } : {}), ...result });
  return result;
}

async function log(target: string | FirebaseFirestore.CollectionReference, entry: Omit<MessageLog, "createdAt">) {
  const clean = Object.fromEntries(Object.entries(entry).filter(([, v]) => v !== undefined));
  const ref = typeof target === "string" ? col(target, "messages") : target;
  await ref.add({ ...clean, createdAt: Date.now() });
}

/** Fetches a media file a user sent us (image or document) by its WhatsApp media id. */
export async function downloadMedia(mediaId: string, maxBytes: number): Promise<{ bytes: Buffer; mimeType: string } | null> {
  const cfg = await getConfig();
  if (!cfg.token || !/^[\w-]{1,100}$/.test(mediaId)) return null;
  const meta = await graph(cfg, mediaId);
  const url = typeof meta.json.url === "string" ? meta.json.url : "";
  if (!meta.ok || !url) return null;
  if (Number(meta.json.file_size) > maxBytes) return null;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${cfg.token}` } });
  if (!res.ok) return null;
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length > maxBytes) return null;
  return { bytes, mimeType: String(meta.json.mime_type || res.headers.get("content-type") || "").split(";")[0].trim() };
}
