import Link from "next/link";
import { redirect } from "next/navigation";
import { getCmlOverview } from "@/lib/dashboard/cml-overview";
import { getCurrentUser } from "@/lib/current-user";
import { OverviewTable } from "./overview-table";

export default async function DashboardPage() {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/login");
  }

  const { rows, totalCmls, overdueCount, watchlistCount } = await getCmlOverview(
    currentUser.organizationId,
  );

  if (totalCmls === 0) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-xl font-semibold">Dashboard</h1>
        <div className="rounded border p-6 text-center">
          <p className="text-gray-600">
            No CMLs yet. Get started by creating a facility, then add equipment and CMLs to it.
          </p>
          <Link href="/facilities" className="mt-3 inline-block text-sm underline">
            Create a Facility
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">Dashboard</h1>

      <div className="flex flex-wrap gap-4">
        <div className="rounded border p-4">
          <p className="text-2xl font-semibold">{totalCmls}</p>
          <p className="text-sm text-gray-600">Total CMLs</p>
        </div>
        <div className={`rounded border p-4 ${overdueCount > 0 ? "border-red-600 bg-red-50" : ""}`}>
          <p className={`text-2xl font-semibold ${overdueCount > 0 ? "text-red-700" : ""}`}>
            {overdueCount}
          </p>
          <p className={`text-sm ${overdueCount > 0 ? "text-red-700" : "text-gray-600"}`}>
            Overdue
          </p>
        </div>
        <div className="rounded border p-4">
          <p className="text-2xl font-semibold">{watchlistCount}</p>
          <p className="text-sm text-gray-600">Under 1 Year Remaining</p>
        </div>
      </div>

      <p className="text-xs text-gray-600">
        Calculated estimate — does not replace review by a qualified inspector per applicable
        code.
      </p>

      <OverviewTable rows={rows} />
    </div>
  );
}
