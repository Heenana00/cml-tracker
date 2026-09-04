import { notFound, redirect } from "next/navigation";
import {
  calculateCorrosionRate,
  calculateNextInspectionDueDate,
  calculateRemainingLife,
} from "@/lib/calculations/corrosion";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { StatusBadge } from "@/components/ui/status-badge";
import { ImportCsv } from "./import-csv";
import { NewReadingForm } from "./new-reading-form";
import { ThicknessTrendChart } from "./thickness-trend-chart";

export default async function CmlDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/login");
  }

  // Walk the full ownership chain: CML -> Equipment -> Facility -> Organization.
  const cml = await prisma.cML.findFirst({
    where: { id, equipment: { facility: { organizationId: currentUser.organizationId } } },
    include: {
      equipment: { include: { facility: true } },
      readings: { orderBy: { readingDate: "asc" } },
    },
  });

  if (!cml) {
    notFound();
  }

  // Equipment.installDate when available; otherwise CML.createdAt.
  const installOrCreatedDate = cml.equipment.installDate ?? cml.createdAt;

  const rateResult = calculateCorrosionRate(
    cml.readings.map((reading) => ({
      date: reading.readingDate,
      thickness: reading.thickness.toNumber(),
    })),
    cml.nominalThickness.toNumber(),
    installOrCreatedDate,
  );

  const latestReading = cml.readings.length > 0 ? cml.readings[cml.readings.length - 1] : null;

  const lifeResult = latestReading
    ? calculateRemainingLife(
        latestReading.thickness.toNumber(),
        cml.minimumRequiredThickness.toNumber(),
        rateResult.rate,
      )
    : { remainingLifeYears: null, status: "INSUFFICIENT_DATA" as const };

  const dueDateResult = latestReading
    ? calculateNextInspectionDueDate(
        lifeResult.remainingLifeYears,
        latestReading.readingDate,
        cml.inspectionCode,
      )
    : { dueDate: null, cappedByCode: false };

  const readingsMostRecentFirst = [...cml.readings].reverse();

  const chartData = cml.readings.map((reading) => ({
    readingDate: reading.readingDate.toISOString().slice(0, 10),
    thickness: reading.thickness.toNumber(),
  }));

  const isOverdue = lifeResult.status === "OK" && (lifeResult.remainingLifeYears ?? 0) < 0;

  return (
    <div className="flex flex-col gap-8">
      <div>
        <div className="flex items-center justify-between gap-4">
          <Breadcrumbs
            items={[
              { label: "Facilities", href: "/facilities" },
              {
                label: cml.equipment.facility.name,
                href: `/facilities/${cml.equipment.facilityId}`,
              },
              {
                label: cml.equipment.tag,
                href: `/facilities/${cml.equipment.facilityId}/equipment/${cml.equipment.id}`,
              },
              { label: cml.label },
            ]}
          />
          <a
            href={`/api/generate-pdf?cmlId=${cml.id}`}
            className="shrink-0 rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Download PDF Report
          </a>
        </div>
        <div className="mt-2 flex items-center gap-3">
          <h1 className="text-2xl font-semibold text-gray-900">{cml.label}</h1>
          <StatusBadge status={{ isOverdue, lifeStatus: lifeResult.status, remainingLifeYears: lifeResult.remainingLifeYears }} />
        </div>
        <dl className="mt-3 grid max-w-md grid-cols-2 gap-x-4 gap-y-1 text-sm text-gray-600">
          <dt>Nominal Thickness</dt>
          <dd className="tabular-nums">{cml.nominalThickness.toString()} mm</dd>
          <dt>Minimum Required Thickness</dt>
          <dd className="tabular-nums">{cml.minimumRequiredThickness.toString()} mm</dd>
          <dt>Inspection Code</dt>
          <dd>{cml.inspectionCode}</dd>
          <dt>Status</dt>
          <dd>{cml.status}</dd>
        </dl>
      </div>

      <div
        className={`rounded-lg border p-5 ${
          isOverdue ? "border-red-200 bg-red-50" : "border-gray-200 bg-white"
        }`}
      >
        <h2 className="font-semibold text-gray-900">Calculated Condition</h2>

        <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-xs font-medium tracking-wide text-gray-500 uppercase">
              Corrosion Rate
            </dt>
            <dd className="mt-1 text-sm text-gray-900">
              {rateResult.insufficientData || rateResult.rate === null
                ? "Insufficient data"
                : `${rateResult.rate.toFixed(4)} mm/year (${rateResult.method}-CR governed)`}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium tracking-wide text-gray-500 uppercase">
              Remaining Life
            </dt>
            <dd className="mt-1 text-sm">
              {lifeResult.status === "INSUFFICIENT_DATA" && (
                <span className="text-gray-900">Insufficient data</span>
              )}
              {lifeResult.status === "NO_ACTIVE_CORROSION" && (
                <span className="text-gray-900">Stable (no active corrosion)</span>
              )}
              {lifeResult.status === "OK" && lifeResult.remainingLifeYears !== null && (
                <span className={isOverdue ? "font-semibold text-red-700" : "text-gray-900"}>
                  {isOverdue
                    ? `${Math.abs(lifeResult.remainingLifeYears).toFixed(2)} years past minimum required thickness`
                    : `${lifeResult.remainingLifeYears.toFixed(2)} years`}
                </span>
              )}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium tracking-wide text-gray-500 uppercase">
              Next Inspection Due
            </dt>
            <dd className="mt-1 text-sm">
              {dueDateResult.dueDate ? (
                <span className="text-gray-900">
                  {dueDateResult.dueDate.toISOString().slice(0, 10)}
                  {dueDateResult.cappedByCode && " (capped by inspection code)"}
                </span>
              ) : isOverdue ? (
                <span className="font-semibold text-red-700">
                  Overdue — inspect immediately
                </span>
              ) : (
                <span className="text-gray-900">Insufficient data</span>
              )}
            </dd>
          </div>
        </dl>

        <p className="mt-4 text-xs text-gray-500">
          Calculated estimate — does not replace review by a qualified inspector per applicable
          code.
        </p>
      </div>

      <div>
        <h2 className="font-semibold text-gray-900">Thickness Trend</h2>
        <div className="mt-4">
          <ThicknessTrendChart
            readings={chartData}
            nominalThickness={cml.nominalThickness.toNumber()}
            minimumRequiredThickness={cml.minimumRequiredThickness.toNumber()}
          />
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-gray-900">Readings</h2>
          <div className="flex gap-2">
            <NewReadingForm cmlId={cml.id} />
            <ImportCsv cmlId={cml.id} existingReadings={chartData} />
          </div>
        </div>
        <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50 text-xs tracking-wide text-gray-500 uppercase">
              <tr>
                <th className="p-3 font-semibold">Date</th>
                <th className="p-3 font-semibold">Thickness (mm)</th>
                <th className="p-3 font-semibold">Inspector</th>
                <th className="p-3 font-semibold">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {readingsMostRecentFirst.length === 0 && (
                <tr>
                  <td colSpan={4} className="p-4 text-gray-500">
                    No readings yet.
                  </td>
                </tr>
              )}
              {readingsMostRecentFirst.map((reading) => (
                <tr key={reading.id} className="hover:bg-gray-50">
                  <td className="p-3 text-gray-900">
                    {reading.readingDate.toISOString().slice(0, 10)}
                  </td>
                  <td className="p-3 tabular-nums text-gray-900">{reading.thickness.toString()}</td>
                  <td className="p-3 text-gray-900">{reading.inspectorName ?? "—"}</td>
                  <td className="p-3 text-gray-900">{reading.notes ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
