import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { NewFacilityForm } from "./new-facility-form";

export default async function FacilitiesPage() {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/login");
  }

  const facilities = await prisma.facility.findMany({
    where: { organizationId: currentUser.organizationId },
    orderBy: { name: "asc" },
  });

  return (
    <div className="flex flex-col gap-8">
      <div>
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold text-gray-900">Facilities</h1>
          <NewFacilityForm />
        </div>
        <div className="mt-4 divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white">
          {facilities.length === 0 && (
            <p className="p-6 text-center text-sm text-gray-500">No facilities yet.</p>
          )}
          {facilities.map((facility) => (
            <Link
              key={facility.id}
              href={`/facilities/${facility.id}`}
              className="flex items-center justify-between p-4 hover:bg-gray-50"
            >
              <span className="font-medium text-gray-900">{facility.name}</span>
              {facility.location && (
                <span className="text-sm text-gray-500">{facility.location}</span>
              )}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
