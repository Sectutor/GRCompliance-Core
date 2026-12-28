/**
 * DORA major ICT-incident reporting clocks.
 *
 * Commission Delegated Regulation (EU) 2025/301 Art. 5, which specifies the
 * time limits for the reports required by Regulation (EU) 2022/2554 Art. 19(4):
 *
 *   - initial report: within 4 hours of classifying the incident as major,
 *     and no later than 24 hours after the entity becomes aware of it.
 *     The due time is the earlier of those two limits.
 *   - intermediate report: within 72 hours of submitting the initial
 *     notification. An updated intermediate report is a new submission.
 *   - final report: within one calendar month of the latest intermediate
 *     report. The month is added to the submission timestamp, not to the
 *     intermediate due time.
 *
 * One calendar month uses the same UTC rule as NIS2 (`addCalendarMonths`):
 * the day of month clamps, and the time of day is kept. That is a
 * conservative, earlier-than-legal reading of "one month".
 *
 * Pure and deterministic. Invalid dates are ignored. The function does not
 * throw.
 *
 * Status, compared with an injectable `now` (default `new Date()`):
 *   pending   = the anchor for that report is not recorded yet
 *   due       = a due time exists and now is at or before it
 *   overdue   = now is after the due time
 *   submitted = a submission time is recorded (this wins over due/overdue)
 *
 * A submission after the due time stays `submitted` and sets `submittedLate`.
 */

import { addCalendarMonths } from "./incidentClassifier";

const HOUR_MS = 60 * 60 * 1000;

export type DoraReportStage = "initial" | "intermediate" | "final";
export type DoraReportStatus = "pending" | "due" | "overdue" | "submitted";
export type DoraInitialBinding = "classification_4h" | "awareness_24h" | null;

export interface DoraClockInput {
  classifiedAt?: unknown;
  awareAt?: unknown;
  initialSubmittedAt?: unknown;
  /** Latest intermediate submission, or a list of submission times. */
  intermediateSubmittedAt?: unknown;
  finalSubmittedAt?: unknown;
  now?: unknown;
}

export interface DoraStageClock {
  stage: DoraReportStage;
  dueAt: Date | null;
  submittedAt: Date | null;
  status: DoraReportStatus;
  submittedLate: boolean;
}

export interface DoraInitialClock extends DoraStageClock {
  stage: "initial";
  binding: DoraInitialBinding;
  /** classifiedAt + 4h. Null when classification time is missing or invalid. */
  classificationDueAt: Date | null;
  /** awareAt + 24h. Null when awareness time is missing or invalid. */
  awarenessDueAt: Date | null;
}

export interface DoraReportingDeadlines {
  initial: DoraInitialClock;
  intermediate: DoraStageClock;
  final: DoraStageClock;
}

function asInstant(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : new Date(value.getTime());
  }
  if (typeof value === "string" || typeof value === "number") {
    if (typeof value === "string" && value.trim() === "") return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
}

function addHours(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * HOUR_MS);
}

/** Chronological unique ISO timestamps. Invalid entries are dropped. */
export function normalizeDoraStamps(values: unknown[]): string[] {
  const seen = new Set<number>();
  const stamps: { ms: number; iso: string }[] = [];
  const visit = (value: unknown) => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item);
      return;
    }
    const date = asInstant(value);
    if (!date || seen.has(date.getTime())) return;
    seen.add(date.getTime());
    stamps.push({ ms: date.getTime(), iso: date.toISOString() });
  };
  for (const value of values) visit(value);
  stamps.sort((a, b) => a.ms - b.ms);
  return stamps.map((stamp) => stamp.iso);
}

/** Latest valid instant among dates, ISO strings, and arrays of either. */
export function latestDoraInstant(...values: unknown[]): Date | null {
  const stamps = normalizeDoraStamps(values);
  if (!stamps.length) return null;
  return new Date(stamps[stamps.length - 1]);
}

function stageStatus(submittedAt: Date | null, dueAt: Date | null, now: Date): Pick<DoraStageClock, "status" | "submittedLate"> {
  if (submittedAt) {
    return {
      status: "submitted",
      submittedLate: dueAt !== null && submittedAt.getTime() > dueAt.getTime(),
    };
  }
  if (!dueAt) return { status: "pending", submittedLate: false };
  if (now.getTime() > dueAt.getTime()) return { status: "overdue", submittedLate: false };
  return { status: "due", submittedLate: false };
}

function emptyDeadlines(now: Date): DoraReportingDeadlines {
  const pending = (stage: DoraReportStage): DoraStageClock => ({
    stage,
    dueAt: null,
    submittedAt: null,
    status: "pending",
    submittedLate: false,
  });
  return {
    initial: {
      ...pending("initial"),
      stage: "initial",
      binding: null,
      classificationDueAt: null,
      awarenessDueAt: null,
    },
    intermediate: pending("intermediate"),
    final: pending("final"),
  };
}

export function doraReportingDeadlines(input?: DoraClockInput | null): DoraReportingDeadlines {
  try {
    const source = input && typeof input === "object" ? input : {};
    const now = asInstant(source.now) ?? new Date();
    const classifiedAt = asInstant(source.classifiedAt);
    const awareAt = asInstant(source.awareAt);
    const initialSubmittedAt = asInstant(source.initialSubmittedAt);
    const intermediateSubmittedAt = latestDoraInstant(source.intermediateSubmittedAt);
    const finalSubmittedAt = asInstant(source.finalSubmittedAt);

    const classificationDueAt = classifiedAt ? addHours(classifiedAt, 4) : null;
    const awarenessDueAt = awareAt ? addHours(awareAt, 24) : null;
    let initialDueAt: Date | null = null;
    let binding: DoraInitialBinding = null;
    if (classificationDueAt && awarenessDueAt) {
      if (classificationDueAt.getTime() <= awarenessDueAt.getTime()) {
        initialDueAt = classificationDueAt;
        binding = "classification_4h";
      } else {
        initialDueAt = awarenessDueAt;
        binding = "awareness_24h";
      }
    } else if (classificationDueAt) {
      initialDueAt = classificationDueAt;
      binding = "classification_4h";
    } else if (awarenessDueAt) {
      initialDueAt = awarenessDueAt;
      binding = "awareness_24h";
    }

    const initialStatus = stageStatus(initialSubmittedAt, initialDueAt, now);
    const intermediateDueAt = initialSubmittedAt ? addHours(initialSubmittedAt, 72) : null;
    const intermediateStatus = stageStatus(intermediateSubmittedAt, intermediateDueAt, now);
    const finalDueAt = intermediateSubmittedAt ? addCalendarMonths(intermediateSubmittedAt, 1) : null;
    const finalStatus = stageStatus(finalSubmittedAt, finalDueAt, now);

    return {
      initial: {
        stage: "initial",
        dueAt: initialDueAt,
        submittedAt: initialSubmittedAt,
        binding,
        classificationDueAt,
        awarenessDueAt,
        ...initialStatus,
      },
      intermediate: {
        stage: "intermediate",
        dueAt: intermediateDueAt,
        submittedAt: intermediateSubmittedAt,
        ...intermediateStatus,
      },
      final: {
        stage: "final",
        dueAt: finalDueAt,
        submittedAt: finalSubmittedAt,
        ...finalStatus,
      },
    };
  } catch {
    return emptyDeadlines(new Date());
  }
}
