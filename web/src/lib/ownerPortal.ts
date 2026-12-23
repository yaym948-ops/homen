import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from "firebase/firestore";
import { smartBrief } from "../../../functions/src/core/brief";
import { addDays } from "../../../functions/src/core/dates";
import { newPortalToken } from "../../../functions/src/core/portal";
import { ownerPortalSnapshot, sameOwnerPortal, type OwnerPortal } from "../../../functions/src/core/ownerportal";
import { feeVatPct, type Expense, type OwnerAccount, type Payout } from "../../../functions/src/core/statement";
import type { Company, Contract, Installment, Property, Unit } from "../../../functions/src/core/types";
import { db } from "./firebase";
import { todayRiyadh } from "./format";

export const ownerPortalUrl = (token: string) => `${location.origin}/ow/${token}`;

type Office = Partial<Company> | null | undefined;
const col = (cid: string, name: string) => collection(db, "companies", cid, name);
const rows = async <T,>(q: ReturnType<typeof query>) => (await getDocs(q)).docs.map((d) => ({ ...(d.data() as T), id: d.id }));

/** Everything on the owner's statement, read fresh. */
async function build(cid: string, ownerId: string, owner: OwnerAccount, office: Office): Promise<OwnerPortal> {
  const properties = await rows<Property>(query(col(cid, "properties"), where("ownerId", "==", ownerId)));
  const ids = properties.map((p) => p.id);
  const units: (Unit & { id: string })[] = [];
  for (let i = 0; i < ids.length; i += 30) units.push(...(await rows<Unit>(query(col(cid, "units"), where("propertyId", "in", ids.slice(i, i + 30))))));
  const unitIds = units.map((u) => u.id);
  // Every installment of the owner's units: the paid ones make the statement, the rest the smart report.
  const all: (Installment & { id: string })[] = [];
  const contracts: (Contract & { id: string })[] = [];
  for (let i = 0; i < unitIds.length; i += 30) {
    const ids = unitIds.slice(i, i + 30);
    all.push(...(await rows<Installment>(query(col(cid, "installments"), where("unitId", "in", ids)))));
    contracts.push(...(await rows<Contract>(query(col(cid, "contracts"), where("unitId", "in", ids)))));
  }
  const [expenses, payouts] = await Promise.all([
    rows<Expense>(query(col(cid, "expenses"), where("ownerId", "==", ownerId))),
    rows<Payout>(query(col(cid, "payouts"), where("ownerId", "==", ownerId))),
  ]);
  const today = todayRiyadh();
  // «التقرير الذكي» as the office sees it for this owner, in the owner's voice.
  const from = addDays(today, -120);
  const notes = smartBrief({
    today,
    properties: properties.map((p) => ({ id: p.id, name: p.name })),
    units,
    contracts,
    installments: all.filter((x) => x.dueDate >= from || x.status !== "paid"),
    expenses: expenses.filter((e) => e.date >= from),
  }, "owner");
  const installments = all.filter((x) => x.status === "paid");
  return ownerPortalSnapshot({ cid, ownerId, owner, office: office ?? {}, vatPct: feeVatPct(office), properties, units, installments, expenses, payouts, notes, today, now: Date.now() });
}

const clean = (p: OwnerPortal) => JSON.parse(JSON.stringify(p));

/** Rewrite the owner's copy if anything on it changed. Quiet when the owner has no link. */
export async function syncOwnerPortal(cid: string, ownerId: string | undefined, office: Office, known?: OwnerAccount) {
  if (!ownerId) return;
  const owner = known ?? ((await getDoc(doc(db, "companies", cid, "owners", ownerId))).data() as OwnerAccount | undefined);
  if (!owner?.portalToken) return;
  const next = await build(cid, ownerId, owner, office);
  const ref = doc(db, "ownerPortals", owner.portalToken);
  const cur = (await getDoc(ref)).data() as OwnerPortal | undefined;
  if (!sameOwnerPortal(cur, next)) await setDoc(ref, clean(next));
}

/** The owner of a unit's property (for refreshing after a payment). */
export async function ownerOfUnit(cid: string, unitId: string): Promise<string | undefined> {
  const unit = (await getDoc(doc(db, "companies", cid, "units", unitId))).data() as Unit | undefined;
  if (!unit) return undefined;
  return ((await getDoc(doc(db, "companies", cid, "properties", unit.propertyId))).data() as Property | undefined)?.ownerId || undefined;
}

export async function openOwnerPortal(cid: string, ownerId: string, owner: OwnerAccount, office: Office): Promise<string> {
  const token = owner.portalToken || newPortalToken((n) => crypto.getRandomValues(new Uint8Array(n)));
  await setDoc(doc(db, "ownerPortals", token), clean(await build(cid, ownerId, owner, office)));
  if (owner.portalToken !== token) await updateDoc(doc(db, "companies", cid, "owners", ownerId), { portalToken: token });
  return token;
}

export async function closeOwnerPortal(cid: string, ownerId: string, token: string) {
  await deleteDoc(doc(db, "ownerPortals", token));
  await updateDoc(doc(db, "companies", cid, "owners", ownerId), { portalToken: null });
}
