import {  } from "lucide-react";
import { WaIcon } from "./BrandIcons";
import { manualReminderText, waUrl } from "../../../functions/src/core/messages";
import { todayRiyadh, type Installment } from "../lib/format";
import { useSession } from "../lib/session";

/** Opens WhatsApp with a ready reminder for this payment; the sender just presses send. */
export function RemindButton({ inst, compact }: { inst: Installment; compact?: boolean }) {
  const { company } = useSession();
  if (inst.status === "paid" || !inst.tenantPhone) return null;
  const text = manualReminderText({ tenantName: inst.tenantName, unitName: inst.unitName, amount: inst.amount, dueDate: inst.extendedUntil || inst.dueDate, company: company?.displayName }, todayRiyadh());
  return (
    <a href={waUrl(inst.tenantPhone, text)} target="_blank" rel="noreferrer" className="tap inline-flex items-center gap-1 text-sm font-semibold text-saudi-600 hover:underline" data-remind title="تذكير على واتساب">
      <WaIcon className="h-4 w-4" />{compact ? "" : " تذكير"}
    </a>
  );
}
