/**
 * Deterministic corrosion-rate arithmetic for the CML Tracker MVP.
 *
 * Pure functions only: no database access, no I/O. Callers are responsible
 * for loading readings/CML/Equipment data and for interpreting the results
 * (e.g. flagging a negative remaining life as urgent in the UI).
 *
 * The inspection-interval caps and the half-remaining-life due-date rule
 * below are CML Tracker MVP calculation rules, not authoritative API 510 /
 * 570 / 653 code requirements.
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DAYS_PER_YEAR = 365.25;

export interface ThicknessReading {
  date: Date;
  thickness: number;
}

export type CorrosionRateMethod = "LT" | "ST" | "MAX";

export interface CorrosionRateResult {
  rate: number | null;
  method: CorrosionRateMethod;
  insufficientData: boolean;
}

export type RemainingLifeStatus = "OK" | "NO_ACTIVE_CORROSION" | "INSUFFICIENT_DATA";

export interface RemainingLifeResult {
  remainingLifeYears: number | null;
  status: RemainingLifeStatus;
}

export type InspectionCode = "API_510" | "API_570" | "API_653" | "OTHER";

export interface NextInspectionDueDateResult {
  dueDate: Date | null;
  cappedByCode: boolean;
}

const MAX_INTERVAL_YEARS_BY_CODE: Record<InspectionCode, number> = {
  API_510: 10,
  API_570: 10,
  API_653: 10,
  OTHER: 5,
};

/** Precise year fraction: days / 365.25, not calendar-year rounding. */
function yearsBetween(from: Date, to: Date): number {
  return (to.getTime() - from.getTime()) / MS_PER_DAY / DAYS_PER_YEAR;
}

function addYears(date: Date, years: number): Date {
  return new Date(date.getTime() + years * DAYS_PER_YEAR * MS_PER_DAY);
}

function assertSortedAscending(readings: ThicknessReading[]): void {
  for (let i = 1; i < readings.length; i++) {
    if (readings[i].date.getTime() < readings[i - 1].date.getTime()) {
      throw new Error(
        "calculateCorrosionRate: readings must be sorted ascending by date.",
      );
    }
  }
}

/**
 * Long-term and short-term corrosion rate, in the same thickness units per
 * year as the inputs (this codebase uses mm/year throughout).
 *
 * - 0 readings: insufficientData.
 * - 1 reading: only LT-CR is computable.
 * - 2+ readings: both LT-CR and ST-CR are computed; whichever is higher
 *   governs and is reported via `method` ("LT" or "ST"). `"MAX"` is part of
 *   the declared method type but is intentionally never returned — reporting
 *   which specific method governed is strictly more informative.
 * - Any sub-computation whose elapsed time is zero (or negative, e.g. bad
 *   input) is treated as unusable rather than divided by zero. If every
 *   usable computation is unusable, the whole result is insufficientData.
 */
export function calculateCorrosionRate(
  readings: ThicknessReading[],
  nominalThickness: number,
  installOrCreatedDate: Date,
): CorrosionRateResult {
  assertSortedAscending(readings);

  if (readings.length === 0) {
    return { rate: null, method: "LT", insufficientData: true };
  }

  const latest = readings[readings.length - 1];
  const yearsLT = yearsBetween(installOrCreatedDate, latest.date);
  const ltRate = yearsLT > 0 ? (nominalThickness - latest.thickness) / yearsLT : null;

  if (readings.length === 1) {
    if (ltRate === null) {
      return { rate: null, method: "LT", insufficientData: true };
    }
    return { rate: ltRate, method: "LT", insufficientData: false };
  }

  const secondToLast = readings[readings.length - 2];
  const yearsST = yearsBetween(secondToLast.date, latest.date);
  const stRate = yearsST > 0 ? (secondToLast.thickness - latest.thickness) / yearsST : null;

  if (ltRate === null && stRate === null) {
    return { rate: null, method: "LT", insufficientData: true };
  }

  if (ltRate === null) {
    return { rate: stRate as number, method: "ST", insufficientData: false };
  }

  if (stRate === null) {
    return { rate: ltRate, method: "LT", insufficientData: false };
  }

  if (stRate > ltRate) {
    return { rate: stRate, method: "ST", insufficientData: false };
  }

  return { rate: ltRate, method: "LT", insufficientData: false };
}

/**
 * Remaining life in years until currentThickness reaches
 * minimumRequiredThickness at the given corrosion rate.
 *
 * A negative result is intentional and correct: it means the CML is already
 * below minimum required thickness. It is not clamped to zero — the
 * caller/UI must flag this as urgent.
 */
export function calculateRemainingLife(
  currentThickness: number,
  minimumRequiredThickness: number,
  corrosionRate: number | null,
): RemainingLifeResult {
  if (corrosionRate === null) {
    return { remainingLifeYears: null, status: "INSUFFICIENT_DATA" };
  }

  if (corrosionRate <= 0) {
    return { remainingLifeYears: null, status: "NO_ACTIVE_CORROSION" };
  }

  return {
    remainingLifeYears: (currentThickness - minimumRequiredThickness) / corrosionRate,
    status: "OK",
  };
}

/**
 * Next inspection due date under the CML Tracker MVP rule: half the
 * remaining life, capped at the MVP's per-code maximum interval. This is a
 * simplified MVP calculation rule, not an authoritative API 510/570/653
 * interval requirement.
 *
 * If remainingLifeYears is null (insufficient data) or negative (already
 * below minimum thickness), no date is fabricated — dueDate is null and the
 * caller/UI must handle that explicitly.
 */
export function calculateNextInspectionDueDate(
  remainingLifeYears: number | null,
  latestReadingDate: Date,
  inspectionCode: InspectionCode,
): NextInspectionDueDateResult {
  if (remainingLifeYears === null || remainingLifeYears < 0) {
    return { dueDate: null, cappedByCode: false };
  }

  const maxIntervalYears = MAX_INTERVAL_YEARS_BY_CODE[inspectionCode];
  const halfLife = remainingLifeYears / 2;
  const intervalYears = Math.min(halfLife, maxIntervalYears);
  const cappedByCode = maxIntervalYears < halfLife;

  return { dueDate: addYears(latestReadingDate, intervalYears), cappedByCode };
}
