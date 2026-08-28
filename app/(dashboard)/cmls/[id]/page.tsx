import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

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
    include: { equipment: { include: { facility: true } } },
  });

  if (!cml) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-8">
      <div>
        <Link
          href={`/facilities/${cml.equipment.facilityId}/equipment/${cml.equipment.id}`}
          className="text-sm underline"
        >
          &larr; {cml.equipment.tag}
        </Link>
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

      <div>
        <h2 className="font-medium">Readings</h2>
        <p className="mt-2 text-sm text-gray-600">Readings: not yet implemented</p>
      </div>
    </div>
  );
}
