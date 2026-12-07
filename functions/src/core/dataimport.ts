// Excel import: validates the template's rows against what the company already has and plans what
// to create. Pure and shared (the browser runs it, tests cover it). Nothing that exists is changed:
// owners match by phone, properties by name, units by property + name, tenants by phone.

import { diffDays, type ISODate } from "./dates";
import { hijriToGregorian } from "./docread";
import { normalizePhone } from "./messages";
import { generateSchedule } from "./schedule";
import type { Frequency, RentalMode } from "./types";

export type Cell = string | number | boolean | Date | null | undefined;
export type Row = Record<string, Cell>;

/** Sheet names and columns of the template. A trailing * marks a required column. */
export const SHEETS = {
  owners: { name: "الملاك", cols: ["اسم المالك*", "الجوال*", "الآيبان", "نسبة الإدارة %"] },
  units: { name: "العقارات والوحدات", cols: ["العقار*", "المدينة", "الحي", "جوال المالك", "الوحدة", "النوع", "المساحة م²", "الغرف"] },
  contracts: {
    name: "العقود",
    cols: ["العقار*", "الوحدة*", "اسم المستأجر*", "جوال المستأجر*", "رقم الهوية", "رقم عقد إيجار", "تاريخ البداية*", "تاريخ النهاية*", "القيمة الإجمالية*", "دورية الدفع*", "دفعات مسددة", "خاضع للضريبة"],
  },
} as const;

export const EXAMPLES: Record<keyof typeof SHEETS, Cell[]> = {
  owners: ["عبدالله محمد", "0551234567", "SA0380000000608010167519", 5],
  units: ["برج النخيل", "الرياض", "الملقا", "0551234567", "شقة 12", "طويل", 120, 3],
  contracts: ["برج النخيل", "شقة 12", "سالم أحمد", "0559876543", "1012345678", "10012345678", "2026-01-01", "2026-12-31", 36000, "ربع سنوي", "", "لا"],
};

/** Strips the "*" so rows read by header name match either spelling. */
export const colKey = (c: string) => c.replace(/\*$/, "").trim();

