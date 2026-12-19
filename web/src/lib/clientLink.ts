import { collection, deleteDoc, deleteField, doc, getDoc, onSnapshot, query, setDoc, updateDoc, where, type DocumentReference } from "firebase/firestore";
import { useEffect, useRef, useState } from "react";
import { isOpenLead, officeLook, type Lead } from "../../../functions/src/core/broker";
import { clientLinkOf, sameClientLink, withClientLink, type ClientLink } from "../../../functions/src/core/clientlink";
import { newPortalToken } from "../../../functions/src/core/portal";
import type { Company } from "../../../functions/src/core/types";
import { db } from "./firebase";
import { normalizePhone } from "./format";
import { useSession } from "./session";

/** The client's own page: their fitting listings, live. */
export const clientLinkUrl = (token: string) => `${location.origin}/c/${token}`;

type Office = Partial<Company> | null | undefined;

function build(cid: string, leadId: string, lead: Lead, company: Office) {
  const phone = (company?.officePhone || (company?.phone ? normalizePhone(company.phone) : "")) || undefined;
  const look = officeLook(company);
  return clientLinkOf(cid, leadId, lead, { name: company?.displayName || company?.name || "", phone, slug: company?.officeSlug }, { theme: look.theme !== "classic" ? look.theme : undefined, brandColor: look.brandColor });
}

/** Writes the office's part; the client's marks on an existing page are kept, nested maps are replaced whole. */
async function write(ref: DocumentReference, data: ReturnType<typeof build>, exists: boolean) {
  const clean = JSON.parse(JSON.stringify(data));
  if (!exists) return setDoc(ref, clean);
  return updateDoc(ref, { ...clean, theme: data.theme ?? deleteField(), brandColor: data.brandColor ?? deleteField() });
}

export const newClientToken = () => newPortalToken((n) => crypto.getRandomValues(new Uint8Array(n)));

/** Creates the client's page (or refreshes it); `token` lets the caller build the link before the write. */
export async function openClientLink(cid: string, leadId: string, lead: Lead, company: Office, token = lead.linkToken || newClientToken()): Promise<string> {
  const ref = doc(db, "clientLinks", token);
  await write(ref, build(cid, leadId, lead, company), !!lead.linkToken && (await getDoc(ref).catch(() => null))?.exists() === true);
  if (lead.linkToken !== token) await updateDoc(doc(db, "companies", cid, "leads", leadId), { linkToken: token });
  return token;
}

/** Keeps the client's page in step with their request (new budget, closed…). Quiet when they have no page. */
export async function syncClientLink(cid: string, leadId: string, lead: Lead, company: Office) {
  if (!lead.linkToken) return;
  const next = build(cid, leadId, lead, company);
  const ref = doc(db, "clientLinks", lead.linkToken);
  const cur = (await getDoc(ref).catch(() => null))?.data() as ClientLink | undefined;
  if (!sameClientLink(cur, next)) await write(ref, next, !!cur).catch(() => undefined);
}

export async function removeClientLink(token?: string) {
  if (token) await deleteDoc(doc(db, "clientLinks", token)).catch(() => undefined);
}

/** The office's client pages, by lead id (live). Only staff can list them. */
export function useClientLinks(cid: string | null | undefined, on = true): Record<string, ClientLink & { token: string }> {
  const [map, setMap] = useState<Record<string, ClientLink & { token: string }>>({});
  useEffect(() => {
    if (!cid || !on) return;
    return onSnapshot(query(collection(db, "clientLinks"), where("cid", "==", cid)), (s) => {
      const m: Record<string, ClientLink & { token: string }> = {};
      for (const d of s.docs) m[(d.data() as ClientLink).leadId] = { ...(d.data() as ClientLink), token: d.id };
      setMap(m);
    }, () => setMap({}));
  }, [cid, on]);
  return map;
}

/** Rewrites any client page whose request changed (edited, closed, lost…) — wherever the change was made. */
export function useSyncClientLinks(cid: string | null | undefined, leads: (Lead & { id: string })[], links: Record<string, ClientLink>, company: Office, on = true) {
  const busy = useRef(new Set<string>());
  useEffect(() => {
    if (!cid || !on) return;
    for (const lead of leads) {
      const cur = links[lead.id];
      if (!lead.linkToken || !cur || busy.current.has(lead.id)) continue;
      const next = build(cid, lead.id, lead, company);
      if (sameClientLink(cur, next)) continue;
      busy.current.add(lead.id);
      void write(doc(db, "clientLinks", lead.linkToken), next, true).catch(() => undefined).finally(() => busy.current.delete(lead.id));
    }
  }, [cid, on, leads, links, company]);
}

/**
 * Every offer sent to a client carries their page. A client without one gets it on that first send:
 * the token is picked when the message is drawn (so the link is in the WhatsApp text) and the page is
 * written when the broker taps send.
 */
const pending = new Map<string, string>();
const tokenFor = (lead: { id: string; linkToken?: string }) => {
  if (lead.linkToken) return lead.linkToken;
  if (!pending.has(lead.id)) pending.set(lead.id, newClientToken());
  return pending.get(lead.id)!;
};

export function useClientLinkAttach() {
  const { cid, company, profile } = useSession();
  const can = !!cid && (profile?.role === "admin" || profile?.role === "agent");
  return {
    /** The message with the client's page added (unchanged when this user can't make pages). */
    attach: (lead: Lead & { id: string }, text: string) => (can && isOpenLead(lead.status) ? withClientLink(text, clientLinkUrl(tokenFor(lead))) : text),
    /** Call on send: makes the page if the client has none yet. */
    ensure: (lead: Lead & { id: string }) => {
      if (!can || lead.linkToken || !isOpenLead(lead.status)) return;
      const token = tokenFor(lead);
      void openClientLink(cid!, lead.id, lead, company, token).then(() => pending.delete(lead.id)).catch(() => undefined);
    },
  };
}
