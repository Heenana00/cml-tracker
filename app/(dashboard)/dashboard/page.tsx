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
        <h1 className="text-2xl font-semibold text-gray-900">Dashboard</h1>
        <div className="rounded-lg border border-gray-200 bg-white p-10 text-center">
          <p className="text-gray-600">
            No CMLs yet. Get started by creating a facility, then add equipment and CMLs to it.
          </p>
          <Link
            href="/facilities"
            className="mt-4 inline-block rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Create a Facility
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Dashboard</h1>
        <p className="mt-1 text-sm text-gray-500">
          Corrosion status across every condition monitoring location in your organization.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-gray-200 bg-white p-5">
          <p className="text-sm font-medium text-gray-500">Total CMLs</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums text-gray-900">{totalCmls}</p>
        </div>
        <div
          className={`rounded-lg border p-5 ${
            overdueCount > 0 ? "border-red-200 bg-red-50" : "border-gray-200 bg-white"
          }`}
        >
          <p className={`text-sm font-medium ${overdueCount > 0 ? "text-red-700" : "text-gray-500"}`}>
            Overdue
          </p>
          <p
            className={`mt-1 text-3xl font-semibold tabular-nums ${
              overdueCount > 0 ? "text-red-700" : "text-gray-900"
            }`}
          >
            {overdueCount}
          </p>
        </div>
        <div
          className={`rounded-lg border p-5 ${
            watchlistCount > 0 ? "border-amber-200 bg-amber-50" : "border-gray-200 bg-white"
          }`}
        >
          <p
            className={`text-sm font-medium ${watchlistCount > 0 ? "text-amber-800" : "text-gray-500"}`}
          >
            Due Soon (Under 1 Year)
          </p>
          <p
            className={`mt-1 text-3xl font-semibold tabular-nums ${
              watchlistCount > 0 ? "text-amber-800" : "text-gray-900"
            }`}
          >
            {watchlistCount}
          </p>
        </div>
      </div>

      <p className="text-xs text-gray-500">
        Calculated estimate — does not replace review by a qualified inspector per applicable
        code.
      </p>

      <OverviewTable rows={rows} />
    </div>
  );
}