const AR_DIGITS = /[٠-٩۰-۹]/g;
export function text(v: Cell): string {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).replace(AR_DIGITS, (c) => String((c.charCodeAt(0) - 0x0660) % 0x90)).replace(/\s+/g, " ").trim();
}
export function num(v: Cell): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const t = text(v).replace(/[,\s]|ر\.?س|ريال|SAR|%/gi, "");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** 2026-01-31, 2026/1/31, 31/1/2026, an Excel date, or a Hijri date such as 1447/07/12. */
export function parseDate(v: Cell): ISODate | null {
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
  if (typeof v === "number" && v > 20000 && v < 80000) return new Date(Date.UTC(1899, 11, 30) + v * 86400000).toISOString().slice(0, 10);
  const t = text(v).replace(/هـ|م$/g, "").trim();
  let m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  let y: number, mo: number, d: number;
  if (m) [y, mo, d] = [+m[1], +m[2], +m[3]];
  else if ((m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) [y, mo, d] = [+m[3], +m[2], +m[1]];
  else return null;
  if (y > 1300 && y < 1600) return hijriToGregorian(y, mo, d);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return y > 1900 && y < 2200 && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d ? dt.toISOString().slice(0, 10) : null;
}

const FREQ: Record<string, Frequency> = {
  "1": 1, شهري: 1, شهرية: 1, monthly: 1,
  "3": 3, "ربع سنوي": 3, "ربع سنوية": 3, quarterly: 3,
  "6": 6, "نصف سنوي": 6, "نصف سنوية": 6, "semi-annual": 6,
  "12": 12, سنوي: 12, سنوية: 12, "دفعة واحدة": 12, annual: 12, yearly: 12,
};
export function parseFrequency(v: Cell): Frequency | null {
  return FREQ[text(v).toLowerCase()] ?? null;
}

const MODE: Record<string, RentalMode> = { "": "long", طويل: "long", "إيجار طويل": "long", long: "long", قصير: "short", "إيجار قصير": "short", يومي: "short", short: "short" };

const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();
export const unitKey = (property: string, unit: string) => `${norm(property)}|${norm(unit)}`;

export interface Existing {
  owners: { id: string; phone: string }[];
  properties: { id: string; name: string; ownerId?: string }[];
  units: { id: string; propertyId: string; name: string; status: string }[];
  tenants: { id: string; phone: string }[];
  /** Units with an active contract. */
  activeUnitIds: string[];
}

export interface ImportIssue {
  sheet: string;
  /** Spreadsheet row number (the header is row 1). */
  row: number;
  message: string;
}

/** `ref` is a key the browser maps to a new document id; `id` an existing document. */
export interface ImportPlan {
  owners: { ref: string; name: string; phone: string; iban: string; managementFeePct: number }[];
  properties: { ref: string; name: string; city?: string; district?: string; owner?: { id?: string; ref?: string } }[];
  units: { ref: string; property: { id?: string; ref?: string }; name: string; mode: RentalMode; areaSqm?: number; bedrooms?: number }[];
  tenants: { ref: string; name: string; phone: string; nationalId?: string }[];
  contracts: {
    unit: { id?: string; ref?: string };
    unitName: string;
    tenant: { id?: string; ref?: string };
    tenantName: string;
    tenantPhone: string;
    nationalId?: string;
    ejarNumber?: string;
    startDate: ISODate;
    endDate: ISODate;
    totalAmount: number;
    frequency: Frequency;
    paidCount: number;
    /** Commercial lease subject to VAT (amounts include VAT). */
    vat: boolean;
  }[];
  errors: ImportIssue[];
  /** Rows left out because the item already exists (not an error). */
  skipped: ImportIssue[];
}

const get = (r: Row, col: string) => r[colKey(col)];
const isBlank = (r: Row) => Object.values(r).every((v) => text(v) === "");

export function planImport(
  sheets: { owners?: Row[]; units?: Row[]; contracts?: Row[] },
  existing: Existing,
  today: ISODate,
): ImportPlan {
  const plan: ImportPlan = { owners: [], properties: [], units: [], tenants: [], contracts: [], errors: [], skipped: [] };
  const err = (sheet: string, row: number, message: string) => plan.errors.push({ sheet, row, message });
  const skip = (sheet: string, row: number, message: string) => plan.skipped.push({ sheet, row, message });

  // ── Owners (by phone)
  const ownerByPhone = new Map<string, { id?: string; ref?: string }>(existing.owners.map((o) => [o.phone, { id: o.id }]));
  const S1 = SHEETS.owners.name;
  (sheets.owners || []).forEach((r, i) => {
    const row = i + 2;
    if (isBlank(r)) return;
    const name = text(get(r, "اسم المالك"));
    const phone = normalizePhone(text(get(r, "الجوال")));
    if (!name) return err(S1, row, "اسم المالك مطلوب");
    if (!phone) return err(S1, row, "رقم الجوال غير صحيح");
    if (ownerByPhone.has(phone)) return skip(S1, row, `${name}: موجود مسبقاً`);
    const pctRaw = num(get(r, "نسبة الإدارة %"));
    const pct = pctRaw == null ? 5 : pctRaw > 0 && pctRaw < 1 ? pctRaw * 100 : pctRaw;
    if (!(pct >= 0 && pct <= 100)) return err(S1, row, "نسبة الإدارة بين 0 و100");
    const iban = text(get(r, "الآيبان")).replace(/\s/g, "").toUpperCase();
    if (iban && !/^SA\d{22}$/.test(iban)) return err(S1, row, "الآيبان يجب أن يبدأ بـ SA ويتكون من 24 خانة");
    const ref = `o${plan.owners.length}`;
    plan.owners.push({ ref, name, phone, iban, managementFeePct: Math.round(pct * 100) / 100 });
    ownerByPhone.set(phone, { ref });
  });

  // ── Properties and units
  const propByName = new Map<string, { id?: string; ref?: string }>(existing.properties.map((p) => [norm(p.name), { id: p.id }]));
  const propNameById = new Map(existing.properties.map((p) => [p.id, p.name]));
  const unitByKey = new Map<string, { id?: string; ref?: string }>();
  for (const u of existing.units) {
    const pn = propNameById.get(u.propertyId);
    if (pn) unitByKey.set(unitKey(pn, u.name), { id: u.id });
  }
  const S2 = SHEETS.units.name;
  (sheets.units || []).forEach((r, i) => {
    const row = i + 2;
    if (isBlank(r)) return;
    const pName = text(get(r, "العقار"));
    if (!pName) return err(S2, row, "اسم العقار مطلوب");
    let prop = propByName.get(norm(pName));
    if (!prop) {
      const ownerPhone = text(get(r, "جوال المالك"));
      let owner: { id?: string; ref?: string } | undefined;
      if (ownerPhone) {
        const p = normalizePhone(ownerPhone);
        owner = p ? ownerByPhone.get(p) : undefined;
        if (!owner) return err(S2, row, "جوال المالك غير موجود في الملاك؛ أضفه في ورقة الملاك أولاً");
      }
      const ref = `p${plan.properties.length}`;
      const city = text(get(r, "المدينة"));
      const district = text(get(r, "الحي"));
      plan.properties.push({ ref, name: pName, ...(city ? { city } : {}), ...(district ? { district } : {}), ...(owner ? { owner } : {}) });
      prop = { ref };
      propByName.set(norm(pName), prop);
    }
    const uName = text(get(r, "الوحدة"));
    if (!uName) return;
    if (unitByKey.has(unitKey(pName, uName))) return skip(S2, row, `${pName} — ${uName}: موجودة مسبقاً`);
    const mode = MODE[text(get(r, "النوع")).toLowerCase()];
    if (!mode) return err(S2, row, "النوع: طويل أو قصير");
    const area = num(get(r, "المساحة م²"));
    const beds = num(get(r, "الغرف"));
    const ref = `u${plan.units.length}`;
    plan.units.push({ ref, property: prop, name: uName, mode, ...(area && area > 0 ? { areaSqm: area } : {}), ...(beds && beds > 0 ? { bedrooms: Math.round(beds) } : {}) });
    unitByKey.set(unitKey(pName, uName), { ref });
  });

  // ── Contracts and tenants
  const tenantByPhone = new Map<string, { id?: string; ref?: string }>(existing.tenants.map((t) => [t.phone, { id: t.id }]));
  const busy = new Set(existing.activeUnitIds);
  const S3 = SHEETS.contracts.name;
  (sheets.contracts || []).forEach((r, i) => {
    const row = i + 2;
    if (isBlank(r)) return;
    const pName = text(get(r, "العقار"));
    const uName = text(get(r, "الوحدة"));
    const unit = unitByKey.get(unitKey(pName, uName));
    if (!unit) return err(S3, row, `الوحدة «${pName} — ${uName}» غير موجودة؛ أضفها في ورقة العقارات والوحدات`);
    const unitTag = unit.id || unit.ref!;
    if (busy.has(unitTag)) return skip(S3, row, `${pName} — ${uName}: عليها عقد ساري`);
    const name = text(get(r, "اسم المستأجر"));
    const phone = normalizePhone(text(get(r, "جوال المستأجر")));
    if (!name) return err(S3, row, "اسم المستأجر مطلوب");
    if (!phone) return err(S3, row, "جوال المستأجر غير صحيح");
    const start = parseDate(get(r, "تاريخ البداية"));
    const end = parseDate(get(r, "تاريخ النهاية"));
    if (!start || !end) return err(S3, row, "التاريخ غير مفهوم؛ اكتبه مثل 2026-01-31");
    if (diffDays(start, end) <= 0) return err(S3, row, "تاريخ النهاية يجب أن يكون بعد البداية");
    if (end < today) return skip(S3, row, `${name}: العقد منتهٍ (${end})`);
    const total = num(get(r, "القيمة الإجمالية"));
    if (!total || total <= 0) return err(S3, row, "القيمة الإجمالية بالريال مطلوبة");
    const frequency = parseFrequency(get(r, "دورية الدفع"));
    if (!frequency) return err(S3, row, "دورية الدفع: شهري، ربع سنوي، نصف سنوي أو سنوي");
    const totalAmount = Math.round(total * 100);
    const schedule = generateSchedule({ startDate: start, endDate: end, totalAmount, frequency });
    // Empty: installments due before today were collected before homeN (no reminders for them).
    const paidRaw = num(get(r, "دفعات مسددة"));
    const paidCount = paidRaw == null ? schedule.filter((s) => s.dueDate < today).length : Math.round(paidRaw);
    if (paidCount < 0 || paidCount > schedule.length) return err(S3, row, `دفعات مسددة بين 0 و${schedule.length}`);
    const vatRaw = text(get(r, "خاضع للضريبة")).toLowerCase();
    const vat = ["نعم", "y", "yes", "1", "true", "تجاري"].includes(vatRaw);
    if (vatRaw && !vat && !["لا", "n", "no", "0", "false", "سكني"].includes(vatRaw)) return err(S3, row, "خاضع للضريبة: نعم أو لا");
    let tenant = tenantByPhone.get(phone);
    const nationalId = text(get(r, "رقم الهوية")).replace(/\D/g, "");
    if (!tenant) {
      tenant = { ref: `t${plan.tenants.length}` };
      plan.tenants.push({ ref: tenant.ref!, name, phone, ...(nationalId ? { nationalId } : {}) });
      tenantByPhone.set(phone, tenant);
    }
    const ejar = text(get(r, "رقم عقد إيجار")).replace(/\s/g, "");
    plan.contracts.push({
      unit, unitName: uName, tenant, tenantName: name, tenantPhone: phone,
      ...(nationalId ? { nationalId } : {}), ...(ejar ? { ejarNumber: ejar } : {}),
      startDate: start, endDate: end, totalAmount, frequency, paidCount, vat,
    });
    busy.add(unitTag);
  });

  return plan;
}
