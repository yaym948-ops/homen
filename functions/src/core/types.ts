import type { CompanySubscription } from "./subscription";
import type { ISODate } from "./dates";
import type { CardTheme } from "./broker";

/** Money is stored in halalas (1 SAR = 100 halalas) to avoid rounding errors. */
export type Halalas = number;

export type Role = "admin" | "agent" | "operations" | "owner";

export interface UserProfile {
  companyId: string;
  role: Role;
  name: string;
  email?: string;
}

export interface ReminderSettings {
  /** Days before the due date for the first reminder. */
  beforeDays: number;
  /** Days after the due date for the late notice. */
  lateNoticeDays: number;
  /** Days after the due date for the final warning (execution order). */
  warningDays: number;
  /** Days given in the final warning before the execution request is filed. */
  warningGraceDays: number;
  /** If true, the final warning waits for the agent's approval instead of being sent automatically. */
  warningNeedsApproval: boolean;
}

export const DEFAULT_REMINDERS: ReminderSettings = {
  beforeDays: 7,
  lateNoticeDays: 3,
  warningDays: 10,
  warningGraceDays: 5,
  warningNeedsApproval: false,
};

export interface Company {
  name: string;
  /** Created by the company itself from the sign-up page (free trial), not by a system admin. */
  selfSignup?: boolean;
  /** Short public name shown in WhatsApp messages and the landing page. */
  displayName: string;
  phone?: string;
  logoUrl?: string;
  reminders: ReminderSettings;
  createdAt: number;
  /** Set by the system admin: members can't sign in, no reminders, the services page is closed. */
  suspended?: boolean;
  /** Free-text plan / subscription note kept by the system admin. */
  plan?: string;
  /** Monthly WhatsApp summary to owners on the 1st (on unless set to false). */
  ownerStatements?: boolean;
  /** Version of the terms/privacy text the company admin accepted (see web/src/pages/Legal.tsx). */
  termsVersion?: string;
  termsAcceptedAt?: number;
  termsAcceptedBy?: string;
  /** homeN subscription (see core/subscription.ts). Missing on accounts from before subscriptions. */
  subscription?: CompanySubscription;
  /** VAT registration number (15 digits): enables tax invoices for contracts marked as subject to VAT. */
  vatNumber?: string;
  /** Add VAT (15%) to the management fee in owner statements (needs vatNumber). */
  feeVat?: boolean;
  /** Where tenants transfer rent; shown on their invoices. */
  iban?: string;
  /** Days before an active broker listing counts as stale, by deal (defaults: STALE_DAYS in core/broker.ts). */
  brokerStaleDays?: { sale: number; rent: number };
  /** Card template that new broker listings start with (missing = classic; see CARD_THEMES in core/broker.ts). */
  brokerCardTheme?: Exclude<CardTheme, "classic">;
  /** Office colour (#RRGGBB) for the «brand» card template. */
  brokerBrandColor?: string;
  /** Own district classification: city → district → zone ("" = none); overrides the built-in map. */
  districtZones?: Record<string, Record<string, string>>;
  /** Short Latin name of the public office page (/o/slug); mirrored in offices/{slug}. */
  officeSlug?: string;
  /** WhatsApp number shown on the public office page (966…). */
  officePhone?: string;
  /** WhatsApp receipt with the invoice link to the tenant when a payment is recorded (on unless false). */
  paymentReceipts?: boolean;
  /** Number of units, kept by the server for the plan limit. */
  unitCount?: number;
}

/** platformAdmins/{uid}: people who run homen itself (companies, WhatsApp connection). */
export interface PlatformAdmin {
  name: string;
  email: string;
  createdAt: number;
}

export interface Property {
  name: string;
  city?: string;
  district?: string;
  ownerId?: string;
  /** A maps link to the building (see core/maplink). */
  mapUrl?: string;
  /** Title deed (صك) number, for Ejar contracts. */
  deedNumber?: string;
  /** National address, short form (4 letters + 4 digits, e.g. RRRD2929), for Ejar contracts. */
  shortAddress?: string;
}

export type UnitStatus = "vacant" | "rented" | "maintenance" | "cleaning";
export type RentalMode = "long" | "short";

export interface Unit {
  propertyId: string;
  name: string; // e.g. "شقة 12"
  /** Short public code used in the landing page URL and QR. */
  code: string;
  mode: RentalMode;
  status: UnitStatus;
  areaSqm?: number;
  bedrooms?: number;
}

export interface Owner {
  name: string;
  phone: string;
  iban?: string;
  /** National ID or commercial registration number, for Ejar contracts (10 digits). */
  nationalId?: string;
  managementFeePct?: number;
}

export interface Tenant {
  name: string;
  /** International format without +, e.g. 9665XXXXXXXX. */
  phone: string;
  nationalId?: string;
}

export type Frequency = 1 | 3 | 6 | 12; // months per installment

export type ContractStatus = "active" | "ended" | "terminated";

export interface Contract {
  unitId: string;
  tenantId: string;
  /** Denormalized for messages and lists. */
  tenantName: string;
  tenantPhone: string;
  unitName: string;
  /** The tenant's name as banks write it in English, for matching statement transfers. */
  /** The owner of the unit's property when the contract was made (the property carries the link). */
  ownerId?: string;
  ownerName?: string;
  tenantNameEn?: string;
  /** Payer names learned from transfers and receipts the agent confirmed (server only). */
  payerNames?: string[];
  ejarNumber?: string;
  startDate: ISODate;
  endDate: ISODate;
  /** Total rent for the whole contract. */
  totalAmount: Halalas;
  frequency: Frequency;
  status: ContractStatus;
  fileUrl?: string;
  filePath?: string;
  /** Commercial lease subject to VAT: its invoices are simplified tax invoices (amounts include VAT). */
  vat?: boolean;
  /** Imported mid-term: the first N installments were collected before homeN and are recorded as paid. */
  paidCount?: number;
  /** Secret of the tenant's portal page (/t/{token}); unset when the office has not shared one. */
  portalToken?: string | null;
  /** When the tenant was asked on WhatsApp whether they want to renew (server only). */
  renewalAskedAt?: number;
  /** The tenant's answer to that question, from the template buttons (server only). */
  renewalAnswer?: "yes" | "no";
  renewalAnsweredAt?: number;
  createdAt: number;
  createdBy: string;
}

