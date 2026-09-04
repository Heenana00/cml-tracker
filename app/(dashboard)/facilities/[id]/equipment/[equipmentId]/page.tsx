import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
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
        <Breadcrumbs
          items={[
            { label: "Facilities", href: "/facilities" },
            { label: equipment.facility.name, href: `/facilities/${equipment.facilityId}` },
            { label: equipment.tag },
          ]}
        />
        <h1 className="mt-2 text-2xl font-semibold text-gray-900">{equipment.tag}</h1>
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
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-gray-900">CMLs</h2>
          <NewCmlForm equipmentId={equipment.id} />
        </div>
        <div className="mt-4 divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white">
          {equipment.cmls.length === 0 && (
            <p className="p-6 text-center text-sm text-gray-500">No CMLs yet.</p>
          )}
          {equipment.cmls.map((cml) => (
            <Link key={cml.id} href={`/cmls/${cml.id}`} className="block p-4 hover:bg-gray-50">
              <p className="font-medium text-gray-900">{cml.label}</p>
              <p className="text-sm text-gray-500">
                Nominal {cml.nominalThickness.toString()} mm — Min required{" "}
                {cml.minimumRequiredThickness.toString()} mm — {cml.inspectionCode} —{" "}
                {cml.status}
              </p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
