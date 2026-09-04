import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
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
        <Link href="/facilities" className="text-sm underline">
          &larr; Facilities
        </Link>
        <h1 className="mt-2 text-xl font-semibold">{facility.name}</h1>
        {facility.location && <p className="text-sm text-gray-600">{facility.location}</p>}
      </div>

      <div>
        <div className="flex items-center justify-between">
          <h2 className="font-medium">Equipment</h2>
          <div className="flex gap-2">
            <NewEquipmentForm facilityId={facility.id} />
            <ImportStructureCsv facilityId={facility.id} facilityName={facility.name} />
          </div>
        </div>
        <ul className="mt-4 divide-y rounded border">
          {facility.equipment.length === 0 && (
            <li className="p-4 text-sm text-gray-600">No equipment yet.</li>
          )}
          {facility.equipment.map((item) => (
            <li key={item.id} className="p-4">
              <Link
                href={`/facilities/${facility.id}/equipment/${item.id}`}
                className="font-medium underline"
              >
                {item.tag}
              </Link>
              <p className="text-sm text-gray-600">
                {item.equipmentType}
                {item.description ? ` — ${item.description}` : ""}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
