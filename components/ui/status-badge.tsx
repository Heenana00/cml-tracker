type LifeStatus = "OK" | "NO_ACTIVE_CORROSION" | "INSUFFICIENT_DATA";

export interface CmlStatusInput {
  isOverdue: boolean;
  lifeStatus: LifeStatus;
  remainingLifeYears: number | null;
}

export interface CmlStatusBadgeInfo {
  label: string;
  className: string;
}

/**
 * Presentational-only status tiering, derived entirely from fields the
 * calculation engine already produces (isOverdue, lifeStatus,
 * remainingLifeYears). The "due soon" threshold mirrors the watchlist
 * definition already used for the dashboard's aggregate count
 * (lib/dashboard/cml-overview.ts) — no new calculation logic.
 */
export function getCmlStatusBadge(input: CmlStatusInput): CmlStatusBadgeInfo {
  if (input.isOverdue) {
    return { label: "Overdue", className: "bg-red-100 text-red-800 border-red-200" };
  }

  if (
    input.lifeStatus === "OK" &&
    input.remainingLifeYears !== null &&
    input.remainingLifeYears < 1
  ) {
    return { label: "Due Soon", className: "bg-amber-100 text-amber-800 border-amber-200" };
  }

  if (input.lifeStatus === "OK") {
    return { label: "OK", className: "bg-emerald-100 text-emerald-800 border-emerald-200" };
  }

  if (input.lifeStatus === "NO_ACTIVE_CORROSION") {
    return { label: "Stable", className: "bg-sky-100 text-sky-800 border-sky-200" };
  }

  return { label: "Insufficient Data", className: "bg-gray-100 text-gray-700 border-gray-200" };
}

export function StatusBadge({ status }: { status: CmlStatusInput }) {
  const { label, className } = getCmlStatusBadge(status);

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${className}`}
    >
      {label}
    </span>
  );
}
