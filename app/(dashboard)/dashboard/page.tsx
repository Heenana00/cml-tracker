import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

export default async function DashboardPage() {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/login");
  }

  const [facilityCount, equipmentCount] = await Promise.all([
    prisma.facility.count({ where: { organizationId: currentUser.organizationId } }),
    prisma.equipment.count({
      where: { facility: { organizationId: currentUser.organizationId } },
    }),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Dashboard</h1>
      <div className="flex gap-6">
        <div className="rounded border p-4">
          <p className="text-2xl font-semibold">{facilityCount}</p>
          <p className="text-sm text-gray-600">Facilities</p>
        </div>
        <div className="rounded border p-4">
          <p className="text-2xl font-semibold">{equipmentCount}</p>
          <p className="text-sm text-gray-600">Equipment</p>
        </div>
      </div>
      <Link href="/facilities" className="text-sm underline">
        View Facilities
      </Link>
    </div>
  );
}
