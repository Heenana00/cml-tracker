"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { StatusBadge } from "@/components/ui/status-badge";
import type { CmlOverviewRow } from "@/lib/dashboard/cml-overview";

type SortColumn = "dueDate" | "remainingLife" | "corrosionRate" | "facilityName";
type SortDirection = "asc" | "desc";

const ALL_FACILITIES = "";
const ALL_CODES = "";

function compareNullsLast(a: number | null, b: number | null, direction: SortDirection): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return direction === "asc" ? a - b : b - a;
}

function formatRemainingLife(row: CmlOverviewRow): string {
  if (row.lifeStatus === "INSUFFICIENT_DATA") return "Insufficient data";
  if (row.lifeStatus === "NO_ACTIVE_CORROSION") return "No active corrosion";
  if (row.remainingLifeYears === null) return "—";
  return `${row.remainingLifeYears.toFixed(2)} years`;
}

function formatCorrosionRate(row: CmlOverviewRow): string {
  if (row.corrosionRate === null || row.corrosionMethod === null) {
    return "Insufficient data";
  }
  return `${row.corrosionRate.toFixed(4)} mm/yr (${row.corrosionMethod})`;
}

export function OverviewTable({ rows }: { rows: CmlOverviewRow[] }) {
  const [facilityFilter, setFacilityFilter] = useState(ALL_FACILITIES);
  const [codeFilter, setCodeFilter] = useState(ALL_CODES);
  const [sortColumn, setSortColumn] = useState<SortColumn>("dueDate");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");

  const facilityOptions = useMemo(
    () => Array.from(new Set(rows.map((row) => row.facilityName))).sort(),
    [rows],
  );
  const codeOptions = useMemo(
    () => Array.from(new Set(rows.map((row) => row.inspectionCode))).sort(),
    [rows],
  );

  function handleSort(column: SortColumn) {
    if (column === sortColumn) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortColumn(column);
      setSortDirection("asc");
    }
  }

  const filteredRows = rows.filter(
    (row) =>
      (facilityFilter === ALL_FACILITIES || row.facilityName === facilityFilter) &&
      (codeFilter === ALL_CODES || row.inspectionCode === codeFilter),
  );

  const sortedRows = [...filteredRows].sort((a, b) => {
    switch (sortColumn) {
      case "dueDate":
        return sortDirection === "asc"
          ? a.sortDueDateValue - b.sortDueDateValue
          : b.sortDueDateValue - a.sortDueDateValue;
      case "remainingLife":
        return compareNullsLast(a.remainingLifeYears, b.remainingLifeYears, sortDirection);
      case "corrosionRate":
        return compareNullsLast(a.corrosionRate, b.corrosionRate, sortDirection);
      case "facilityName":
        return sortDirection === "asc"
          ? a.facilityName.localeCompare(b.facilityName)
          : b.facilityName.localeCompare(a.facilityName);
      default:
        return 0;
    }
  });

  function sortIndicator(column: SortColumn): string {
    if (column !== sortColumn) return "";
    return sortDirection === "asc" ? " ▲" : " ▼";
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-4">
        <div>
          <label htmlFor="facilityFilter" className="block text-xs font-medium text-gray-500">
            Facility
          </label>
          <select
            id="facilityFilter"
            value={facilityFilter}
            onChange={(event) => setFacilityFilter(event.target.value)}
            className="mt-1 rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-900"
          >
            <option value={ALL_FACILITIES}>All Facilities</option>
            {facilityOptions.map((facility) => (
              <option key={facility} value={facility}>
                {facility}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="codeFilter" className="block text-xs font-medium text-gray-500">
            Inspection Code
          </label>
          <select
            id="codeFilter"
            value={codeFilter}
            onChange={(event) => setCodeFilter(event.target.value)}
            className="mt-1 rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-900"
          >
            <option value={ALL_CODES}>All Codes</option>
            {codeOptions.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="w-full text-left text-sm text-gray-900">
          <thead className="border-b border-gray-200 bg-gray-50 text-xs tracking-wide text-gray-500 uppercase">
            <tr>
              <th className="p-3 font-semibold">
                <button type="button" onClick={() => handleSort("facilityName")}>
                  Facility{sortIndicator("facilityName")}
                </button>
              </th>
              <th className="p-3 font-semibold">Equipment</th>
              <th className="p-3 font-semibold">CML</th>
              <th className="p-3 font-semibold">Latest Thickness</th>
              <th className="p-3 font-semibold">
                <button type="button" onClick={() => handleSort("corrosionRate")}>
                  Corrosion Rate{sortIndicator("corrosionRate")}
                </button>
              </th>
              <th className="p-3 font-semibold">
                <button type="button" onClick={() => handleSort("remainingLife")}>
                  Remaining Life{sortIndicator("remainingLife")}
                </button>
              </th>
              <th className="p-3 font-semibold">Status</th>
              <th className="p-3 font-semibold">
                <button type="button" onClick={() => handleSort("dueDate")}>
                  Next Inspection Due{sortIndicator("dueDate")}
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {sortedRows.length === 0 && (
              <tr>
                <td colSpan={8} className="p-4 text-gray-500">
                  No CMLs match the selected filters.
                </td>
              </tr>
            )}
            {sortedRows.map((row) => (
              <tr key={row.id} className={row.isOverdue ? "bg-red-50" : "hover:bg-gray-50"}>
                <td className="p-3">{row.facilityName}</td>
                <td className="p-3">{row.equipmentTag}</td>
                <td className="p-3">
                  <Link href={`/cmls/${row.id}`} className="font-medium text-slate-900 underline">
                    {row.cmlLabel}
                  </Link>
                </td>
                <td className="p-3 tabular-nums">
                  {row.latestThickness !== null ? `${row.latestThickness.toFixed(3)} mm` : "—"}
                </td>
                <td className="p-3 tabular-nums">{formatCorrosionRate(row)}</td>
                <td className="p-3 tabular-nums">{formatRemainingLife(row)}</td>
                <td className="p-3">
                  <StatusBadge
                    status={{
                      isOverdue: row.isOverdue,
                      lifeStatus: row.lifeStatus,
                      remainingLifeYears: row.remainingLifeYears,
                    }}
                  />
                </td>
                <td className="p-3">
                  {row.isOverdue ? (
                    <span className="font-semibold text-red-700">
                      {row.dueDateIso ?? "Overdue"}
                    </span>
                  ) : (
                    (row.dueDateIso ?? "Insufficient data")
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
