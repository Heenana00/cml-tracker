import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  calculateCorrosionRate,
  calculateNextInspectionDueDate,
  calculateRemainingLife,
} from "@/lib/calculations/corrosion";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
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
        <div className="flex items-center justify-between">
          <Link
            href={`/facilities/${cml.equipment.facilityId}/equipment/${cml.equipment.id}`}
            className="text-sm underline"
          >
            &larr; {cml.equipment.tag}
          </Link>
          <a
            href={`/api/generate-pdf?cmlId=${cml.id}`}
            className="rounded border px-3 py-1.5 text-sm"
          >
            Download PDF Report
          </a>
        </div>
        <h1 className="mt-2 text-xl font-semibold">{cml.label}</h1>
        <dl className="mt-2 grid max-w-md grid-cols-2 gap-x-4 gap-y-1 text-sm text-gray-600">
          <dt>Nominal Thickness</dt>
          <dd>{cml.nominalThickness.toString()} mm</dd>
          <dt>Minimum Required Thickness</dt>
          <dd>{cml.minimumRequiredThickness.toString()} mm</dd>
          <dt>Inspection Code</dt>
          <dd>{cml.inspectionCode}</dd>
          <dt>Status</dt>
          <dd>{cml.status}</dd>
        </dl>
      </div>

      <div className={`rounded border p-4 ${isOverdue ? "border-red-600 bg-red-50" : ""}`}>
        <h2 className="font-medium">Calculated Condition</h2>

        <dl className="mt-3 grid max-w-md grid-cols-2 gap-x-4 gap-y-2 text-sm">
          <dt className="text-gray-600">Corrosion Rate</dt>
          <dd>
            {rateResult.insufficientData || rateResult.rate === null
              ? "Insufficient data to calculate a corrosion rate."
              : `${rateResult.rate.toFixed(4)} mm/year (${rateResult.method}-CR governed)`}
          </dd>

          <dt className="text-gray-600">Remaining Life</dt>
          <dd>
            {lifeResult.status === "INSUFFICIENT_DATA" &&
              "Insufficient data to calculate remaining life."}
            {lifeResult.status === "NO_ACTIVE_CORROSION" &&
              "No active corrosion detected (thickness stable or increasing)."}
            {lifeResult.status === "OK" && lifeResult.remainingLifeYears !== null && (
              <span className={isOverdue ? "font-semibold text-red-700" : ""}>
                {isOverdue
                  ? `URGENT: already ${Math.abs(lifeResult.remainingLifeYears).toFixed(2)} years past minimum required thickness`
                  : `${lifeResult.remainingLifeYears.toFixed(2)} years`}
              </span>
            )}
          </dd>

          <dt className="text-gray-600">Next Inspection Due</dt>
          <dd>
            {dueDateResult.dueDate ? (
              <>
                {dueDateResult.dueDate.toISOString().slice(0, 10)}
                {dueDateResult.cappedByCode && " (capped by inspection code)"}
              </>
            ) : isOverdue ? (
              <span className="font-semibold text-red-700">
                Overdue — below minimum required thickness. Inspect immediately.
              </span>
            ) : (
              "Cannot calculate a due date (insufficient data)."
            )}
          </dd>
        </dl>

        <p className="mt-4 text-xs text-gray-600">
          Calculated estimate — does not replace review by a qualified inspector per applicable
          code.
        </p>
      </div>

      <div>
        <h2 className="font-medium">Thickness Trend</h2>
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
          <h2 className="font-medium">Readings</h2>
          <ImportCsv cmlId={cml.id} existingReadings={chartData} />
        </div>
        <div className="mt-4 overflow-x-auto rounded border">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="p-3 font-medium">Date</th>
                <th className="p-3 font-medium">Thickness (mm)</th>
                <th className="p-3 font-medium">Inspector</th>
                <th className="p-3 font-medium">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {readingsMostRecentFirst.length === 0 && (
                <tr>
                  <td colSpan={4} className="p-4 text-gray-600">
                    No readings yet.
                  </td>
                </tr>
              )}
              {readingsMostRecentFirst.map((reading) => (
                <tr key={reading.id}>
                  <td className="p-3">{reading.readingDate.toISOString().slice(0, 10)}</td>
                  <td className="p-3">{reading.thickness.toString()}</td>
                  <td className="p-3">{reading.inspectorName ?? "—"}</td>
                  <td className="p-3">{reading.notes ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="max-w-sm rounded border p-4">
        <h2 className="font-medium">New Reading</h2>
        <NewReadingForm cmlId={cml.id} />
      </div>
    </div>
  );
}
