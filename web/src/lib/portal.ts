import { deleteDoc, doc, getDoc, getDocs, query, collection, setDoc, updateDoc, where } from "firebase/firestore";
import { newPortalToken, portalSnapshot, samePortal, type TenantPortal } from "../../../functions/src/core/portal";
import type { Company, Contract, Installment } from "../../../functions/src/core/types";
import { db } from "./firebase";
import { todayRiyadh } from "./format";

export const portalUrl = (token: string) => `${location.origin}/t/${token}`;

/** Rewrite the tenant's copy when anything they can see changed. Quiet when the contract has no portal. */
export async function syncPortal(cid: string, contractId: string, company: Partial<Company> | null | undefined, known?: { contract?: Contract; insts?: (Installment & { id: string })[] }) {
  const contract = known?.contract ?? ((await getDoc(doc(db, "companies", cid, "contracts", contractId))).data() as Contract | undefined);
  const token = contract?.portalToken;
  if (!contract || !token) return;
  const insts = known?.insts ?? (await getDocs(query(collection(db, "companies", cid, "installments"), where("contractId", "==", contractId)))).docs.map((d) => ({ ...(d.data() as Installment), id: d.id }));
  const next = portalSnapshot(cid, contractId, contract, insts, company ?? {}, todayRiyadh(), Date.now());
  const ref = doc(db, "tenantPortals", token);
  const cur = (await getDoc(ref)).data() as TenantPortal | undefined;
  if (!samePortal(cur, next)) await setDoc(ref, JSON.parse(JSON.stringify(next)));
}

/** Give the contract a portal link (or keep its current one) and write the tenant's copy. */
export async function openPortal(cid: string, contractId: string, contract: Contract, insts: (Installment & { id: string })[], company: Partial<Company> | null | undefined): Promise<string> {
  const token = contract.portalToken || newPortalToken((n) => crypto.getRandomValues(new Uint8Array(n)));
  // The copy first: the contract then points at a page that exists.
  await setDoc(doc(db, "tenantPortals", token), JSON.parse(JSON.stringify(portalSnapshot(cid, contractId, contract, insts, company ?? {}, todayRiyadh(), Date.now()))));
  if (contract.portalToken !== token) await updateDoc(doc(db, "companies", cid, "contracts", contractId), { portalToken: token });
  return token;
}

/** Stop the link: the page disappears and the old link no longer works. */
export async function closePortal(cid: string, contractId: string, token: string) {
  await deleteDoc(doc(db, "tenantPortals", token));
  await updateDoc(doc(db, "companies", cid, "contracts", contractId), { portalToken: null });
}