export type InstallmentStatus = "upcoming" | "due" | "late" | "warned" | "execution" | "paid";

export interface Installment {
  contractId: string;
  unitId: string;
  tenantName: string;
  tenantPhone: string;
  unitName: string;
  seq: number; // 1-based
  count: number;
  dueDate: ISODate;
  amount: Halalas;
  /** Set when the agent approves an extension. Reminders follow this date instead of dueDate. */
  extendedUntil?: ISODate;
  status: InstallmentStatus;
  paidAt?: number;
  paidAmount?: Halalas;
  paymentNote?: string;
  /** Secret part of the tenant's public invoice link, set by the server when the payment is recorded. */
  invoiceToken?: string;
  /** Keys of reminder stages already sent, e.g. "before@2026-05-01". */
  sent: string[];
  /** Set when a final warning is waiting for the agent to approve it. */
  warningPending?: boolean;
  /** True while the tenant's extension request waits for the agent's decision. */
  extensionPending?: boolean;
  /** A transfer receipt from the tenant waits for the agent's confirmation: late notices are held. */
  claimPending?: boolean;
  /** Date the final warning was sent; the execution stage counts its grace days from here. */
  warnedOn?: ISODate;
}

export type ExtensionStatus = "pending" | "approved" | "rejected";

export interface ExtensionRequest {
  installmentId: string;
  contractId: string;
  tenantName: string;
  tenantPhone: string;
  unitName: string;
  dueDate: ISODate;
  amount: Halalas;
  days: number;
  requestedUntil: ISODate;
  status: ExtensionStatus;
  createdAt: number;
  decidedAt?: number;
  decidedBy?: string;
}

export type MessageKind =
  | "reminder_before"
  | "reminder_due"
  | "late_notice"
  | "final_warning"
  | "extension_received"
  | "extension_approved"
  | "extension_rejected"
  | "cleaning_done"
  | "service_paid"
  | "owner_statement"
  | "care_renewal"
  | "sub_renewal"
  | "sub_ended"
  | "rent_receipt"
  | "receipt_rejected"
  | "renewal_offer"
  | "other";

export interface MessageLog {
  /** The tenant's number, for messages sent and received alike. */
  to: string;
  /** "in": a message the tenant sent us. */
  direction?: "in";
  /** An automatic reply to a tenant's message (receipt received, please send the receipt…). */
  auto?: boolean;
  kind: MessageKind;
  installmentId?: string;
  body: string;
  status: "sent" | "failed" | "skipped" | "received";
  error?: string;
  providerId?: string;
  createdAt: number;
}

export interface CalendarFeed {
  unitId: string;
  unitName: string;
  source: string; // e.g. "جاذر إن", "Airbnb"
  url: string;
  lastSyncAt?: number;
  lastError?: string;
  lastEventCount?: number;
}

export type TaskStatus = "pending" | "in_progress" | "done" | "cancelled";

export interface CleaningTask {
  unitId: string;
  unitName: string;
  date: ISODate;
  origin: "checkout" | "service";
  calendarId?: string;
  eventUid?: string;
  serviceOrderId?: string;
  title: string;
  status: TaskStatus;
  assignee?: string;
  photoUrls?: string[];
  notes?: string;
  createdAt: number;
  doneAt?: number;
}

export interface Service {
  name: string;
  description?: string;
  price: Halalas;
  /** Optional extra price per square metre (for size-based cleaning). */
  pricePerSqm?: Halalas;
  durationHours?: number;
  active: boolean;
  sort: number;
}

export type ServiceOrderStatus = "awaiting_payment" | "paid" | "scheduled" | "done" | "cancelled" | "failed";

export interface ServiceOrder {
  serviceId: string;
  serviceName: string;
  unitId: string;
  unitName: string;
  customerName: string;
  customerPhone: string;
  date: ISODate;
  notes?: string;
  amount: Halalas;
  status: ServiceOrderStatus;
  paymentId?: string;
  createdAt: number;
  paidAt?: number;
}

/** companies/{cid}/paymentClaims/{id}: a transfer receipt a tenant sent on WhatsApp, written by the server. */
export interface PaymentClaim {
  installmentId: string;
  contractId: string;
  tenantName: string;
  tenantPhone: string;
  unitName: string;
  dueDate: string;
  /** The installment's amount. */
  expected: Halalas;
  /** What was read off the receipt (empty when reading was not possible). */
  read: { isReceipt: boolean; amount: Halalas | null; date: string; payerName: string; bank: string; reference: string; note: string } | null;
  matchedBy: "invoice" | "amount" | "oldest";
  filePath: string;
  /** Text the tenant sent with the file. */
  caption?: string;
  status: "pending" | "approved" | "rejected";
  /** The amount recorded on approval. */
  amount?: Halalas;
  /** Set when a bank statement line confirmed it. */
  bankLine?: string;
  reason?: string;
  createdAt: number;
  decidedAt?: number;
  decidedBy?: string;
}

export type { Listing, ListingDeal, ListingStatus, MarketReport, MarketRange, DistrictTally, AdPlatform, Lead, LeadStatus, Viewing, ViewingStatus, ViewingOutcome } from "./broker";
