import { addDays, diffDays, type ISODate } from "./dates";
import type { Installment, InstallmentStatus, MessageKind, ReminderSettings } from "./types";

export type Stage = "before" | "due" | "late" | "warning" | "execution";

const STAGE_KIND: Record<Exclude<Stage, "execution">, Exclude<MessageKind, "other">> = {
  before: "reminder_before",
  due: "reminder_due",
  late: "late_notice",
  warning: "final_warning",
};

export interface ReminderDecision {
  status: InstallmentStatus;
  /** The stage to act on today, if any has not been handled yet. */
  stage?: Stage;
  /** Message to send for this stage (none for "execution", which only flags the installment). */
  kind?: Exclude<MessageKind, "other">;
  /** Idempotency key stored in installment.sent once handled. */
  key?: string;
  /** True when the final warning must wait for the agent's approval. */
  needsApproval?: boolean;
  effectiveDue: ISODate;
}

export function effectiveDue(inst: Pick<Installment, "dueDate" | "extendedUntil">): ISODate {
  return inst.extendedUntil && inst.extendedUntil > inst.dueDate ? inst.extendedUntil : inst.dueDate;
}

/** Offsets (in days from the effective due date) at which each stage starts. */
export function stageOffsets(s: ReminderSettings): Record<Stage, number> {
  return {
    before: -s.beforeDays,
    due: 0,
    late: s.lateNoticeDays,
    warning: s.warningDays,
    execution: s.warningDays + s.warningGraceDays,
  };
}

const ORDER: Stage[] = ["before", "due", "late", "warning", "execution"];

/**
 * Decides what to do for one installment today. Only the latest stage that has started is
 * considered, so a contract entered late never floods the tenant with old reminders.
 * The final warning is never sent unless a late notice was sent first or is skipped by the agent's
 * settings, and an approved extension restarts the timeline from the new date.
 */
export function decide(inst: Installment, settings: ReminderSettings, today: ISODate): ReminderDecision {
  const due = effectiveDue(inst);
  if (inst.status === "paid") return { status: "paid", effectiveDue: due };

  const offsets = stageOffsets(settings);
  const day = diffDays(due, today); // negative before the due date
  let current: Stage | undefined;
  for (const s of ORDER) if (day >= offsets[s]) current = s;

  const status: InstallmentStatus = !current
    ? "upcoming"
    : current === "before" || current === "due"
      ? "due"
      : current === "late"
        ? "late"
        : current === "warning"
          ? inst.sent.includes(`warning@${due}`) ? "warned" : "late"
          : "execution";

  if (!current) return { status, effectiveDue: due };

  const key = `${current}@${due}`;
  if (inst.sent.includes(key)) return { status, effectiveDue: due };

  if (current === "execution") {
    // Execution is only reached after the tenant actually received the final warning
    // and the full grace period has passed since it was sent.
    if (!inst.sent.includes(`warning@${due}`)) {
      return { status: "late", stage: "warning", kind: STAGE_KIND.warning, key: `warning@${due}`, needsApproval: settings.warningNeedsApproval, effectiveDue: due };
    }
    if (inst.warnedOn && diffDays(inst.warnedOn, today) < settings.warningGraceDays) {
      return { status: "warned", effectiveDue: due };
    }
    return { status: "execution", stage: "execution", key, effectiveDue: due };
  }

  if (current === "warning") {
    return { status, stage: current, kind: STAGE_KIND.warning, key, needsApproval: settings.warningNeedsApproval, effectiveDue: due };
  }

  return { status, stage: current, kind: STAGE_KIND[current], key, effectiveDue: due };
}

/** Date by which the tenant must pay after a final warning sent on `sentOn`. */
export function warningDeadline(sentOn: ISODate, settings: ReminderSettings): ISODate {
  return addDays(sentOn, settings.warningGraceDays);
}
