import { calculateCmlCondition } from "@/lib/calculations/cml-condition";
import { prisma } from "@/lib/prisma";

export interface CmlOverviewRow {
  id: string;
  facilityName: string;
  equipmentTag: string;
  cmlLabel: string;
  inspectionCode: string;
  latestThickness: number | null;
  corrosionRate: number | null;
  corrosionMethod: "LT" | "ST" | "MAX" | null;
  remainingLifeYears: number | null;
  lifeStatus: "OK" | "NO_ACTIVE_CORROSION" | "INSUFFICIENT_DATA";
  dueDateIso: string | null;
  isOverdue: boolean;
  /** Precomputed sort key: overdue rows sort lowest, no-date rows sort highest. */
  sortDueDateValue: number;
}

export interface CmlOverviewSummary {
  rows: CmlOverviewRow[];
  totalCmls: number;
  overdueCount: number;
  watchlistCount: number;
}

/**
 * Fetches every CML in the organization (single query, nested includes —
 * no N+1) and runs each through the calculation engine. Not a component:
 * kept separate so the impure Date.now() call here doesn't run inside a
 * React render body.
 */
export async function getCmlOverview(organizationId: string): Promise<CmlOverviewSummary> {
  const cmls = await prisma.cML.findMany({
    where: { equipment: { facility: { organizationId } } },
    include: {
      equipment: { include: { facility: true } },
      readings: { orderBy: { readingDate: "asc" } },
    },
  });

  const now = Date.now();

  const rows: CmlOverviewRow[] = cmls.map((cml) => {
    const installOrCreatedDate = cml.equipment.installDate ?? cml.createdAt;

    const condition = calculateCmlCondition({
      nominalThickness: cml.nominalThickness.toNumber(),
      minimumRequiredThickness: cml.minimumRequiredThickness.toNumber(),
      inspectionCode: cml.inspectionCode,
      installOrCreatedDate,
      readings: cml.readings.map((reading) => ({
        readingDate: reading.readingDate,
        thickness: reading.thickness.toNumber(),
      })),
    });

    const isOverdueByDate =
      condition.dueDateResult.dueDate !== null && condition.dueDateResult.dueDate.getTime() < now;
    const isOverdueByNegativeLife =
      condition.lifeResult.status === "OK" && (condition.lifeResult.remainingLifeYears ?? 0) < 0;
    const isOverdue = isOverdueByDate || isOverdueByNegativeLife;

    let sortDueDateValue: number;
    if (isOverdue) {
      sortDueDateValue = condition.dueDateResult.dueDate?.getTime() ?? Number.MIN_SAFE_INTEGER;
    } else if (condition.dueDateResult.dueDate) {
      sortDueDateValue = condition.dueDateResult.dueDate.getTime();
    } else {
      sortDueDateValue = Number.MAX_SAFE_INTEGER;
    }

    return {
      id: cml.id,
      facilityName: cml.equipment.facility.name,
      equipmentTag: cml.equipment.tag,
      cmlLabel: cml.label,
      inspectionCode: cml.inspectionCode,
      latestThickness: condition.latestReading?.thickness ?? null,
      corrosionRate: condition.rateResult.insufficientData ? null : condition.rateResult.rate,
      corrosionMethod: condition.rateResult.insufficientData ? null : condition.rateResult.method,
      remainingLifeYears: condition.lifeResult.remainingLifeYears,
      lifeStatus: condition.lifeResult.status,
      dueDateIso: condition.dueDateResult.dueDate
        ? condition.dueDateResult.dueDate.toISOString().slice(0, 10)
        : null,
      isOverdue,
      sortDueDateValue,
    };
  });

  const totalCmls = rows.length;
  const overdueCount = rows.filter((row) => row.isOverdue).length;
  const watchlistCount = rows.filter(
    (row) =>
      row.lifeStatus === "OK" && row.remainingLifeYears !== null && row.remainingLifeYears < 1,
  ).length;

  return { rows, totalCmls, overdueCount, watchlistCount };
}
