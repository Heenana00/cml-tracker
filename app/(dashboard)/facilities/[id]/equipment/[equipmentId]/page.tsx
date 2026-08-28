import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { NewCmlForm } from "./new-cml-form";

export default async function EquipmentDetailPage({
  params,
}: {
  params: Promise<{ id: string; equipmentId: string }>;
}) {
  const { id: facilityId, equipmentId } = await params;
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/login");
  }

  // Walk the full ownership chain: Equipment -> Facility -> Organization.
  // Matching facilityId keeps the URL consistent; the facility.organizationId
  // filter is the actual security check.
  const equipment = await prisma.equipment.findFirst({
    where: {
      id: equipmentId,
      facilityId,
      facility: { organizationId: currentUser.organizationId },
    },
    include: {
      facility: true,
      cmls: { orderBy: { label: "asc" } },
    },
  });

  if (!equipment) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-8">
      <div>
        <Link href={`/facilities/${equipment.facilityId}`} className="text-sm underline">
          &larr; {equipment.facility.name}
        </Link>
        <h1 className="mt-2 text-xl font-semibold">{equipment.tag}</h1>
        <dl className="mt-2 grid max-w-md grid-cols-2 gap-x-4 gap-y-1 text-sm text-gray-600">
          <dt>Type</dt>
          <dd>{equipment.equipmentType}</dd>
          {equipment.description && (
            <>
              <dt>Description</dt>
              <dd>{equipment.description}</dd>
            </>
          )}
          {equipment.material && (
            <>
              <dt>Material</dt>
              <dd>{equipment.material}</dd>
            </>
          )}
          {equipment.installDate && (
            <>
              <dt>Install Date</dt>
              <dd>{equipment.installDate.toISOString().slice(0, 10)}</dd>
            </>
          )}
        </dl>
      </div>

      <div>
        <h2 className="font-medium">CMLs</h2>
        <ul className="mt-4 divide-y rounded border">
          {equipment.cmls.length === 0 && (
            <li className="p-4 text-sm text-gray-600">No CMLs yet.</li>
          )}
          {equipment.cmls.map((cml) => (
            <li key={cml.id} className="p-4">
              <Link href={`/cmls/${cml.id}`} className="font-medium underline">
                {cml.label}
              </Link>
              <p className="text-sm text-gray-600">
                Nominal {cml.nominalThickness.toString()} mm — Min required{" "}
                {cml.minimumRequiredThickness.toString()} mm — {cml.inspectionCode} —{" "}
                {cml.status}
              </p>
            </li>
          ))}
        </ul>
      </div>

      <div className="max-w-sm rounded border p-4">
        <h2 className="font-medium">New CML</h2>
        <NewCmlForm equipmentId={equipment.id} />
      </div>
    </div>
  );
}
