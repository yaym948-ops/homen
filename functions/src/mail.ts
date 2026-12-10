import { db } from "./admin";

/**
 * Outgoing email, written for the Firebase "Trigger Email from Firestore" extension (collection
 * `mail`). Without the extension the documents simply stay there as a log.
 */

export const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** Keeps dates and ids left-to-right inside Arabic text. */
export const ltr = (t: string) => `⁦${t}⁩`;

export function mailHtml(title: string, rows: [string, string][], footer = ""): string {
  return (
    `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;font-size:14px;color:#0A1F1F">` +
    `<h2 style="color:#19B3AE;margin:0 0 12px">${esc(title)}</h2>` +
    `<table cellpadding="6" style="border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="color:#64748b">${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`).join("")}</table>` +
    (footer ? `<p style="color:#64748b;font-size:12px;margin-top:16px">${footer}</p>` : "") +
    `</div>`
  );
}

export const appUrl = () => process.env.APP_URL || `https://${process.env.GCLOUD_PROJECT || "homen1"}.web.app`;

/** Emails every system admin (their sign-in addresses). */
export async function mailPlatformAdmins(subject: string, title: string, rows: [string, string][], extra: Record<string, unknown> = {}, footer = ""): Promise<void> {
  const admins = await db.collection("platformAdmins").get();
  const to = admins.docs.map((a) => a.get("email")).filter((e): e is string => typeof e === "string" && e.includes("@"));
  if (!to.length) return;
  await db.collection("mail").add({ to, message: { subject, html: mailHtml(title, rows, footer), text: rows.map(([k, v]) => `${k}: ${v}`).join("\n") }, ...extra, createdAt: Date.now() });
}
