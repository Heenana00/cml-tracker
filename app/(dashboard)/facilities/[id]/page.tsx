import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { ImportStructureCsv } from "./import-structure-csv";
import { NewEquipmentForm } from "./new-equipment-form";

export default async function FacilityDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/login");
  }

  // Scoped to this org: a facility belonging to a different organization
  // must resolve to not-found, not be fetchable by id alone.
  const facility = await prisma.facility.findFirst({
    where: { id, organizationId: currentUser.organizationId },
    include: { equipment: { orderBy: { tag: "asc" } } },
  });

  if (!facility) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-8">
      <div>
        <Breadcrumbs
          items={[
            { label: "Facilities", href: "/facilities" },
            { label: facility.name },
          ]}
        />
        <h1 className="mt-2 text-2xl font-semibold text-gray-900">{facility.name}</h1>
        {facility.location && <p className="text-sm text-gray-500">{facility.location}</p>}
      </div>

      <div>
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-gray-900">Equipment</h2>
          <div className="flex gap-2">
            <NewEquipmentForm facilityId={facility.id} />
            <ImportStructureCsv facilityId={facility.id} facilityName={facility.name} />
          </div>
        </div>
        <div className="mt-4 divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white">
          {facility.equipment.length === 0 && (
            <p className="p-6 text-center text-sm text-gray-500">No equipment yet.</p>
          )}
          {facility.equipment.map((item) => (
            <Link
              key={item.id}
              href={`/facilities/${facility.id}/equipment/${item.id}`}
              className="block p-4 hover:bg-gray-50"
            >
              <p className="font-medium text-gray-900">{item.tag}</p>
              <p className="text-sm text-gray-500">
                {item.equipmentType}
                {item.description ? ` — ${item.description}` : ""}
              </p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
