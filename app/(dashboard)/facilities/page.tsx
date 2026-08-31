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
          <h1 className="text-xl font-semibold">Facilities</h1>
          <NewFacilityForm />
        </div>
        <ul className="mt-4 divide-y rounded border">
          {facilities.length === 0 && (
            <li className="p-4 text-sm text-gray-600">No facilities yet.</li>
          )}
          {facilities.map((facility) => (
            <li key={facility.id} className="p-4">
              <Link href={`/facilities/${facility.id}`} className="font-medium underline">
                {facility.name}
              </Link>
              {facility.location && (
                <span className="ml-2 text-sm text-gray-600">{facility.location}</span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
