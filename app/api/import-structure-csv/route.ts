import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { EquipmentType, InspectionCode } from "@/app/generated/prisma/client";
import {
  revalidateNormalizedStructureRow,
  type NormalizedStructureRow,
  type RowValidationError,
} from "@/lib/csv-import/validate-structure-rows";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

interface ImportStructureCsvRequestBody {
  facilityId: string;
  rows: NormalizedStructureRow[];
}

const INSPECTION_CODES = new Set<string>(Object.values(InspectionCode));

function isInspectionCode(value: string): boolean {
  return INSPECTION_CODES.has(value);
}

function isNormalizedStructureRow(value: unknown): value is NormalizedStructureRow {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const row = value as Record<string, unknown>;

  return (
    typeof row.equipmentTag === "string" &&
    typeof row.cmlLabel === "string" &&
    typeof row.nominalThickness === "number" &&
    typeof row.minimumThickness === "number" &&
    typeof row.inspectionCode === "string"
  );
}

function isImportStructureCsvRequestBody(value: unknown): value is ImportStructureCsvRequestBody {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const body = value as Record<string, unknown>;

  return (
    typeof body.facilityId === "string" &&
    Array.isArray(body.rows) &&
    body.rows.every(isNormalizedStructureRow)
  );
}

export async function POST(request: Request) {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    return NextResponse.json(
      { success: false, error: "You must be logged in." },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch (error) {
    console.error("[import-structure-csv] Failed to parse request body.", error);
    return NextResponse.json({ success: false, error: "Invalid request body." }, { status: 400 });
  }

  if (!isImportStructureCsvRequestBody(body)) {
    return NextResponse.json({ success: false, error: "Invalid request body." }, { status: 400 });
  }

  if (body.rows.length === 0) {
    return NextResponse.json({ success: false, error: "No rows to import." }, { status: 400 });
  }

  // Never trust a client-supplied facilityId: confirm it belongs to this
  // user's organization before creating anything against it.
  const facility = await prisma.facility.findFirst({
    where: { id: body.facilityId, organizationId: currentUser.organizationId },
    select: { id: true },
  });

  if (!facility) {
    return NextResponse.json({ success: false, error: "Facility not found." }, { status: 404 });
  }

  // Defense in depth: re-validate every row server-side too, even though the
  // client already validated them. Unlike the reading import, an invalid row
  // here is skipped and reported, not a reason to fail the whole batch —
  // valid rows still get imported.
  const rejectedRows: RowValidationError[] = [];
  const rowsToProcess: Array<{ rowNumber: number; row: NormalizedStructureRow }> = [];

  body.rows.forEach((row, index) => {
    const rowNumber = index + 1;
    const rejection = revalidateNormalizedStructureRow(row, rowNumber, isInspectionCode);
    if (rejection) {
      rejectedRows.push(rejection);
    } else {
      rowsToProcess.push({ rowNumber, row });
    }
  });

  let equipmentCreated = 0;
  let equipmentExisting = 0;
  let cmlCreated = 0;
  let cmlExisting = 0;

  try {
    await prisma.$transaction(
      async (tx) => {
        // One query each for every Equipment/CML this facility already has,
        // not one query per row — then rows are processed in file order so a
        // later row can reuse Equipment/CML created by an earlier row in the
        // same file, without ever creating a duplicate.
        const existingEquipment = await tx.equipment.findMany({
          where: { facilityId: facility.id },
          select: { id: true, tag: true },
        });
        const equipmentByTag = new Map(existingEquipment.map((eq) => [eq.tag, eq.id]));

        const existingCmls = await tx.cML.findMany({
          where: { equipment: { facilityId: facility.id } },
          select: { id: true, label: true, equipmentId: true },
        });
        const cmlByKey = new Map(
          existingCmls.map((cml) => [`${cml.equipmentId}::${cml.label}`, cml.id]),
        );

        for (const { row } of rowsToProcess) {
          let equipmentId = equipmentByTag.get(row.equipmentTag);

          if (equipmentId) {
            equipmentExisting += 1;
          } else {
            // equipmentType has no default in the schema and this CSV format
            // does not collect it; new Equipment created via bulk import
            // defaults to OTHER and can be edited afterward.
            const created = await tx.equipment.create({
              data: {
                facilityId: facility.id,
                tag: row.equipmentTag,
                equipmentType: EquipmentType.OTHER,
              },
              select: { id: true },
            });
            equipmentId = created.id;
            equipmentByTag.set(row.equipmentTag, equipmentId);
            equipmentCreated += 1;
          }

          const cmlKey = `${equipmentId}::${row.cmlLabel}`;

          if (cmlByKey.has(cmlKey)) {
            // Reused as-is: an existing CML's thickness/inspection-code
            // values are never overwritten by a bulk import row.
            cmlExisting += 1;
          } else {
            const createdCml = await tx.cML.create({
              data: {
                equipmentId,
                label: row.cmlLabel,
                nominalThickness: row.nominalThickness,
                minimumRequiredThickness: row.minimumThickness,
                inspectionCode: row.inspectionCode as InspectionCode,
              },
              select: { id: true },
            });
            cmlByKey.set(cmlKey, createdCml.id);
            cmlCreated += 1;
          }
        }
      },
      { timeout: 30_000 },
    );
  } catch (error) {
    console.error("[import-structure-csv] Failed to bulk-import equipment/CML structure.", error);
    return NextResponse.json(
      { success: false, error: "Failed to import structure. No changes were made. Please try again." },
      { status: 500 },
    );
  }

  revalidatePath(`/facilities/${facility.id}`);

  return NextResponse.json({
    success: true,
    equipmentCreated,
    equipmentExisting,
    cmlCreated,
    cmlExisting,
    rowsProcessed: rowsToProcess.length,
    rejectedRows,
  });
}
