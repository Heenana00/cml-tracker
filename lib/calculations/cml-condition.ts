import {
  calculateCorrosionRate,
  calculateNextInspectionDueDate,
  calculateRemainingLife,
  type CorrosionRateResult,
  type InspectionCode,
  type NextInspectionDueDateResult,
  type RemainingLifeResult,
} from "./corrosion";

export interface CmlConditionInput {
  nominalThickness: number;
  minimumRequiredThickness: number;
  inspectionCode: InspectionCode;
  /** Equipment.installDate when available; otherwise CML.createdAt. */
  installOrCreatedDate: Date;
  /** Ascending by date. */
  readings: Array<{ readingDate: Date; thickness: number }>;
}

export interface LatestReading {
  readingDate: Date;
  thickness: number;
}

export interface CmlCondition {
  rateResult: CorrosionRateResult;
  lifeResult: RemainingLifeResult;
  dueDateResult: NextInspectionDueDateResult;
  latestReading: LatestReading | null;
}

/**
 * Server-side orchestration around the pure calculation engine
 * (lib/calculations/corrosion.ts): resolves the latest reading, and handles
 * the zero-readings case without fabricating placeholder inputs for
 * calculateRemainingLife/calculateNextInspectionDueDate.
 */
export function calculateCmlCondition(input: CmlConditionInput): CmlCondition {
  const rateResult = calculateCorrosionRate(
    input.readings.map((reading) => ({
      date: reading.readingDate,
      thickness: reading.thickness,
    })),
    input.nominalThickness,
    input.installOrCreatedDate,
  );

  const latestReading =
    input.readings.length > 0 ? input.readings[input.readings.length - 1] : null;

  const lifeResult = latestReading
    ? calculateRemainingLife(
        latestReading.thickness,
        input.minimumRequiredThickness,
        rateResult.rate,
      )
    : { remainingLifeYears: null, status: "INSUFFICIENT_DATA" as const };

  const dueDateResult = latestReading
    ? calculateNextInspectionDueDate(
        lifeResult.remainingLifeYears,
        latestReading.readingDate,
        input.inspectionCode,
      )
    : { dueDate: null, cappedByCode: false };

  return { rateResult, lifeResult, dueDateResult, latestReading };
}

/**
 * A CML is overdue if its calculated due date has already passed, or if
 * remaining life is already negative (the due date is null in that case per
 * calculateNextInspectionDueDate's contract, so both triggers must be
 * checked independently).
 */
export function isCmlOverdue(condition: CmlCondition, now: number): boolean {
  const isOverdueByDate =
    condition.dueDateResult.dueDate !== null && condition.dueDateResult.dueDate.getTime() < now;
  const isOverdueByNegativeLife =
    condition.lifeResult.status === "OK" && (condition.lifeResult.remainingLifeYears ?? 0) < 0;

  return isOverdueByDate || isOverdueByNegativeLife;
}
